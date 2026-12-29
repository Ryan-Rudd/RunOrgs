// Local, one-time lead imports. Only a service-computed, reviewed set may be committed.
import { createHash } from 'node:crypto';

const aliases = {
  company: ['company', 'company name', 'customer', 'customer name', 'business', 'organization', 'client', 'name'],
  contact: ['contact', 'contact email', 'email', 'email address', 'e mail'],
  externalId: ['external id', 'externalid', 'source id', 'lead id', 'id'],
  brief: ['brief', 'description', 'project', 'project brief', 'scope', 'notes'],
  cost: ['cost', 'cost usd', 'direct cost', 'estimated cost', 'total cost'],
  price: ['price', 'price usd', 'proposed price', 'quote', 'amount', 'rate'],
  currency: ['currency', 'currency code'],
  source: ['source', 'source ref', 'evidence', 'reference'],
  due: ['date', 'due', 'due date', 'deadline'],
};
const keys = Object.keys(aliases);
const formats = ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY'];
const week = 7 * 86400000;
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const clean = value => String(value || '').normalize('NFKC').trim().toLowerCase();
const ids = lead => [
  lead.externalId && 'id:' + clean(lead.externalId),
  lead.contact && 'email:' + JSON.stringify([clean(lead.company), clean(lead.contact)]),
].filter(Boolean);

function readCSV(source) {
  if (typeof source !== 'string' || !source.trim()) throw Error('Choose a CSV with a header and lead rows.');
  if (Buffer.byteLength(source) > 10 * 1024 * 1024) throw Error('Split the file into CSVs under 10 MiB.');
  if (/[\u0000\ufffd]/u.test(source)) throw Error('Save the file as a UTF-8 CSV and choose it again.');
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const records = [];
  let fields = [], cell = '', quoted = false, closed = false, index = 1;
  for (let i = 0; i <= text.length; i++) {
    const char = text[i] ?? '\n';
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (char === ',' || char === '\n') {
      fields.push(cell.trim());
      if (fields.length > 60) throw Error('Choose a CSV with at most 60 columns.');
      closed = false;
      cell = '';
      if (char === '\n') {
        if (fields.some(Boolean)) records.push({ row: index, fields });
        if (records.length > 10001) throw Error('Split the CSV into files with at most 10,000 leads each.');
        fields = [];
        index++;
      }
    } else if (closed && /[ \t]/.test(char)) continue;
    else if (char === '"' && !cell && !closed) quoted = true;
    else if (char === '"' || closed) throw Error('Check quotation marks in row ' + index + '.');
    else cell += char;
  }
  if (quoted) throw Error('Close the quoted value in row ' + index + '.');
  if (records.length < 2) throw Error('Include a header and at least one lead.');
  const headers = records.shift().fields;
  if (headers.some(x => !x || x.length > 150)) throw Error('Give each column a header of 1–150 characters.');
  if (headers.some(h => /^(?:password|passphrase|api[ _-]?key|secret|access[ _-]?token|private[ _-]?key)$/i.test(h)) ||
      /(?:\b(?:password|access_token|api[_ -]?key|secret)\s*[:=]|\bsk-[\w-]{15,}|-----BEGIN [A-Z ]*PRIVATE KEY)/i.test(text)) {
    throw Error('Remove credentials before importing the file.');
  }
  return { headers, records };
}

function match(headers) {
  const labels = headers.map(h => clean(h).replace(/[_.-]+/g, ' ').replace(/\s+/g, ' '));
  const result = {};
  for (const key of keys) {
    const matches = labels.flatMap((name, index) => aliases[key].includes(name) ? [index] : []);
    result[key] = matches.length === 1 ? matches[0] : -1;
  }
  return result;
}

