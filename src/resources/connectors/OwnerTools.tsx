import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CalendarDays, ChevronRight, FileInput, GitBranch, Layers, Mail, Wallet } from 'lucide-react'
import { log, type Org } from '../../model'
import { current, edit, flush, go, secondary, toast, useApp } from '../../store'
import { Dialog } from '../../ui'
import { drive } from '../../runtime/computer'
import { usesHermes } from '../../operations/execution'
import { fileLimit } from '../DriveContent'
import { inspectSelection, type Selection } from './formats'
import {
  applicationConnector,
  describe,
  kinds,
  type ApplicationConnector,
  type Kind,
  type PreviewRequest,
  type Review,
} from './connector'
import { discover, estimate } from './discovery'
import './tools.css'

const icons = {
  import: FileInput,
  mail: Mail,
  calendar: CalendarDays,
  GitHub: GitBranch,
  Vercel: Layers,
  Stripe: Wallet,
}
const selectionLabel = 'CSV, XLSX, ODS, TXT, Markdown or ODT · Up to 4 MiB'
function isActive(orgId: string) {
  const { ws, locked, saveError } = useApp.getState()
  const company = current(ws)
  return (
    !secondary &&
    !locked &&
    !saveError &&
    !ws.prefs.locked &&
    ws.ready &&
    !!company &&
    !company.paused &&
    company.id === orgId &&
    usesHermes(company) &&
    !!window.desktop?.runtime
  )
}

export function OwnerTools({ org }: { org: Org }) {
  const [show, setShow] = useState(false)
  const [kind, setKind] = useState<Kind>()
  function close() {
    setShow(false)
    setKind(undefined)
  }
  if (!window.desktop?.runtime || secondary) return null
  return (
    <>
      <button type="button" className="btn" onClick={() => setShow(true)} disabled={org.paused}>
        <FileInput />
        Owner tools
      </button>
      {show && !kind && (
        <Dialog
          title="Owner tools"
          description="Review one selection at a time. Employees receive no account access. You decide what to save in Company Drive."
          onClose={close}
        >
          {['Prepare files', 'Read from a service'].map((group, index) => (
            <section className="connector-picker" key={group}>
              <h3>{group}</h3>
              {kinds
                .filter((k) => Number(describe(k).capabilities[0].external) === index)
                .map((k) => {
                  const Icon = icons[k],
                    info = describe(k)
                  return (
                    <button type="button" className="res-service res-line" key={k} onClick={() => setKind(k)}>
                      <Icon />
                      <span className="grow">
                        <b>{info.name}</b>
                        <span className="res-caption">{info.detail}</span>
                      </span>
                      {info.account === 'Vault' && <span className="res-caption">Vault</span>}
                      <ChevronRight />
                    </button>
                  )
                })}
            </section>
          ))}
        </Dialog>
      )}
      {show && kind && <RunTool key={kind} org={org} kind={kind} back={() => setKind(undefined)} close={close} />}
    </>
  )
}

