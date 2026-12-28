import { canAttach } from '../resources/decisions'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  FileSpreadsheet,
  FileText,
  Globe2,
  Mail,
  Plus,
  RotateCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { type Computer, type FileItem, type Org, uid, log } from '../model'
import { edit, toast, useApp } from '../store'
import { address, navigate, parseInput, resolveAddress, sites, type Navigation } from './history'
import { browserFor, currentFile, demoProvider, modifySession } from './provider'
import { Sheet } from './Sheet'
import './browser.css'

type Desktop = { pc: Computer; org: Org }
const icons = {
  sheet: FileSpreadsheet,
  mail: Mail,
  notes: FileText,
  research: Globe2,
  home: Search,
  offline: Globe2,
}
const titles = {
  sheet: 'Spreadsheets',
  mail: 'Outreach drafts',
  notes: 'Notes',
  research: 'Company research',
  home: 'New tab',
  offline: 'Offline',
}

export function Browser({ pc, org }: Desktop) {
  const state = browserFor(org, pc)
  const { entries, index } = state.tabs[state.active]
  const url = entries[index]
  const { app, query } = resolveAddress(url)
  const [bar, setBar] = useState<string>()
  const [refresh, setRefresh] = useState(0)
  const [tick, setTick] = useState(0)
  const person = org.employees.find((e) => e.id === pc.employeeId)
  const file = currentFile(org, pc)
  const selectedSheet =
    org.files.find((f) => f.id === pc.session?.sheetId && canAttach(f, org) && f.sheets) ??
    (file?.sheets ? file : undefined)
  const title = selectedSheet?.name.replace(/\.xlsx$/i, '') || titles.sheet
  const tabs = useRef<HTMLDivElement>(null)
  const resolution = useApp((s) => s.ws.environment.resolution)
  const stopped = useApp((s) => !!s.ws.prefs.stopSimulation)
  const active = !stopped && demoProvider.status(org, pc) === 'Working' && app === 'sheet' && !!selectedSheet

  useEffect(() => {
    const current = tabs.current?.children[state.active]
    current?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [state.active])
  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') setTick((previous) => previous + 1)
    }, 5300)
    return () => window.clearInterval(timer)
  }, [active])

  function browse(action: Navigation) {
    setBar(undefined)
    edit((o) =>
      modifySession(
        o,
        pc.id,
        (machine) => {
          machine.session ??= {}
          machine.session.browser = JSON.stringify(navigate(browserFor(o, machine), action))
        },
        false,
      ),
    )
  }
  const visit = (entry: string) => browse({ kind: 'open', entry })
  function session(key: string, value: string, controlled = true) {
    edit((o) =>
      modifySession(
        o,
        pc.id,
        (machine) => {
          machine.session ??= {}
          machine.session[key] = value
        },
        controlled,
      ),
    )
  }
  const actual = Boolean(pc.config?.actual)
  const [wide, tall] = String(pc.config?.resolution || resolution || '1440 × 900')
    .split(/[x×]/)
    .map(Number)
  const size = actual
    ? {
        width: Math.min(3840, Math.max(800, wide || 1280)),
        height: Math.min(2160, Math.max(600, tall || 800)),
      }
    : undefined

  return (
    <div className="ro-viewport" data-actual={actual}>
      <div className="ro-browser" style={size}>
        <div className="ro-tabs" ref={tabs}>
          {state.tabs.map((tab, i) => {
            const route = resolveAddress(tab.entries[tab.index])
            const Icon = icons[route.app]
            const label =
              route.app === 'sheet'
                ? title
                : route.app === 'research' && route.query
                  ? route.query
                  : titles[route.app]
            return (
              <div key={i} data-current={state.active === i}>
                <button
                  type="button"
                  title={label}
                  aria-pressed={state.active === i}
                  onClick={() => browse({ kind: 'select', index: i })}
                >
                  <Icon data-page={route.app} />
                  <span>{label}</span>
                </button>
                <button
                  type="button"
                  aria-label={'Close ' + label}
                  onClick={() => browse({ kind: 'close', index: i })}
                >
                  <X />
                </button>
              </div>
            )
          })}
          <button
            type="button"
            aria-label="New browser tab"
            title="New browser tab"
            onClick={() => browse({ kind: 'new' })}
          >
            <Plus />
          </button>
        </div>
        <form
          className="ro-browser-bar"
          onSubmit={(e) => {
            e.preventDefault()
            const entry = parseInput(bar ?? url)
            if (/[@?#]/.test(entry) && resolveAddress(entry).app === 'offline') {
              setBar(undefined)
              return toast('Use a public demo address without credentials or query parameters.')
            }
            visit(entry)
          }}
        >
          <button
            type="button"
            title="Back"
            aria-label="Back"
            onClick={() => browse({ kind: 'back' })}
            disabled={!index}
          >
            <ArrowLeft />
          </button>
          <button
            type="button"
            title="Forward"
            aria-label="Forward"
            onClick={() => browse({ kind: 'forward' })}
            disabled={index === entries.length - 1}
          >
            <ArrowRight />
          </button>
          <button
            type="button"
            title="Refresh"
            aria-label="Refresh"
            onClick={() => {
              setRefresh(refresh + 1)
              setBar(undefined)
            }}
          >
            <RotateCw key={refresh} className={refresh ? 'ro-refresh' : ''} />
          </button>
          <label>
            <SlidersHorizontal />
            <input
              spellCheck={false}
              aria-label="Demo browser address"
              value={bar ?? url}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setBar(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  setBar(undefined)
                  e.currentTarget.blur()
                }
              }}
            />
          </label>
          <button
            type="button"
            aria-label="Open document editor"
            title="Open document editor"
            onClick={() => visit(sites.notes)}
          >
            <FileText />
          </button>
        </form>
        <div className="ro-browser-body" key={refresh + app}>
          {app === 'sheet' &&
            (selectedSheet ? (
              <Sheet
                file={selectedSheet}
                cursor={active ? tick : undefined}
                cursorName={person?.name.split(' ')[0]}
                activeTab={String(pc.session?.tab ?? '')}
                onTab={(tab) => session('tab', tab, false)}
                onChange={
                  pc.controlled
                    ? (sheets) =>
                        edit((o) =>
                          modifySession(o, pc.id, () => {
                            const target = o.files.find((f) => f.id === selectedSheet.id && canAttach(f, o))
                            if (target) {
                              target.sheets = sheets
                              target.at = Date.now()
                            }
                          }),
                        )
                    : undefined
                }
              />
            ) : (
              <StartPage pc={pc} org={org} visit={visit} sheetsOnly />
            ))}
          {app === 'notes' && <Document pc={pc} file={file} save={(value) => session('document', value)} />}
          {app === 'mail' && (
            <Drafts org={org} pc={pc} file={selectedSheet} save={(value) => session('mail', value)} />
          )}
          {app === 'research' && (
            <Research key={query} org={org} file={selectedSheet} query={query} visit={visit} />
          )}
          {app === 'home' && <StartPage pc={pc} org={org} visit={visit} />}
          {app === 'offline' && (
            <div className="ro-web">
              <Globe2 />
              <h3>Outside the demo environment</h3>
              <p>This computer can only visit its local apps. No request left your device.</p>
              <button type="button" onClick={() => visit(sites.home)}>
                Open local apps
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

type Visit = { visit: (url: string) => void }
function StartPage({ org, pc, visit, sheetsOnly }: Desktop & Visit & { sheetsOnly?: boolean }) {
  const [name, setName] = useState('')
  const sheets = org.files.filter((f) => f.sheets && canAttach(f, org))
  const validName =
    name
      .trim()
      .replace(/\.xlsx$/i, '')
      .trim() && !/[\\/]/.test(name)
  function useFile(file?: FileItem) {
    edit((o) =>
      modifySession(o, pc.id, (machine) => {
        const id = file?.id || uid()
        if (!file) {
          const title = name.trim().replace(/\.xlsx$/i, '') + '.xlsx'
          o.files.push({
            id,
            name: title,
            type: 'spreadsheet',
            sheets: { 'Sheet 1': [[]] },
            at: Date.now(),
            employeeId: pc.employeeId,
          })
          log(o, 'Created ' + title, 'File', pc.employeeId, id)
        }
        machine.session = { ...machine.session, sheetId: id, tab: '' }
      }),
    )
    visit(sites.sheet)
  }
  return (
    <div className="ro-web">
      <h3>{sheetsOnly ? 'Spreadsheets' : 'Local apps'}</h3>
      {!sheetsOnly &&
        (['sheet', 'research', 'mail', 'notes'] as const).map((key) => {
          const Icon = icons[key]
          return (
            <button key={key} type="button" onClick={() => visit(sites[key])}>
              <Icon />
              {titles[key]}
            </button>
          )
        })}
      <p>
        {pc.controlled
          ? 'Open a workspace spreadsheet or create one here.'
          : 'Take control to open and edit workspace spreadsheets.'}
      </p>
      {sheets.map((f) => (
        <button key={f.id} type="button" disabled={!pc.controlled} onClick={() => useFile(f)}>
          <FileSpreadsheet />
          {f.name}
        </button>
      ))}
      {pc.controlled && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (validName) useFile()
          }}
        >
          <input
            aria-label="Spreadsheet name"
            placeholder="Spreadsheet name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
          />
          <button type="submit" disabled={!validName}>
            Create
          </button>
        </form>
      )}
      {pc.controlled && name && !validName && <p role="alert">Enter a spreadsheet name without slashes.</p>}
    </div>
  )
}

