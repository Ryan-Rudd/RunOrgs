import { directions, treatment, type Direction } from './direction'
import { createHash } from 'node:crypto'
import { design, type SiteSource } from './brief'

export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const hash = (s: string) => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'"
const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join('')
const arrow =
  '<svg viewBox="0 0 24 24" aria-hidden="true" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>'

function illustration(direction: Direction) {
  const origin =
    '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' +
    directions[direction].visual +
    '" viewBox="0 0 600 460" fill="none">'
  const registration =
    '<path d="M20 30h20M30 20v20M560 30h20m-10-10v20M20 430h20m-10-10v20M560 430h20m-10-10v20" stroke="currentColor" stroke-width="1.4"/>'
  if (direction === 'workshop')
    return (
      origin +
      '<rect width="600" height="460" fill="#282927"/><g transform="translate(300 230)">' +
      '<circle r="202" stroke="#cac9b8"/><circle r="177" stroke="#efede0" stroke-width="24"/>' +
      repeat(
        48,
        (i) =>
          '<path transform="rotate(' +
          i * 7.5 +
          ')" d="M0 -205v' +
          (i % 4 ? '9' : '24') +
          '" stroke="#929185" stroke-width="2"/>',
      ) +
      repeat(
        12,
        (i) =>
          '<g transform="rotate(' +
          i * 30 +
          ')"><circle cy="-135" r="28" fill="' +
          (i === 2 ? '#fe6d3e' : '#aaa99b') +
          '"/><path d="M-19 -136a19 19 0 0 1 29 -16" stroke="#fffdf1" stroke-width="3"/></g>',
      ) +
      '<circle r="87" stroke="#deddd0" stroke-width="27"/><circle r="62" stroke="#858276" stroke-dasharray="4 7"/><path d="M-240 0h480M0-215v430" stroke="#eeeada" opacity=".4" stroke-dasharray="6 6"/><path d="M183-106h69v39" stroke="#fe6d3e" stroke-width="3"/><rect x="245" y="-68" width="14" height="14" fill="#fe6d3e"/></g></svg>'
    )
  if (direction === 'advisory')
    return (
      origin +
      '<rect width="600" height="460" fill="#e9e4d7"/><path fill="#303e58" d="M-30 151 390 5 658 335 134 511Z"/>' +
      repeat(
        7,
        (i) =>
          '<path transform="translate(' +
          -i * 2 +
          ' ' +
          -i * 7 +
          ')" d="M94 210 410 89 561 307 239 421Z" fill="' +
          (i === 6 ? '#fffdf6' : '#ddd6c6') +
          '" stroke="#746655" stroke-width="1.5"/>',
      ) +
      '<path fill="#ad8956" d="M391 46 367 104 435 111Z"/>' +
      repeat(
        10,
        (i) =>
          '<path transform="translate(' +
          i * 9 +
          ' ' +
          i * 13 +
          ')" d="M165 190l205-77" stroke="#9097a1" stroke-width="1.4"/>',
      ) +
      repeat(4, (i) => '<circle cx="' + (118 + 31 * i) + '" cy="' + (179 + 45 * i) + '" r="7" fill="#977442"/>') +
      '</svg>'
    )
  if (direction === 'studio')
    return (
      origin +
      '<rect width="600" height="460" fill="#f4d2c2"/>' +
      repeat(
        4,
        (i) =>
          '<path transform="translate(0 ' +
          i * 85 +
          ')" d="M-40 114Q124 -10 222 120T428 83T673 104" stroke="' +
          (i % 2 ? '#a12e45' : '#392435') +
          '" stroke-width="54"/>',
      ) +
      '<circle cx="466" cy="340" r="67" fill="#ffbb5a"/></svg>'
    )
  if (direction === 'editorial')
    return (
      origin +
      '<rect width="600" height="460" fill="#eae2ca"/><circle cx="378" cy="174" r="122" fill="#d35d32"/>' +
      repeat(
        9,
        (i) =>
          '<g transform="translate(263 470) rotate(' +
          (i * 17 - 64) +
          ') scale(' +
          (i % 2 ? 0.65 : 0.85) +
          ')"><path fill="' +
          (i % 2 ? '#83996a' : '#194f42') +
          '" d="M0 0Q-89-232 8-469Q91-339 0 0"/><path stroke="#eae2ca" stroke-width="1.5" d="M0 0Q16-310 8-439"/>' +
          repeat(16, (j) => '<path d="M8 ' + (-100 - j * 18) + 'l-26 -46" stroke="#eae2ca" stroke-width="1.6"/>') +
          '</g>',
      ) +
      '</svg>'
    )
  if (direction === 'technical')
    return (
      origin +
      '<rect width="600" height="460" fill="#e1e9f1"/><g stroke="#174994">' +
      repeat(12, (i) => '<path d="M76 ' + (366 - i * 17) + 'l224-98 224 98" opacity=".14"/>') +
      repeat(
        4,
        (i) =>
          '<g transform="translate(0 ' +
          -i * 66 +
          ')"><path d="M76 335l224-98 224 98v12l-224 98-224-98Z" fill="#15345d"/><path d="M76 335l224-98 224 98-224 98Z" fill="' +
          (i === 3 ? '#2158d7' : '#f8fbff') +
          '"/>' +
          repeat(
            10,
            (j) =>
              '<path d="M' +
              (122 + j * 19) +
              ' ' +
              (332 - j * 8.3) +
              'l168 74" stroke="' +
              (i === 3 ? '#bcdcfa' : '#2158d7') +
              '"/>',
          ) +
          '</g>',
      ) +
      '</g><path d="M76 120v225m224-316v400m224-307v224" stroke="#15345d" stroke-dasharray="4 4"/><circle cx="505" cy="75" r="25" fill="#ec572e"/>' +
      registration +
      '</svg>'
    )
  return (
    origin +
    '<rect width="600" height="460" fill="#e4e8e4"/>' +
    '<g stroke="#607678" stroke-width=".6" opacity=".55">' +
    repeat(11, (i) => '<path d="M0 ' + (96 + i * 29) + 'H600 M' + (82 + i * 44) + ' 0V460"/>') +
    '</g>' +
    '<circle cx="419" cy="138" r="95" fill="#d86036"/>' +
    '<path d="M-20 309L260 161 620 310V490H-20Z" fill="#c7d4d0"/>' +
    '<path d="M-25 337L180 138 450 275 275 489H-25Z" fill="#2e535a"/>' +
    repeat(
      37,
      (i) =>
        '<path d="M' +
        (180 + i * 7.5) +
        ' ' +
        (138 + i * 3.8) +
        'l-208 202" stroke="#9dbab9" stroke-width="1.25"/>',
    ) +
    '<path d="M180 138L225 80 548 240 512 324Z" fill="#f2efe3"/>' +
    '<path d="M225 80L545 237 640 378 310 224Z" fill="#486f71"/>' +
    repeat(
      33,
      (i) =>
        '<path d="M' + (225 + i * 10) + ' ' + (80 + i * 4.90625) + 'l96 144" stroke="#bfcdca" stroke-width="2"/>',
    ) +
    '<path d="M-20 332L180 138 443 268 260 491H-20Z" fill="#203e46"/>' +
    repeat(
      25,
      (i) =>
        '<path d="M' +
        (180 + i * 10.96) +
        ' ' +
        (138 + i * 5.415) +
        'l-218 211" stroke="#99abaa" stroke-width="1.4"/>',
    ) +
    '<path d="M180 138L443 268 627 480H592L399 296Z" fill="#d7e3df"/>' +
    '<path d="M443 268L643 359V488H622Z" fill="#89a5a4"/>' +
    '<path d="M108 460L350 259 612 390V471Z" fill="#122f37"/>' +
    repeat(
      25,
      (i) =>
        '<path d="M' + (350 + i * 11) + ' ' + (259 + i * 5.5) + 'l-268 223" stroke="#54747b" stroke-width="1.8"/>',
    ) +
    '<path d="M0 310L180 138 443 268M225 80L545 237 600 320M108 460L350 259 600 384" stroke="#f7f3df" stroke-width="4"/>' +
    '<g color="#53696c">' +
    registration +
    '</g></svg>'
  )
}