function RunTool({ org, kind, back, close }: { org: Org; kind: Kind; back: () => void; close: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [review, setReview] = useState<Review>()
  const [selection, setSelection] = useState<Selection>()
  const [sheet, setSheet] = useState('')
  const [format, setFormat] = useState<'csv' | 'xlsx' | 'assessment'>('csv')
  const [findings, setFindings] = useState('')
  const [minutes, setMinutes] = useState('')
  const [fields, setFields] = useState<Record<string, string>>({})
  const session = useRef<ApplicationConnector | undefined>(undefined)
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      void session.current?.disconnect()
    }
  }, [])
  const info = describe(kind)
  const items = org.vault.filter((i) => !i.trashed && i.type === 'API credentials' && i.data?.service === kind)
  const selected = selection?.sheets?.[sheet]
  const update = (name: string, value: string) => setFields((old) => ({ ...old, [name]: value }))
  function field(key: string, label: string, type = 'text', required = true, maxLength = 240) {
    const props = {
      required,
      maxLength,
      value: fields[key] ?? '',
      onChange: (e: { target: { value: string } }) => update(key, e.target.value),
    }
    return (
      <label className="field">
        {label}
        {type === 'textarea' ? <textarea rows={5} {...props} /> : <input type={type} {...props} />}
      </label>
    )
  }
  function chooseSheet(selection: Selection, key: string) {
    setSheet(key)
    setMinutes('')
    setFindings(discover(selection.sheets?.[key] ?? []).text)
  }
  async function chooseFile(file?: File) {
    if (!file) return
    setBusy(true)
    setError('')
    setSelection(undefined)
    try {
      if (file.size > fileLimit) throw Error()
      const s = await inspectSelection(file.name, new Uint8Array(await file.arrayBuffer()))
      setSelection(s)
      chooseSheet(s, Object.keys(s.sheets ?? {})[0] ?? '')
    } catch {
      setError(
        'Cannot read this selection. Check the file size and format and remove credentials or protected fields.',
      )
    } finally {
      setBusy(false)
    }
  }
  function request(): PreviewRequest {
    const { from, to, subject, body, title, start, end, location = '', notes = '', repository, itemId } = fields
    switch (kind) {
      case 'import':
        if (!selection) throw Error('Choose a file first.')
        if (format === 'assessment' && selected) return { kind, selection, sheet, format, findings, minutes }
        return { kind, selection, sheet, format: format === 'xlsx' ? 'xlsx' : 'csv' }
      case 'mail':
        return { kind, message: { from, to, subject, body } }
      case 'calendar':
        return { kind, visit: { title, start, end, location, notes } }
      case 'GitHub':
        return { kind, repository: repository.trim() }
      default:
        return { kind, itemId }
    }
  }
  const check = () => active.current && isActive(org.id)
  const audit = (status: string) => {
    if (check())
      edit((o) =>
        log(
          o,
          info.name + ' · ' + status,
          'Integration',
          undefined,
          info.account === 'Vault' ? fields.itemId : undefined,
        ),
      )
  }
  async function run() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await flush()
      if (!check()) throw Error('Reopen this tool in your unlocked, active company.')
      if (review && session.current) {
        const result = await session.current.save()
        if (!check()) return
        audit(result.changed ? 'Drive revision verified' : 'Drive copy unchanged')
        toast(
          (result.changed ? 'Saved and verified in Company Drive' : 'Already in Company Drive') +
            ' · Version ' +
            result.version,
        )
        close()
        return
      }
      const tool = applicationConnector(kind, org.id, {
        current: check,
        drive: (r) => drive(org.id, r),
        read: async (input) => {
          if (!window.desktop?.readIntegration)
            throw Error('Restart the updated desktop app to read from this service.')
          try {
            const result = await window.desktop.readIntegration(input)
            audit('Read verified')
            return result
          } catch (e) {
            audit('Read cancelled or unavailable')
            throw e
          }
        },
      })
      session.current = tool
      await tool.connect()
      const result = await tool.execute(request())
      if (check()) setReview(result)
    } catch (e) {
      await session.current?.disconnect()
      setReview(undefined)
      setError(
        e instanceof Error
          ? e.message.replace(/^Error invoking remote method [^:]+: (Error: )?/, '')
          : 'Unable to complete this operation.',
      )
    } finally {
      setBusy(false)
    }
  }
  const noVault = info.account === 'Vault' && !items.length
  return (
    <Dialog
      width={550}
      title={info.name}
      description={review ? 'Review the file before saving. Only you can see it until you share it.' : info.scope}
      onClose={close}
    >
      <form
        className="stack"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault()
          void run()
        }}
      >
        <fieldset disabled={busy} className="stack connector-panel">
          {review ? (
            <>
              <b className="connector-name">{review.name}</b>
              <p className="res-caption">{review.detail}</p>
              <pre className="connector-sample">{review.preview}</pre>
              <p className="res-caption">
                Preview may be shortened.{' '}
                {review.prior
                  ? 'Saving updates your private Drive file from version ' +
                    review.prior.version +
                    '. Previous versions remain available.'
                  : 'This creates a private Company Drive file.'}
              </p>
            </>
          ) : (
            <>
              {kind === 'import' && (
                <>
                  <label className="field">
                    Choose one file
                    <input
                      type="file"
                      accept=".csv,.xlsx,.ods,.txt,.md,.markdown,.odt"
                      onChange={(e) => {
                        void chooseFile(e.target.files?.[0])
                        e.target.value = ''
                      }}
                    />
                  </label>
                  <p className="res-caption">
                    {selectionLabel}. The app reads the file locally. Remove confidential fields before selecting
                    it.
                  </p>
                  {selection && <b className="connector-name">{selection.stem}</b>}
                  {selection?.sheets && selected && (
                    <>
                      <div className="res-split">
                        <label className="field">
                          Selected sheet
                          <select value={sheet} onChange={(e) => chooseSheet(selection, e.target.value)}>
                            {Object.keys(selection.sheets).map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          Prepare
                          <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
                            <option value="csv">CSV data</option>
                            <option value="xlsx">Excel workbook</option>
                            <option value="assessment">Business assessment</option>
                          </select>
                        </label>
                      </div>
                      {format === 'assessment' ? (
                        <Assessment
                          rows={selected}
                          findings={findings}
                          edit={setFindings}
                          minutes={minutes}
                          setMinutes={setMinutes}
                        />
                      ) : (
                        <p className="res-caption">
                          Only this sheet’s values are copied. Formulas, formatting and embedded media are
                          excluded.
                        </p>
                      )}
                    </>
                  )}
                </>
              )}
              {kind === 'mail' && (
                <>
                  <p className="res-caption">
                    Prepare a plain message. Nothing is sent to Gmail, Outlook or the recipient.
                  </p>
                  {field('from', 'From', 'email', true, 254)}
                  {field('to', 'To', 'email', true, 254)}
                  {field('subject', 'Subject')}
                  {field('body', 'Message', 'textarea', true, 50000)}
                </>
              )}
              {kind === 'calendar' && (
                <>
                  {field('title', 'Event title')}
                  <div className="res-split">
                    {field('start', 'Starts', 'datetime-local')}
                    {field('end', 'Ends', 'datetime-local')}
                  </div>
                  <p className="res-caption">
                    Times use {Intl.DateTimeFormat().resolvedOptions().timeZone} and are saved in UTC. No
                    invitations are sent.
                  </p>
                  {field('location', 'Location', 'text', false, 300)}
                  {field('notes', 'Notes', 'textarea', false, 4000)}
                </>
              )}
              {kind === 'GitHub' && (
                <>
                  {field('repository', 'Public owner/repository')}
                  <p className="res-caption">
                    After confirmation, RunOrgs sends only the repository path to api.github.com without
                    credentials. Use a public repository.
                  </p>
                </>
              )}
              {info.account === 'Vault' && (
                <>
                  <p className="res-caption">
                    {kind === 'Vercel'
                      ? 'Use a narrowly scoped Vercel access token for the intended team.'
                      : 'Use a restricted Stripe test key with balance read access. Live keys are refused.'}{' '}
                    The desktop app requests permission for each read.
                  </p>
                  {noVault ? (
                    <>
                      <p>
                        Select API credentials in Vault. Set Provider to {kind} and store the key in the protected
                        field.
                      </p>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          close()
                          go('Vault')
                        }}
                      >
                        Open Vault
                      </button>
                    </>
                  ) : (
                    <label className="field">
                      Vault account
                      <select
                        required
                        value={fields.itemId ?? ''}
                        onChange={(e) => update('itemId', e.target.value)}
                      >
                        <option value="">Select account</option>
                        {items.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              )}
            </>
          )}
        </fieldset>
        {error && (
          <p className="res-error" role="alert">
            {error}
          </p>
        )}
        <div className="res-actions">
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => {
              void session.current?.disconnect()
              if (review) {
                setReview(undefined)
                setError('')
              } else back()
            }}
          >
            <ArrowLeft />
            Back
          </button>
          <span className="grow" />
          {!noVault && (
            <button className="primary" disabled={busy || (kind === 'import' && !selection)}>
              {busy
                ? 'Working…'
                : review
                  ? review.prior
                    ? 'Save new version'
                    : 'Save to Company Drive'
                  : info.capabilities[0].external
                    ? 'Review read request'
                    : 'Preview'}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  )
}

function Assessment({
  rows,
  findings,
  edit,
  minutes,
  setMinutes,
}: {
  rows: string[][]
  findings: string
  edit: (s: string) => void
  minutes: string
  setMinutes: (s: string) => void
}) {
  const { count } = discover(rows)
  let savings = ''
  try {
    savings = estimate(count, minutes)
  } catch {
    savings = 'Check the estimate.'
  }
  return (
    <>
      <p className="res-caption">
        {count} nonempty rows after the heading. Only the reviewed assessment is saved. No records are imported and
        no work is assigned.
      </p>
      <label className="field">
        Proposed findings
        <textarea rows={8} maxLength={4000} required value={findings} onChange={(e) => edit(e.target.value)} />
      </label>
      <label className="field">
        Assumed net minutes saved per row (optional)
        <input
          type="number"
          min={0}
          max={1440}
          step=".01"
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
      </label>
      {savings && <p className="res-caption">{savings}</p>}
    </>
  )
}
