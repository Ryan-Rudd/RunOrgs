import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { company } from '../desktop/service/company.mjs';
import { WorkspaceStore, context } from '../desktop/service/store.mjs';
import { importCommand } from '../desktop/service/import.mjs';

const file = {name:'Forma Studio.csv',text:readFileSync(new URL('../specification/fixtures/Forma Studio.csv',import.meta.url),'utf8')};
const minimal = 'External ID,Company\nA,Company A';
function setup() {
  const org = company({name:'Import tests'});
  const run = (key,data={}) => importCommand(org,'import.'+key,data,context(org));
  const stage = (text=minimal) => run('stage',{name:'input.csv',text}).id;
  const commit = (id,choices={}) => run('commit',{id,token:run('preview',{id,...choices}).token});
  return {org,run,stage,commit};
}

test('Forma Studio preview and matches survive a SQLite restart. Commit and replay create five leads once.', t => {
  const dir = mkdtempSync(join(tmpdir(),'runorgs-import-'));
  const key = randomBytes(32);
  let store = new WorkspaceStore(dir,key);
  t.after(() => { store.close(); rmSync(dir,{recursive:true,force:true}); });
  const {id:orgId} = store.insert(company({name:'Forma Studio'}));
  const run = (key,data) => store.update(orgId,(org,ctx) => importCommand(org,'import.'+key,data,ctx));
  const {id,rowCount} = run('stage',file);
  assert.equal(rowCount,6);
  const preview = run('preview',{id});
  assert.deepEqual(preview.rows.map(item=>item.status),['new','new','new','new','new','skipped']);
  assert.equal(store.ui().org.leads.length,0);
  store.close();
  store = new WorkspaceStore(dir,key);
  const draft = store.ui().org.importDraft;
  assert.equal(draft.id,id);
  assert.equal(draft.config.mapping.due,8);
  assert.equal(draft.token,preview.token);
  const payload = {id,token:preview.token};
  const receipt = run('commit',payload);
  assert.deepEqual(run('commit',payload),receipt);
  const org = store.ui().org;
  assert.equal(org.leads.length,5);
  assert.equal(org.jobs.length,0);
  assert.equal(org.imports.length,1);
  assert.equal(org.importDraft,undefined);
  assert.equal(org.events.filter(e=>e.type==='import.committed').length,1);
  const bloom = org.leads.find(l => l.company==='Bloom Dental');
  assert.equal(bloom.externalId,'L-104');
  assert.equal(bloom.version,1);
  assert.equal(bloom.cost,120000);
  assert.equal(bloom.price,150000);
  assert.equal(bloom.source,'E-22 + E-23');
  assert.equal(bloom.origin.row,3);
  assert.equal(receipt.issues[0].row,7);
  assert.doesNotMatch(JSON.stringify(receipt.issues),/Bloom|buyer/);
  assert.deepEqual(receipt.leadIds,org.leads.map(l => l.id));
  const again = run('stage',file);
  const second = run('preview',{id:again.id});
  assert.equal(second.skipped,6);
  assert.throws(() => run('commit',{id:again.id,token:second.token}),/No new leads/);
  assert.equal(store.ui().org.leads.length,5);
});

test('Unfamiliar headers require explicit unique matches. Quotes, escaped quotes, CRLF, dates, cents and Unicode survive.', () => {
  const {org,run,stage,commit} = setup();
  const id = stage('\uFEFFClient code,Studio,Scope,Cost,Price,Due date\r\nC3,"Création, Inc.","A ""logo""\r\nredesign",0,"$1,201.05",03/04/2027\r\n');
  assert.throws(() => run('preview',{id}),/company/);
  const mapping = {...org.importDraft.mapping,company:1,externalId:0};
  assert.throws(() => run('preview',{id,mapping:{...mapping,company:0}}),/only once/);
  assert.equal(run('preview',{id,mapping}).rejected,1);
  assert.equal(run('preview',{id,mapping,dateFormat:'MM/DD/YYYY'}).rows[0].input.due,'2027-03-04');
  commit(id,{mapping,dateFormat:'DD/MM/YYYY'});
  const lead = org.leads[0];
  assert.equal(lead.company,'Création, Inc.');
  assert.equal(lead.due,'2027-04-03');
  assert.equal(lead.brief,'A "logo"\nredesign');
  assert.equal(lead.cost,0);
  assert.equal(lead.price,120105);
  assert.equal(lead.source,'input.csv · row 2');
});

test('Blank cells are distinct from zero. Rejected rows never become usable leads.', () => {
  const {org,run,stage,commit} = setup();
  const id = stage(['company,contact,cost,price,currency,due',
    'First,test@ok.example,,,,', 'Blank,,,,,', 'Bad,invalid,,,,', 'Bad,one@test.example,-4,,,',
    'Bad,two@test.example,3.200,,,', 'Bad,three@test.example,,20,EUR,',
    'Bad,four@test.example,,20,USD,2025-02-29','Bad,five@test.example,20',
  ].join('\n'));
  const result = run('preview',{id});
  assert.equal(result.rejected,7);
  assert.equal(result.added,1);
  commit(id);
  assert.equal(org.leads.length,1);
  assert.equal(org.leads[0].cost,null);
  assert.equal(org.leads[0].price,null);
});

