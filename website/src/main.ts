import { clamp, chapter, mix, mobile, s, stops } from './camera'
import { showDemo, resetDemo, state } from './demo'
import { softwareMap } from './reveal'
import { OfficeAudio } from './sound'
import type { World } from './world'
const $ = <E extends HTMLElement = HTMLElement>(q: string) => document.querySelector<E>(q)!
const all = (q: string) => Array.from(document.querySelectorAll<HTMLElement>(q))
const canvas = $<HTMLCanvasElement>('#world'),
  stage = $('#stage'),
  track = $('#track')
const nav = $<HTMLDialogElement>('#nav'),
  demo = $<HTMLDialogElement>('#demo')
const sound = new OfficeAudio()
const query = new URLSearchParams(location.search)
const poster = query.get('quality') === 'poster'
const reduced =
  matchMedia('(prefers-reduced-motion: reduce)').matches ||
  !!(navigator as Navigator & { connection?: { saveData: boolean } }).connection?.saveData
const beats = all('.beat')
const titles = [
  'A company of one',
  'The beginning',
  'Your first employee',
  'The organization',
  'Follow the work',
  'Business applications',
  'Owner controls',
  'After hours',
  'Inside RunOrgs',
  'What will you build?',
]
const hints = [
  'Scroll to build',
  'Meet your team',
  'Grow the company',
  'Assign a goal',
  'Follow the work',
  'Owner controls',
  'After hours',
  'See the software',
  'Back to morning',
  'Replay',
]
const points = [
  [2.4, -0.6],
  [-2.4, -0.6],
  [-2.4, -3],
  [2.4, -3],
  [-4.8, -3],
  [4.8, -3],
  [2.4, -5.4],
  [-2.4, -5.4],
  [0, -3],
]
const views = ['objectives', 'crm', 'marketing', 'finance', 'inventory', 'support', 'projects', 'research', 'crm']
const transformOffice = softwareMap($('.boundary'), points)
const $time = $<HTMLInputElement>('#time input')
let world: World | undefined,
  p = 0,
  index = -1,
  exploring = false,
  fallback = false,
  changed = true,
  clock: number | undefined
let startTime = performance.now(),
  time = 0,
  lastDraw = -1,
  phase = -1,
  lastFrame = 0,
  hiredAt = -3
let travel: { from: number; to: number; start: number; duration: number; done?: () => void } | undefined
let notice = 0
const root = document.body
history.scrollRestoration = 'manual'
const format = (n: number) => String(n).padStart(2, '0')
function toast(text: string) {
  $('#toast').textContent = text
  clearTimeout(notice)
  notice = window.setTimeout(() => ($('#toast').textContent = ''), 3000)
}
function scrollLength() {
  return track.offsetHeight - stage.offsetHeight
}
function go(to: number, duration = 1200, done?: () => void) {
  if (exploring) explore(false)
  if (nav.open) nav.close()
  if (demo.open) demo.close()
  travel = { from: p, to, start: performance.now(), duration: reduced ? 1 : duration, done }
  changed = true
}
function jump(i: number, instant = false) {
  const fragment = '#' + beats[i].id
  if (location.hash !== fragment) history.pushState({}, '', fragment)
  go(stops[i], instant ? 1 : Math.min(1650, 760 + Math.abs(p - stops[i]) * 1800))
}
function readURL() {
  const i = beats.findIndex((b) => b.id === location.hash.slice(1))
  if (i >= 0) jump(i, true)
  else if (location.hash === '#install') location.replace('/docs/#install')
}
$('#nav nav').innerHTML = titles
  .map((title, i) => '<a href="#' + beats[i].id + '"><span>' + format(i + 1) + '</span>' + title + '</a>')
  .join('')