function settings(draft, data) {
  const format = data.dateFormat ?? draft.dateFormat;
  if (!formats.includes(format)) throw Error('Choose the date format used in the file.');
  const map = data.mapping ?? draft.mapping;
  if (!map || typeof map !== 'object' || Object.keys(map).some(key => !keys.includes(key))) {
    throw Error('Check column matches before previewing.');
  }
  const mapping = Object.fromEntries(keys.map(key => [key, map[key] ?? -1]));
  const used = Object.values(mapping).filter(i => i !== -1);
  if (used.some(i => !Number.isInteger(i) || i < 0 || i >= draft.headers.length) || new Set(used).size !== used.length) {
    throw Error('Assign each CSV column only once.');
  }
  if (mapping.company < 0) throw Error('Match a company column.');
  if (mapping.externalId < 0 && mapping.contact < 0) throw Error('Match an email or external ID to identify each lead.');
  const resolutions = data.resolutions ?? {};
  if (!resolutions || typeof resolutions !== 'object' || Array.isArray(resolutions) ||
      Object.entries(resolutions).some(([k,v]) => !/^\d+$/.test(k) || !Array.isArray(v) ||
        v.length > keys.length || !v.every(field => keys.includes(field)))) {
    throw Error('Recheck your duplicate choices.');
  }
  return { mapping, dateFormat: format, resolutions };
}