function Research({ file, query, visit, org }: Pick<Desktop, 'org'> & Visit & { file?: FileItem; query: string }) {
  const [search, setSearch] = useState(query)
  const sheets = file?.sheets
  const source = sheets?.Prospects || Object.values(sheets || {})[0] || []
  const matches = source.slice(1).filter((row) => row.join(' ').toLowerCase().includes(query.toLowerCase()))
  const exact = matches.find((row) => row[0] === query)
  const notes = sheets?.Notes?.find((row) => row[0] === query)
  return (
    <div className="ro-web">
      <h3>Company research</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          visit(address('research', search))
        }}
      >
        <input
          aria-label="Search local research"
          placeholder="Search companies"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="submit">Search</button>
      </form>
      {exact ? (
        <>
          <p>Company profile · Local research</p>
          <h3>{exact[0]}</h3>
          {source[0].slice(1).map((label, i) => (
            <p key={i}>
              <b>{label}</b> · {exact[i + 1]}
            </p>
          ))}
          {notes?.slice(1).map((value, i) => (
            <p key={i}>
              <b>{sheets?.Notes[0][i + 1]}</b> · {value}
            </p>
          ))}
          <button type="button" onClick={() => visit(sites.research)}>
            All profiles
          </button>
        </>
      ) : (
        <>
          <p>
            {matches.length} results from {file?.name || org.name}
          </p>
          {matches.slice(0, 100).map(([company, industry], i) => (
            <button type="button" key={i} onClick={() => visit(address('research', company))}>
              <Globe2 />
              {company} · {industry}
            </button>
          ))}
          {!source.length && <p>Open a spreadsheet to explore its records in this local directory.</p>}
        </>
      )}
    </div>
  )
}