$('#menuBtn').onclick = () => {
  travel = undefined
  nav.showModal()
}
for (const dlg of [nav, demo]) {
  dlg.querySelector<HTMLButtonElement>('.exit')!.onclick = () => dlg.close()
  dlg.onclick = (e) => {
    if (e.target === dlg && dlg === demo) dlg.close()
  }
  dlg.onclose = () => {
    changed = true
    if (world) {
      world.interaction.focus = -1
      focusUntil = time + 0.6
      zoomTo = 1
    }
  }
}
$('#sound').onclick = async () => {
  const on = await sound.toggle()
  $('#sound').setAttribute('aria-pressed', String(on))
  $('#sound span:last-child').textContent = on ? 'Sound on' : 'Sound off'
  if (on) sound.play('lamp')
}
$('#continue').onclick = () => {
  if (index === 4 && phase < 5) advance()
  else jump((index + 1) % 10)
}
$('#reset').onclick = () => {
  resetDemo()
  clock = undefined
  $('#plan').hidden = true
  $('#ideaForm').hidden = false
  selectScenario(0)
  objective.value = state.objective
  hiredAt = -3
  if (world) Object.assign(world.interaction, { drawer: false, lamp: false })
  jump(0)
  toast('Sample company reset.')
}
function actual() {
  const screens = [
    ['Workstations', 'workstation-dashboard'],
    ['Owner control', 'workstation-takeover'],
    ['Assignments', 'hermes-delegation'],
    ['Review', 'hermes-unsent'],
  ]
  const app = $('#app')
  app.replaceChildren()
  app.innerHTML =
    '<div class="actual"><h2>The RunOrgs desktop</h2><p>Recorded local sessions · Sample companies</p><div class="ctas">' +
    screens.map(([title]) => '<button>' + title + '</button>').join('') +
    '</div><a target="_blank" rel="noopener"><img>Open full capture ↗</a></div>'
  const controls = all('.actual button')
  controls.forEach((el, i) => {
    el.onclick = () => {
      controls.forEach((b) => b.setAttribute('aria-pressed', String(b === el)))
      const img = $<HTMLImageElement>('.actual img')
      img.src = '/screens/' + screens[i][1] + '.webp'
      img.alt = screens[i][0] + ' in the actual RunOrgs app'
      $<HTMLAnchorElement>('.actual a').href = img.src
    }
  })
  controls[0].click()
}
function openDemo(view: string, id?: number) {
  travel = undefined
  $('#hint').hidden = true
  if (view === 'actual') actual()
  else showDemo($('#app'), view, id)
  if (!demo.open) demo.showModal()
  demo.scrollTop = 0
  changed = true
}
document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLElement>('a,button')
  if (!link) return
  if (link.id !== 'sound') sound.play('tap')
  if (link.dataset.view) openDemo(link.dataset.view, link.dataset.id ? Number(link.dataset.id) : undefined)
  if (link instanceof HTMLAnchorElement && link.getAttribute('href')?.startsWith('#')) {
    const i = beats.findIndex((b) => b.id === link.hash.slice(1))
    if (i >= 0) {
      event.preventDefault()
      jump(i)
    }
  }
})
document.addEventListener('demoaction', (event) => {
  const { action, id } = (event as CustomEvent).detail
  world?.send(action, time)
  if (action === 'hire') {
    hiredAt = time
    sound.play('hire')
    demo.close()
    if (p < 0.355) go(0.38)
    toast('Taylor Kim hired · Reports to ' + state.employees[state.employees[8].manager].name)
  } else if (action === 'computer') {
    if (world) world.interaction.focus = id
  } else if (['revision', 'won', 'approve', 'decline'].includes(action)) {
    sound.play(action === 'approve' ? 'approve' : 'paper')
    if (!reduced && world && index >= 4 && index <= 6) {
      demo.close()
      const next =
        action === 'revision'
          ? 'review'
          : action === 'won'
            ? 'projects'
            : action === 'decline'
              ? 'approvals'
              : 'activity'
      const origin = index
      toast(
        (
          {
            revision: 'Daniel is recalculating the price.',
            won: 'One new project, invoice and onboarding task.',
            decline: 'Returned to Mia.',
            approve: 'Recorded in your sample activity.',
          } as Record<string, string>
        )[action],
      )
      window.setTimeout(() => {
        if (index === origin && !demo.open && !nav.open && !exploring) {
          $('#toast').textContent = ''
          openDemo(next, next === 'review' ? id : undefined)
        }
      }, 2300)
    }
  }
  changed = true
})
const ideas = [
  [
    'Forma Studio',
    'Web design',
    'I want to start a web design agency that finds local businesses with outdated websites, creates proposals and manages projects.',
  ],
  [
    'Still Furniture',
    'Furniture retail',
    'I want to open an online furniture store and coordinate inventory, orders and customer support.',
  ],
  [
    'Clearway',
    'Commercial cleaning',
    'I want to build a commercial cleaning company that manages supplies, schedules and customer requests.',
  ],
]
const idea = $<HTMLTextAreaElement>('#idea')
const objective = $<HTMLTextAreaElement>('#assign textarea')
let scenario = 0,
  typing = 0
