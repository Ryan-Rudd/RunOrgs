'use strict'
const el = (id) => document.getElementById(id)
const requests = {
  hours: ['Check office hours', 'Confirm opening hours with the front desk.'],
  directions: ['Find the entrance', 'Have staff check the correct entrance before responding.'],
  staff: ['Speak with a person', 'Direct handoff to staff. Skip automated questions.'],
}
const titles = ['Why are they calling?', 'When works best?', 'For desk review']
const steps = ['scenario', 'timing', 'note']
let topic,
  stage = 0
function move(step) {
  stage = step
  for (const [i, key] of steps.entries()) el(key).hidden = i !== step
  el('review').hidden = false
  el('reviewed').textContent = ''
  el('progress').textContent = topic === 'staff' ? 'Direct handoff' : 'Step ' + (step + 1) + ' of 3'
  el('heading').textContent = titles[step]
  el('back').hidden = el('reset').hidden = step === 0
  el('hint').hidden = step !== 0
  el('heading').focus({ preventScroll: true })
}
function showNote(slot) {
  el('topic').textContent = requests[topic][0]
  el('action').textContent = requests[topic][1]
  el('window').hidden = !slot
  el('when').textContent = slot || ''
  move(2)
}
function reset() {
  topic = undefined
  for (const id of ['topic', 'when', 'action', 'request']) el(id).textContent = ''
  move(0)
}
for (const button of document.querySelectorAll('[data-topic]')) {
  button.addEventListener('click', () => {
    topic = button.dataset.topic
    if (topic === 'staff') return showNote()
    el('request').textContent = requests[topic][0] + ' · A preference only. No time is reserved.'
    move(1)
  })
}
for (const button of document.querySelectorAll('[data-slot]'))
  button.addEventListener('click', () => showNote(button.dataset.slot))
el('back').addEventListener('click', () => (stage === 2 && topic !== 'staff' ? move(1) : reset()))
el('reset').addEventListener('click', reset)
el('review').addEventListener('click', () => {
  el('review').hidden = true
  el('reviewed').textContent = 'Sample reviewed on this page. Nothing sent or booked.'
  el('reset').focus({ preventScroll: true })
})
el('try').addEventListener('click', () => el('intake').focus())
const update = () => {
  el('breakEven').textContent = Math.ceil(199 / Number(el('value').value)) + ' callbacks'
}
el('value').addEventListener('change', update)
update()
