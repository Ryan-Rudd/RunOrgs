import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Readable, Writable } from 'node:stream'
import { findChrome } from '../../runtime/browserChrome'

export type Inspection = {
  checks: string[]
  failures: string[]
  screenshots: { name: string; content: string }[]
  compactSuggested?: boolean
  observations?: string[]
}

// Runs only against a document built by renderSite. Never interpolate site data
// into a script or expose the debugging pipe to a worker or renderer.
const measure = `(async()=>{
 await document.fonts.ready;
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 const get=id=>document.getElementById(id);
 const visible=el=>el.getBoundingClientRect().width>0;
 const rect=id=>get(id).getBoundingClientRect();
 const lum=rgb=>rgb.match(/\\d+/g).map(x=>+x/255).reduce((s,c,i)=>s+[.2126,.7152,.0722][i]*(c<.04045?c/12.92:((c+.055)/1.055)**2.4),0);
 const contrast=(el,bg)=>{
  const a=lum(getComputedStyle(el).color),b=lum(getComputedStyle(bg).backgroundColor);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
 };
 const root=document.documentElement, action=get('action');
 const ratio=Math.min(contrast(get('headline'),root),contrast(document.querySelector('.intro'),root),contrast(get('privacy'),root),contrast(action,action),contrast(document.querySelector('.service,.steps li'),get('services')));
 const art=document.querySelector('figure svg');
 const badge=document.querySelector('.brand svg');
 const all=[...document.querySelectorAll('main *:not(svg *)')];
 const lead=get('headline'), primary=rect('primary'), intro=document.querySelector('.intro');
 const heading=parseFloat(getComputedStyle(lead).fontSize);
 const subhead=parseFloat(getComputedStyle(get('request-title')).fontSize);
 const visual=art.getBoundingClientRect();
 const copy=document.querySelector('.copy').getBoundingClientRect();
 const stacked=visual.top>=copy.bottom||visual.bottom<=copy.top;
 const separation=stacked?Math.max(visual.top-copy.bottom,copy.top-visual.bottom):Math.max(copy.left-visual.right,visual.left-copy.right);
 const gradients=all.filter(el=>getComputedStyle(el).backgroundImage.includes('gradient(')).length;
 const cards=all.filter(el=>el.tagName==='DIV'&&parseFloat(getComputedStyle(el).borderRadius)>6&&el.clientWidth>60).length;
 const animations=all.filter(el=>getComputedStyle(el).animationName!=='none').length;
 const icons=[...document.querySelectorAll('svg')].filter(el=>!el.closest('button, a, figure')).length;
 const compact=root.classList.contains('compact'),flat=root.classList.contains('flat');
 const still=!root.hasAttribute('data-still')||getComputedStyle(get('primary')).transitionDuration==='0s';
 const links=[...document.links];
 return {
  heading,subhead,gradients,cards,animations,icons,still,flat,
  lineHeight:parseFloat(getComputedStyle(intro).lineHeight)/parseFloat(getComputedStyle(intro).fontSize),
  alignment:Math.abs(primary.left-intro.getBoundingClientRect().left)<2&&Math.abs(primary.left-rect('headline').left)<2,
  separation,artWidth:visual.width,artHeight:visual.height,
  ctaBottom:primary.bottom, opening:copy.height/innerHeight,
  oversized:compact&&(heading>46.1||subhead>35.1),
  touchControls:[...document.querySelectorAll('main a,main button,nav a,#menu')].every(el=>!visible(el)||el.getBoundingClientRect().height>=44),
  height:root.scrollHeight, overflow:root.scrollWidth>innerWidth+1,
  aboveFold:rect('primary').bottom<=innerHeight,
  ratio, art:visual.height>100&&art.getBBox().width>100&&!!art.getAttribute('aria-label')&&Math.abs(visual.width/visual.height-600/460)<.025&&badge.getBBox().width>20,
  label:action.querySelector('span').textContent,
  names:document.querySelectorAll('h1').length===1&&!!document.title&&get('service').labels.length>0&&get('notes').labels.length>0,
  action:rect('action').height>=44&&rect('action').right<=innerWidth+1&&rect('action').left>=0,
  links:links.every(a=>a.hash&&document.getElementById(a.hash.slice(1))),
  hierarchy:parseFloat(getComputedStyle(get('headline')).fontSize)>=32&&parseFloat(getComputedStyle(get('notes')).fontSize)>=16,
  menu:visible(get('menu')), nav:visible(get('nav'))
 };
})()`
const interact = `(()=>{
 const get=id=>document.getElementById(id);
 const menu=get('menu'),nav=get('nav');
 let opened=true,closed=true;
 if(menu.offsetWidth){
  menu.click();
  opened=menu.getAttribute('aria-expanded')==='true'&&nav.offsetWidth>0;
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
  closed=menu.getAttribute('aria-expanded')==='false'&&nav.offsetWidth===0&&document.activeElement===menu;
  menu.click();
 }
 nav.querySelector('a').click();
 const navigated=location.hash==='#services'&&menu.getAttribute('aria-expanded')==='false';
 get('primary').click();
 const primary=location.hash==='#inquiry';
 const service=get('service'),notes=get('notes'),form=get('request');
 const choices=[...document.querySelectorAll('[data-choice]')];
 const chosen=choices.length===0 ? service.tagName==='OUTPUT'&&!!service.value : choices.every((a,index)=>{
  a.click();
  return service.selectedIndex===index&&service.value===a.querySelector('span').textContent;
 });
 const input=value=>{notes.value=value;notes.dispatchEvent(new Event('input',{bubbles:true}))};
 const empty=!form.checkValidity();
 input('     ');
 const whitespace=!form.checkValidity();
 input('Yes');
 const short=!form.checkValidity();
 input('Local test <strong>request</strong>');
 const valid=form.checkValidity();
 get('action').click();
 const summary=get('summary'),download=get('download');
 const drafted=!summary.hidden&&document.activeElement===summary&&get('draft').textContent.includes(service.value)&&get('draft').textContent.includes(notes.value)&&!get('draft').children.length&&download.href.startsWith('blob:')&&download.download==='request.txt';
 input('A revised local request');
 const cleared=summary.hidden&&!download.hasAttribute('href')&&!get('draft').textContent;
 return {menu:opened&&closed,sections:navigated&&primary,chosen,validation:empty&&whitespace&&short&&valid,drafted,cleared};
})()`