function Document({ pc, file, save }: { pc: Computer; file?: FileItem; save(value: string): void }) {
  const existing = file?.text !== undefined && !file.sheets ? file : undefined
  const text = existing?.text ?? String(pc.session?.document ?? '')
  return (
    <div className="ro-web ro-doc">
      <h3>{existing?.name || 'Workspace notes'}</h3>
      <p>{pc.controlled ? 'Saved locally as you type' : 'Take control to edit'}</p>
      <textarea
        aria-label="Document editor"
        readOnly={!pc.controlled}
        value={text}
        placeholder="Write your notes…"
        onChange={(e) => {
          const value = e.target.value
          if (!existing) return save(value)
          edit((o) =>
            modifySession(o, pc.id, () => {
              const target = o.files.find((f) => f.id === existing.id && canAttach(f, o))
              if (target) {
                target.at = Date.now()
                target.text = value
              }
            }),
          )
        }}
      />
      {!existing && !!pc.controlled && (
        <button
          type="button"
          disabled={!text.trim()}
          onClick={() => {
            edit((o) =>
              modifySession(o, pc.id, () => {
                const id = uid()
                o.files.push({
                  id,
                  name: pc.name + ' notes.md',
                  text,
                  type: 'text',
                  at: Date.now(),
                  employeeId: pc.employeeId,
                })
                log(o, 'Saved workspace notes', 'File', pc.employeeId, id)
              }),
            )
            toast('Notes saved to Files.')
          }}
        >
          Save a copy to Files
        </button>
      )}
    </div>
  )
}

