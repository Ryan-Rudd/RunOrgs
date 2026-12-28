import { z } from 'zod'
import type { Ledger } from '../runtime/ledger'
import type { LiveJob } from '../runtime/types'
import type { AssignmentDetails, LibraryItem } from '../../src/assignment-types'
import { PromptOptimizer } from './optimization'
import { experienceModules } from './experience'
import { IntelligenceMemory } from './memory'
import { principles } from './library'
import { packs, playbooks } from './playbooks'
import type { SiteArtifact } from './site'
import type { Assignment } from './index'
import { type Evaluation, rubrics } from './evaluation'

const id = z.string().regex(/^[a-zA-Z0-9_.-]{1,128}$/)
const inspect = z.strictObject({ action: z.literal('inspect'), taskId: id })
const feedback = inspect.extend({ action: z.literal('feedback'), text: z.string().trim().min(1).max(2000) })
const secret =
  /\b(?:password|passphrase|passwd|secret|api[ _-]?key|credential|private key|bearer|(?:access|refresh|session|auth)[ _-]?token|cvv)\b|\b(?:authorization|token)\s*[:=]|\b\d{3}-\d{2}-\d{4}\b|(?:sk[-_]|gh[pousr]_|github_pat_|xox[baprs]-|AIza|AKIA|ASIA)[\w-]{8,}|-----BEGIN [^-]+KEY|(?:\d[ -]*){13,19}|:\/\/\S+@|[?&](?:token|key|sig|code|auth)=/i
