import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, FolderOpen, Settings2, ShieldCheck } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { Connections } from '../resources/Integrations'
import { newOrg, type Org, type Workspace } from '../model'
import { update, useApp, installWorkspace, open, importWorkspace, toast } from '../store'
import { demo, initialize } from '../simulation'
import { Logo, Dialog } from '../ui'
import { OrganizationFields, ProfileFields } from './identity'
import { ProviderFields, demoProvider } from './providers'
import { EnvironmentFields, defaultEnvironment } from './environment'
import { profileSchema, orgSchema, policyError } from './validation'
import { Team } from './team'
import { teamFor, teamError, prepareTeam } from './templates'
import { Autonomy } from './autonomy'
import { defaultPolicy } from './policy'
import { Review } from './review'
import { localZone } from './options'
import { ExecutionEnvironment, HermesSetup, type Destination } from '../runtime/Setup'
import { createHermesOrganization } from './live'
import { useRemoteHost } from './runtime-types'
import { QuickSetup } from './QuickSetup'
import { Modes, Access } from './modes'
import { Interview } from '../business/founder/Interview'
import { founderDraft } from '../business/founder/plan'
import { briefSchema, type Brief } from '../business/founder/schema'
import './onboarding.css'

export { ProfileFields, OrganizationFields, ProviderFields, EnvironmentFields, profileSchema, orgSchema }
export { Picture } from './Picture'

const steps = [
  ['Welcome to RunOrgs', 'Create and manage businesses powered by autonomous AI employees.'],
  ["Let's set up your profile.", 'Your employees will use this information to identify you.'],
  ['Choose an AI model', 'Set a default for your employees. You can change it for each company later.'],
  [
    'Where should your employees work?',
    'Employees use isolated computers to browse, research, create documents, and operate software.',
  ],
  ['Create your first organization.', 'Every organization has its own employees, resources, and operating rules.'],
  ['Build your team.', 'Choose an initial structure. You can change it at any time.'],
  ['How independently should your team operate?', 'Your policies and spending limits always apply.'],
  ['Connect your tools.', 'Choose the tools your employees can use. You can do this later.'],
  ['Review your organization.', 'Confirm your team and operating rules before creating the workspace.'],
  ['What would you like to do?', 'Start with a goal, or choose a workspace mode directly.'],
  ['Set up Hermes Agent', 'Hermes powers the employees that operate your organizations.'],
]

function patchOrg(patch: Partial<Org>) {
  update((w) => {
    if (w.onboarding) Object.assign(w.onboarding.draft, patch)
  })
}

function changeStep(w: Workspace, step: number, reviewing = false) {
  const setup = (w.onboarding ??= { step, draft: newOrg() })
  setup.step = step
  setup.data = { ...setup.data, reviewing }
  if (step === 4) {
    setup.draft.timezone ||= w.owner.timezone || localZone
    setup.draft.stage ||= 'Idea'
    setup.draft.currency ||= 'USD'
  }
  if (step === 5 && !setup.data.template) {
    const hermes = setup.draft.settings.execution === 'hermes'
    const template = hermes ? 'Founding team' : 'Startup'
    setup.data.template = setup.draft.employees.length > 0 ? 'Custom' : template
    if (!setup.draft.employees.length)
      setup.draft.employees = teamFor(template).map((e) => (hermes ? { ...e, schedule: 'On demand' } : e))
  }
}

