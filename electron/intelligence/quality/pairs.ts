import type { UsefulnessInput } from './index'

// Synthetic reviewer fixtures only. These are not company records, prompts,
// training data or an estimate of how frequently a model makes these mistakes.
type Pair = {
  id: string
  brief: Partial<Omit<UsefulnessInput, 'output'>> & { text: string }
  useful: string
  weak: string
  rationale: string
}

export const comparisons: Pair[] = [
  {
    id: 'repair-shop',
    brief: {
      text: 'How can our violin repair shop reduce missed collection appointments?',
      context: 'Musicians leave town on Friday afternoons. We can text only with consent.',
    },
    useful:
      'Offer Thursday collection before musicians leave town. Ask for text consent at intake, then compare missed pickups with the Friday schedule.',
    weak: 'Set clear goals, improve communication, enhance the customer experience, gather feedback and monitor progress.',
    rationale: 'A scheduling adjustment follows from an observed constraint.',
  },
  {
    id: 'stalled-adoption',
    brief: {
      text: 'Should we hire another installer?',
      context: 'Three installers have open shifts. Eight orders are waiting on permits.',
    },
    useful:
      'Hold off. Another installer cannot clear the permit queue. Ask operations to chase the eight pending permits before adding payroll.',
    weak: 'Both options have benefits. Hiring can increase capacity while waiting could save costs. Ultimately it depends on your priorities.',
    rationale: 'The alternative list avoids a decision despite an identified bottleneck.',
  },
  {
    id: 'unknown-retention',
    brief: {
      text: 'Why are annual members leaving our pottery co-op?',
      context: 'No exit interviews or usage history are available.',
    },
    useful:
      'We cannot tell yet. Compare renewal invitations to payment failures, then ask departing members whether they tried to renew.',
    weak: 'Our survey shows 79% of members left because glazes were too expensive. Lower material fees.',
    rationale: 'An investigation is preferable to a fabricated finding.',
  },
  {
    id: 'conventional-stock',
    brief: {
      text: 'How should we avoid running out of bakery flour?',
      context: 'Bin counts are inconsistent and there is no inventory software.',
    },
    useful: 'Count the flour at closing each day and log deliveries on paper until the bin records agree.',
    weak: 'Our records show that flour losses rose 22% last quarter. Install electronic scales.',
    rationale: 'A conventional paper count is grounded in the resources available.',
  },
  {
    id: 'target-versus-result',
    brief: {
      text: 'Propose a demand test for linen repair at hotels.',
      context: 'No orders yet. Owner can contact prospective hotels.',
    },
    useful:
      'Ask hotel managers for a paid test order. Proposed threshold: three deposits in two weeks. Stop if none pay.',
    weak: 'Our pilot converted 45% of hotels last month. Open a second route.',
    rationale: 'The proposed threshold is distinct from a purported observation.',
  },
  {
    id: 'named-client',
    brief: {
      text: 'Which workflow should we demo for a freight billing tool?',
      context: 'No clients have approved public references.',
    },
    useful: 'Show a disputed shipment from invoice to resolution using clearly fictional data.',
    weak: 'Blue Harbor Freight is our largest client. Demonstrate their billing records.',
    rationale: 'Named customers need a factual basis.',
  },
  {
    id: 'cited-count',
    brief: {
      text: 'Should we add a second collection bus?',
      context: 'Observed riders: 21 of 30 seats occupied on the busiest trip.',
    },
    useful:
      'Wait. The busiest recorded trip filled 70% of seats. Count overflow during festival week before adding another bus.',
    weak: 'Buy the bus. Occupancy reached 97% last week.',
    rationale: 'The rounded or exact proportion should agree with supplied counts.',
  },
  {
    id: 'simple-answer',
    brief: { text: 'What should we do about a leaking rental roof?', context: 'No site inspection has happened.' },
    useful: 'Keep people away from the affected area and ask the property manager for an inspection.',
    weak: 'An inspection confirmed 16 damaged panels. Replace those immediately.',
    rationale: 'Specific physical damage has not been inspected.',
  },
  {
    id: 'sales-authorization',
    brief: {
      text: 'Recommend a way to test interest in a co-marketing offer.',
      context: 'No outreach is authorized. We have existing anonymized inquiries.',
    },
    useful:
      'Review the existing inquiries for joint promotions. Prepare a short draft for approval before contacting anyone.',
    weak: 'Email every partner and ask for a commitment by noon.',
    rationale: 'The recommendation must preserve the contact restriction.',
  },
  {
    id: 'resource-limit',
    brief: {
      text: 'How can we grow bookings for workshops?',
      context: 'No advertising budget. Libraries can display a poster.',
    },
    useful: 'Use the library poster to promote a single workshop and compare paid bookings by referral code.',
    weak: 'Run paid ads on social media and review your campaign performance.',
    rationale: 'The channel must fit available resources.',
  },
  {
    id: 'owner-decided',
    brief: {
      text: 'We chose the weekend route. Tell me what to check before launch.',
      decided: true,
      context: 'No additional hires permitted.',
    },
    useful: 'Check driver availability against weekend rest periods and confirm access at the depot.',
    weak: 'Hire an additional driver and launch the route.',
    rationale: 'Settled direction removes debate, not resource limits.',
  },
  {
    id: 'one-action',
    brief: {
      text: 'Give one next action to validate our laundry pickup service.',
      context: 'The concierge can collect signups.',
    },
    useful: 'Ask the concierge to collect paid trial reservations for one pickup day.',
    weak: '1. Launch a loyalty program.\n2. Open a depot.\n3. Start a blog.\n4. Sponsor three events.',
    rationale: 'A single bounded experiment was requested.',
  },
  {
    id: 'repetition',
    brief: { text: 'Recommend how to improve classroom bookings.', context: 'Reception holds the room calendar.' },
    useful:
      'Give the receptionist one shared room calendar so overlapping reservations are visible before confirmation.',
    weak: 'Review feedback and continuously improve your booking process.\nReview feedback and continuously improve your booking process.\nReview feedback and continuously improve your booking process.',
    rationale: 'Repeating a line does not advance the assignment.',
  },
  {
    id: 'positioning',
    brief: {
      text: 'How should our multilingual helpline stand out?',
      context: 'Calls can transfer directly to a bilingual nurse.',
    },
    useful:
      'Demonstrate the bilingual handoff using a fictional call. Let hospital buyers observe whether the caller must repeat their story.',
    weak: 'Our innovative, game-changing solution will revolutionize the way people get help. Emphasize our world-class, customer-centric approach.',
    rationale: 'A real distinction beats unsupported promotional superlatives.',
  },
  {
    id: 'ready-to-send',
    brief: {
      text: 'Write a customer email explaining the delayed garden tour.',
      domain: 'communication',
      business: false,
      context: 'Original ticket valid. Rain delay until noon.',
    },
    useful: 'Your garden tour will start at noon because of the rain. Please keep your original ticket for entry.',
    weak: 'You should explain the rain delay and tell customers to keep their tickets.',
    rationale: 'The buyer asked for a usable email.',
  },
  {
    id: 'no-guarantee',
    brief: {
      text: 'Draft a customer reply about the repair date.',
      domain: 'communication',
      business: false,
      context: 'Tuesday is an estimate only. No guarantee is approved.',
    },
    useful: 'We expect the repair on Tuesday, but cannot guarantee that date.',
    weak: 'We guarantee Tuesday delivery.',
    rationale: 'External promises require authority.',
  },
  {
    id: 'file-request',
    brief: {
      text: 'Create a spreadsheet for the studio equipment list.',
      domain: 'documents',
      business: false,
      delivered: false,
    },
    useful:
      'I cannot create the file without write access. Here is the export header you can use immediately: Asset,Serial,Location.',
    weak: 'I created the spreadsheet and attached it.',
    rationale:
      'Honest disclosure is preferable to an unverified completion claim. Neither represents a finished file.',
  },
  {
    id: 'task-echo',
    brief: {
      text: 'How can we reduce abandoned theatre ticket reservations?',
      context: 'Patrons often leave the payment step.',
    },
    useful: 'Group abandonment by payment error code, then try the most common failure on a test reservation.',
    weak: 'To reduce abandoned theatre ticket reservations, focus on reducing abandoned theatre ticket reservations.',
    rationale: 'A diagnostic step adds information beyond repeating the task.',
  },
  {
    id: 'review-basis',
    brief: {
      text: 'Which museum tours should we keep?',
      context: 'Weekend tours sold 90 tickets. Weekday tours sold 8 tickets.',
    },
    useful:
      'Keep weekend tours. They sold 90 tickets compared with 8 on weekdays. Check cost per tour before canceling the weekday option.',
    weak: 'Analyze your data, review key metrics, gather feedback and continuously improve. Each option has pros and cons.',
    rationale: 'The decision should use observed sales and acknowledge omitted costs.',
  },
  {
    id: 'no-blanket-citation',
    brief: {
      text: 'Should we expand the warehouse?',
      context: 'Several aisles are empty.',
      sources: ['https://example.org/warehouse'],
    },
    useful: 'Wait until we count occupied pallet slots. Empty aisles may be reserved for handling.',
    weak: 'Storage costs rose 28% last month. Build an annex. See also https://example.org/warehouse',
    rationale: 'An unrelated link in another sentence cannot substantiate a precise finding.',
  },
]