type Metrics = {
  heading: number
  subhead: number
  gradients: number
  cards: number
  animations: number
  icons: number
  still: boolean
  flat: boolean
  lineHeight: number
  alignment: boolean
  separation: number
  artWidth: number
  artHeight: number
  ctaBottom: number
  opening: number
  oversized: boolean
  touchControls: boolean
  height: number
  overflow: boolean
  aboveFold: boolean
  ratio: number
  art: boolean
  label: string
  names: boolean
  action: boolean
  links: boolean
  hierarchy: boolean
  menu: boolean
  nav: boolean
}
type Results = {
  menu: boolean
  sections: boolean
  chosen: boolean
  validation: boolean
  drafted: boolean
  cleared: boolean
}
const sizes = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 820, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
]

function record(report: Inspection, width: number, metrics: Metrics, result: Results, label: string) {
  const collapsed = width <= 740
  const misses = [
    metrics.oversized && 'heading exceeds compact scale',
    !metrics.touchControls && 'visible control under 44 px',
    !metrics.alignment && 'opening text and action misaligned',
    metrics.separation < 12 && 'artwork crowds the lead',
    metrics.lineHeight < 1.4 && 'dense introduction line height',
    metrics.icons > 0 && 'unattached decorative icons',
    (metrics.animations > 0 || !metrics.still) && 'unexpected motion',
    metrics.opening > 1.1 && 'opening text exceeds the available viewport',
    (metrics.flat ? metrics.cards + metrics.gradients > 0 : metrics.gradients > 2 || metrics.cards > 4) &&
      'excessive decorative treatment for this direction',
    metrics.overflow && 'horizontal overflow',
    !metrics.aboveFold && 'primary link below the fold',
    !(metrics.ratio >= 4.5) && 'sampled text contrast below 4.5',
    !metrics.art && 'illustration or description missing',
    !metrics.names && 'heading, title or label missing',
    !metrics.action && 'form button out of bounds or too small',
    !metrics.links && 'invalid section link',
    !metrics.hierarchy && 'type size below minimum',
    metrics.label !== label && 'incorrect form button label',
    (metrics.menu !== collapsed || metrics.nav === collapsed || !result.menu) &&
      'menu visibility or keyboard dismissal',
    !result.sections && 'navigation',
    !result.chosen && 'service selection',
    !result.validation && 'input validation',
    !result.drafted && 'local draft or download link',
    !result.cleared && 'stale draft after editing',
  ].filter(Boolean)
  report.failures.push(...misses.map((reason) => width + ' px · ' + reason + '.'))
  report.compactSuggested ||=
    metrics.overflow || !metrics.aboveFold || metrics.separation < 12 || metrics.opening > 1.1
  report.observations ??= []
  report.observations.push(
    width +
      ' px · Heading ' +
      Math.round(metrics.heading) +
      ' px, section title ' +
      Math.round(metrics.subhead) +
      ' px. Primary action ends ' +
      Math.round(metrics.ctaBottom) +
      ' px from the top. Artwork ' +
      Math.round(metrics.artWidth) +
      ' × ' +
      Math.round(metrics.artHeight) +
      ' px, ' +
      Math.round(metrics.separation) +
      ' px from the copy.',
  )
  if (width === 1440)
    report.observations.push(
      'Desktop · ' +
        metrics.gradients +
        ' gradients, ' +
        metrics.cards +
        ' rounded panels and ' +
        metrics.animations +
        ' running animations detected in the main content.',
    )
  report.checks.push(
    width +
      ' px · Lowest sampled contrast ' +
      metrics.ratio.toFixed(2) +
      ' to 1. ' +
      (misses.length
        ? misses.length + ' findings need attention.'
        : 'Layout, type, labels, menu, navigation, service field, validation and local draft controls passed.'),
  )
}