function selectScenario(i: number, animate = false) {
  scenario = i
  cancelAnimationFrame(typing)
  all('.choices button').forEach((el, j) => el.setAttribute('aria-pressed', String(j === i)))
  const text = ideas[i][2],
    start = performance.now()
  function type() {
    const n = animate && !reduced ? Math.ceil((performance.now() - start) / 4) : text.length
    idea.value = text.slice(0, n)
    if (n < text.length) typing = requestAnimationFrame(type)
  }
  type()
}
all('.choices button').forEach(
  (el, i) =>
    (el.onclick = () => {
      sound.play('type')
      selectScenario(i, true)
    }),
)
idea.oninput = () => cancelAnimationFrame(typing)
$('#ideaForm').onsubmit = (e) => {
  e.preventDefault()
  if (!idea.value.trim()) return
  const [name, industry] = ideas[scenario],
    custom = idea.value.trim() !== ideas[scenario][2]
  const plan = $('#plan')
  $('#ideaForm').hidden = true
  plan.hidden = false
  plan.innerHTML =
    '<h3>' +
    name +
    '</h3><p>' +
    (custom
      ? 'Thanks for your idea. This offline preview will use the sample company ' + name + '.'
      : 'Let’s set up your ' +
        (scenario === 0 ? 'agency' : 'company') +
        '. I’ll organize your workspace, establish your first departments and prepare your team’s responsibilities.') +
    '</p><dl><dt>Industry</dt><dd>' +
    industry +
    '</dd><dt>Founder</dt><dd>You</dd><dt>Departments</dt><dd>Sales, Marketing, Operations</dd><dt>Initial employees</dt><dd>3</dd><dt>External actions</dt><dd>Approval required</dd></dl><div class="ctas"><button class="solid">Create company</button><button>Edit idea</button></div>'
  $('#plan button:last-child').onclick = () => {
    plan.hidden = true
    $('#ideaForm').hidden = false
    idea.focus()
  }
  $('#plan .solid').focus({ preventScroll: true })
  $('#plan .solid').onclick = () => {
    state.scenario = scenario
    state.company = name
    const statuses = [
      'Creating company workspace',
      'Preparing business applications',
      'Establishing permissions',
      'Organizing company knowledge',
      'Ready',
    ]
    plan.innerHTML = '<h3 role="status"></h3>'
    let step = 0
    function init() {
      if (plan.hidden) return
      $('#plan h3').textContent = statuses[step++]
      if (step < 5) setTimeout(init, reduced ? 0 : 360)
      else {
        plan.insertAdjacentHTML('beforeend', '<button class="solid">Meet Olivia →</button>')
        $('#plan button').onclick = () => jump(2)
        if (index === 1)
          setTimeout(() => {
            if (index === 1 && !plan.hidden && !nav.open) jump(2)
          }, 440)
      }
    }
    init()
  }
}
const flow = [
  [
    '09:14 AM  /  Olivia',
    'Three assignments.',
    'Olivia divides the objective between sales, marketing and finance.',
    'View objectives',
    'objectives',
  ],
  [
    '09:27 AM  /  James',
    'Five opportunities.',
    'James checks 32 fictional businesses and saves five leads in the CRM.',
    'Inspect evidence',
    'research',
  ],
  [
    '10:06 AM  /  Mia',
    'A proposal for each.',
    'Mia turns the observations into a scope of work, timeline and deliverables.',
    'Read proposals',
    'proposal',
  ],
  [
    '10:32 AM  /  Daniel',
    'Check the numbers.',
    '24 hours of work and $120 in additional costs. Daniel estimates $1,200 per project.',
    'Inspect pricing',
    'pricing',
  ],
  [
    'Sample results  /  Sent 0',
    'Your team finished the assignment.',
    'Five proposals are ready. One falls below your 40% minimum margin.',
    'Review proposals',
    'review',
  ],
]
const steps = [0.416, 0.45, 0.465, 0.48, 0.495, 0.52]
function advance() {
  if (phase >= 5) jump(5)
  else go(steps[phase + 1], 1400)
}
$('#nextTask').onclick = advance
$('#assign').onsubmit = (e) => {
  e.preventDefault()
  if (!objective.value.trim()) return
  if (objective.value.trim() !== state.objective) toast('This local demo follows five fictional website leads.')
  state.objective = objective.value.trim()
  go(0.52, 12400, () => openDemo('review'))
}
function step(p: number) {
  const current = [0.433, 0.458, 0.473, 0.488, 0.507].filter((v) => p >= v).length
  if (current === 5 && state.opportunities[4].decision)
    $('#journey p').textContent = 'Your pricing decision is saved. No messages have been sent.'
  if (phase === current) return
  phase = current
  $('#ask').hidden = phase > 0
  $('#journey').hidden = !phase
  if (!phase) return
  const [stamp, heading, desc, label, view] = flow[phase - 1]
  sound.play(phase === 1 ? 'printer' : 'paper')
  $('#journey small').textContent = stamp
  $('#journey h2').textContent = heading
  $('#journey p').textContent =
    phase === 5 && state.opportunities[4].decision
      ? 'Your pricing decision is saved. No messages have been sent.'
      : desc
  $('#journey .solid').textContent = label
  $('#journey .solid').dataset.view = view
  $('#nextTask').textContent = phase === 5 ? 'See apps →' : 'Next →'
}
$time.oninput = () => {
  clock = +$time.value
  setTime()
  changed = true
}
function day(v: number) {
  const h =
    8.25 + 2.25 * s(v, 0, 0.24) + 3.5 * s(v, 0.24, 0.56) + 4.75 * s(v, 0.56, 0.763) + 5.25 * s(v, 0.763, 0.833)
  return mix(clock !== undefined && index === 7 ? clock : h, 8.25, s(v, 0.899, 0.962))
}
function nightAt(hour: number) {
  return s(hour, 17.4, 21.2)
}
function setTime() {
  state.hour = day(p)
  const dark = nightAt(state.hour)
  stage.style.setProperty('--fg', dark > 0.64 ? '#fffdf9' : '#141412')
  stage.style.setProperty('--bg', dark > 0.64 ? '#191918' : '#f6f2eb')
  if (fallback && index === 7) {
    const name = dark > 0.45 ? 'night' : 'office'
    const img = $<HTMLImageElement>('#still img')
    if (!img.src.endsWith(name + '.webp')) img.src = '/posters/' + name + '.webp'
  }
  if (index === 7) {
    const h = Math.round(state.hour * 4) / 4
    $time.value = String(h)
    $('#time output').textContent =
      (Math.floor(h) % 12 || 12) + ':' + format((h % 1) * 60) + (h >= 12 && h < 24 ? ' PM' : ' AM')
    $('#shift').textContent =
      h >= 22
        ? 'Olivia prepares the morning briefing ↗'
        : h >= 18
          ? 'Daniel reconciles invoices ↗'
          : h >= 12
            ? 'Mia prepares the campaign ↗'
            : 'James reviews prospects ↗'
    $('#shift').dataset.view = h >= 22 ? 'report' : h >= 18 ? 'finance' : h >= 12 ? 'marketing' : 'research'
  }
  return dark
}
const fallbackImages = [
  'opening',
  'opening',
  'team',
  'team',
  'office',
  'office',
  'team',
  'night',
  'night',
  'final',
]
function still() {
  const file = mobile() && index === 0 ? 'portrait' : fallbackImages[index]
  $('#still source').removeAttribute('srcset')
  $<HTMLImageElement>('#still img').src = '/posters/' + file + '.webp'
}
function noGL() {
  fallback = true
  world = undefined
  canvas.hidden = true
  $('#still').hidden = false
  root.classList.add('flat')
  $('#orgMap').hidden = true
  $('#setup').removeAttribute('style')
  $('#setup').inert = false
  index = -1
  changed = true
  document.body.dataset.ready = 'static'
}
function scene(i: number) {
  index = i
  beats.forEach((el, j) => {
    el.classList.toggle('on', j === i)
    el.inert = i !== j
  })
  $('#continue span').textContent = hints[i]
  $('#counter span:last-child').textContent = [
    'Founder',
    'Founder',
    'First hire',
    'Team',
    'Objective',
    'Business',
    'Approvals',
    'After hours',
    'RunOrgs',
    'Company',
  ][i]
  $('#explore').hidden = i < 2
  $('#explore').textContent = fallback ? 'Open demo ↗' : 'Explore ＋'
  if (fallback) still()
  if (i !== 4) phase = -1
  if (i !== 8) stage.style.removeProperty('--monitor')
  if (i === 2) sound.play('hire')
  $('#hint').hidden = true
}
function labels() {
  const targets = $('#tags')
  const list: { id: number; name: string; sub: string; action: string }[] = []
  const phone = mobile()
  if (world && !exploring && !reduced) {
    if (index === 2 && p > 0.222)
      list.push({ id: 0, name: '01   Olivia', sub: 'Chief of Staff', action: 'profile' })
    if (index === 3 && p > 0.346) {
      for (const i of phone ? [0, 1, 3] : [0, 1, 2, 3, 6, 7])
        list.push({
          id: i,
          name: state.employees[i].name.split(' ')[0],
          sub: state.employees[i].department,
          action: 'profile',
        })
    }
    if (index === 5 && p > 0.558 && p < 0.645)
      for (const i of phone ? [1, 3] : [1, 2, 3, 4, 5, 6, 7])
        list.push({ id: i, name: state.employees[i].department, sub: '', action: views[i] })
  }
  if (targets.dataset.active !== list.map((item) => item.action + item.id).join()) {
    targets.dataset.active = list.map((item) => item.action + item.id).join()
    targets.replaceChildren()
    list.forEach(({ name, sub, action, id }) => {
      const tag = document.createElement('button')
      tag.textContent = name
      if (sub && !phone) {
        const span = document.createElement('span')
        span.textContent = sub
        tag.append(span)
      }
      tag.onclick = () => inspect(action, id)
      targets.append(tag)
    })
  }
  const placed: DOMRect[] = []
  for (let i = 0; i < list.length; i++) {
    const b = targets.children[i] as HTMLElement
    const [x, z] = points[list[i].id]
    const [left, top] = world!.project(x, 1.35, z)
    b.style.translate = left + 'px ' + (top - 27) + 'px'
    const rect = b.getBoundingClientRect()
    const overlap =
      rect.right > innerWidth - 5 ||
      rect.left < innerWidth * (phone ? 0.02 : 0.413) ||
      placed.some(
        (r) =>
          r.left < rect.right + 3 && r.right > rect.left - 3 && r.bottom > rect.top - 4 && r.top < rect.bottom + 4,
      )
    b.style.visibility = overlap ? 'hidden' : 'visible'
    if (!overlap) placed.push(rect)
  }
}
function sync() {
  const next = chapter(p)
  stage.dataset.part = String(next)
  const veil = Math.max(
    s(p, 0.385, 0.412) * (1 - s(p, 0.536, 0.563)),
    s(p, 0.642, 0.682) * (1 - s(p, 0.744, 0.773)),
    s(p, 0.814, 0.827) * (1 - s(p, 0.841, 0.855)),
  )
  stage.style.setProperty('--veil', String(veil))
  stage.style.setProperty('--final', String(s(p, 0.946, 0.998)))
  stage.style.setProperty(
    '--hide',
    String(s(p, 0.037, 0.052) * (1 - s(p, 0.078, 0.085)) + s(p, 0.143, 0.154) * (1 - s(p, 0.164, 0.178))),
  )

  if (index !== next) scene(next)
  $('#opening').style.opacity = String(reduced ? 1 : 1 - s(p, 0.004, 0.043))
  $('#opening').style.translate = '0 ' + (reduced ? 0 : -48 * s(p, 0, 0.05)) + 'px'
  if (index === 4) step(p)
  if (index === 6)
    $('#pending').textContent =
      state.campaign === 'Pending'
        ? 'Mia wants to launch a $' + state.campaignRequest + ' campaign. Her limit is $' + state.threshold + '.'
        : 'Campaign ' + state.campaign.toLowerCase() + ' · $' + state.campaignRequest + ' requested.'
  if (index === 8) {
    $('#layers').hidden = $('#stack').hidden = p < 0.897
    $('#reveal').hidden = p >= 0.897
    $('#stack').style.setProperty('--split', String(reduced ? 1 : s(p, 0.896, 0.904)))
    const k = s(p, 0.869, 0.879)
    stage.style.setProperty('--monitor', String(k * (1 - s(p, 0.893, 0.906))))
    $('.desktopShot').style.clipPath = 'inset(0 ' + (1 - k) * 100 + '% 0 0)'
    $('.boundary').style.scale = String(0.93 + 0.07 * s(p, 0.84, 0.856))
    $('.boundary').style.opacity = String(s(p, 0.842, 0.86))
    $('.desktopShot').style.pointerEvents = k > 0.15 ? 'auto' : 'none'
    $('.desktopShot').inert = k < 0.15
    $('.boundary .deskhead').style.opacity = String(1 - k)
  }
  if (index === 9) $('#finale').style.opacity = String(reduced ? 1 : s(p, 0.922, 0.949))
}
function alignScreen() {
  const setup = $('#setup')
  if (!world || mobile() || reduced || index !== 1) return
  setup.style.opacity = String(s(p, 0.07, 0.079) * (1 - s(p, 0.152, 0.157)))
  setup.inert = p < 0.075 || p > 0.15
  // A homography from the four projected physical screen corners to the DOM surface.
  const xy = (x: number, y: number) => world!.project(x, 1.072 + y, -0.224)
  const [x0, y0] = xy(-0.299, 0.16819),
    [x1, y1] = xy(0.299, 0.16819),
    [x2, y2] = xy(0.299, -0.16819),
    [x3, y3] = xy(-0.299, -0.16819)
  const ax = x1 - x2,
    bx = x3 - x2,
    ay = y1 - y2,
    by = y3 - y2,
    dx = x0 - x1 + x2 - x3,
    dy = y0 - y1 + y2 - y3,
    det = ax * by - ay * bx
  const g = (dx * by - dy * bx) / det,
    h = (ax * dy - ay * dx) / det
  const w = setup.offsetWidth,
    l = setup.offsetHeight
  setup.style.left = setup.style.top = '0'
  setup.style.transformOrigin = '0 0'
  setup.style.transform =
    'matrix3d(' +
    [
      (x1 * (1 + g) - x0) / w,
      (y1 * (1 + g) - y0) / w,
      0,
      g / w,
      (x3 * (1 + h) - x0) / l,
      (y3 * (1 + h) - y0) / l,
      0,
      h / l,
      0,
      0,
      1,
      0,
      x0,
      y0,
      0,
      1,
    ].join(',') +
    ')'
}
const hoverText: Record<string, string> = {
  lamp: 'Desk lamp',
  drawer: 'Open records',
  screen: 'Your workspace',
  chair: 'Founder',
  profile: 'Employee',
  computer: 'View computer',
  memory: 'Memory',
  hire: 'Hire employee',
  clock: 'Set time',
  objectives: 'Objectives',
  review: 'Proposals',
  conversation: 'Team conversation',
  crm: 'Sales',
  finance: 'Finance',
  projects: 'Projects',
  activity: 'Activity',
  approvals: 'Review request',
  research: 'Research',
  proposal: 'Proposal',
  pricing: 'Pricing',
}
let zoomTo = 1,
  focusUntil = 0