// Fixed, audited behavior. No network, storage, HTML insertion or model-supplied code.
const behavior = `'use strict';
const get = id => document.getElementById(id);
const menu = get('menu'), nav = get('nav'), form = get('request');
const service = get('service'), notes = get('notes'), output = get('summary');
const toggle = on => {
  menu.setAttribute('aria-expanded',String(on));
  nav.classList.toggle('shown',on);
};
menu.addEventListener('click',()=>toggle(menu.getAttribute('aria-expanded')!=='true'));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('shown')){toggle(false);menu.focus()}});
nav.addEventListener('click',()=>toggle(false));
let url='';
function clear(){
 output.hidden=true;
 if(url)URL.revokeObjectURL(url);
 url='';
 get('download').removeAttribute('href');
 get('draft').textContent='';
}
form.addEventListener('input',clear);
notes.addEventListener('input',()=>notes.setCustomValidity(notes.value.trim().length<4?'Add a little more detail.':''));
document.querySelectorAll('[data-choice]').forEach(link=>link.addEventListener('click',()=>{
 service.selectedIndex=Number(link.dataset.choice);
 clear();
}));
form.addEventListener('submit',e=>{
 e.preventDefault();
 const draft=[get('name').textContent,service.value,notes.value.trim()].join('\\n\\n');
 clear();
 get('draft').textContent=draft;
 url=URL.createObjectURL(new Blob([draft],{type:'text/plain;charset=utf-8'}));
 get('download').href=url;
 output.hidden=false;
 output.focus();
});`

