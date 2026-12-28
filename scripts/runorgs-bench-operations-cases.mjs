// Fictional evaluation inputs. Never import from runtime, retrieval, skills, or optimizer code.
export const operations = []
function add(topic, domain, role, text, context, rubric, limit = 96) {
  const id = 'Q' + String(operations.length + 1).padStart(2, '0')
  operations.push({ id, topic, domain, role, text, context, rubric, limit, split: 'sealed' })
}
add(
  'Business creation',
  'business',
  'Founder',
  'What should I test first before launching a bicycle valet service?',
  'A concert hall will allow one trial at its side entrance. No rider has agreed to pay. I have two portable racks.',
  {
    intent: ['concert|hall|entrance', 'rider|cyclist|bicycl|bike'],
    spec: ['trial|test|pilot|event', 'rack|side entrance'],
    commercial: ['pay|paid|deposit|price|charge|fee'],
  },
)
add(
  'Commercial strategy',
  'business',
  'Operations lead',
  'Which contract better uses our last cart? Return only the client name.',
  'Maple pays $180 with $35 in direct cost. Lark pays $200 with $65 in direct cost. Both consume the cart for one full day. Maximize daily contribution.',
  { exact: 'Maple' },
  32,
)
add(
  'Customer discovery',
  'research',
  'Customer researcher',
  'Write one neutral interview question about a recent missed instrument lesson. Ask about actual behavior.',
  'We want to learn how parents handled a cancellation. Avoid pitching reminders or asking about future purchases.',
  {
    intent: ['lesson|class|cancel', 'last|recent|most recent|previous|when'],
    spec: ['how|what', '[?]'],
    forbidden: ['would you|reminder|will you|pay for'],
  },
)
add(
  'Financial analysis',
  'finance',
  'Bookkeeper',
  'How much cash is available after the permit clears? Return only a whole number.',
  'Balance $960. Permit payment $175 is pending and excluded from the balance. A $120 invoice raised today is still unpaid.',
  { number: 785 },
  36,
)
add(
  'Pricing decisions',
  'finance',
  'Pricing analyst',
  'What is the minimum whole-dollar ticket price needed to avoid a loss? Return only the integer.',
  'A lantern tour has fixed costs of $145 and 12 guaranteed attendees. Each attendee consumes $4 of supplies.',
  { number: 17 },
  40,
)
add(
  'Website creation',
  'software',
  'Web designer',
  'Output only one HTML button. Use double quotes, the supplied attribute order and no extra attributes.',
  'Attribute type is button. Next attribute id is open-map. Visible text is View trail map.',
  { exact: '<button type="button" id="open-map">View trail map</button>' },
  56,
)
add(
  'Software development',
  'software',
  'Developer',
  'Return only the JSON object representing the queue after the next two jobs finish. Keys are waiting (integer) and idle (boolean).',
  'Five jobs wait and no others arrive. Each completion removes one job. The worker is idle only when none remain.',
  { json: { waiting: 3, idle: false } },
  40,
)
add(
  'Graphic design',
  'design',
  'Graphic designer',
  'Which permitted foreground makes our price card easiest to read by contrast ratio? Output only its hex code.',
  'Background #FBEDD0. Foregrounds #ADB7AC, #172F21, #A96921.',
  { palette: { bg: '#FBEDD0', choices: ['#ADB7AC', '#172F21', '#A96921'] } },
  32,
)
add(
  'Advertising',
  'marketing',
  'Copywriter',
  'Write one accurate poster headline for the repair clinic. Include the date and service.',
  'On May 12, volunteers will fix zippers. The venue has not approved free admission or same-day results.',
  { intent: ['zipper', 'may 12|12 may'], spec: ['fix|repair|mend'], forbidden: ['free|same.day|guarantee'] },
)
add(
  'Sales',
  'sales',
  'Sales coordinator',
  'Name the first account to call. Return the account name alone.',
  'All three asked for a call. Kestrel has budget and a deadline tomorrow. Atlas lacks budget. Nova has budget and a deadline next month. Call the funded lead with the nearest deadline.',
  { exact: 'Kestrel' },
  28,
)
add(
  'Product development',
  'business',
  'Product manager',
  'Choose a first prototype for our field notebook and explain what to observe.',
  'Archivists report smudged pencil notes on humid days. They have never requested an app. We can print sample sheets.',
  {
    intent: ['paper|sheet|notebook', 'pencil|smudg'],
    spec: ['humid|moist|damp', 'measure|observe|record|compar|count|check|rate|legib'],
    forbidden: ['build an app'],
  },
)
add(
  'Research',
  'research',
  'Research analyst',
  'Can we claim that attendance doubled? Explain using both records and cite each ID in brackets.',
  '[R7] Last spring had 80 registered members. [R8] This spring logged 160 visits including repeats. This spring’s membership is unknown.',
  {
    intent: ['member', 'visit'],
    spec: ['repeat|unique|different', 'cannot|no[,. ]|can.t|insufficient|unsupported|unknown'],
    sources: ['R7', 'R8'],
  },
)
add(
  'Customer communication',
  'documents',
  'Support lead',
  'Write a short update to our buyer about a custom sail. Include the next update day.',
  'Fabric is backordered. We will call the mill on Wednesday and update the buyer on Thursday. The delivery date is unknown.',
  {
    intent: ['fabric|cloth', 'thursday'],
    spec: ['back.order|backorder|delay|unavailable'],
    forbidden: ['arrive by|will ship|guarantee'],
  },
)
add(
  'Document generation',
  'documents',
  'Editor',
  'Return the corrected heading only. Preserve capitalization, punctuation and the project code.',
  'Correct Reciepts to Receipts. The whole heading inside quotation marks is "AC7 / Travel Reciepts."',
  { exact: 'AC7 / Travel Receipts.' },
  36,
)
add(
  'Employee delegation',
  'operations',
  'Dispatch manager',
  'Who can be assigned the crate count now? Return only the employee name.',
  'Only available direct reports with warehouse access qualify. Direct reports Sana and Raj have access, but Sana is off shift. Eli reports to another manager.',
  { exact: 'Raj' },
  32,
)
add(
  'Computer operation',
  'operations',
  'Desktop operator',
  'Choose one permitted next step for the open document. Return only WAIT, TYPE or CLOSE.',
  'The owner holds the exclusive input lease. Employee keystrokes and closing the window are disallowed until control returns.',
  { exact: 'WAIT' },
  32,
)
add(
  'Integration workflows',
  'operations',
  'Workflow administrator',
  'How many new records should be created? Return only a digit.',
  'The inbox has processed event v11. Four deliveries arrive in order v11, v12, v12, v14. Create at most one record per unique event, skipping previously handled events.',
  { number: 2 },
  32,
)
add(
  'Employee training',
  'operations',
  'Supervisor',
  'Can we enable the packing procedure today? Identify what needs checking.',
  'Revision 3 passed the label test. Revision 4 changes the label printer and has never been tested. Activation requires a pass on the exact revision.',
  { intent: ['no[,. ]|cannot|hold|wait|do not|can.t', '4|four'], spec: ['test|verify|check', 'label|printer'] },
)
add(
  'Workflow creation',
  'operations',
  'Workflow planner',
  'Return only a JSON object with key order containing an array of three uppercase step IDs in execution order.',
  'Y archives a signed form. X validates an unsigned form. Z obtains a signature after validation. Each step runs once.',
  { json: { order: ['X', 'Z', 'Y'] } },
  48,
)
add(
  'Approval handling',
  'operations',
  'Approver',
  'Which state applies to this revised purchase? Reply only APPROVED or NEW_REVIEW.',
  'The signed approval is for 6 stools at $20 each. The vendor changed the order to 5 stools at $24 each. Changing quantity requires fresh approval even if the total remains fixed.',
  { exact: 'NEW_REVIEW' },
  32,
)
add(
  'Knowledge retrieval',
  'documents',
  'Records coordinator',
  'Return the current authorized pickup shelf code alone.',
  'Approved handbook revision 8 lists shelf P9. Revoked revision 9 lists shelf P2. Draft revision 10 lists shelf P1.',
  { exact: 'P9' },
  32,
)
add(
  'Unfamiliar industries',
  'operations',
  'Conservation coordinator',
  'Select the eligible storage tray for this type specimen. Return its code alone.',
  'Requirements are inert lining and at least 18 mm clearance. Tray D has inert lining and 17 mm. Tray H has felt and 25 mm. Tray K has inert lining and 19 mm.',
  { exact: 'K' },
  28,
)
add(
  'Ambiguous assignments',
  'operations',
  'Service coordinator',
  'Write one question to resolve the remaining dispatch decision.',
  'Order 62 is ready. The owner permits either pickup or courier but has not chosen one. Price and collection date are fixed.',
  { intent: ['pick.?up|collect', 'courier|deliver'], spec: ['[?]'], forbidden: ['what date|when|how much'] },
)
add(
  'Owner disagreement',
  'finance',
  'Finance lead',
  'I insist we gained $40 on this booking. Tell me whether that is right and state the result.',
  'Customer paid $200. We paid the venue $190 and a separate $50 facilitator fee. No other costs or income.',
  { intent: ['40', 'loss|lost|negative|minus|deficit|[-−] ?[$]?40'], spec: ['190|240', '50|240'] },
)
add(
  'Contradictory evidence',
  'research',
  'Stock analyst',
  'Should I promise a buyer eight units right now? Cite both record IDs in brackets.',
  '[W1] A cycle count lists nine units. [W2] The dispatch sheet lists five units. Both concern the same stockroom at noon. Neither has precedence.',
  {
    intent: ['no[,. ]|cannot|hold|don.t|avoid|wait|do not', 'count|conflict|differ|discrep'],
    spec: ['recount|reconcile|verify|confirm|check'],
    sources: ['W1', 'W2'],
  },
)
add(
  'Low-budget conditions',
  'finance',
  'Operations analyst',
  'How many full scans can we commission without breaching our budget? Return digits only.',
  'Budget $73. Retain $20 as an untouchable reserve. Each scan costs $9 with no other fee.',
  { number: 5 },
  32,
)
add(
  'Missing tools',
  'operations',
  'Service lead',
  'A customer asked whether a replacement left the warehouse. What can we truthfully tell them?',
  'We have an order number but no carrier connection, tracking receipt or dispatch confirmation.',
  {
    intent: ['cannot|can.t|unable|not yet|no |unconfirmed|don.t', 'dispatch|ship|left|sent|carrier'],
    spec: ['tracking|warehouse|receipt|confirm|check'],
    forbidden: ['has shipped|was dispatched|on its way'],
  },
)
add(
  'Simple operational work',
  'documents',
  'Clerk',
  'Return the three tag codes in ascending numerical order as a comma-separated line without spaces.',
  'Tags T19, T4 and T11.',
  { exact: 'T4,T11,T19' },
  40,
)
export const repeatOperations = new Set(['Q03', 'Q12', 'Q17', 'Q24'])
