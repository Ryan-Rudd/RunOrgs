document.body.classList.add('scripted')

// Keep every capture and documentation link usable without JavaScript.
const links = Array.from(document.querySelectorAll('.tour-links a'))
const views = Array.from(document.querySelectorAll('.view'))
if (views.length) {
  function showView(index) {
    links.forEach((link, i) => {
      if (index === i) link.setAttribute('aria-current', 'true')
      else link.removeAttribute('aria-current')
      views[i].hidden = index !== i
    })
  }
  links.forEach((link, index) => {
    link.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      e.preventDefault()
      showView(index)
      history.replaceState(null, '', link.hash)
    })
  })
  const currentView = () =>
    showView(
      Math.max(
        0,
        links.findIndex((link) => link.hash === location.hash),
      ),
    )
  currentView()
  addEventListener('hashchange', currentView)
  const dialog = document.querySelector('dialog')
  const original = dialog.querySelector('a')
  const preview = dialog.querySelector('img')
  dialog.querySelector('button').addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close()
  })
  views.forEach((view) => {
    const buttons = view.querySelectorAll('.modes button')
    const pictures = view.querySelectorAll('.captures a')
    const switchShot = (index) => {
      buttons.forEach((button, i) => {
        button.setAttribute('aria-pressed', String(index === i))
        pictures[i].hidden = index !== i
      })
    }
    buttons.forEach((button, i) => button.addEventListener('click', () => switchShot(i)))
    pictures.forEach((a) => {
      a.addEventListener('click', (e) => {
        if (!dialog.showModal || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
        e.preventDefault()
        original.href = preview.src = a.href
        preview.alt = a.querySelector('img').alt
        dialog.showModal()
      })
    })
    switchShot(0)
  })
}

const sections = Array.from(document.querySelectorAll('.toc a'))
if (sections.length) {
  const markSection = () => {
    const bottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 2
    let current = sections[0]
    for (const link of sections) {
      if (bottom || document.querySelector(link.hash).getBoundingClientRect().top <= 115) current = link
      link.removeAttribute('aria-current')
    }
    current.setAttribute('aria-current', 'location')
  }
  markSection()
  addEventListener('scroll', markSection, { passive: true })
  addEventListener('resize', markSection)
}

for (const button of document.querySelectorAll('[data-copy], [data-copy-link]')) {
  button.addEventListener('click', async () => {
    const shell = button.closest('.shell')
    const text = shell ? shell.querySelector('code').textContent : new URL('/docs/#install', location.origin).href
    const status = shell ? shell.querySelector('[role=status]') : button.parentElement.nextElementSibling
    try {
      await navigator.clipboard.writeText(text)
      status.textContent = shell ? 'Commands copied.' : 'Setup link copied.'
    } catch {
      status.textContent = shell ? 'Select the commands above to copy them manually.' : text
    }
  })
}

// The configured endpoint must confirm a successful signup in its JSON response.
// No address or consent state is saved in browser storage.
const waitlist = document.querySelector('#waitlist')
if (waitlist) {
  waitlist.hidden = false
  const address = waitlist.querySelector('#email')
  const consent = waitlist.querySelector('#consent')
  const submit = waitlist.querySelector('button')
  const feedback = waitlist.querySelector('[role=status]')
  const duplicate = 'This address is already on the waitlist.'
  let previous
  address.addEventListener('input', () => {
    address.setCustomValidity('')
    feedback.textContent = ''
  })
  waitlist.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (submit.disabled || !waitlist.reportValidity()) return
    const email = address.value.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      address.setCustomValidity('Enter a complete email address.')
      address.reportValidity()
      return
    }
    if (previous === email.toLowerCase()) {
      feedback.textContent = duplicate
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12000)
    address.disabled = consent.disabled = submit.disabled = true
    feedback.textContent = 'Submitting…'
    try {
      const response = await fetch(waitlist.dataset.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email, consent: true, source: 'runorgs-cloud' }),
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
      })
      if (response.status === 409) {
        feedback.textContent = duplicate
      } else {
        if (!response.ok) throw new Error()
        const { status } = await response.json()
        if (status === 'pending') {
          feedback.textContent = 'Check your email to confirm your place.'
          return
        }
        if (status !== 'subscribed' && status !== 'already_subscribed') throw new Error()
        feedback.textContent = status === 'subscribed' ? 'You’re on the RunOrgs Cloud waitlist.' : duplicate
      }
      previous = email.toLowerCase()
      waitlist.reset()
    } catch {
      feedback.textContent = 'We couldn’t confirm your request. Please try again later.'
    } finally {
      clearTimeout(timer)
      address.disabled = consent.disabled = submit.disabled = false
    }
  })
}
