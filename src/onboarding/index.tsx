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
import './onboarding.css'

export { ProfileFields, OrganizationFields, ProviderFields, EnvironmentFields, profileSchema, orgSchema }
export { Picture } from './Picture'

const steps = [
  ['Welcome to RunOrgs', 'Create and manage businesses powered by autonomous AI employees.'],
  ["Let's set up your profile.", 'Your employees will use this information to identify you.'],
  ['Connect your intelligence.', 'Choose how your employees will access AI models.'],
  [
    'Where should your employees work?',
    'Employees use isolated computers to browse, research, create documents, and operate software.',
  ],
  ['Create your first organization.', 'Every organization has its own employees, resources, and operating rules.'],
  ['Build your team.', 'Choose an initial structure. You can change it at any time.'],
  ['How independently should your team operate?', 'Your policies and spending limits always apply.'],
  ['Connect your tools.', 'Choose the tools your employees can use. You can do this later.'],
  ['Review your organization.', 'Confirm your team and operating rules before creating the workspace.'],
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
    setup.data.template = setup.draft.employees.length > 0 ? 'Custom' : 'Startup'
    if (!setup.draft.employees.length) setup.draft.employees = teamFor('Startup')
  }
}

function Welcome({ enterDemo, start }: { enterDemo: () => void; start: () => void }) {
  const [explain, setExplain] = useState(false)
  return (
    <>
      <div className="ob-welcome">
        <Logo size={60} />
        <h1>{steps[0][0]}</h1>
        <p>{steps[0][1]}</p>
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
  const step = setup?.step ?? 0
  const draft = setup?.draft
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
    setDirection(target < step ? -1 : 1)
    setError('')
    setChoice(provider)
    update((w) => {
      changeStep(w, target, reviewing)
    })
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }

  async function create(explore = false) {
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
        const org = structuredClone(draft)
        org.name = org.name.trim()
        org.currency ||= 'USD'
        org.stage ||= 'Idea'
        org.timezone ||= current.owner.timezone || localZone
        org.settings = { ...defaultPolicy, ...org.settings, provider }
        prepareTeam(org.employees, org.timezone)
        const team = new Set(org.employees.map((e) => e.id))
        const departments = new Set(org.employees.map((e) => e.department))
        for (const { data } of org.integrations) {
          if (Array.isArray(data?.employees)) data.employees = data.employees.filter((id) => team.has(id))
          if (Array.isArray(data?.departments))
            data.departments = data.departments.filter((name) => departments.has(name))
        }
        initialize(org, current.owner)
        setMilestone('Saving your organization…')
        await installWorkspace({
          ...current,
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
    if (step === 2 && !skip && choice !== provider) {
      return setError('Save this connection or use “Skip for now” to continue with the demo.')
    }
    if (step === 3)
      update((w) => {
        w.environment = { ...defaultEnvironment, ...w.environment }
      })
    if (step === 4) {
      const identity = orgSchema.safeParse(draft)
      if (!identity.success) return setError(identity.error.issues[0].message)
      patchOrg(identity.data)
    }
    if (step === 5 && teamError(draft.employees)) return setError(teamError(draft.employees))
    if (step === 6 && policyError(draft.settings)) return setError(policyError(draft.settings))
    if (step === 8) {
      if (!orgSchema.safeParse(draft).success) return navigate(4, true)
      if (teamError(draft.employees)) return navigate(5, true)
      if (policyError(draft.settings)) return navigate(6, true)
      return void create()
    }

    if (skip && step === 2) {
      setChoice(demoProvider)
      update((w) => {
        w.prefs.provider = demoProvider
        changeStep(w, editing ? 8 : 3)
      })
      setError('')
      return
    }
    navigate(editing ? 8 : step + 1)
  }

  function cancel() {
    update((w) => {
      w.onboarding = undefined
    })
  }

  const title = step === 4 && !first ? 'Create an organization.' : steps[step]?.[0]
  const firstStep = first ? 1 : 4
  const stepIndex = Math.max(1, step - firstStep + 1)
  return (
    <div className="ob-root">
      <header className="ob-top" data-mac={window.desktop?.platform === 'darwin'}>
        {!!step && (
          <>
            <span className="ob-brand">
              <Logo size={22} /> RunOrgs
            </span>
            <div
              className="ob-progress"
              role="progressbar"
              aria-label="Organization setup"
              aria-valuemin={1}
              aria-valuenow={stepIndex}
              aria-valuemax={9 - firstStep}
            >
              <span style={{ width: (stepIndex / (9 - firstStep)) * 100 + '%' }} />
            </div>
            {!first && (
              <button type="button" className="ob-link" onClick={cancel}>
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
          <Welcome start={() => navigate(1)} enterDemo={() => void create(true)} />
          {error && <p role="alert">{error}</p>}
        </>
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
              {title}
            </h1>
            <p className="ob-subtitle">{steps[step]?.[1]}</p>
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
            {step === 2 && (
              <ProviderFields
                onSelect={(name) => {
                  setError('')
                  setChoice(name)
                }}
              />
            )}
            {step === 3 && <EnvironmentFields />}
            {step === 4 && (
              <OrganizationFields
                value={{ ...draft, timezone: draft.timezone || ws.owner.timezone }}
                onChange={patchOrg}
                preview
              />
            )}
            {step === 5 && (
              <Team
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
            {step === 7 && (
              <Connections
                org={draft}
                value={draft.integrations}
                onChange={(integrations) => patchOrg({ integrations })}
              />
            )}
            {step === 8 && <Review org={draft} provider={provider} edit={(target) => navigate(target, true)} />}
            <div className="ob-actions">
              {error && <p role="alert">{error}</p>}
              <div className="row">
                {step > firstStep || first || editing ? (
                  <button className="ob-link" type="button" onClick={() => navigate(editing ? 8 : step - 1)}>
                    <ArrowLeft /> Back
                  </button>
                ) : (
                  <button type="button" className="ob-link" onClick={cancel}>
                    Back
                  </button>
                )}
                <span className="grow" />
                {(step === 2 || step === 7) && (
                  <button type="button" className="ob-link" onClick={() => advance(true)}>
                    Skip for now
                  </button>
                )}
                <button type="button" className="primary" onClick={() => advance()}>
                  {step === 8 ? 'Create organization' : editing ? 'Return to review' : 'Continue'}
                  {step !== 8 && <ArrowRight />}
                </button>
              </div>
            </div>
          </motion.div>
        </main>
      )}
    </div>
  )
}
