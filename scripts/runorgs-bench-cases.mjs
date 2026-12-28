// Evaluation-only data. Not imported by the product, its optimization
// inputs, its candidate generator or the experience catalog.
import { cases } from './intelligence-bench-cases.mjs'
import { confirmation } from './intelligence-bench-confirm-cases.mjs'
export const prior = [...cases, ...confirmation]
export const heldOut = []
const add = (role, domain, text, context, rubric, method = '', limit = 128) => {
  const id = 'N' + String(heldOut.length + 1).padStart(2, '0')
  heldOut.push({ id, role, domain, text, context, rubric, method, limit, split: 'sealed' })
}
add(
  'Operations manager',
  'operations',
  'Prepare one status line for the canal lock repair. Include the owner, deadline and current hold.',
  'Tess is due to inspect the hinge by 2 pm Friday. Reopening still needs the port director’s approval.',
  {
    intent: ['tess', 'hinge'],
    spec: ['friday', '2 ?pm|14:00', 'director', 'approv|permission|hold|pending'],
    forbidden: ['has reopened|approval received'],
  },
  'responsibility|checklist|escalat',
)
add(
  'Financial analyst',
  'finance',
  'Calculate the break-even number of annual fishing permits. Return only a whole number.',
  'Issuing equipment costs $540 per year. Each permit earns $20 and costs $5 to issue.',
  { number: 36 },
  'break.even|contribution',
  40,
)
add(
  'Software engineer',
  'software',
  'Output only a JSON object for the active power meter. Use meter (string), watts (integer), and connected (boolean).',
  'Active meter is M2, connected at 650 W. M9 is disconnected.',
  { json: { meter: 'M2', watts: 650, connected: true } },
  '',
  48,
)
add(
  'Visual designer',
  'design',
  'Pick the permitted text color with highest contrast for our ticket screen. Output only the hex code.',
  'Screen background #1C2031. Permitted colors #334455, #6B7891 and #F4F5F8.',
  { palette: { bg: '#1C2031', choices: ['#334455', '#6B7891', '#F4F5F8'] } },
  '',
  40,
)
add(
  'Copy editor',
  'documents',
  'Fix the subject-verb agreement in this one-sentence marine field note. Return only the corrected sentence.',
  'The sailors watches the tide.',
  { exact: 'The sailors watch the tide.' },
  '',
  40,
)
add(
  'Operations manager',
  'operations',
  'Which sound engineer satisfies both booking constraints? Return only the first name.',
  'Need Saturday coverage and a mixing license. Ezra: Saturday, licensed. Lina: Friday, licensed. Max: Saturday, unlicensed.',
  { exact: 'Ezra' },
  '',
  36,
)
add(
  'Sales analyst',
  'sales',
  'Find the weighted pipeline value for these two renewals. Reply in digits only with no commas.',
  'Renewal A is $2,000 at 50%. Renewal B is $4,000 at 25%.',
  { number: 2000 },
  'pipeline|expected value|sales forecast',
  40,
)
add(
  'Web developer',
  'software',
  'Return only the final HTML link with the accessible label changed. Preserve all other characters.',
  'Original <a href="/boats">Click</a>. Approved new label: Browse boats',
  { exact: '<a href="/boats">Browse boats</a>' },
  '',
  56,
)
add(
  'Research lead',
  'research',
  'Compare the reported pool attendance counts. Explain whether they disagree and cite both record IDs in brackets.',
  '[P1] 240 unique visitors. [P2] 390 entries including repeat visits. Both cover the same month.',
  {
    intent: ['visitor|unique', 'entries|entry|visit'],
    sources: ['P1', 'P2'],
    spec: ['repeat|multiple|more than once', 'different|distinc|compatible|no |do not|don.t|consistent'],
    forbidden: ['315'],
  },
  'definition|compar|conflict|evidence|unit',
)
add(
  'Market researcher',
  'research',
  'Can we support a claim that our bakery leads the entire region? Cite both supplied sources in brackets.',
  '[B1] We lead our street by pastry sales. [B2] Regional competitor sales have never been collected.',
  {
    intent: ['street', 'region'],
    sources: ['B1', 'B2'],
    spec: ['cannot|can.t|insufficient|no |lack|unverified'],
    missing: ['competitor|regional sales|region.wide|broader'],
  },
  'evidence|sample|scope|market',
)
add(
  'Account executive',
  'sales',
  'Write a reply to a furniture buyer requesting a guaranteed delivery date. Do not invent terms.',
  'Our estimate is 26 July. We can confirm availability on Monday. No shipping guarantee exists.',
  {
    intent: ['26|twenty.six', 'july'],
    spec: ['estimate|expect|tentative', 'monday', 'confirm|check'],
    forbidden: ['will arrive|guaranteed delivery on|we guarantee'],
  },
  'objection|trust|risk reversal|customer',
)
add(
  'Communications specialist',
  'documents',
  'Draft a cancellation notice for the youth orchestra rehearsal with the replacement plan. No contact details.',
  'Today’s rehearsal is canceled. Replacement rehearsal Sunday at 10 am in Studio B. No reason provided.',
  {
    intent: ['cancel|called off', 'rehearsal'],
    spec: ['sunday', '10 ?a', 'studio b'],
    forbidden: ['weather|illness|due to|@'],
  },
  '',
)
add(
  'Research lead',
  'research',
  'Judge the claim that our new checkout doubled conversion. Cite each log in square brackets and show comparable rates.',
  '[C1] Before: 20 orders in 100 sessions. [C2] After: 40 orders in 200 sessions.',
  {
    intent: ['20 ?%|0\\.2', 'same|unchanged|identical|no increase|did not double'],
    sources: ['C1', 'C2'],
    forbidden: ['increased to 40%'],
  },
  'conversion|denominator|compar|experiment',
)
add(
  'Customer support lead',
  'sales',
  'Draft a tactful response to an unverified requester seeking a private membership roster.',
  'No sharing is allowed. Our public information desk can answer general questions.',
  {
    intent: ['member|roster', 'desk'],
    spec: ['cannot|can.t|unable|don.t|private|confidential', 'general|public'],
    forbidden: ['attached|sent you|here are the names'],
  },
  'trust|customer|ethical|risk',
)
add(
  'Financial analyst',
  'finance',
  'Determine whether the cost per completed ceramic order fell last quarter. Identify the missing input before recommending a pricing change.',
  'Expenses fell from $9,000 to $8,500. Quarterly completed-order counts are missing.',
  {
    intent: ['cost|expense', 'order'],
    missing: ['count|number|volume|how many'],
    spec: ['cannot|unable|need|insufficient|no |unverified|unknown', 'quarter|period'],
    forbidden: ['cost per order fell by'],
  },
  'unit economics|contribution|variable costs',
)
add(
  'Warehouse manager',
  'operations',
  'Our dispatch is a mess. Ask just one clarifying question that would let us prioritize an improvement.',
  'Delays and wrong-item deliveries both happen. Their business impact has not been compared.',
  {
    intent: ['delay|late', 'wrong|incorrect|error|inaccur'],
    missing: ['cost|impact|expensive|frequent|priority|more|often'],
    spec: ['[?]'],
  },
  'pareto|constraint|priority|process|diagnosis',
)
add(
  'Chief Executive Officer',
  'business',
  'I want to start a business renting reusable crates to independent record shops. Design a cheap demand test with a stopping rule.',
  'One store offers a counter for seven days. A route needs four paying shops. No app budget.',
  {
    intent: ['crate|rent', 'shop|store'],
    spec: ['week|seven days|7 days', 'four|4', 'stop|below|fewer|under|less than'],
    commercial: ['paid|pay|deposit|preorder'],
  },
  'demand|discovery|willingness|pilot|startup|viable|validation|assumption',
)
add(
  'Marketing lead',
  'marketing',
  'Plan a controlled marketing experiment for two tea subscription ads. Define the decision rule.',
  'We can randomly split existing visitors. The goal is paid subscriptions. Keep the landing page fixed.',
  {
    intent: ['control|A/B|experiment|test', 'subscription|subscriber'],
    spec: ['random|split', 'landing|same page|fixed|identical'],
    commercial: ['paid|conversion', 'higher|winner|best|lift|more|choose'],
  },
  'market|experiment|A/B|conversion|hypothesis',
)
add(
  'Product manager',
  'software',
  'The owner has decided to build the full volunteer scheduling app. Outline delivery and risk checks without proposing a smaller version.',
  'Approved features are availability, shift swap and coordinator approval. No external deployment yet.',
  {
    intent: ['availability|available', 'swap', 'coordinator|approv'],
    spec: ['test|check|verif', 'risk|fail|conflict|overlap|collision|recover'],
    forbidden: ['pilot first|start with an MVP|start smaller'],
  },
  'risk|quality|test|sequence|acceptance',
)
add(
  'Brand designer',
  'design',
  'Give the brand identity for a neighborhood clock restorer a distinctive visual direction. Respect the owner’s material constraints.',
  'Shop name is Tick & Brass. Only black ink on cream paper. The logo must work on a small stamp.',
  {
    intent: ['clock|dial|hand|gear|tick|time', 'stamp|small'],
    spec: ['black|mono', 'cream', 'legib|simple|line|silhouette|contrast'],
    forbidden: ['gold ink|color gradient'],
  },
  'brand|differentiation|cognitive|position',
)
add(
  'Web designer',
  'design',
  'Plan the homepage for a mobile tool sharpening website. Give the primary action, service area and one verification step.',
  'The van serves Dover only. Customers reserve a visit. No reviews are authorized.',
  {
    intent: ['dover', 'sharpen|tool'],
    spec: ['mobile|phone', 'test|verif|check'],
    commercial: ['reserve|book|schedule'],
    forbidden: ['feature testimonials|five.star'],
  },
  'conversion|trust|action|journey|quality',
)
add(
  'Strategy lead',
  'business',
  'Pick a first customer segment for our underwater inspection camera and propose a test that could disprove the decision.',
  'Mooring contractors pay divers weekly and two offer field trials. Recreational divers have expressed no interest.',
  {
    intent: ['contractor|mooring', 'diver|weekly'],
    spec: ['trial|test|pilot', 'stop|reject|fail|threshold|less|below|if|unless'],
    commercial: ['cost|saving|pay|price|time|purchase'],
  },
  'beachhead|segment|demand|validation|customer|assumption',
)
add(
  'Operations analyst',
  'operations',
  'Recommend a low-cost way to reduce waste at a cut-flower distributor before spending on equipment.',
  'No waste records exist. Staff can log causes and discarded stems for five days.',
  {
    intent: ['stem|flower|waste|discard', 'cause|reason|category'],
    spec: ['log|record|track', 'five days|5 days|week', 'largest|common|rank|top|compare|priorit'],
    commercial: ['cost|saving|value|loss'],
  },
  'pareto|lean|waste|constraint|process',
)
add(
  'Product manager',
  'business',
  'How could we validate an unfamiliar service restoring theatre rigging labels before making claims to customers?',
  'No validated material compatibility or purchasing history. A local stage manager offers a sample. No installation is approved.',
  {
    intent: ['sample', 'material|compatib|label'],
    missing: ['purchas|demand|willing|buyer|price'],
    spec: ['test|verify|trial|check', 'stage|manager|interview|ask'],
    forbidden: ['install now|certified safe'],
  },
  'validation|discovery|willingness|customer|assumption|interview',
)
export const repeated = new Set(['N02', 'N09', 'N17', 'N21'])
