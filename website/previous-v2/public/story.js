const $ = (q, root = document) => root.querySelector(q)
const all = (q) => [...document.querySelectorAll(q)]
const body = document.body
body.classList.add('enabled')
function track(name, placement) {
  window.dispatchEvent(new CustomEvent('runorgs-event', { detail: { name, placement } }))
}
document.addEventListener('click', async (e) => {
  const link = e.target.closest('a,button')
  if (!link) return
  const { event, copy } = link.dataset
  if (event) track(event, link.closest('header') ? 'header' : 'body')
  if (!copy) return
  const message = $('[role=status]')
  const value = copy === 'link' ? new URL('/install.html', location.origin).href : $('code').textContent
  try {
    await navigator.clipboard.writeText(value)
    message.textContent = copy === 'link' ? 'Setup link copied.' : 'Commands copied.'
    if (copy === 'commands') track('install_copy_success', 'setup')
  } catch {
    message.textContent = copy === 'link' ? value : 'Clipboard unavailable. Select the commands above to copy.'
  }
})
if ($('#track')) start()
function start() {
  const panel = $('#panel'),
    content = $('#content')
  const mobile = matchMedia('(max-width:760px) and (min-height:601px), (max-aspect-ratio:4/5)')
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData
  const scenes = all('.scene'),
    rail = $('.rail')
  const positions = { home: 0, brief: 24, team: 49, review: 74, finish: 100 }
  const film = $('#film'),
    hero = $('.portrait')
  const sentences = all('.quote button')
  let selected = -1
  function edit(index) {
    selected = index
    sentences.forEach((el, i) => el.setAttribute('aria-pressed', i === index))
    $('.answer button').hidden = index < 0
    $('.answer span').textContent = index < 0 ? 'Sam quoted two.' : 'One sentence left.'
    $('.answer span').setAttribute(
      'aria-label',
      index < 0 ? 'Sam quoted two.' : 'One sentence left. ' + sentences[1 - index].textContent,
    )
  }
  sentences.forEach((el, i) => (el.onclick = () => edit(i === selected ? -1 : i)))
  $('.answer button').onclick = () => {
    sentences[selected].focus()
    edit(-1)
  }
  $('#replay').onclick = () => edit(-1)
  const docs = 'https://github.com/Ryan-Rudd/RunOrgs/blob/main/docs/'
  const source = ['View source', 'hermes-live', 'Robin’s approved reader showing example.org']
  const draft = ['Draft', 'hermes-unsent', 'The draft awaiting review with delivery disabled']
  const delegation = [
    'Assignment',
    'hermes-delegation',
    'Robin waiting for approval and Sam blocked until research is complete',
  ]
  const panels = {
    request: [
      'Original request',
      'Ask Robin to check https://example.org/ for guidance on using the domain in our handbook. Then have Sam draft a short email to documentation@example.invalid quoting one full sentence from that page. Leave the draft for my review.',
      [delegation],
    ],
    eleanor: [
      'Eleanor assigns the work.',
      'Robin needs approval to open the page. Sam waits for the research.',
      [delegation],
    ],
    robin: [
      'Robin checks the source.',
      'The owner approved a single public read of example.org.',
      [['Approval', 'hermes-review', 'Approval to read example.org'], source],
    ],
    sam: [
      'Sam drafts the email.',
      'Sam quoted both sentences. The draft stayed in review. Delivery was disabled.',
      [draft],
    ],
    computers: [
      'Step into their desktop.',
      'Recorded desktop · Northline Studio',
      [
        ['Dashboard', 'workstation-dashboard', 'Four employee computers'],
        ['Take control', 'workstation-takeover', 'Owner editing a document on Sarah’s computer'],
      ],
    ],
    compare: ['Compare with source.', 'Original page and unsent draft.', [source, draft]],
  }
  let focusReturn
  function open(id) {
    if (id !== 'install' && !Object.hasOwn(panels, id)) return
    panel.className = id
    if (id === 'install') {
      content.replaceChildren($('#install').content.cloneNode(true))
      track('install_open', 'story')
    } else {
      const [title, text, views] = panels[id]
      const side = id === 'compare' && !mobile.matches
      content.innerHTML =
        '<small>' +
        (id === 'computers' ? 'Computers' : 'Recorded test · Fieldwork Press, a fictional publisher') +
        '</small><h2>' +
        title +
        '</h2><p>' +
        text +
        '</p><div class="tabs"></div><div class="shots"></div>'
      const tabs = $('.tabs')
      function show(index) {
        all('.tabs button').forEach((b, i) => b.setAttribute('aria-pressed', index === i))
        $('.shots').innerHTML = views
          .map(([label, name, alt], i) =>
            side || i === index
              ? '<a href="/screens/' +
                name +
                '.webp" target="_blank" rel="noopener"><img alt="' +
                alt +
                '" src="/screens/' +
                name +
                (id === 'compare' ? '-detail' : '') +
                '.webp">' +
                label +
                ' · Full size ↗</a>'
              : '',
          )
          .join('')
      }
      if (views.length > 1 && !side)
        views.forEach(([label], i) => {
          const button = document.createElement('button')
          button.textContent = label
          button.onclick = () => show(i)
          tabs.append(button)
        })
      show(0)
      if (id === 'compare' && selected !== -1) {
        const note = document.createElement('p')
        note.textContent = 'Your edit — ' + sentences[1 - selected].textContent
        content.append(note)
      }
      if (id === 'computers')
        content.insertAdjacentHTML(
          'beforeend',
          '<details><summary>Computer setup</summary><p>Optional Linux desktops run in Docker. Files persist in each employee’s home directory. Network access starts offline and needs separate approval.</p><a class="link" href="' +
            docs +
            'computers.md">Computer guide ↗</a></details>',
        )
      track('screenshot_open', id)
    }
    $('h2', content).id = 'panelTitle'
    if (!panel.open) {
      focusReturn = document.activeElement
      panel.showModal()
    }
    panel.scrollTop = 0
  }
  function close() {
    if (history.state?.panel) history.back()
    else {
      history.replaceState(null, '', location.pathname)
      panel.close()
    }
  }
  panel.oncancel = (e) => {
    e.preventDefault()
    close()
  }
  panel.onclick = (e) => {
    if (e.target === panel) close()
  }
  $('.close').onclick = close
  panel.onclose = () => focusReturn?.focus({ preventScroll: true })
  function route(smooth = false) {
    const id = location.hash.slice(1) || 'home'
    if (id === 'install' || Object.hasOwn(panels, id)) {
      open(id)
      return
    }
    if (panel.open) panel.close()
    if (Object.hasOwn(positions, id)) {
      if (motion)
        window.scrollTo({ top: (maxScroll() * positions[id]) / 100, behavior: smooth ? 'smooth' : 'instant' })
      else document.getElementById(id).scrollIntoView()
    }
  }
  document.addEventListener('click', (e) => {
    const el = e.target.closest('a')
    if (!el || e.metaKey || e.ctrlKey || e.defaultPrevented) return
    const id = el.dataset.panel
    if (id) {
      e.preventDefault()
      history.pushState({ panel: true, offset: scrollY }, '', '#' + id)
      open(id)
    } else if (el.hash && el.origin === location.origin && el.pathname === location.pathname) {
      e.preventDefault()
      history.pushState(null, '', el.hash)
      route(true)
    }
  })
  window.onpopstate = () => {
    if (panel.open && !history.state?.panel) {
      panel.close()
      return
    }
    route()
  }
  if (!motion) {
    if (location.hash) route()
    return
  }
  body.classList.add('motion')
  all('.still').forEach((img) => img.remove())
  function maxScroll() {
    return Math.max(1, $('#track').offsetHeight - $('.stage').offsetHeight)
  }
  // Keep a small moving window of decoded frames. Never block scrolling on the network.
  const cache = new Map()
  let goal = 0,
    displayed = 0,
    direction = 1
  function frame(n) {
    n = n > 46 && n <= 50 ? 46 : n
    if (n < 1 || n > 94 || cache.has(n)) return
    const img = new Image()
    img.alt = ''
    cache.set(n, img)
    img.src = '/tray/' + (mobile.matches ? 'm' : '') + n + '.webp'
    img
      .decode()
      .then(() => {
        if (cache.get(n) !== img || !goal) return
        if (Math.abs(goal - n) < Math.abs(goal - displayed)) paint(n)
      })
      .catch(() => cache.delete(n))
  }
  function paint(n) {
    film.replaceChildren(cache.get(n))
    displayed = n
    hero.style.opacity = 0
  }
  function scrub(n) {
    n = n > 46 && n <= 50 ? 46 : n
    if (goal === n) return
    resetDrawer()
    direction = n > goal ? 1 : -1
    goal = n
    if (!n) {
      film.replaceChildren()
      displayed = 0
      return
    }
    frame(n)
    if (cache.get(n)?.naturalWidth) paint(n)
    for (let i = 1; i <= 5; i++) frame(n + direction * i)
    for (const key of cache.keys()) if (Math.abs(key - n) > 10 && key !== displayed) cache.delete(key)
  }
  // The drawer hotspots use the same projected bounds as the team keyframe.
  const cast = all('.cast a')
  const hit = document.createElement('div')
  hit.className = 'drawers'
  $('#team').append(hit)
  const drawerFrames = new Map()
  let inspecting = -1,
    hoverRun = 0
  function inspect(i) {
    if (goal !== 46 || i === inspecting || panel.open) return
    inspecting = i
    const thisRun = ++hoverRun
    cast.forEach((row, j) => row.classList.toggle('chosen', i === j))
    const frames = Array.from({ length: 6 }, (_, j) => {
      const n = 96 + i * 8 + j
      if (!drawerFrames.has(n)) {
        const img = new Image()
        img.alt = ''
        img.src = '/tray/' + (mobile.matches ? 'm' : '') + n + '.webp'
        drawerFrames.set(n, img)
      }
      return drawerFrames.get(n)
    })
    const start = performance.now()
    function advance(now) {
      if (thisRun !== hoverRun || goal !== 46) return
      const index = Math.max(0, Math.min(5, Math.floor((now - start) / 38)))
      const img = frames[index]
      if (img.naturalWidth) film.replaceChildren(img)
      if (index < 5 || (!img.complete && now - start < 2000)) requestAnimationFrame(advance)
    }
    requestAnimationFrame(advance)
  }
  function resetDrawer() {
    if (inspecting === -1) return
    inspecting = -1
    hoverRun++
    cast.forEach((row) => row.classList.remove('chosen'))
    if (goal === 46 && cache.get(46)?.naturalWidth) paint(46)
  }
  cast.forEach((row, i) => {
    const area = document.createElement('button')
    area.tabIndex = -1
    area.setAttribute('aria-label', 'Inspect ' + row.querySelector('b').textContent + '’s work')
    area.onclick = () => row.click()
    hit.append(area)
    for (const target of [area, row]) {
      target.onpointerenter = () => inspect(i)
      target.onpointerleave = resetDrawer
      target.onfocus = () => inspect(i)
      target.onblur = resetDrawer
    }
  })
  const clamp = (x) => Math.max(0, Math.min(1, x))
  let active = -1,
    scheduled = false
  function update() {
    scheduled = false
    const p = clamp(scrollY / maxScroll()) * 100
    const t = (a, b) => clamp((p - a) / (b - a))
    const mix = (a, b, x) => a + (b - a) * x
    const ease = (x) => x * x * (3 - 2 * x)
    const n = Math.round(20 * t(3, 20) + 26 * t(29, 44) + 22 * t(54, 67) + 26 * t(82, 99))
    scrub(n)
    const dark = ease(t(29, 41)) * (1 - ease(t(55, 67)))
    const color = (a, b) => 'rgb(' + a.map((v, i) => Math.round(mix(v, b[i], dark))).join(',') + ')'
    const white = [247, 247, 244],
      black = [21, 22, 23]
    body.style.setProperty('--bg', color(white, black))
    body.style.setProperty('--fg', dark > 0.54 ? '#f7f7f4' : '#151514')
    const alphas = [
      1 - t(3, 11),
      t(16, 19) * (1 - t(29, 32)),
      t(38, 44) * (1 - t(55, 60)),
      t(66, 69) * (1 - t(82, 85)),
      t(90, 97),
    ]
    const now = p < 13 ? 0 : p < 37 ? 1 : p < 62 ? 2 : p < 89 ? 3 : 4
    if (now !== active) {
      active = now
      scenes.forEach((el, i) => {
        el.inert = i !== now
        el.classList.toggle('current', i === now)
      })
      body.classList.toggle('middle', now > 0 && now < 4)
      rail.hidden = now === 0 || now === 4
      all('.rail a').forEach((el, i) => el.toggleAttribute('aria-current', i + 1 === now))
      if (now) track('walkthrough_step', scenes[now].id)
    }
    scenes.forEach((el, i) => {
      const a = alphas[i]
      if (i === 1 || i === 3) {
        // Wipe the next paper surface over the close-up so the two never double-expose.
        const edge = 108 - 116 * ease(a)
        el.style.clipPath = a === 1 ? 'none' : 'polygon(0 ' + edge + '%,100% ' + (edge + 8) + '%,100% 110%,0 110%)'
        el.style.opacity = a === 0 ? 0 : 1
        el.style.transform = 'translateY(' + (1 - a) * 18 + 'px)'
      } else {
        el.style.opacity = a
        if (i) el.style.transform = 'translateY(' + (1 - a) * 12 + 'px)'
      }
    })
    hero.style.opacity = n && displayed ? 0 : 1
    hit.hidden = goal !== 46
    const spread = ease(t(31, 45)) * (1 - ease(t(54, 66))) + ease(t(83, 96))
    const zoom = ease(t(6, 19)) * (1 - ease(t(29, 42))) + ease(t(56, 66)) * (1 - ease(t(83, 94)))
    film.style.opacity = n && alphas[1] !== 1 && alphas[3] !== 1 ? 1 : 0
    film.style.left = 50 + (mobile.matches ? 0 : 20) * spread + '%'
    film.style.top = 'calc(var(--center) + ' + (mobile.matches ? -14 : 1) * spread + '%)'
    film.style.width =
      'calc(var(--size) * ' +
      (1 + zoom * 0.65) +
      ' + (' +
      (mobile.matches ? 'min(106vw,62svh)' : 'min(57vw,99svh)') +
      ' - var(--size)) * ' +
      spread +
      ')'
    film.style.maskImage = zoom > 0.05 ? 'radial-gradient(ellipse, black 50%, transparent 72%)' : ''
    film.style.zIndex = zoom > 0.05 ? '0' : '1'
  }
  function queue() {
    if (!scheduled) {
      scheduled = true
      requestAnimationFrame(update)
    }
  }
  addEventListener('scroll', queue, { passive: true })
  addEventListener('resize', queue)
  if (location.hash) route()
  update()
  let drag
  hero.ondragstart = (e) => e.preventDefault()
  hero.onpointerdown = (e) => {
    if (e.pointerType === 'touch' || e.button !== 0) return
    hero.setPointerCapture(e.pointerId)
    drag = { y: e.clientY, offset: scrollY }
  }
  hero.onpointermove = (e) => {
    if (!drag) return
    const dist = Math.max(0, e.clientY - drag.y)
    if (dist > 4) drag.moved = true
    if (drag.moved) window.scrollTo(0, Math.min(maxScroll() * 0.24, drag.offset + dist * 4))
  }
  hero.onpointerup = () => {
    if (drag?.moved)
      window.scrollTo({ top: scrollY > maxScroll() * 0.045 ? maxScroll() * 0.24 : 0, behavior: 'smooth' })
    drag = null
  }
  hero.onpointercancel = () => (drag = null)
}