test('Resolve a saved lead field by field. A blank never clears saved data. Undo restores previous values with a newer revision.', () => {
  const {org,run,stage,commit} = setup();
  commit(stage('company,email,cost,price,brief\nNorth,lead@test.example,5,8,Original work'));
  const oldId = org.leads[0].id;
  const id = stage('company,email,cost,price,brief\nnorth,LEAD@test.example,6,11,\nSouth,other@test.example,4,8,Extra');
  const preview = run('preview',{id});
  assert.equal(preview.conflicts,1);
  assert.deepEqual(preview.rows[0].differences,['cost','price']);
  assert.throws(() => run('commit',{id,token:preview.token}),/conflicting/);
  const checked = run('preview',{id,resolutions:{2:['price']}});
  assert.equal(checked.rows[0].effective.cost,500);
  assert.equal(checked.rows[0].effective.price,1100);
  assert.equal(checked.rows[0].effective.brief,'Original work');
  const result = commit(id,{resolutions:{2:['price']}});
  assert.equal(result.updated,1);
  assert.equal(result.added,1);
  assert.equal(org.leads[0].cost,500);
  assert.equal(org.leads[0].price,1100);
  assert.equal(org.leads[0].brief,'Original work');
  assert.equal(org.leads[0].version,2);
  run('undo',{id});
  assert.equal(org.leads.length,1);
  assert.equal(org.leads[0].id,oldId);
  assert.equal(org.leads[0].price,800);
  assert.equal(org.leads[0].version,3);
  assert.equal(run('undo',{id}).status,'undone');
  assert.equal(org.events.filter(e=>e.type==='import.undone').length,1);
});

test('Conflicting IDs cannot be merged on name alone or crossed between two existing people.', () => {
  const {run,stage,commit} = setup();
  commit(stage('company,id,email\nNorth,1,first@test.example\nNorth,2,second@test.example'));
  const id = stage('company,id,email\nNorth,1,second@test.example\nNorth,3,first@test.example\nNorth,4,third@test.example\nNorth,4,conflict@test.example');
  const result = run('preview',{id});
  assert.deepEqual(result.rows.map(r=>r.status),['rejected','rejected','new','rejected']);
});

test('A changed preview or concurrent edit invalidates a commit. No partial insert or cross-company replay.', () => {
  const {org,run,stage,commit} = setup();
  commit(stage());
  const id = stage('external id,company,price\nA,Company A,10\nB,Company B,20');
  const old = run('preview',{id});
  const next = run('preview',{id,resolutions:{2:['price']}});
  assert.throws(() => run('commit',{id,token:old.token}),/latest/);
  org.leads[0].version++;
  assert.throws(() => run('commit',{id,token:next.token}),/changed/);
  assert.throws(() => run('preview',{id,resolutions:{2:['price']}}),/changed/);
  assert.equal(org.leads.length,1);
  assert.throws(() => setup().run('commit',{id,token:next.token}),/Reopen/);
  run('discard',{id});
  assert.equal(org.importDraft,undefined);
});

test('Linked work, linked records, source corrections, deleted rows and expired imports all block a full undo.', () => {
  for (const change of [
    (org,id) => org.jobs.push({leadIds:[id]}),
    (org,id) => org.quotes.push({leadId:id}),
    (org,id) => org.records.push({leadId:id}),
    (org,id) => org.routines.push({leadIds:[id]}),
    (org,id) => { org.employees[0].access.leadIds = [id]; },
    org => org.leads[0].version++,
    org => org.leads.pop(),
    org => org.imports[0].undoUntil = '2000-01-01T00:00:00.000Z',
  ]) {
    const {org,stage,commit,run} = setup();
    const receipt = commit(stage(minimal+'\nB,Company B'));
    change(org,receipt.leadIds[0]);
    const before = structuredClone(org.leads);
    assert.throws(() => run('undo',{id:receipt.id}),/linked|undo period/);
    assert.deepEqual(org.leads,before);
    assert.equal(receipt.status,'committed');
  }
});

test('A live quote keeps its evidence, and an existing lead can be kept while another is added.', () => {
  const {org,stage,commit,run} = setup();
  commit(stage());
  const id = stage('id,company\nA,Edited\nB,Another');
  assert.equal(run('preview',{id,resolutions:{2:[]}}).skipped,1);
  org.quotes.push({id:'Q-1',approved:true,leadId:org.leads[0].id});
  assert.equal(run('preview',{id}).rejected,1);
  commit(id);
  assert.equal(org.leads[0].company,'Company A');
  assert.equal(org.leads.length,2);
  assert.equal(org.quotes[0].approved,true);
});

test('Malformed files, obvious credentials and oversized imports fail without replacing a valid staged file. Sample work stays isolated.', () => {
  const {org,stage,run} = setup();
  const id = stage();
  for (const text of [
    'company,id\n"oops,001', 'company,id\n"broken"x,001', 'id,company\n001,\0bad',
    'company,id,password\nExample,1,xyz', 'x,'.repeat(60)+'x\n1,2',
    'id,company\n' + 'a,company\n'.repeat(10001), 'a'.repeat(10*1024*1024+1),
  ]) assert.throws(() => run('stage',{text,name:'bad.csv',replaceId:id}));
  assert.equal(org.importDraft.id,id);
  org.sample = true;
  assert.throws(() => run('preview',{id}),/live workspace/);
  assert.throws(() => run('stage',file),/live workspace/);
});