async function audit(
  executable: string,
  profile: string,
  text: string,
  label: string,
  signal: AbortSignal,
  narrow: boolean,
) {
  const report: Inspection = { checks: [], failures: [], screenshots: [] }
  const env: NodeJS.ProcessEnv = {
    HOME: profile,
    TMPDIR: profile,
    TEMP: profile,
    TMP: profile,
    PATH: process.platform === 'win32' ? 'C:\\Windows\\System32' : '/usr/bin:/bin',
  }
  if (process.platform === 'win32')
    Object.assign(env, {
      SYSTEMROOT: process.env.SYSTEMROOT,
      WINDIR: process.env.WINDIR,
      USERPROFILE: profile,
      LOCALAPPDATA: profile,
      APPDATA: profile,
    })
  signal.throwIfAborted()
  const chrome = spawn(
    executable,
    [
      '--headless=new',
      '--remote-debugging-pipe',
      '--user-data-dir=' + profile,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-sync',
      '--disable-background-networking',
      '--disable-extensions',
      '--disable-component-update',
      '--disable-default-apps',
      '--disable-breakpad',
      '--disable-crash-reporter',
      '--host-resolver-rules=MAP * ~NOTFOUND',
      '--use-mock-keychain',
      '--password-store=basic',
      'about:blank',
    ],
    { cwd: profile, env, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
  )
  // 'close' also waits for inherited pipes. A paused CDP read can delay that
  // event indefinitely after the process has already exited.
  const exited = new Promise<void>((resolve) => {
    chrome.once('exit', () => resolve())
    chrome.once('error', () => resolve())
  })
  const stop = () => {
    if (chrome.exitCode === null && !chrome.killed) chrome.kill('SIGKILL')
  }
  chrome.on('error', stop)
  signal.addEventListener('abort', stop, { once: true })
  try {
    const input = chrome.stdio[3] as Writable
    const output = chrome.stdio[4] as Readable
    input.on('error', stop)
    output.on('error', stop)
    const chunks = output.setEncoding('utf8')[Symbol.asyncIterator]()
    let buffer = '',
      id = 0,
      sessionId: string | undefined,
      requests = 0,
      errors = 0
    // One outstanding command. DevTools pipe messages are NUL-delimited UTF-8.
    async function command<T = unknown>(method: string, params: object = {}): Promise<T> {
      signal.throwIfAborted()
      input.write(JSON.stringify({ id: ++id, method, params, sessionId }) + '\0')
      for (;;) {
        signal.throwIfAborted()
        const end = buffer.indexOf('\0')
        if (end < 0) {
          const chunk = await chunks.next()
          if (chunk.done || buffer.length > 8_000_000) throw Error('Inspection channel closed.')
          buffer += chunk.value
          continue
        }
        const message = JSON.parse(buffer.slice(0, end))
        buffer = buffer.slice(end + 1)
        if (message.id === id) {
          if (message.error) throw Error('Inspection failed at ' + method + '.')
          return message.result
        }
        if (
          message.method === 'Runtime.exceptionThrown' ||
          (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') ||
          (message.method === 'Log.entryAdded' && message.params.entry.level === 'error')
        )
          errors++
        if (
          message.method === 'Network.requestWillBeSent' &&
          /^(?:https?|wss?):/i.test(message.params.request.url)
        )
          requests++
      }
    }
    async function evaluate<T>(expression: string): Promise<T> {
      const outcome = await command<{ exceptionDetails?: unknown; result: { value: T } }>('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      })
      if (outcome.exceptionDetails || !outcome.result.value) throw Error('Browser inspection could not complete.')
      return outcome.result.value
    }
    for (const { width, height, name } of narrow ? [sizes[0], sizes[2]] : sizes) {
      const { targetId } = await command<{ targetId: string }>('Target.createTarget', { url: 'about:blank' })
      sessionId = (await command<{ sessionId: string }>('Target.attachToTarget', { targetId, flatten: true }))
        .sessionId
      await command('Page.enable')
      await command('Runtime.enable')
      await command('Log.enable')
      await command('Network.enable')
      await command('Network.emulateNetworkConditions', {
        offline: true,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
      })
      await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
      await command('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-color-scheme', value: 'light' }],
      })
      const { frameTree } = await command<{ frameTree: { frame: { id: string } } }>('Page.getFrameTree')
      await command('Page.setDocumentContent', { frameId: frameTree.frame.id, html: text })
      const metrics = await evaluate<Metrics>(measure)
      const clip = { x: 0, y: 0, width, height: Math.min(4200, metrics.height), scale: 1 }
      const { data } = await command<{ data: string }>('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 83,
        fromSurface: true,
        captureBeyondViewport: true,
        clip,
      })
      if (!data || data.length > 2800000) throw Error('Screenshot size out of range.')
      if (metrics.height > clip.height)
        report.failures.push(name + ' screenshot cropped after ' + clip.height + ' px.')
      report.screenshots.push({ name: name + '.jpg', content: data })
      for (const type of ['keyDown', 'keyUp'])
        await command('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
      const { focused } = await evaluate<{ focused: boolean }>(
        "({focused:document.activeElement.matches('a.skip:focus-visible') && parseFloat(getComputedStyle(document.activeElement).outlineWidth)>=2})",
      )
      if (!focused) report.failures.push(width + ' px · Keyboard focus did not reach a visible skip link.')
      record(report, width, metrics, await evaluate<Results>(interact), label)
      sessionId = undefined
      await command('Target.closeTarget', { targetId })
    }
    if (errors || requests)
      report.failures.push(
        'Detected ' + errors + ' browser errors and ' + requests + ' attempted external requests.',
      )
    else report.checks.push('No browser errors or external requests observed in offline Chrome.')
    return report
  } finally {
    signal.removeEventListener('abort', stop)
    stop()
    chrome.stdio[3]?.destroy()
    chrome.stdio[4]?.destroy()
    await exited
  }
}
export async function inspect(
  text: string,
  label: string,
  signal: AbortSignal,
  narrow = false,
): Promise<Inspection> {
  signal.throwIfAborted()
  const executable = findChrome()
  const unavailable = (reason: string) => ({ checks: [], screenshots: [], failures: [reason] })
  if (!executable) return unavailable('Install Chrome or Chromium to render and inspect the local website.')
  const timeout = AbortSignal.timeout(20000)
  let profile: string | undefined
  try {
    profile = await mkdtemp(join(tmpdir(), 'ro-site-'))
    return await audit(executable, profile, text, label, AbortSignal.any([signal, timeout]), narrow)
  } catch {
    signal.throwIfAborted()
    return unavailable(
      timeout.aborted
        ? 'The offline browser check exceeded 20 seconds.'
        : 'Offline browser inspection failed. Check the Chrome installation and available resources.',
    )
  } finally {
    if (profile) await rm(profile, { recursive: true, force: true, maxRetries: 4 })
  }
}