function Welcome({ enterDemo, start }: { enterDemo: () => void; start: () => void }) {
  const [explain, setExplain] = useState(false)
  return (
    <>
      <div className="ob-welcome">
        <Logo size={60} />
        <h1>{steps[0][0]}</h1>
        <p>
          {window.desktop
            ? steps[0][1]
            : 'Explore simulated organizations in this browser. Use RunOrgs Desktop to run Hermes employees.'}
        </p>
        <button type="button" className="primary" onClick={start}>
          Get started <ArrowRight />
        </button>
        <button type="button" className="ob-welcome-demo" onClick={() => setExplain(true)}>
          Explore a demo workspace
        </button>
        <button type="button" className="ob-welcome-import" onClick={() => void importWorkspace()}>
          <FolderOpen size={15} />
          Open an existing workspace
        </button>
      </div>
      <footer className="ob-foot">
        <button type="button" onClick={() => open('settings')}>
          <Settings2 size={14} /> Settings
        </button>
        <span />
        <button type="button" onClick={() => open('privacy')}>
          <ShieldCheck size={14} /> Privacy
        </button>
      </footer>
      {explain && (
        <Dialog
          title="Explore a demo workspace"
          width={440}
          onClose={() => setExplain(false)}
          description="Explore four organizations as their owner. Employees, conversations, approvals and computer sessions are simulated locally. No emails are sent or purchases made."
        >
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => setExplain(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                setExplain(false)
                enterDemo()
              }}
            >
              Enter demo workspace
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}

export function Onboarding() {
  const ws = useApp((s) => s.ws)
  const setup = ws.onboarding
  const first = !ws.ready
  const desktop = !!window.desktop
  const rawStep = setup?.step ?? 0
  const live = setup?.data?.mode === 'hermes'
  const step = desktop && rawStep && !setup?.data?.mode ? 9 : live && rawStep === 2 ? 3 : rawStep
  const remote = useRemoteHost(live && step === 3)
  const mode = setup?.data?.mode
  const destination = String(setup?.data?.destination || 'local') as Destination
  const host = remote ? 'server' : 'local'
  const [busy, setBusy] = useState(false)
  const flow = live
    ? [9, 10, 3, ...(first ? [1] : []), 4, 5, 6, 7, 8]
    : mode === 'demo'
      ? [9, ...(first ? [1] : []), 4, 5, 6, 7, 8]
      : first
        ? [1, 2, 3, 4, 5, 6, 7, 8]
        : [4, 5, 6, 7, 8]
  const position = flow.indexOf(step)
  const next = flow[position + 1] ?? 8
  const previous = flow[position - 1] ?? 0
  const draft = setup?.draft
  const interviewing = step === 9 && setup?.data?.interview === true
  const planned = step === 9 && !!draft?.founder
  function initialBrief(): Brief {
    try {
      const saved = briefSchema.safeParse(JSON.parse(String(setup?.data?.answers || 'null')))
      if (saved.success) return saved.data
    } catch {
      /* An unfinished interview can be restarted. */
    }
    return (
      draft?.founder?.brief || {
        idea: draft?.description || '',
        name: draft?.name,
        existing: setup?.data?.existing === true,
      }
    )
  }
  function interview(visible: boolean, existing?: boolean, answers?: Brief) {
    update((w) => {
      const s = w.onboarding
      if (!s) return
      if (!s.draft.founder && existing !== undefined && s.data?.existing !== existing)
        s.data = { ...s.data, answers: '' }
      s.data = {
        ...s.data,
        interview: visible,
        existing: existing ?? !!s.data?.existing,
        ...(answers ? { answers: JSON.stringify(answers) } : {}),
      }
    })
  }
  function plan(brief: Brief) {
    if (!draft) return
    const nextDraft = founderDraft(draft, brief, true)
    update((w) => {
      const s = w.onboarding
      if (!s) return
      s.draft = nextDraft
      s.data = { ...s.data, template: 'Custom', interview: false, answers: JSON.stringify(brief) }
    })
  }
  const shortcut = (live || planned) && !!setup?.data?.quick
  const quick =
    desktop && (shortcut || (step === 9 && !interviewing && !planned && !mode && !setup?.data?.advanced))
  function toggleQuick(enabled: boolean) {
    setError('')
    update((w) => {
      const setup = w.onboarding
      if (!setup) return
      setup.data = { ...setup.data, quick: enabled, advanced: true }
      if (enabled && !setup.draft.description) setup.draft.description = setup.draft.objective || ''
    })
  }
  const editing = !!setup?.data?.reviewing
  const heading = useRef<HTMLHeadingElement>(null)
  const [error, setError] = useState('')
  const [milestone, setMilestone] = useState('')
  const [direction, setDirection] = useState(1)
  const provider = String(ws.prefs.provider || demoProvider)
  const [choice, setChoice] = useState(provider)
  const reduce = useReducedMotion() || document.documentElement.dataset.motion === 'reduce'
  const committing = useRef(false)

  function navigate(target: number, reviewing = false) {
    setDirection(flow.indexOf(target) < position ? -1 : 1)
    setError('')
    setChoice(provider)
    setBusy(false)
    update((w) => {
      changeStep(w, target, reviewing)
    })
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }

  function setDestination(value: Destination) {
    update((w) => {
      if (w.onboarding) w.onboarding.data = { ...w.onboarding.data, destination: value }
    })
  }

  function choose(value: Destination | 'demo') {
    const real = value !== 'demo'
    setError('')
    setBusy(false)
    setDirection(1)
    update((w) => {
      const current = w.onboarding
      if (!current) return
      current.data = { ...current.data, mode: real ? 'hermes' : 'demo', destination: real ? value : 'local' }
      current.draft.settings.execution = real ? 'hermes' : 'demo'
      current.draft.demo = false
      delete current.draft.settings.provider
      if (real) current.draft.integrations = []
      changeStep(w, real ? 10 : first ? 1 : 4)
    })
  }

  async function create(explore = false, simple = false) {
    if (committing.current) return
    committing.current = true
    setError('')
    setMilestone(explore ? 'Opening the demonstration…' : 'Preparing employee profiles…')
    try {
      const current = useApp.getState().ws
      if (explore && !current.ready) {
        const seeded = demo()
        await installWorkspace({
          ...seeded,
          prefs: { ...current.prefs, ...seeded.prefs },
          providers: current.providers,
        })
      } else if (draft) {
        const source =
          simple && !draft.employees.length
            ? founderDraft(draft, { name: draft.name.trim(), idea: draft.description || '' })
            : draft
        if (simple) {
          const issue = teamError(source.employees)
          if (issue) return setError(issue + ' Open More options to edit your team.')
        }
        const org =
          live || simple ? createHermesOrganization(source, current.owner.timezone) : structuredClone(draft)
        if (!live && !simple) {
          org.name = org.name.trim()
          org.currency ||= 'USD'
          org.stage ||= 'Idea'
          org.timezone ||= current.owner.timezone || localZone
          org.settings = {
            ...defaultPolicy,
            ...org.settings,
            provider: mode === 'demo' ? demoProvider : provider,
            execution: 'demo',
          }
          prepareTeam(org.employees, org.timezone)
          const team = new Set(org.employees.map((e) => e.id))
          const departments = new Set(org.employees.map((e) => e.department))
          for (const { data } of org.integrations) {
            if (Array.isArray(data?.employees)) data.employees = data.employees.filter((id) => team.has(id))
            if (Array.isArray(data?.departments))
              data.departments = data.departments.filter((name) => departments.has(name))
          }
          initialize(org, current.owner)
        }
        setMilestone('Saving your organization…')
        await installWorkspace({
          ...current,
          owner:
            simple && !current.owner.name.trim()
              ? { ...current.owner, name: 'Owner', timezone: current.owner.timezone || localZone }
              : current.owner,
          ready: true,
          onboarding: undefined,
          active: org.id,
          tabs: [...current.tabs, org.id],
          orgs: [...current.orgs, org],
        })
        toast('Organization created.')
      }
    } catch {
      setError('Couldn’t save this workspace. Check available storage and try again. Your setup is still here.')
    } finally {
      committing.current = false
      setMilestone('')
    }
  }

  function advance(skip = false) {
    if (!draft) return navigate(1)
    if (step === 1) {
      const profile = profileSchema.safeParse(ws.owner)
      if (!profile.success) return setError(profile.error.issues[0].message)
      update((w) => {
        w.owner.name = w.owner.name.trim()
        w.owner.preferred = w.owner.preferred?.trim()
        w.owner.email = w.owner.email?.trim()
        w.owner.timezone ||= localZone
        w.owner.language ||= 'English'
      })
    }
    if (!live && step === 2 && !skip && choice !== provider) {
      return setError('Save this connection or use “Skip for now” to continue with the demo.')
    }
    if (!live && step === 3)
      update((w) => {
        w.environment = { ...defaultEnvironment, ...w.environment }
      })
    if (step === 4) {
      const identity = orgSchema.safeParse(draft)
      if (!identity.success) return setError(identity.error.issues[0].message)
      patchOrg(identity.data)
    }
    if (step === 5 && teamError(draft.employees)) return setError(teamError(draft.employees))
    if (!live && step === 6 && policyError(draft.settings)) return setError(policyError(draft.settings))
    if (step === 8) {
      if (!orgSchema.safeParse(draft).success) return navigate(4, true)
      if (teamError(draft.employees)) return navigate(5, true)
      if (!live && policyError(draft.settings)) return navigate(6, true)
      return void create()
    }

    if (!live && skip && step === 2) {
      setChoice(demoProvider)
      update((w) => {
        w.prefs.provider = demoProvider
        changeStep(w, editing ? 8 : 3)
      })
      setError('')
      return
    }
    navigate(editing ? 8 : next)
  }

  function cancel() {
    update((w) => {
      w.onboarding = undefined
    })
  }

  const title =
    live && step === 3
      ? 'Where should your employees run?'
      : live && step === 7
        ? 'Connect services'
        : step === 4 && !first
          ? 'Create an organization.'
          : steps[step]?.[0]
  const subtitle =
    mode === 'demo' && step === 4
      ? 'Employees and computers in this organization will be simulated.'
      : live && step === 3
        ? 'Choose execution infrastructure. You can configure cloud access later.'
        : live && step === 6
          ? 'Choose the level of oversight for work proposed by Hermes.'
          : live && step === 7
            ? 'Choose who can request tools and delegate work.'
            : steps[step]?.[1]
  const stepIndex = Math.max(1, position + 1)
  const total = step === 9 ? (first ? 9 : 8) : flow.length
  return (
    <div className="ob-root">
      <header className="ob-top" data-mac={window.desktop?.platform === 'darwin'}>
        {!!step && (
          <>
            <span className="ob-brand">
              <Logo size={22} /> RunOrgs
            </span>
            {!quick && (
              <div
                className="ob-progress"
                role="progressbar"
                aria-label="Organization setup"
                aria-valuemin={1}
                aria-valuenow={stepIndex}
                aria-valuemax={total}
              >
                <span style={{ width: (stepIndex / total) * 100 + '%' }} />
              </div>
            )}
            {desktop && !quick && !interviewing && (live || planned) && !editing && (
              <button type="button" disabled={busy} className="ob-link" onClick={() => toggleQuick(true)}>
                Quick setup
              </button>
            )}
            {!first && (quick || !(live || planned) || editing || interviewing) && (
              <button disabled={busy} type="button" className="ob-link" onClick={cancel}>
                Cancel
              </button>
            )}
          </>
        )}
      </header>
      {milestone ? (
        <div className="ob-welcome" role="status">
          <Logo size={48} />
          <p>{milestone}</p>
        </div>
      ) : !draft || !step ? (
        <>
          <Welcome start={() => navigate(desktop ? 9 : 1)} enterDemo={() => void create(true)} />
          {error && <p role="alert">{error}</p>}
        </>
      ) : quick ? (
        <QuickSetup
          draft={draft}
          change={patchOrg}
          create={() => void create(false, true)}
          more={() => toggleQuick(false)}
          back={() => (shortcut ? toggleQuick(false) : first ? navigate(0) : cancel())}
          onBusy={setBusy}
          error={error}
        />
      ) : (
        <main className="ob-body" key={step}>
          <motion.div
            className="ob-step"
            data-step={step}
            initial={reduce ? false : { opacity: 0.2, x: 18 * direction }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.21, ease: [0.22, 1, 0.36, 1] }}
            onChange={() => {
              if (error) setError('')
            }}
          >
            <h1 ref={heading} tabIndex={-1}>
              {interviewing ? 'Founder interview' : planned ? 'Where should your employees run?' : title}
            </h1>
            <p className="ob-subtitle">
              {interviewing
                ? 'Answer what you know. We’ll leave gaps open for research.'
                : planned
                  ? 'Choose a live workspace. Your team stays idle until you submit work.'
                  : subtitle}
            </p>
            {interviewing && (
              <Interview
                initial={initialBrief()}
                onExit={() => interview(false)}
                onChange={(b) => interview(true, undefined, b)}
                onComplete={plan}
              />
            )}
            {step === 9 && !interviewing && (
              <Modes
                first={first}
                planned={planned}
                start={(existing) => interview(true, existing)}
                choose={(choice) => {
                  if (choice === 'demo' && first) {
                    void create(true)
                    return
                  }
                  choose(choice)
                }}
              />
            )}
            {step === 10 && (
              <HermesSetup
                onInstalling={setBusy}
                onDemo={() => choose('demo')}
                onRemote={() => {
                  setDestination('server')
                  navigate(3)
                }}
              />
            )}
            {live && step === 3 && <ExecutionEnvironment selected={destination} onSelect={setDestination} />}
            {step === 1 && (
              <ProfileFields
                value={ws.owner}
                onChange={(patch) =>
                  update((w) => {
                    Object.assign(w.owner, patch)
                  })
                }
              />
            )}
            {!live && step === 2 && (
              <ProviderFields
                onSelect={(name) => {
                  setError('')
                  setChoice(name)
                }}
              />
            )}
            {!live && step === 3 && <EnvironmentFields />}
            {step === 4 && (
              <OrganizationFields
                value={{ ...draft, timezone: draft.timezone || ws.owner.timezone }}
                onChange={patchOrg}
                preview
              />
            )}
            {step === 5 && (
              <Team
                org={draft}
                hermes={live}
                employees={draft.employees}
                current={String(setup?.data?.template || 'Custom')}
                onChange={(employees, template) =>
                  update((w) => {
                    const progress = w.onboarding
                    if (!progress) return
                    progress.draft.employees = employees
                    if (template) progress.data = { ...progress.data, template }
                  })
                }
              />
            )}
            {step === 6 && <Autonomy org={draft} onChange={patchOrg} />}
            {live && step === 7 && <Access org={draft} onChange={patchOrg} />}
            {!live && step === 7 && (
              <Connections
                org={draft}
                value={draft.integrations}
                onChange={(integrations) => patchOrg({ integrations })}
              />
            )}
            {step === 8 && (
              <Review
                org={draft}
                provider={mode === 'demo' ? demoProvider : provider}
                edit={(target) => navigate(target, true)}
              />
            )}
            {!interviewing && (
              <div className="ob-actions">
                {error && <p role="alert">{error}</p>}
                <div className="row">
                  {step === 9 && !planned && desktop ? (
                    <button
                      className="ob-link"
                      type="button"
                      onClick={() =>
                        update((w) => {
                          if (w.onboarding)
                            w.onboarding.data = { ...w.onboarding.data, advanced: false, mode: '', quick: false }
                        })
                      }
                    >
                      Back to quick setup
                    </button>
                  ) : planned ? (
                    <button type="button" className="ob-link" onClick={() => interview(true)}>
                      Edit founder brief
                    </button>
                  ) : position > 0 || first || editing ? (
                    <button
                      className="ob-link"
                      type="button"
                      disabled={busy}
                      onClick={() => navigate(editing ? 8 : previous)}
                    >
                      <ArrowLeft /> Back
                    </button>
                  ) : (
                    <button disabled={busy} type="button" className="ob-link" onClick={cancel}>
                      Back
                    </button>
                  )}
                  <span className="grow" />
                  {live && step === 10 && (
                    <button type="button" disabled={busy} className="ob-link" onClick={() => advance(true)}>
                      Set up later
                    </button>
                  )}
                  {!live && (step === 2 || step === 7) && (
                    <button type="button" className="ob-link" onClick={() => advance(true)}>
                      Skip for now
                    </button>
                  )}
                  {step !== 9 && (
                    <button
                      type="button"
                      className="primary"
                      disabled={busy}
                      onClick={() => {
                        if (live && step === 3 && destination !== host) setDestination(host)
                        advance()
                      }}
                    >
                      {step === 8
                        ? 'Create organization'
                        : editing
                          ? 'Return to review'
                          : live && step === 3 && destination !== host
                            ? remote === undefined
                              ? 'Use configured service'
                              : remote
                                ? 'Use self-hosted service'
                                : 'Continue locally'
                            : 'Continue'}
                      {step !== 8 && <ArrowRight />}
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </main>
      )}
    </div>
  )
}