function money(value, label) {
  if (!value) return null;
  const m = /^(?:USD\s*)?\$?(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?(?:\s*USD)?$/i.exec(value);
  if (!m) throw Error(label + ' must use USD with up to two decimal places.');
  const amount = Number(m[1].replaceAll(',', '')) * 100 + Number((m[2] || '').padEnd(2, '0'));
  if (!Number.isSafeInteger(amount) || amount > 99999999 || (!amount && label === 'Price')) {
    throw Error(label + ' must be between ' + (label === 'Price' ? '$0.01' : '$0') + ' and $999,999.99.');
  }
  return amount;
}

function date(value, format) {
  if (!value) return '';
  const parts = value.split(format === formats[0] ? '-' : '/');
  const [first,second,third] = parts;
  const iso = format === formats[0] ? value : format === formats[1]
    ? [third,second,first].join('-') : [third,first,second].join('-');
  if (parts.length !== 3 || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(Date.parse(iso)) ||
      new Date(iso).toISOString().slice(0,10) !== iso) throw Error('Check the date against ' + format + '.');
  return iso;
}

function normalize(fields, mapping, format) {
  const get = key => fields[mapping[key]] || '';
  const [company, contact, externalId, brief, source] = ['company','contact','externalId','brief','source'].map(get);
  if (!company || company.length > 120) throw Error('Company must contain 1–120 characters.');
  if (!contact && !externalId) throw Error('Add an email or external ID.');
  if (contact && (contact.length > 254 || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(contact))) {
    throw Error('Check the contact email address.');
  }
  if (externalId.length > 160 || source.length > 500 || brief.length > 4000) {
    throw Error('Limit IDs to 160, sources to 500 and briefs to 4,000 characters.');
  }
  if (get('currency') && clean(get('currency')) !== 'usd') throw Error('Only USD is supported. Separate other currencies.');
  return {company, contact, externalId, brief, source, cost: money(get('cost'), 'Cost'),
    price: money(get('price'), 'Price'), currency: 'USD', due: date(get('due'), format)};
}

function protectedIds(org) {
  return new Set([
    ...(org.jobs || []).flatMap(j => j.leadIds || []),
    ...(org.quotes || []).map(q => q.leadId),
    ...(org.records || []).flatMap(r => [r.leadId, ...(r.leadIds || [])]),
    ...(org.routines || []).flatMap(r => r.leadIds || []),
    ...(org.employees || []).flatMap(person => person.access?.leadIds || []),
  ]);
}

function plan(org, draft, config) {
  const { mapping, dateFormat, resolutions } = config;
  const { records } = readCSV(draft.text);
  const protectedSet = protectedIds(org);
  const lookup = new Map(), repeated = new Set();
  function index(lead) {
    for (const key of ids(lead)) {
      if (lookup.has(key) && lookup.get(key) !== lead) repeated.add(key);
      else lookup.set(key, lead);
    }
  }
  org.leads.forEach(index);
  const touched = new Set();
  function classify({row, fields}) {
    let input;
    try {
      if (fields.length !== draft.headers.length) throw Error('Column count differs from the header.');
      input = normalize(fields, mapping, dateFormat);
    } catch (err) {
      return {row, status:'rejected', reason:err.message};
    }
    const identities = ids(input);
    const matches = new Set(identities.map(key => lookup.get(key)).filter(Boolean));
    if (identities.some(key => repeated.has(key)) || matches.size > 1) {
      return {row, status:'rejected', input, reason:'Multiple records match. Check the source ID and email.'};
    }
    const [existing] = matches;
    if (!existing) {
      index(input);
      return {row, status:'new', input};
    }
    if (existing.externalId && input.externalId && clean(existing.externalId) !== clean(input.externalId)) {
      return {row, status:'rejected', input, reason:'The same company and email have different source IDs.'};
    }
    const differences = keys.filter(key => {
      if (input[key] === null || input[key] === '') return false; // never erase through a blank
      if (['company','externalId','contact'].includes(key)) return clean(input[key]) !== clean(existing[key]);
      return input[key] !== existing[key];
    });
    if (!differences.length) return {row, status:'skipped', input, reason:'Exact match. Kept existing values.'};
    if (!existing.id || touched.has(existing.id)) {
      return {row, status:'rejected', input, reason:'Conflicting rows in this file. Kept the first valid row.'};
    }
    if (protectedSet.has(existing.id)) {
      return {row, status:'rejected', input, reason:'Linked to work or records. Review this lead separately.'};
    }
    const selected = resolutions[row];
    const current = Object.fromEntries(differences.map(k => [k,existing[k] ?? '']));
    const details = {row, input, current, differences, leadId:existing.id, version:existing.version};
    if (!selected) return {...details, status:'conflict', reason:'Choose which values to keep.'};
    if (selected.some(field => !differences.includes(field))) throw Error('The available changes shifted. Preview again.');
    if (!selected.length) return {...details, status:'skipped', reason:'Kept the saved lead.'};
    const patch = Object.fromEntries(selected.map(key => [key,input[key]]));
    const merged = {...existing, ...patch};
    if (ids(merged).some(key => repeated.has(key) || (lookup.has(key) && lookup.get(key) !== existing))) {
      return {row, status:'rejected', input, reason:'The selected changes would match another lead.'};
    }
    touched.add(existing.id);
    for (const key of ids(merged)) lookup.set(key, existing);
    const effective = Object.fromEntries(keys.map(field => [field, merged[field] ?? null]));
    return {...details, status:'update', patch, effective};
  }
  const rows = records.map(classify);
  const count = status => rows.filter(r => r.status === status).length;
  const token = digest([org.id,draft.id,draft.digest,config,rows]);
  return {rows, token, added:count('new'), updated:count('update'), conflicts:count('conflict'),
    skipped:count('skipped'), rejected:count('rejected')};
}

function commit(org,draft,data,ctx) {
  if (!draft.config || !draft.token || draft.token !== data.token) throw Error('Review the latest preview before importing.');
  const preview = plan(org,draft,draft.config);
  if (preview.token !== data.token) throw Error('The leads changed. Refresh the preview before importing.');
  if (preview.conflicts) throw Error('Check each conflicting row before importing.');
  if (!preview.added && !preview.updated) throw Error('No new leads or updates to import.');
  const leads = new Map(org.leads.map(lead => [lead.id, lead]));
  const before = [], after = [], issues = [], leadIds = [];
  for (const item of preview.rows) {
    const {row,status,input,leadId,patch,reason} = item;
    if (status !== 'new' && status !== 'update') { issues.push({row,reason}); continue; }
    const origin = {name:draft.name,row,importId:draft.id};
    let result;
    if (status === 'new') {
      result = {...input,id:ctx.id(),version:1,suppressed:false,origin,createdAt:ctx.now,updatedAt:ctx.now,
        source:input.source || draft.name + ' · row ' + row};
    } else {
      const old = leads.get(leadId);
      before.push(old);
      result = {...old,...patch,version:old.version+1,updatedAt:ctx.now,origin};
    }
    leads.set(result.id,result);
    leadIds.push(result.id);
    after.push(digest(result));
  }
  const {id,name,token} = draft;
  const {added,updated,skipped,rejected} = preview;
  const receipt = {id,name,leadIds,token,createdAt:ctx.now,status:'committed',added,updated,skipped,rejected,issues,
    undoUntil:new Date(Date.parse(ctx.now) + week).toISOString(),before,after,digest:draft.digest};
  org.leads = [...leads.values()];
  org.imports = [receipt, ...(org.imports || [])];
  delete org.importDraft;
  ctx.event('import.committed', name + ' · ' + added + ' added, ' + updated + ' updated, ' +
    skipped + ' skipped, ' + rejected + ' rejected.', id);
  return receipt;
}

function undo(org,data,ctx) {
  const receipt = org.imports?.find(i => i.id === data.id);
  if (!receipt) throw Error('This import is unavailable.');
  if (receipt.status === 'undone') return receipt;
  if (ctx.now >= receipt.undoUntil) throw Error('The seven-day undo period ended. Review the leads individually.');
  const live = new Map(org.leads.map(l => [l.id,l]));
  const linked = protectedIds(org);
  receipt.leadIds.forEach((id,index) => {
    if (!live.has(id) || linked.has(id) || digest(live.get(id)) !== receipt.after[index]) {
      throw Error('An imported lead changed or is linked to work. No leads were removed.');
    }
  });
  const before = new Map(receipt.before.map(l => [l.id,l]));
  for (const id of receipt.leadIds) {
    if (before.has(id)) live.set(id,{...before.get(id),version:live.get(id).version + 1,updatedAt:ctx.now});
    else live.delete(id);
  }
  org.leads = [...live.values()];
  receipt.status = 'undone';
  receipt.undoneAt = ctx.now;
  delete receipt.before;
  delete receipt.after;
  ctx.event('import.undone', receipt.name + ' · Previous leads restored.', receipt.id);
  return receipt;
}

export function importCommand(org, command, data, ctx) {
  if (!org || org.sample) throw Error('Create a live workspace to import your own leads.');
  for (const receipt of org.imports || []) {
    if (ctx.now >= receipt.undoUntil) { delete receipt.before; delete receipt.after; }
  }
  const draft = org.importDraft;
  if (command === 'import.stage') {
    const {text,name} = data;
    if (typeof name !== 'string' || !/^[^/\\\u0000-\u001f]{1,250}\.csv$/i.test(name)) {
      throw Error('Choose a .csv file.');
    }
    if (draft && draft.id !== data.replaceId) throw Error('Resume or discard the saved preview first.');
    const {headers,records} = readCSV(text);
    org.importDraft = {id:ctx.id(),digest:digest(text),text,name,headers,sample:records[0].fields,
      rowCount:records.length,mapping:match(headers),dateFormat:formats[0],createdAt:ctx.now};
    return org.importDraft;
  }
  if (command === 'import.undo') return undo(org,data,ctx);
  if (command === 'import.commit') {
    const receipt = org.imports?.find(i => i.id === data.id && i.token === data.token);
    if (receipt) return receipt;
  }
  if (!draft || !data.id || draft.id !== data.id) throw Error('Reopen Import to find the latest saved preview.');
  if (command === 'import.discard') {
    delete org.importDraft;
    return {discarded:true};
  }
  if (command === 'import.preview') {
    const config = settings(draft,data);
    if (draft.config && Object.keys(config.resolutions).length &&
        plan(org,draft,draft.config).token !== draft.token) {
      throw Error('The saved leads changed. Refresh the preview to compare current values.');
    }
    const preview = plan(org,draft,config);
    draft.config = config;
    draft.token = preview.token;
    return preview;
  }
  if (command === 'import.commit') return commit(org,draft,data,ctx);
  throw Error('Unknown import action.');
}