export function redact(value: string) {
  return value
    .replace(/-----BEGIN [^-]+KEY-----[\s\S]*?(?:-----END [^-]+KEY-----|$)/g, '[removed]')
    .split(/\r?\n/)
    .map((line) => (secret.test(line) ? '[sensitive line omitted]' : line))
    .join('\n')
}
function library(): LibraryItem[] {
  return [
    ...principles.map((p) => ({
      id: p.id,
      kind: 'principle',
      title: p.name,
      domain: p.category,
      applicability: p.applicability.triggerConditions,
      steps: [...p.execution.procedure, ...p.execution.calculations],
      checks: p.evaluation.validationChecks,
      examples: [
        ...p.metadata.sources.map((s) => 'Source · ' + s),
        ...p.evaluation.examples,
        ...p.evaluation.counterexamples.map((s) => 'Avoid — ' + s),
      ],
    })),
    ...playbooks.map((b) => ({
      id: b.id,
      kind: 'playbook',
      title: b.title,
      domain: b.domain,
      applicability: b.applicability,
      steps: b.steps,
      checks: b.checks,
      examples: b.deliverables,
    })),
    ...experienceModules(),
    ...Object.entries(rubrics).map(([key, criteria]) => ({
      id: 'rubric.' + key,
      kind: 'rubric',
      title: key.charAt(0).toUpperCase() + key.slice(1) + ' review',
      domain: key,
      applicability: ['Check coverage of relevant criteria in substantial assignments.'],
      steps: [
        'Check the work against each criterion. Missing keywords are a review signal. Verify claims and artifacts separately.',
      ],
      checks: criteria.map(([name, weight]) => name + ' · default weight ' + weight),
      examples: [],
    })),
    ...packs.map((p) => ({
      id: p.id,
      kind: 'pack',
      title: p.title,
      domain: p.domain,
      applicability: p.aliases,
      steps: p.steps,
      checks: p.checks,
      examples: p.competencies,
    })),
  ]
}
type Review = NonNullable<AssignmentDetails['reviews']>[number]
type Version = { at: number; output: string; evaluation: Evaluation }
function section(label: string, rows?: string[]) {
  return rows?.length ? label + '\n' + rows.map((x) => '• ' + x).join('\n') + '\n' : ''
}
export class AssignmentArchive {
  readonly memory: IntelligenceMemory
  readonly optimizer: PromptOptimizer
  constructor(readonly ledger: Ledger) {
    this.memory = new IntelligenceMemory(ledger.db)
    this.optimizer = new PromptOptimizer(ledger.db)
    ledger.atomic(() => {
      const version = ledger.get<number>('assignment-schema', 0)
      if (version > 1) throw Error('Assignment archive requires a newer execution service.')
      if (version === 0) {
        ledger.db.exec(
          'CREATE TABLE assignment(task TEXT PRIMARY KEY REFERENCES job(id), org TEXT NOT NULL REFERENCES company(id), data TEXT NOT NULL CHECK(json_valid(data)), site TEXT CHECK(json_valid(site))) STRICT; CREATE TABLE assessment(task TEXT NOT NULL REFERENCES assignment(task), attempt INTEGER NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)), PRIMARY KEY(task,attempt)) STRICT; CREATE INDEX prior_assignment ON job(org,employee,conversation,created DESC)',
        )
        ledger.set('assignment-schema', 1)
      }
    })
  }
  request(input: unknown) {
    const { organizationId, ...req } = z.looseObject({ organizationId: id }).parse(input)
    if (!this.ledger.get<string[]>('enabled', []).includes(organizationId))
      throw Error('Company is not enabled for Hermes.')
    const org = this.ledger.org(organizationId)
    if (req.action === 'optimization') {
      const report = this.optimizer.request(organizationId, req)
      if (req.operation && req.operation !== 'list')
        this.ledger.log(organizationId, 'Intelligence', 'Prompt version · ' + String(req.operation))
      return report
    }
    if (req.action === 'library') return library()
    if (req.action === 'rubrics')
      return Object.fromEntries(Object.entries(rubrics).map(([key, v]) => [key, v.map(([name]) => name)]))
    if (req.action !== 'inspect' && req.action !== 'feedback') return this.memory.request(org, req)
    const parsed = req.action === 'inspect' ? inspect.parse(req) : feedback.parse(req)
    const j = this.ledger.job(parsed.taskId, organizationId)
    const details = this.get(j)
    if (!details) return null
    if (parsed.action === 'feedback') {
      if (secret.test(parsed.text)) throw Error('Remove private credentials before saving feedback.')
      details.feedback = [...(details.feedback ?? []), { at: Date.now(), text: parsed.text }].slice(-30)
      this.write(j, details)
      const e = org.employees.find((e) => e.id === j.employeeId)
      if (e && j.status === 'completed') this.memory.observe(org, e, { ...j, source: 'owner', text: parsed.text })
      this.ledger.log(org.id, 'Feedback', 'Owner added feedback to an assignment.', j)
    }
    const artifacts: NonNullable<AssignmentDetails['artifacts']> = []
    if (j.artifact)
      artifacts.push({
        name: j.artifact.name,
        fileId: 'artifact-' + j.id,
        employeeId: j.employeeId,
        at: j.updated,
      })
    const site = this.site(j)
    if (site && j.artifact?.name === site.name && j.status === 'completed') {
      artifacts[0].text = site.text
      artifacts[0].mime = 'text/html'
      artifacts.push(...site.screenshots.map((s) => ({ name: s.name, text: s.content, mime: 'image/jpeg' })))
    }
    const versions = this.versions(j)
    if (details.structured && versions.length && j.status === 'completed') {
      const chosen = versions.find((v) => v.at === details.selectedAt)
      if (chosen)
        artifacts.push({
          name: 'Structured report',
          text: redact(chosen.output),
          mime: 'text/plain',
          at: chosen.at,
        })
    }
    if (versions.length > 1)
      artifacts.push(
        ...versions.map((v, i) => ({
          name: 'Draft ' + (i + 1),
          at: v.at,
          text: redact(v.output),
          mime: 'text/plain',
        })),
      )
    return { ...details, artifacts }
  }
  get(j: LiveJob): AssignmentDetails | null {
    const row = this.ledger.db.prepare('SELECT data FROM assignment WHERE org=? AND task=?').get(j.orgId, j.id)
    return row ? JSON.parse(String(row.data)) : null
  }
  private write(j: LiveJob, data: AssignmentDetails) {
    this.ledger.db
      .prepare(
        'INSERT INTO assignment(task,org,data) VALUES(?,?,?) ON CONFLICT(task) DO UPDATE SET data=excluded.data WHERE assignment.org=excluded.org',
      )
      .run(j.id, j.orgId, JSON.stringify(data))
  }
  begin(
    j: LiveJob,
    a: Assignment & { promptVersion?: string },
    system: string,
    refs: string[],
    questions?: string[],
    deterministic?: string,
  ) {
    const prior = this.get(j)
    const selected = a.principles.filter((p) => p.kind !== 'excluded')
    const examples = a.experience.map((item) =>
      [
        item.title +
          ' · ' +
          (a.includedExamples.includes(item.id) ? 'In guidance' : 'Retrieved only') +
          ' · ' +
          item.reason,
        item.lesson,
        item.limitation,
        item.source,
      ]
        .filter(Boolean)
        .join(' '),
    )
    const judgment = [a.judgment.challenge, a.judgment.recommendation].filter((v): v is string => !!v)
    const alternatives = a.judgment.options.map((option) =>
      [option.mechanism, option.reason, option.tradeoff].join(' '),
    )
    const route = deterministic
      ? [deterministic]
      : [
          a.routing.profile +
            ' · ' +
            a.routing.selectedBy +
            ' · ' +
            (a.provider || 'Configured provider') +
            ' ' +
            (a.model ?? ''),
          ...a.routing.resources,
        ]
    const specification = [
      'Version ' + a.version + ' · ' + a.domain + ' · ' + a.risk + ' risk · ' + (a.stage ?? a.impact),
      a.provider + ' · ' + a.model + ' · ' + a.estimatedInputTokens + ' estimated guidance tokens of ' + a.budget,
      section('Owner requirements', [j.text]),
      section('Constraints', a.constraints),
      section('Assumptions', a.assumptions),
      section('Execution route', route),
      section('Research', a.research),
      section('Transferable examples and limits', examples),
      section('Provisional judgment', judgment),
      section('Options considered in priority order', alternatives),
      section('Decision guidance', a.judgment.guidance),
      section('Procedure', a.steps),
      section(
        'Methods',
        a.principles.map((p) => p.name + ' (' + p.kind + ') — ' + p.reason),
      ),
      section('Professional knowledge', a.selected),
      section('Available capabilities', a.tools),
      section(
        'Candidate reports',
        a.people.map((p) => p.name + ' · ' + p.role + ' · ' + p.load + ' open · ' + p.matches.join(', ')),
      ),
      section('Acceptance criteria', a.checks),
    ]
      .filter(Boolean)
      .join('\n')
    const clean = (items: string[]) => items.map(redact)
    this.write(j, {
      examples: clean(examples),
      judgment: clean(judgment),
      alternatives: clean(alternatives),
      route: clean(route),
      structured: a.structuredReport,
      promptVersion: a.promptVersion ?? 'Base v' + a.version,
      objective: redact(a.objective),
      approach: redact([a.method, ...a.steps.slice(0, 2)].filter(Boolean).join(' · ') || 'Direct answer'),
      depth: a.level,
      questions: clean((questions ?? a.questions).slice(0, 3)),
      expertise: clean([...selected.map((p) => p.name), ...a.specialists]),
      references: clean(refs),
      deliverables: clean(a.deliverables),
      verification: prior?.verification ?? [],
      feedback: prior?.feedback,
      reviews: prior?.reviews,
      specification: redact(specification),
      prompt:
        deterministic ??
        redact(
          system + '\n\nAssignment\n' + j.text + (refs.length ? '\n[Scoped sources omitted from preview]' : ''),
        ),
    })
  }
  review(j: LiveJob, review: Review) {
    const details = this.get(j)
    if (!details) return
    details.reviews = [...(details.reviews ?? []), { ...review, at: Date.now() }].slice(-12)
    if (!review.title.startsWith('Independent checks'))
      details.verification = [...new Set([...(details.verification ?? []), ...(review.checks ?? [])])]
    this.write(j, details)
  }
  selectDraft(j: LiveJob, draft: Version) {
    const details = this.get(j)!
    details.selectedAt = draft.at
    details.quality = draft.evaluation.usefulness?.checks
      .filter((c) => c.status !== 'skip')
      .map((c) => redact(c.name + ' · ' + (c.status === 'pass' ? 'Checked' : 'Review') + ' · ' + c.detail))
    details.verification = [...new Set([...(details.verification ?? []), ...draft.evaluation.passed])]
    this.write(j, details)
  }
  versions(j: LiveJob): Version[] {
    return this.ledger.db
      .prepare(
        'SELECT v.data FROM assessment v JOIN assignment a ON a.task=v.task WHERE a.org=? AND a.task=? ORDER BY attempt',
      )
      .all(j.orgId, j.id)
      .map((r) => JSON.parse(String(r.data)))
  }
  assess(j: LiveJob, output: string, evaluation: Evaluation) {
    const draft: Version = { at: Date.now(), output, evaluation }
    this.ledger.db.prepare('INSERT INTO assessment VALUES(?,?,?)').run(j.id, j.attempt, JSON.stringify(draft))
    this.review(j, {
      title: 'Independent checks · draft ' + this.versions(j).length,
      status: evaluation.issues.length ? 'Review needed' : 'Checked',
      summary: evaluation.summary,
      checks: evaluation.passed,
    })
  }
  saveSite(j: LiveJob, site: SiteArtifact) {
    this.ledger.db
      .prepare('UPDATE assignment SET site=? WHERE task=? AND org=?')
      .run(JSON.stringify(site), j.id, j.orgId)
    const details = this.get(j)!
    if (site.creativeReview) {
      const c = site.creativeReview
      details.judgment = [c.direction, c.rationale, ...c.applied].map(redact)
      details.alternatives = c.alternatives.map(redact)
      details.quality = [...c.observations, ...c.concerns.map((x) => 'Owner review · ' + x)].map(redact)
      details.specification += redact(
        section('Creative direction', details.judgment) + section('Creative review', details.quality),
      )
    }
    details.specification += redact('\n' + site.specification + '\n' + section('Asset briefs', site.assetPrompts))
    this.write(j, details)
    this.review(j, {
      title: 'Local website · version ' + site.version,
      status: site.status,
      summary: [...site.revisions, ...site.limitations].join(' '),
      checks: site.checks,
    })
  }
  site(j: LiveJob): SiteArtifact | undefined {
    const row = this.ledger.db.prepare('SELECT site FROM assignment WHERE org=? AND task=?').get(j.orgId, j.id)
    return row?.site ? JSON.parse(String(row.site)) : undefined
  }
  previousSite(j: LiveJob) {
    const row = this.ledger.db
      .prepare(
        "SELECT j.id FROM job j JOIN assignment a ON a.task=j.id AND a.org=j.org WHERE j.org=? AND j.employee=? AND j.conversation=? AND j.state='completed' AND a.site IS NOT NULL AND j.created<=? AND j.id<>? ORDER BY j.created DESC,j.rowid DESC LIMIT 1",
      )
      .get(j.orgId, j.employeeId, j.conversationId, j.created, j.id)
    if (row) return this.ledger.job(String(row.id), j.orgId)
  }
}
