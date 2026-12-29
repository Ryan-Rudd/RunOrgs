def luminance(c):
 x=[int(c[i:i+2],16)/255 for i in (1,3,5)]
 return sum(w*(v/12.92 if v<=0.04045 else ((v+0.055)/1.055)**2.4) for v,w in zip(x,[.2126,.7152,.0722]))
def contrast(a,b):
 x,y=sorted([luminance(a),luminance(b)])
 return f'{(y+.05)/(x+.05):.2f}∶1'
palette=[('Canvas','#F7F7F4','#191A18'),('Surface','#FFFFFF','#222420'),('Text','#191A18','#F7F7F4'),('Supporting','#565952','#C1C4BC'),('Action / focus','#A6380D','#FFAF87'),('Edge / control','#73766F','#92968C'),('Destructive','#972D26','#FFADA7')]
def mock(title,deck,values,label,refid,dark=False):
 return f'<div class="tile {"dark" if dark else ""}"><div class="sub">{title}</div><h3>{deck}</h3>'+''.join(f'<div class="pair"><span>{e(k)}</span><b>{e(v)}</b></div>' for k,v in values)+a(refid,label,'primary')+'</div>'
def compare(h,items):return f'<div class="{h}">'+''.join(items)+'</div>'
page('HOME','Three ways Home should feel','The same field accepts an instruction in every state. Preserve a draft when capacity disappears. Offer a read or edit before asking for setup.',
compare('trio',[
mock('New company','Start with one task',[('Setup','Worker needed'),('Example','Sample quote'),('Delivery','Disabled')],'Connect my business','SCR-022'),
mock('Returning owner','One price needs you',[('Mia','5 drafts'),('Q-104','20% margin'),('Delivery','Nothing sent')],'Review 1 pricing issue','CTL-001-01'),
mock('Caught up','No decisions waiting',[('Last checked','4:30 PM ET'),('Approved','5 drafts'),('Delivery','0 attempts')],'Give an instruction','CTL-001-02')])+
paras([('Offline takes precedence','“Worker offline since 9:06 AM. New assignments will wait. Saved drafts are available.” Replace the run action with Save for later and show Check connection. Do not label the last snapshot current. Reconnect checks policy and deadlines before a wake.'),
('What the count means','Count unique open decision IDs the actor can act on now. Group by irreversible or financial consequence, then earliest deadline, then blocked work, then oldest creation time and ID. Show snoozed and informational updates separately. A stale count carries its check time.')]))
page('QUOTE','One correction, three different states','Same decision D-18. Owner approval is specific to a draft version. The originating instruction still prohibits delivery.',
compare('trio',[
mock('01　Bloom Dental · v3','Price below minimum',[('Cost','$1,200.00'),('Price','$1,500.00'),('Margin','20.00%')],'See calculation','CTL-015-01'),
mock('02　Unsaved change','Minimum reached',[('Price','$2,000.00'),('Change','+$500.00'),('Margin','40.00%')],'Save revised draft','CTL-015-03'),
mock('03　Draft v4 saved','Nothing sent',[('Evidence','E-22 + E-23'),('Attempts','0'),('Authority','Draft only')],'Approve draft','CTL-015-04')])+
branch('approval','Open current v3','Compare cost and policy','Save v4 · invalidate v3','Compare with the newer draft')+
paras([('Keep the useful shortcut','On Projects, change the due date and choose Save milestone. A single field edit makes the new date easier to check. For five drafts, delegate once with a minimum margin and a no-send constraint. Both paths recheck the record version, access and policy. See FLOW-007 and FLOW-002.')]))
page('COLOUR','Contrast and type for a full workday','Final proposed sRGB tokens. Ratios below are calculated for solid colors on the corresponding surface and canvas, respectively. Recheck rendered focus, forced colors and text on each client.',
table(['Use','Light','Surface / canvas','Dark','Surface / canvas'],[22,14,25,14,25],[(name,l,contrast(l,'#FFFFFF')+'  /  '+contrast(l,'#F7F7F4') if i>1 else 'Background',d,contrast(d,'#222420')+'  /  '+contrast(d,'#191A18') if i>1 else 'Background') for i,(name,l,d) in enumerate(palette)])+
paras([('Type and density','Use the platform UI sans. Title 24/32 px, section 18/24, body 15/22, controls 14/20, metadata 13/18. Use tabular numerals and right-align like amounts. Use mono only for IDs. Row 44 px, comfortable 56 px. Minimum buttons 36 px, touch 44 px. Inputs grow for wrapped labels.'),
('Edges and motion','Grid 4 px. Gaps 8, 12, 16, 24 and 32 px. Corners 8 px. Separators #DFE1DB on light, #393C35 on dark. Elevate overlays only. Reserve #C34713 for nonessential marks. Focus uses 2 px action with 2 px clear space. State 120 ms, panel 200 ms. Reduced motion switches immediately.')])+
refs([('WCAG 2.2 · contrast','https://www.w3.org/TR/WCAG22/#contrast-minimum')]))
def stateboard(dark):
 return '<div class="tile states '+('dark' if dark else '')+'"><div class="sub">'+('Dark' if dark else 'Light')+'　/　Quote review</div><h3>Bloom Dental · Q-104</h3><div class="selected">Selected　 ·　 Draft v3</div><div class="hover">Hover　 ·　 <u>See calculation</u></div><div class="statebtn"><b class="ring">Focus</b><b class="pressed">Pressed</b><b aria-disabled="true">Disabled</b><b>Saving…</b></div><p>Read only　 ·　 Prior revision</p><div class="error">Invalid　 ·　 Enter a positive price.</div><div class="check"><b>✓</b> All drafts　　 <b>−</b> Some drafts</div><span class="remove">Discard local edits</span></div>'
