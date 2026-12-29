def toc():
 cells=''
 for j,(pg,t,sub) in enumerate(chapters,1):
  cells+=f'<a href="#{book[pg-1]["key"]}"><em>{j:02}</em><div><b>{e(t)}</b><p>{e(sub)}</p></div><span>{pg:03}</span></a>'
 return '<div class="contents">'+cells+'</div>'+note('<b>Product</b>　'+a('HOME','Owner views')+' → '+a('UX-01','Studies')+' → '+a('INT-01','Controls')+'　　 <b>Engineering</b>　'+a('SEQUENCE','Request')+' → '+a('ENG-01','Authority')+' → '+a('RULES','Commit')+'<br><b>Operations</b>　'+a('SCR-111','Host')+' → '+a('SCR-112','Backups')+' → '+a('SCR-031','Restore')+'　　 <b>Testing</b>　'+a('RISK','Risks')+' → '+a('CHECK','Cases')+' → '+a('QA-01','Usability')+' → '+a('END','Decision'))
def produce(p):
 num=p['number']; ch=p['chapter']; title=chapters[ch-1][1]; key=p['key']
 aliases=''.join(f'<span id="{k}" class="anchor"></span>' for k in p['aliases'])
 starter=chapters[ch-1][0]==num
 t='h2'
 ht='h1' if starter else 'span'
 hd=f'<header><div><b>RunOrgs</b>　<span>/</span>　 <{ht} class="chapter">{ch:02}　{e(title)}</{ht}></div><div>{e(p["tag"])}　 ·　 <span class="mono">{key}</span></div></header>'
 ft=f'<footer><div>{a("CONTENTS","Contents")}　　 {a("MAP","Screen map")}　　 {a("CHECK","Acceptance")}</div><div>Product specification　 /　 1.0　　 29 Dec 2026　　 <b>{num:03}</b>　 /　 {len(book):03}</div></footer>'
 cap=f'<{t} class="title">{e(p["title"])}</{t}>' if num>1 else ''
 intro=f'<div class="intro">{linktext(p["intro"])}</div>' if p['intro'] else ''
 body=toc() if key=='CONTENTS' else p['body']
 return f'<article id="{key}" class="sheet {p["kind"]}">{aliases}{hd}<main><div class="content">{cap}{intro}{body}</div></main>{ft}</article>'
document='<!doctype html><html lang="en"><meta charset="UTF-8"><title>RunOrgs · Product specification</title><link rel="stylesheet" href="book.css"><body>'+''.join(produce(p) for p in book)+'<script src="fit.js"></script></body></html>'
# Skia drops destinations for zero-area anchors. Route aliases to their containing page.
document=re.sub(r'href="#([^"]+)"',lambda m:'href="#'+book[targets[m[1]]-1]['key']+'"' if m[1] in targets else m[0],document)
broken=set(re.findall(r'href="#([^"]+)"',document))-targets.keys()
assert not broken,broken
assert len(set(r['control_id'] for r in register))==len(register)
Path('manual.html').write_text(document)
with (out/'RunOrgs-Coverage.csv').open('w',encoding='utf-8-sig',newline='') as f:
 csvwriter=csv.DictWriter(f,list(register[0]))
 csvwriter.writeheader();csvwriter.writerows(register)
for n,x in enumerate(register):
 assert x['test_id'] in targets and x['event_id'] in targets
 assert x['page']==targets[x['control_id']]
 if x['high_risk']:assert x['source_or_proposal_id']=='RULE-004'
for f in flows:
 f['id']=fid(f['num']); f['page']=targets[f['id']]
 f['transitions']=[{'screen_id':sid(n),'control_id':cid(n,i),'actor':w,'action':S[n]['controls'][i-1][0],'visible':v,'change':ch,'next':sid(S[n]['controls'][i-1][5]),'recovery':z} for w,n,i,v,ch,z in f.pop('steps')]
for s in screens:
 s['id']=sid(s['num']);s['page']=targets[s['id']]
 s['controls']=[cid(s['num'],j) for j in range(1,len(s['controls'])+1)]
 s['fields']=[dict(zip(('label','type','initial','validation','error'),x)) for x in s['fields']]
data=dict(shared_surface={'id':'SCR-000','route':'/shared','controls':[i['control_id'] for i in register if i['screen_id']=='SCR-000']},version='1.0',date='2026-12-29',screens=screens,controls=register,flows=flows,contracts=engineering.operations,states=engineering.machines,authority=engineering.authority,figures=drawings,links=citations,pages=targets,chapters=chapters)
Path('register.json').write_text(json.dumps(data,ensure_ascii=False,indent=2))
print(len(book),'pages,',len(S),'screens,',len(flows),'workflows,',len(register),'control tests,',len(citations),'source links')
print([(i,k) for i,k,v in chapters])