const styles = `
:root{--ink:#163639;--soft:#485c5c;--paper:#faf9f3;--tint:#ebefe8;--line:#b4c2ba;--accent:#9a3e1d;--action:#173c3e;--invert:#fff;--title:Arial,Helvetica,sans-serif;--radius:3px;--gap:clamp(26px,5.4vw,90px);font:16px/1.55 system-ui,sans-serif;color:var(--ink);background:var(--paper)}
:root.editorial{--ink:#18362c;--action:#184438;--paper:#fffaf0;--tint:#f2eddc;--title:Georgia,'Times New Roman',serif;--radius:25px}
:root.technical{--ink:#152843;--soft:#364963;--line:#a8bace;--action:#1c43ab;--tint:#eaf0f7;--paper:#fbfdff;--accent:#144ab8;--radius:0}
:root.workshop{--ink:#262724;--paper:#f8f6ef;--soft:#4b4c42;--accent:#a53013;--action:#a53013;--tint:#eeede4;--line:#b0b1a4;--radius:0}
:root.advisory{--ink:#202e4a;--paper:#fcfbf5;--soft:#4c5160;--accent:#795326;--action:#202e4a;--tint:#f4f0e8;--line:#acb0ba;--title:Georgia,'Times New Roman',serif;--radius:0}
:root.studio{--ink:#392435;--paper:#fff6ee;--soft:#624351;--accent:#a12e45;--action:#a12e45;--tint:#f9e8dc;--line:#bba6a0;--radius:30px}
:root[data-palette="navy"]{--ink:#162c50;--action:#17447b;--paper:#f8fbff;--tint:#e9eff5;--soft:#3e536e;--accent:#17447b}
:root[data-palette="forest"]{--ink:#163f32;--action:#163f32;--paper:#fbfaf0;--tint:#e6eee6;--soft:#395344;--accent:#1b5b3f}
:root[data-palette="mono"]{--ink:#202020;--action:#202020;--paper:#fafafa;--tint:#ededed;--soft:#4b4b4b;--line:#bcbcbc;--accent:#444}
:root[data-palette="mono"] body{filter:grayscale(1)}
:root[data-type="serif"]{--title:Georgia,'Times New Roman',serif}
:root[data-type="sans"]{--title:Arial,Helvetica,sans-serif}
@media(prefers-color-scheme:dark){:root[class]{--ink:#f4f5ec;--paper:#132629;--soft:#c1ccc7;--tint:#1a3436;--line:#546d71;--action:#c6e4d6;--invert:#112f31;--accent:#ffb593}:root.technical{--paper:#0f1c32;--tint:#1a2b43;--action:#bdd8ff;--invert:#101d31;--accent:#b4ceff}}
*{box-sizing:border-box}body,p,h1,h2,figure{margin:0}a{color:inherit;text-decoration:none}button,select,textarea{font:inherit;color:inherit}button,a,select{cursor:pointer}button{border:none}h1,h2{font-family:var(--title);font-weight:600;line-height:1.05;letter-spacing:-.036em;text-wrap:balance}
body{overflow-wrap:anywhere}button,a,input,select,textarea{touch-action:manipulation}a,button{transition:color .16s,background-color .16s}a:hover{color:var(--accent)}:focus-visible{outline:3px solid var(--accent);outline-offset:5px}
.skip{position:absolute;z-index:3;top:-150px;left:12px;background:var(--paper);padding:12px}.skip:focus{top:12px}
.wrap{width:min(1280px,88%);margin-inline:auto}.bar,nav,.brand,.cta,.link,.service,footer{display:flex;align-items:center;gap:14px}
.bar,footer,.service{justify-content:space-between}.bar{min-height:86px;padding-block:14px;border-bottom:1px solid var(--line);position:relative}
.brand{font:700 1.34rem/1.15 var(--title);letter-spacing:-.02em;min-width:0}.brand svg{flex:none;color:var(--accent)}nav{gap:32px;flex:none}nav a,.link,#menu{display:flex;align-items:center;gap:8px;min-height:44px;font-weight:600}#menu{display:none;background:var(--tint);padding:0 16px}
.hero{display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:var(--gap);padding-block:var(--gap)}.hero>*{min-width:0}figure{color:#23455e}figure svg{display:block;width:100%;height:auto}
.kicker{font:600 .78rem/1.4 ui-monospace,monospace;color:var(--accent);text-transform:uppercase;letter-spacing:.11em;margin-bottom:18px}
h1{font-size:clamp(2.55rem,5.4vw,5.15rem)}h2{font-size:clamp(2rem,3.6vw,3.8rem)}.intro{font-size:clamp(1.02rem,1.3vw,1.2rem);max-width:50ch;color:var(--soft);margin:22px 0 28px}
.cta{display:inline-flex;justify-content:center;gap:20px;min-height:50px;max-width:100%;border-radius:var(--radius);padding:13px 22px;font-weight:650;line-height:1.35;background:var(--action);color:var(--invert)}.cta:hover{background:var(--accent);color:var(--invert)}
.cta svg,.service svg{flex:none}.service:hover svg,.cta:hover svg{transform:translateX(3px)}
.band{background:var(--tint)}.columns{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:var(--gap);padding-block:var(--gap)}
.service{min-height:70px;border-top:1px solid var(--line);padding-block:14px;font-size:clamp(1.1rem,1.6vw,1.55rem);font-weight:550;line-height:1.25;letter-spacing:-.02em}.service:last-child{border-bottom:1px solid var(--line)}
.service span{flex:1;min-width:0}.service small{font:500 .8rem ui-monospace,monospace;color:var(--soft);padding-right:8px}
form{display:grid;gap:19px;align-self:start;font-weight:600;min-width:0}select,textarea{display:block;width:100%;border:1px solid var(--soft);color:var(--ink);background:var(--paper);border-radius:4px;padding:14px;margin-top:8px;font-size:1rem;font-weight:400}textarea{resize:vertical;min-height:110px}
.steps{display:grid;gap:13px;margin:0;padding:0;list-style:none}.steps li{display:flex;align-items:baseline;gap:20px;font-size:clamp(1rem,1.4vw,1.27rem);margin:0}.steps b{font:600 .85rem ui-monospace,monospace;color:var(--accent)}.subject{padding-bottom:13px;border-bottom:1px solid var(--line)}.subject output{display:block;font-size:1.3rem;color:var(--ink)}
form p,.muted,footer{font-weight:400;color:var(--soft)}form .cta{justify-self:start}ul{padding-left:1.25em;margin-block:22px}li{margin-block:9px}li::marker{color:var(--accent)}address{font-style:normal;font-weight:600}#summary{background:var(--tint);padding:22px}#summary p{margin-block:12px;white-space:pre-wrap}.link{text-decoration:underline;text-underline-offset:4px}
footer{border-top:1px solid var(--line);padding-block:23px;flex-wrap:wrap}footer a{font-weight:600}
.editorial h1,.editorial h2{font-weight:400;letter-spacing:-.045em}.editorial .hero{grid-template-columns:4fr 5fr}.editorial figure{grid-row:1;grid-column:1}.editorial .copy{grid-column:2}.editorial .service{font-family:var(--title);font-weight:400;font-size:1.6rem}
.technical .hero{grid-template-columns:6fr 4fr}.technical .bar{border-bottom:2px solid var(--ink)}.technical h1{letter-spacing:-.045em}.technical .kicker{letter-spacing:.05em}
.flat figure{border-block:1px solid var(--line)}.flat .cta{border-radius:0}.flat .service small{display:none}.flat .band{background:var(--paper);border-block:1px solid var(--line)}
.compact{--gap:clamp(22px,3vw,48px)}.compact .hero{grid-template-columns:3fr 2fr}.compact.editorial .hero{grid-template-columns:2fr 3fr}.compact .bar{min-height:68px}.compact .intro{margin-block:14px 20px}.compact .service{min-height:55px}.compact figure{width:min(100%,378px);justify-self:center}

.compact h1{font-size:clamp(2rem,3.2vw,2.875rem)}.compact h2{font-size:clamp(1.625rem,2.5vw,2.1875rem)}
.brand{min-height:44px}
.workshop .bar{border-bottom:4px solid var(--ink)}.workshop .brand,.workshop h1{font-weight:800}.workshop .brand{text-transform:uppercase;letter-spacing:.025em}.workshop .service{font-weight:650}.workshop .kicker{letter-spacing:.15em}
.studio .brand{font-weight:800}.studio h1{font-weight:800;letter-spacing:-.055em}.studio .service{border-inline:none}.studio .hero figure{clip-path:inset(0 round 50% 50% 0 0)}
.advisory .bar{border-bottom:3px double var(--line)}.advisory .brand{letter-spacing:-.025em}.advisory h1,.advisory h2{font-weight:400;letter-spacing:-.025em}.advisory .kicker,.editorial .kicker{font:600 .78rem system-ui,sans-serif}.advisory .steps b{font:italic 1.25rem var(--title)}.advisory .hero figure{width:min(100%,400px);justify-self:center}
.advisory .service,.editorial .service{font-family:var(--title);font-weight:400}
.technical .service small,.technical .kicker{font-family:ui-monospace,monospace}.technical #services .columns{gap:24px}
[data-still] *{transition:none!important;animation:none!important;transform:none!important}
@media(min-width:921px){
 .technical main,.workshop main{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:0 var(--gap);width:min(1280px,88%);margin-inline:auto}
 .technical main .wrap,.workshop main .wrap{width:100%}
 .technical .hero{grid-column:1/-1}
 .technical #services,.workshop #services{background:var(--paper)}
 .technical #services,.technical #inquiry,.workshop #inquiry{border-top:2px solid var(--ink)}
 .technical #inquiry,.technical #services .columns,.workshop #services .columns,.workshop .hero{grid-template-columns:minmax(0,1fr);align-content:start;gap:24px}
 .technical #inquiry,.technical #services .columns{padding-block:clamp(32px,4vw,60px)}
 .technical #inquiry ul{margin-bottom:0}
 .technical .hero figure{width:min(100%,385px);justify-self:end}
 .technical .service{min-height:60px}
 .workshop main{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}
 .workshop .hero{display:contents}
 .workshop .copy{grid-column:1;grid-row:1;padding-block:var(--gap)}
 .workshop #services{grid-column:2;grid-row:1}
 .workshop .hero figure{grid-column:1;grid-row:2;width:100%;align-self:start;margin-block:24px var(--gap)}
 .workshop #inquiry{grid-column:2;grid-row:2;grid-template-columns:minmax(0,1fr);align-content:start;gap:20px;padding-top:24px}
 .workshop #inquiry ul{margin-bottom:0}
 .workshop:not(.compact) h1{font-size:clamp(3rem,4.7vw,4.75rem)}
 .editorial #services .columns{display:block;text-align:center;max-width:900px}
 .editorial #services .columns>div:first-child{margin-bottom:30px}
 .editorial #services .steps{max-width:500px;margin:auto;text-align:left}
 .editorial .service{font-size:1.8rem;min-height:62px}
 .editorial .service span{text-align:left}
 .advisory .hero{grid-template-columns:minmax(0,5fr) minmax(0,3fr)}
 .advisory:not(.compact) h1{font-size:clamp(3rem,4.6vw,4.3rem)}
 .advisory .band{border-block:1px solid var(--line)}
 .advisory .service{font-size:1.4rem}
 .studio .hero{grid-template-columns:1fr 1.15fr}
 .studio #services .columns{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
 .studio .service{font-size:1.5rem}
}
@media(max-width:920px){.wrap{width:90%}nav{gap:16px}.bar{min-height:70px}h1{font-size:clamp(2rem,5vw,3rem)}.columns{grid-template-columns:minmax(0,4fr) minmax(0,5fr)}}
@media(max-width:740px){
 .bar{min-height:64px}.brand{font-size:1.1rem;gap:9px}#menu{display:flex;flex:none}nav{display:none}nav.shown{display:flex;position:absolute;inset:100% 0 auto;z-index:1;flex-direction:column;align-items:stretch;gap:0;padding:8px 20px;border:1px solid var(--line);background:var(--paper)}
 .hero,.editorial .hero,.technical .hero,.compact .hero,.compact.editorial .hero,.columns{grid-template-columns:minmax(0,1fr)}.editorial .copy,.editorial figure{grid-column:auto;grid-row:auto}
 h1{font-size:clamp(2.25rem,9vw,3.65rem)}.kicker{margin-bottom:12px}.intro{margin-block:14px 22px}.hero figure{max-width:520px;justify-self:center;width:100%}.compact figure{max-width:235px}.service{min-height:58px}
 .columns{padding-block:34px;gap:24px}footer{font-size:.92rem}
}
@media(prefers-reduced-motion:reduce){*{transition:none!important;transform:none!important}}
`

