import type { World } from './world'
import { s, mix } from './camera'
import { avatar, state } from './demo'

// Keep both ends of the move in screen space. A desk pin becomes a reporting
// relationship, then joins the employee rail in the recorded desktop view.
export function softwareMap(frame: HTMLElement, points: number[][]) {
  const pane = document.createElement('div')
  pane.id = 'orgMap'
  pane.hidden = true
  pane.innerHTML = '<svg aria-hidden="true"><path fill="none" stroke="#f8ebd074" stroke-width="1"/></svg>'
  frame.append(pane)
  const wires = pane.querySelector('path')!
  const nodes = Array.from({ length: 10 }, (_, i) => {
    const b = document.createElement('button')
    b.dataset.view = i === 0 ? 'overview' : 'profile'
    if (i) b.dataset.id = String(i - 1)
    b.innerHTML = avatar(i - 1) + '<span></span>'
    pane.append(b)
    return b
  })
  return (world: World, p: number, reduced: boolean) => {
    pane.hidden = p < 0.851 || p >= 0.879
    if (pane.hidden) return
    const bounds = frame.getBoundingClientRect()
    const enter = reduced ? 1 : s(p, 0.851, 0.856)
    const t = reduced ? 1 : s(p, 0.853, 0.864)
    const collapse = reduced ? 0 : s(p, 0.869, 0.878)
    const opacity = enter * (1 - collapse)
    pane.style.opacity = String(opacity)
    pane.style.background = 'rgba(25,25,26,' + 0.96 * t + ')'
    pane.inert = opacity < 0.6
    const w = bounds.width,
      h = bounds.height
    const slots = [
      [0.5, 0.225],
      [0.5, 0.421],
      [0.102, 0.655],
      [0.263, 0.655],
      [0.421, 0.655],
      [0.579, 0.655],
      [0.737, 0.655],
      [0.898, 0.655],
      [0.737, 0.875],
      [0.102, 0.875],
      [0.421, 0.875],
    ]
    const positions: number[][] = []
    const lines: string[] = []
    nodes.forEach((b, i) => {
      const person = state.employees[i - 1]
      b.hidden = i > 0 && !person
      if (b.hidden) return
      const [x, z] = i === 0 ? [0, 0] : points[i - 1]
      const [u, v] = world.project(x, 1.22, z)
      const [a, d] = slots[i]
      const px = mix(mix(u - bounds.left, w * a, t), w * 0.085, collapse)
      const py = mix(mix(v - bounds.top, h * d, t), h * (0.45 + i * 0.052), collapse)
      b.style.transform =
        'translate(' +
        px +
        'px,' +
        py +
        'px) translate(-50%,-50%) scale(' +
        (0.55 + 0.45 * t - 0.55 * collapse) +
        ')'
      b.querySelector('span')!.textContent = i ? person.name.split(' ')[0] : 'You'
      b.setAttribute('aria-label', i ? person.name : 'Founder dashboard')
      b.style.setProperty('--label', String(s(t, 0.44, 0.9) * (1 - collapse)))
      positions.push([px, py])
      if (i) {
        const [mx, my] = positions[person.manager + 1] || positions[0]
        lines.push('M' + mx + ' ' + my + ' V' + (my + py) / 2 + ' H' + px + ' V' + py)
      }
    })
    wires.setAttribute('d', lines.join(' '))
    wires.style.opacity = String(t * (1 - collapse))
  }
}