page('STATES','Consequences stay legible in both themes','These are independent component samples. Do not display mutually exclusive states together in a real form.',
compare('twocol',[stateboard(False),stateboard(True)])+note('A disabled action has a visible reason. “Approval unavailable. Save the new price first.” A destructive action names its scope and offers Cancel. Text and a check or dash accompany selection. Focus survives pending state. A read-only field still supports selection and copying when authorized.'))
def frame(w,h,nav,ins):
 k=402/w
 return '<div class="frame">'+f'<div style="height:{h*k}px"><span style="width:{nav*k}px">{"Home" if nav>=200 else ""}</span><div><b>{w} × {h}</b><p>Q-104 · Draft</p><b>$2,000.00</b><p>Nothing sent</p></div>'+('<aside>Review</aside>' if ins else '')+'</div></div>'
page('REFLOW','Keep the record when the window narrows','Measure the effective width after OS scaling and zoom. The drawings show allocation. At 200% reflow to the corresponding smaller layout. At 400% retain one vertical reading path.',
compare('trio',[frame(1440,900,224,1),frame(1280,800,224,1),frame(1024,768,64,0)])+
table(['Viewport','Sidebar and toolbar','Detail and inspector','Primary action and return'],[16,24,32,28],[
('1440 × 900','224 px sidebar, 52 px toolbar.','1,216 px main or 816 px plus 400 px inspector. Use 32 px body insets.','Keep Review in its row. Esc closes the inspector and restores its opener.'),
('1280 × 800','At 1,280 and wider keep labels.','1,056 px main or 656 px plus 400 px. Below 1,280 use an overlay.','Keep Save in the inspector footer. Never cover the last field.'),
('1024 × 768','960–1,279 uses 64 px rail with named icons and navigation drawer.','960 px main at 1,024. A 400 px modal side sheet traps focus until closed.','Keep the review action visible. Close restores the same table cell.'),
('768 wide','640–959 uses Menu in a 52 px toolbar.','Full-width list, then detail. Inspector becomes a separate route.','Keep Apply below the summary. Back pops one level.'),
('390 wide','Below 640 stack labels. Allow toolbar to wrap.','One column with 16 px insets. Transaction tables retain header and key column in a labeled scroll region.','Keep consequence and action together. Return via Back to the same decision.')]))
page('COMPACT','Review the same decision at 390 px','A compact desktop window or review pane uses the same permission checks, receipt and keyboard order. No separate mobile client is assumed.',
'<div class="twocol narrow"><div class="phone"><div class="sub">‹ Inbox　　　　Forma Studio</div><h3>Bloom Dental</h3><p>Q-104　 ·　 Draft v3</p><b>Nothing sent</b><hr><div class="pair">Price<b>$1,500.00</b></div><div class="pair">Cost<b>$1,200.00</b></div><div class="pair">Margin<b>20.00%</b></div><p>Below your 40% minimum.</p>'+a('CTL-015-01','See calculation')+'<p>Minimum price　$2,000.00</p>'+a('CTL-015-02','Use $2,000','primary')+'</div>'+
paras([('Order','Back, company, customer, version, outcome, price, evidence and the next safe action. When price changes, read both values before Save revised draft. Preserve the row behind the panel.'),
('Keep the risk visible','For a later send, show full recipient, sender, content, attachments, due time, amount and version above Send 1 email. Wrap long addresses. Never use a tooltip to disclose the domain.'),
('Stress test','Double text size and expand labels by 50%. Require a visible focus ring, 44 px targets, no hidden last line and no horizontal page scroll at 320 CSS px. Offer each table row as a labeled vertical record. At high zoom allow the action footer to return to normal flow.')])+'</div>')