function Drafts({ pc, org, file, save }: Desktop & { file?: FileItem; save(value: string): void }) {
  const [index, setIndex] = useState(0)
  const drafts =
    file?.sheets?.['Outreach Drafts']?.slice(1) ??
    org.approvals
      .filter((a) => a.employeeId === pc.employeeId && a.status === 'Pending')
      .flatMap((a) => a.drafts?.map((d) => [d.to, d.subject, d.body]) ?? [])
  const scratch = String(pc.session?.mail ?? '').split('\n')
  const named = drafts[index]
  const fields = named || [scratch[0], scratch[1], scratch.slice(2).join('\n')]
  // Approval snapshots are read-only. Spreadsheet-backed drafts can be revised
  // directly, which causes the approval layer to reject the stale decision.
  const canEdit = !!pc.controlled && (!named || !!file?.sheets?.['Outreach Drafts'])
  function change(i: number, value: string) {
    const next = [...fields]
    next[i] = value
    if (!named) return save(next.join('\n'))
    edit((o) =>
      modifySession(o, pc.id, () => {
        const doc = o.files.find((f) => f.id === file?.id && canAttach(f, o))
        const sheet = doc?.sheets?.['Outreach Drafts']
        if (doc && sheet) {
          sheet[index + 1] = next
          doc.at = Date.now()
        }
      }),
    )
  }
  return (
    <div className="ro-web ro-doc">
      <h3>Drafts</h3>
      <select aria-label="Choose draft" value={index} onChange={(e) => setIndex(Number(e.target.value))}>
        {drafts.map((d, i) => (
          <option key={i} value={i}>
            {d[0] || 'Untitled draft'}
          </option>
        ))}
        <option value={drafts.length}>Personal draft</option>
      </select>
      <p>
        {canEdit
          ? 'Saved locally · Sending disabled in demo'
          : pc.controlled
            ? 'Approval snapshot · Read only'
            : 'Take control to edit · Demo'}
      </p>
      <input
        readOnly={!canEdit}
        aria-label="Recipient"
        placeholder="Recipient"
        value={fields[0] || ''}
        onChange={(e) => change(0, e.target.value)}
      />
      <input
        readOnly={!canEdit}
        aria-label="Subject"
        placeholder="Subject"
        value={fields[1] || ''}
        onChange={(e) => change(1, e.target.value)}
      />
      <textarea
        aria-label="Message body"
        placeholder="Write your draft…"
        readOnly={!canEdit}
        value={fields[2] || ''}
        onChange={(e) => change(2, e.target.value)}
      />
    </div>
  )
}
