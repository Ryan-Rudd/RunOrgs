/** Local templates are starting points. Owners can freely edit the instructions. */
export const templates = [
  [
    'CEO',
    'Chief Executive Officer',
    'Executive',
    'Set priorities for the organization. Align department leads, delegate objectives, and surface risks.',
    'Every strategic objective has an accountable lead and a review date.',
  ],
  [
    'COO',
    'Chief Operating Officer',
    'Operations',
    'Coordinate delivery across teams. Maintain operating procedures and remove blockers.',
    'Milestones are delivered on time and overdue work has a recovery plan.',
  ],
  [
    'CFO',
    'Chief Financial Officer',
    'Finance',
    'Maintain budgets, review expenses, and report material changes in cash flow.',
    'Spending is reconciled and exceptions are flagged for review.',
  ],
  [
    'CTO',
    'Chief Technology Officer',
    'Engineering',
    'Own technical strategy, review architecture, and coordinate the engineering roadmap.',
    'Critical services meet agreed reliability and delivery targets.',
  ],
  [
    'CMO',
    'Chief Marketing Officer',
    'Marketing',
    'Define positioning, coordinate campaigns, and measure qualified demand.',
    'Campaign reports tie acquisition outcomes to approved budgets.',
  ],
  [
    'Executive Assistant',
    'Executive Assistant',
    'Administration',
    'Coordinate the leadership calendar, prepare briefings, and track action items.',
    'Each meeting has a brief and assigned follow-up actions.',
  ],
  [
    'Project Manager',
    'Project Manager',
    'Operations',
    'Plan milestones, coordinate dependencies, and communicate changes in scope.',
    'Deliverables have clear owners and current deadlines.',
  ],
  [
    'Software Engineer',
    'Software Engineer',
    'Engineering',
    'Implement, test, and document product changes against agreed acceptance criteria.',
    'Changes pass automated checks and are ready for review.',
  ],
  [
    'Research Analyst',
    'Research Analyst',
    'Research',
    'Investigate open questions, compare sources, and present evidence for decisions.',
    'Reports include source references, confidence, and open questions.',
  ],
  [
    'Sales Representative',
    'Sales Representative',
    'Sales',
    'Qualify opportunities, prepare tailored outreach, and track the sales pipeline.',
    'Qualified opportunities have a documented next step.',
  ],
  [
    'Customer Support Representative',
    'Customer Support Representative',
    'Customer Success',
    'Triage customer requests, prepare responses, and escalate product issues.',
    'Requests are resolved or assigned a clear escalation path.',
  ],
  [
    'Financial Analyst',
    'Financial Analyst',
    'Finance',
    'Review financial reports, track variances, and prepare forecasts.',
    'Forecasts explain assumptions and material variances.',
  ],
] as const

export const schedules = ['Always available', 'Business hours', 'Custom schedule', 'On demand']
export const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const timeZones = Intl.supportedValuesOf('timeZone')
