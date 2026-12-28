// These addresses are labels for documents inside a simulation. None are fetched.
export const sites = {
  sheet: 'sheets.runorgs.test',
  research: 'research.runorgs.test',
  mail: 'mail.runorgs.test',
  notes: 'docs.runorgs.test',
  home: 'start.runorgs.test',
}
export type App = keyof typeof sites
export type Tab = { entries: string[]; index: number }
export type BrowserState = { tabs: Tab[]; active: number }

export function address(app: App, query?: string) {
  return sites[app] + (query ? '/?q=' + encodeURIComponent(query) : '')
}

export function resolveAddress(entry: string): { app: App | 'offline'; query: string } {
  try {
    const url = new URL('https://' + entry)
    const app = (Object.keys(sites) as App[]).find((key) => sites[key] === url.host)
    return { app: app ?? 'offline', query: url.searchParams.get('q') ?? '' }
  } catch {
    return { app: 'offline', query: '' }
  }
}

export function parseInput(text: string) {
  const term = text.trim().replace(/^https?:\/\//i, '')
  if (!term) return sites.home
  if (term in sites && Object.hasOwn(sites, term)) return sites[term as App]
  return /^(?:[^ .]+\.)+\S+$/.test(term) ? term : address('research', term)
}
const makeTab = (entry: string) => ({ entries: [entry], index: 0 })

export function initialBrowser(start: App, sheet?: string): BrowserState {
  const apps: App[] = ['sheet', 'research', 'mail']
  if (!apps.includes(start)) apps.unshift(start)
  return {
    tabs: apps.map((app) => makeTab(address(app, app === 'sheet' ? sheet : undefined))),
    active: apps.indexOf(start),
  }
}

export type Navigation =
  | { kind: 'select' | 'close'; index: number }
  | { kind: 'back' | 'forward' }
  | { kind: 'open'; entry: string }
  | { kind: 'new'; entry?: string }

export function navigate(state: BrowserState, action: Navigation): BrowserState {
  const { tabs, active } = state
  const { entries, index } = tabs[active]
  switch (action.kind) {
    case 'new':
      return { tabs: [...tabs, makeTab(action.entry ?? sites.home)], active: tabs.length }
    case 'select':
      return tabs[action.index] ? { tabs, active: action.index } : state
    case 'close': {
      if (tabs.length === 1) return { tabs: [makeTab(sites.home)], active: 0 }
      return {
        tabs: tabs.filter((_, i) => i !== action.index),
        active: action.index < active ? active - 1 : Math.min(active, tabs.length - 2),
      }
    }
    default: {
      const next =
        action.kind === 'open'
          ? { entries: [...entries.slice(0, index + 1), action.entry].slice(-40), index: Math.min(39, index + 1) }
          : {
              entries,
              index: Math.max(0, Math.min(entries.length - 1, index + (action.kind === 'back' ? -1 : 1))),
            }
      return { tabs: tabs.map((tab, i) => (i === active ? next : tab)), active }
    }
  }
}