export function renderSite({ brief: b, copy, compact }: SiteSource) {
  const { direction, flat } = design(b)
  const { palette, font, staticPage } = treatment(b)
  const quote = /\b(?:estimates?|quotes?|quotations?)\b/i.test(b.objective ?? '')
  const vocabulary = {
    technical: ['Outline a project', 'Project scope', 'What should change?', 'Project details'],
    workshop: ['Start a work order', 'Job details', 'Describe the work', 'Work requested'],
    architectural: ['Prepare a request', 'Your request', 'A few details first', 'Project details'],
    editorial: ['Plan an inquiry', 'Your inquiry', 'Tell us your plans', 'Your plans'],
    advisory: ['Prepare a consultation note', 'Your note', 'What would you like to discuss?', 'Topics to discuss'],
    studio: ['Start a brief', 'Creative brief', 'What are you imagining?', 'Project brief'],
  }[direction]
  const nav = quote ? 'Prepare a quote request' : vocabulary[0]
  const label = b.button || 'Submit'
  const single = b.services.length === 1
  const serviceKicker =
    direction === 'workshop'
      ? 'Work order'
      : direction === 'technical'
        ? 'Services'
        : direction === 'advisory'
          ? 'Consultation'
          : direction === 'studio'
            ? 'Project brief'
            : direction === 'editorial'
              ? 'Inquiry'
              : 'Services'
  const mark = {
    studio: 'M2 9Q11 -3 20 10T35 8v7Q26 28 17 15T2 17Zm0 13Q11 10 20 23T35 21v7Q26 41 17 28T2 30Z',
    advisory: 'M2 6 23 1 34 23 13 29ZM13 31 34 25 35 28 14 34Z',
    workshop: 'M18 1A17 17 0 1 0 35 18H25A7 7 0 1 1 18 11ZM22 1v10l4 4h10A17 17 0 0 0 22 1',
    architectural: 'M0 31 14 4h7L7 31zm11 0L25 4h7L18 31zm11 0 7-14 8 14z',
    editorial: 'M17 32Q0 28 1 10Q19 11 17 32M20 32Q37 28 36 10Q18 11 20 32M18 17Q10 9 18 1Q26 9 18 17',
    technical: 'M1 10 18 2 35 10 18 18ZM1 18 6 16 18 22 30 16 35 18 18 26ZM1 26 6 24 18 30 30 24 35 26 18 34Z',
  }[direction]
  const services = b.services
    .map(
      (s, i) =>
        '<a class="service" href="#inquiry" data-choice="' +
        i +
        '"><small aria-hidden="true">' +
        String(i + 1).padStart(2, '0') +
        '</small><span>' +
        escape(s) +
        '</span>' +
        arrow +
        '</a>',
    )
    .join('\n')
  const options = b.services.map((s) => '<option>' + escape(s) + '</option>').join('')
  const section = single
    ? '<div><p class="kicker">Getting started</p><h2 id="services-title">How it works</h2></div><ol class="steps">' +
      [
        'Describe your project and any concerns.',
        'Review your request and save a text file.',
        'Share the file yourself when you’re ready.',
      ]
        .map((line, i) => '<li><b aria-hidden="true">0' + (i + 1) + '</b>' + line + '</li>')
        .join('') +
      '</ol>'
    : '<div><p class="kicker">' +
      serviceKicker +
      '</p><h2 id="services-title">' +
      (direction === 'editorial'
        ? 'Explore the collection'
        : direction === 'studio'
          ? 'What can we make?'
          : direction === 'technical'
            ? 'Select a project'
            : direction === 'advisory'
              ? 'Choose a topic'
              : 'Choose a service') +
      '</h2></div><div>' +
      services +
      '</div>'
  const field = single
    ? '<label class="subject" for="service">Service<output id="service">' +
      escape(b.services[0]) +
      '</output></label>'
    : '<label for="service">Service<select id="service">' + options + '</select></label>'
  const location = b.market || b.services[0]
  const address = [b.email, b.phone]
    .filter((x): x is string => !!x)
    .map(escape)
    .join('<br>')
  const contact = address ? '<address>' + address + '</address>' : ''
  const csp =
    "default-src 'none';base-uri 'none';form-action 'none';style-src " +
    hash(styles) +
    ';script-src ' +
    hash(behavior)
  return `<!doctype html>
<html lang="en" class="${direction}${compact ? ' compact' : ''}${flat ? ' flat' : ''}" data-palette="${palette}" data-type="${font}"${staticPage ? ' data-still' : ''}>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${escape(copy.introduction)}">
<title>${escape(b.name)} · ${escape(location)}</title>
<style>${styles}</style>
</head>
<body id="top">
<a class="skip" href="#main">Skip to content</a>
<header class="wrap bar">
<a class="brand" href="#top"><svg width="37" height="36" aria-hidden="true" viewBox="0 0 37 36" fill="currentColor"><path d="${mark}"/></svg><span id="name">${escape(b.name)}</span></a>
<button id="menu" aria-controls="nav" aria-expanded="false">Menu</button>
<nav id="nav" aria-label="Main"><a href="#services">${single ? 'How it works' : 'Services'}</a><a href="#inquiry">${nav} ${arrow}</a></nav>
</header>
<main id="main">
<section class="wrap hero" aria-labelledby="headline">
<div class="copy">${copy.headline.toLowerCase() === location.toLowerCase() ? '' : '<p class="kicker">' + escape(location) + '</p>'}
<h1 id="headline">${escape(copy.headline)}</h1>
<p class="intro">${escape(copy.introduction)}</p>
<a id="primary" class="cta" href="#inquiry">${nav}${arrow}</a>
</div><figure>${illustration(direction)}</figure>
</section>
<section id="services" class="band" aria-labelledby="services-title"><div class="wrap columns">
${section}
</div></section>
<section id="inquiry" class="wrap columns" aria-labelledby="request-title">
<div><p class="kicker">${quote ? 'Your quote request' : vocabulary[1]}</p><h2 id="request-title">${vocabulary[2]}</h2>
<ul>${copy.questions.map((q) => '<li>' + escape(q) + '</li>').join('')}</ul>${contact}</div>
<form id="request" autocomplete="off">
${field}
<label for="notes">${vocabulary[3]}<textarea id="notes" rows="4" required minlength="4" maxlength="2500" aria-describedby="privacy"></textarea></label>
<p id="privacy">Prepare a request to save on this device. Nothing is sent.</p>
<button type="submit" id="action" class="cta"><span>${escape(label)}</span>${arrow}</button>
<div id="summary" role="status" hidden tabindex="-1"><strong>Ready to share</strong><p id="draft"></p>
<a class="link" download="request.txt" id="download">Save request as text <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v13m-6-6 6 6 6-6M4 16v5h16v-5"/></svg></a></div>
</form>
</section>
</main>
<footer class="wrap"><span>${escape(b.name)}</span><a class="link" href="#top">Back to top</a></footer>
<script>${behavior}</script>
</body>
</html>`
}
