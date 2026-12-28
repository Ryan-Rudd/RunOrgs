import { expertise, unfamiliarRole } from './packs'
import { selectBook } from './select'
import { applyWorkflow, specificationOnly } from './workflows'
import type { Assignment, WorkPlan } from './schema'

export { playbooks } from './registry'
export { packs } from './packs'
export { domains, bookSchema, packSchema } from './schema'
export type { Assignment, WorkPlan, Playbook, SpecialistPack } from './schema'

function direct(): WorkPlan {
  return {
    title: 'Direct assignment',
    objective: 'Make only the requested change or give the requested answer.',
    steps: ['Locate the target and apply the requested change.'],
    deliverables: ['Requested result'],
    checks: ['Verify the exact result and preserve unrelated behavior.'],
    questions: [],
    research: [],
    specialists: [],
    avoid: [],
    selected: [],
  }
}

/** Returns curated procedures only. Owner text and retrieved material remain
 * in their original lower-trust channels and never become system instructions. */
export function planWork(input: Assignment): WorkPlan {
  const depth = Number.isFinite(input.depth) ? Math.min(5, Math.max(1, Math.round(input.depth))) : 1
  if (depth === 1) return direct()
  const book = selectBook(input)
  const experts = expertise(input, book?.domain)
  const plan: WorkPlan = {
    title: book?.title ?? 'Professional assignment',
    objective:
      book?.standards[0] ??
      'Complete the requested work using the applicable professional standard and available evidence.',
    steps: book
      ? [...book.steps]
      : [
          'Confirm the reader, expected output and constraints. Use an approved example or governing specification before producing the work.',
        ],
    deliverables: book ? [...book.deliverables] : ['Requested work product and verification evidence'],
    checks: book
      ? [...book.checks]
      : ['Check the result against the request, source evidence and any applicable standard.'],
    questions: [],
    research: book ? [...book.research] : [],
    specialists: book?.specialists.slice(0, depth === 2 ? 1 : 3) ?? [],
    avoid: book ? [...book.avoid] : [],
    selected: [...(book ? [book.id] : []), ...experts.map((p) => p.id)],
  }
  if (book) applyWorkflow(plan, input, book)
  if (input.expertise !== false && depth >= 3 && unfamiliarRole(input)) {
    plan.research.unshift(
      'Retrieve approved role notes and prior work. Verify unfamiliar terms, required qualifications, tools and standards against current primary sources where authorized.',
    )
    plan.steps.unshift(
      'Map the assigned role to this job’s decision, inputs, competencies, expected artifact and verification method. Mark missing expertise and escalate consequential uncertainties.',
    )
    plan.checks.push(
      'Separate verified professional requirements from working assumptions. Offer reusable sourced guidance for review.',
    )
  }
  let priorityIndex = 1
  for (const pack of experts) {
    if (input.preferred?.includes(pack.id)) plan.steps.splice(priorityIndex++, 0, ...pack.steps)
    else plan.steps.push(...pack.steps)
    if (depth >= 3) plan.checks.push(...pack.checks)
  }
  if (book && depth >= 3 && !specificationOnly(book, input.text)) {
    plan.checks.push(...book.standards, ...book.completion)
    plan.steps.push(...book.failure, ...book.revision)
  }
  if (/\b(?:do not delegate|work alone|no delegation)\b/i.test(input.text)) plan.specialists = []
  if (depth >= 4 && plan.specialists.length > 1) {
    plan.steps.push(
      'Keep work with one qualified employee unless a separate skill or independent check changes the result. Consider existing responsibilities, tool access, permission, knowledge, workload, past results, cost and deadline.',
      'For each authorized handoff, give the direct report a distinct output, verified inputs from its predecessor, acceptance test, cost and time limit. Cancel blocked dependents and avoid duplicate or recursive assignments.',
    )
  }
  if (depth >= 5)
    plan.checks.push(
      'Seek an independent check of the highest-impact decision. Record dissent, unresolved risks and owner review before release.',
    )
  if (/\b(?:no questions|use your (?:own )?judgment|make reasonable assumptions)\b/i.test(input.text))
    plan.questions = []
  if (
    /\b(?:offline only|no research|do not research|no browsing|provided (?:data|sources) only)\b/i.test(input.text)
  )
    plan.research = []
  plan.specialists = [...new Set(plan.specialists)]
  return plan
}