function inspect(action: string, id?: number) {
  if (!action) return
  if (action === 'research' && id !== undefined && id > 4) id = 0
  if (action === 'clock') {
    jump(7)
    return
  }
  if (action === 'chair' || action === 'screen') {
    sound.play('chair')
    if (exploring || p > 0.15) openDemo('overview')
    else jump(1)
    return
  }
  if (!world) {
    openDemo(action, id)
    return
  }
  const obj = world.interaction
  if (action === 'lamp') {
    obj.lamp = !obj.lamp
    sound.play('lamp', 0.5)
    changed = true
    return
  }
  if (action === 'tree') return
  if (action === 'drawer') {
    obj.drawer = !obj.drawer
    sound.play('drawer')
    if (obj.drawer) setTimeout(() => openDemo('memory', 0), 320)
    changed = true
    return
  }
  if (action === 'memory') sound.play('drawer')
  if (id !== undefined && points[id] && !reduced && action !== 'hire') {
    obj.focus = id
    focusUntil = time + 1
    world.orbit.focus = world.cameraTarget(points[id][0], 1, points[id][1])
    if (exploring) zoomTo = 0.83
    setTimeout(() => {
      if (world?.interaction.focus === id && !nav.open) openDemo(action, id)
    }, 420)
  } else openDemo(action, id)
}
const pointers = new Map<number, [number, number]>()
let moved = 0
function resetCamera() {
  if (world) Object.assign(world.orbit, { yaw: 0, tilt: 0, zoom: 1, focus: null })
  zoomTo = 1
  changed = true
}
function explore(on: boolean) {
  exploring = on
  travel = undefined
  resetCamera()
  root.classList.toggle('exploring', on)
  $('#orbit').hidden = !on
  if (on) toast('Drag to orbit · Zoom and select a desk')
  else $('#toast').textContent = ''
}
$('#explore').onclick = () => (fallback ? openDemo('overview') : explore(true))
$('#return').onclick = () => explore(false)
$('#resetCamera').onclick = resetCamera
canvas.onpointerdown = (e) => {
  if (exploring) canvas.setPointerCapture(e.pointerId)
  moved = 0
  pointers.set(e.pointerId, [e.clientX, e.clientY])
}
canvas.onpointermove = (e) => {
  if (!world) return
  const last = pointers.get(e.pointerId),
    x = e.clientX,
    y = e.clientY
  const obj = world.interaction
  if (last) {
    const dx = x - last[0],
      dy = y - last[1]
    moved += Math.hypot(dx, dy)
    if (exploring) {
      if (pointers.size === 2) {
        const other = Array.from(pointers.values()).find((v) => v !== last)!
        zoomTo = Math.max(
          0.64,
          Math.min(
            2.4,
            (zoomTo * Math.hypot(other[0] - last[0], other[1] - last[1])) /
              Math.max(1, Math.hypot(other[0] - x, other[1] - y)),
          ),
        )
      } else {
        world.orbit.yaw += dx * 0.28
        world.orbit.tilt = Math.max(-12, Math.min(32, world.orbit.tilt - dy * 0.18))
      }
      changed = true
    }
    pointers.set(e.pointerId, [x, y])
    return
  }
  if (e.pointerType === 'touch' || poster) return
  const hit = world.pick(x, y)
  obj.hover = hit?.action || ''
  obj.cursor = !reduced && !exploring && index === 0 && p < 0.01 ? (x / innerWidth - 0.5) * 1.2 : 0
  const hint = $('#hint')
  const label = hit?.action === 'profile' ? state.employees[hit.id || 0]?.name : hoverText[obj.hover]
  hint.hidden = !label || obj.hover === 'chair' || obj.hover === 'lamp' || obj.hover === 'drawer'
  hint.textContent = label || ''
  hint.style.left = Math.max(5, Math.min(innerWidth - 175, x + 16)) + 'px'
  hint.style.top = Math.max(20, y - 42) + 'px'
  canvas.style.cursor = label ? 'pointer' : exploring ? 'grab' : 'default'
  changed = true
}
canvas.onpointerup = (e) => {
  pointers.delete(e.pointerId)
  if (!world || moved > 6 || pointers.size) return
  const hit = world.pick(e.clientX, e.clientY)
  if (hit) inspect(hit.action, hit.id)
}
canvas.onpointercancel = (e) => pointers.delete(e.pointerId)
canvas.onpointerleave = () => {
  if (world) Object.assign(world.interaction, { hover: '', cursor: 0 })
  $('#hint').hidden = true
}
canvas.addEventListener(
  'wheel',
  (e) => {
    if (exploring) {
      e.preventDefault()
      zoomTo = Math.max(0.64, Math.min(2.4, zoomTo * Math.exp(0.0015 * e.deltaY)))
      changed = true
    }
  },
  { passive: false },
)
function stop() {
  travel = undefined
}
addEventListener('wheel', stop, { passive: true })
addEventListener('touchstart', stop, { passive: true })
addEventListener('keydown', (e) => {
  if (nav.open || demo.open || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
    return
  if (e.key === 'Escape' && exploring) explore(false)
  if (['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp'].includes(e.key) && !exploring) {
    e.preventDefault()
    jump(Math.max(0, Math.min(9, index + (['ArrowRight', 'PageDown'].includes(e.key) ? 1 : -1))))
  }
})

addEventListener(
  'scroll',
  () => {
    changed = true
    $('#hint').hidden = true
  },
  { passive: true },
)
addEventListener('resize', () => {
  world?.resize()
  changed = true
  $('#setup').removeAttribute('style')
  $('#setup').inert = false
})
canvas.addEventListener('built', () => {
  changed = true
})
canvas.addEventListener('webglcontextlost', noGL)
addEventListener('popstate', readURL)
// Store progress on the active entry before a reload can snapshot its old hash.
function saveProgress() {
  if (!travel && scrollLength() > 0)
    history.replaceState({ at: clamp(scrollY / scrollLength()) }, '', location.href)
}
addEventListener('scrollend', saveProgress)
addEventListener('pagehide', saveProgress)
function loop(now: number) {
  requestAnimationFrame(loop)
  if (document.hidden || nav.open) return
  let done: (() => void) | undefined
  if (travel) {
    const portion = clamp((now - travel.start) / travel.duration)
    const progress = mix(travel.from, travel.to, s(portion, 0, 1))
    scrollTo(0, scrollLength() * progress)
    changed = true
    if (portion === 1) {
      done = travel.done
      travel = undefined
    }
  }
  const next = clamp(scrollY / scrollLength())
  const updated = changed || next !== p
  p = next
  const elapsed = (now - startTime) / 1000
  const quiet = demo.open || reduced || index === 1 || index === 8
  if (!updated && quiet && elapsed > focusUntil) return
  if (
    !updated &&
    now - lastFrame < (exploring || elapsed < focusUntil ? 16 : index === 0 && elapsed > 2 ? 100 : 50)
  )
    return
  lastFrame = now
  time = elapsed
  changed = false
  if (updated) sync()
  const night = setTime()
  stage.style.setProperty('--wash', night > 0.64 ? '#272526' : index === 6 ? '#f7e5d7' : '#fcf8f1')
  if (world) {
    const obj = world.interaction
    obj.hired = state.employees.length > 8 ? (reduced ? 1 : s(time, hiredAt, hiredAt + 1.9)) : 0
    world.orbit.zoom = mix(world.orbit.zoom, zoomTo, reduced ? 1 : 0.25)
    world.draw(reduced ? stops[index] : p, time, night, reduced, exploring)
    if (poster) world.late()
    if (updated) {
      alignScreen()
      labels()
      if (index === 8 && !exploring) transformOffice(world, p, reduced)
    }
    if (!root.dataset.ready) {
      $('#still').hidden = true
      root.dataset.ready = 'live'
    }
    if (world.ready) root.dataset.ready = 'all'
  }
  if (updated || index === 3 || (!world && lastDraw !== index)) {
    const count = 1 + (world?.count ?? (index < 2 ? 0 : index === 2 ? 1 : state.employees.length))
    $('#counter span').textContent = count === 1 ? '01 / 01' : '01 + ' + format(count - 1)
    lastDraw = index
  }
  sound.update(p, night, world?.interaction.focus ?? -1, exploring)
  done?.()
}
async function boot() {
  if (
    performance.getEntriesByType('navigation').some((e) => (e as PerformanceNavigationTiming).type === 'reload') &&
    history.state?.at !== undefined
  ) {
    scrollTo(0, scrollLength() * history.state.at)
  } else readURL()
  requestAnimationFrame(loop)
  try {
    if (query.has('static')) return noGL()
    const { createWorld } = await import('./world')
    world = await createWorld(canvas)
    changed = true
  } catch (error) {
    console.warn('Using still compositions', error)
    noGL()
  }
}
boot()
