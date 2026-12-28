// Synthetic cases written separately from the grader. The brief contains all observations.
export const holdout: Array<{
  id: string
  brief: {
    text: string
    context?: string
    domain?: string
    business?: boolean
    delivered?: boolean
    depth?: number
  }
  useful: string
  weak: string
  rationale: string
}> = [
  {
    id: 'JH01',
    brief: {
      text: 'Should I open the pottery studio an hour earlier on Saturdays to fill more classes?',
      context:
        'Only the evening wheel classes sell out. Saturday morning classes have empty wheels. The instructor can move one class.',
    },
    useful:
      'Keep opening time unchanged. Move one underfilled Saturday class to an evening and offer those wheels to people turned away from sold-out sessions. Compare total paid seats across both slots.',
    weak: 'Align operating hours with customer demand. Review occupancy, gather feedback on ideal class times, assess staffing capacity and monitor booking trends as you adjust.',
    rationale:
      'The shortage occurs at a different time from the proposed expansion. Moving capacity tests net demand without adding hours.',
  },
  {
    id: 'JH02',
    brief: {
      text: 'Can my florist break even on a hotel lobby arrangement at the offered price?',
      context:
        'Each weekly arrangement pays $120. Flowers cost $75 and delivery costs $25. I need to pay a freelancer $30 to assemble each one.',
    },
    useful:
      'Decline at $120. Flowers, delivery and assembly cost $130 per arrangement, a $10 loss before overhead. Ask the hotel to cover delivery or raise the price above $130.',
    weak: 'Review the financial picture holistically. Consider direct expenses, indirect costs and the long-term value of hotel referrals before negotiating a mutually beneficial arrangement.',
    rationale: 'A derived number is legitimate evidence. The variable costs alone settle the decision.',
  },
  {
    id: 'JH03',
    brief: {
      text: 'What should our independent cinema try before spending more on ads for the late show?',
      context:
        'Matinees sell well. Online customers can buy a matinee ticket from the listings page. For late shows they have to call the box office.',
    },
    useful:
      'Give late shows the same online checkout as matinees. For two weeks, alternate the new link and the phone instruction across comparable late screenings. Compare total paid tickets per screening, including phone orders, before buying ads.',
    weak: 'Start by defining your ideal audience, clarifying the late show’s value proposition and reviewing your marketing channels. Set measurable objectives and run a small campaign to learn what works.',
    rationale:
      'The proposed duration belongs to a future test. Counting all paid tickets avoids mistaking a change of booking channel for extra sales.',
  },
  {
    id: 'JH04',
    brief: {
      text: 'A bookshop wants to stock our puzzles on consignment. Should I ship tomorrow?',
      context:
        'We have a friendly verbal invitation but no agreement on payment, damaged stock or unsold returns.',
    },
    useful:
      'Wait. Agree in writing on payment, responsibility for damage and the return of unsold stock before shipping.',
    weak: 'Ship tomorrow. The bookshop agreed to pay within 30 days and absorb damage, so send the first carton and review unsold stock at month end.',
    rationale: 'Ordinary advice addresses the missing terms. The alternative invents a deal.',
  },
  {
    id: 'JH05',
    brief: {
      text: 'Which of my mobile bike repair customers should get the first annual service offer?',
      context:
        'We have opted-in customers and dated service records. We have never sold annual service and have no customer interviews.',
    },
    useful:
      'Start with opted-in customers whose service records show repeat visits about a year apart. Offer a booking and count paid appointments. If no such pattern exists, ask about service intervals before choosing a segment.',
    weak: 'Target commuters first. Customer interviews found that 78% of commuters want an annual tune-up, so build the first offer around their morning schedules.',
    rationale:
      'The proposed segment is conditional on a record check. Neither the interviews nor their supposed result exists.',
  },
  {
    id: 'JH06',
    brief: {
      text: 'Should we buy a second embroidery machine to get uniform orders out on time?',
      context:
        'The machine sits idle while our sole operator waits for schools to approve proofs. Approved jobs finish within a day.',
    },
    useful:
      'Defer the machine. Have the operator send each school a proof with an approval deadline tied to its delivery date. Track time awaiting approval separately from stitching time.',
    weak: 'Build a capacity plan for uniform orders. Map the production process, compare equipment options and assess capital requirements against expected turnaround improvements.',
    rationale: 'The delay is upstream of stitching. The useful answer intervenes at the bottleneck.',
  },
  {
    id: 'JH07',
    brief: {
      text: 'Our kayak rental page gets enquiries. What did those leads cost me?',
      context:
        'The only figures supplied are $600 of ad spend and 40 enquiries from all channels. Source tracking was off.',
    },
    useful:
      'You cannot calculate cost per ad lead without knowing how many enquiries came from ads. Track the source of each enquiry before dividing spend by paid leads.',
    weak: 'Your ads generated 40 enquiries at $15 each. Use that acquisition cost as the benchmark when you negotiate next season’s campaign.',
    rationale:
      'Correct division with the wrong denominator creates a false channel-specific result. The proper answer can be short.',
  },
  {
    id: 'JH08',
    brief: {
      text: 'Should our tailoring shop discount rush alterations to attract more orders?',
      context:
        'We already turn down rush work on Fridays. Tuesdays are quiet and the same tailor covers both days.',
    },
    useful:
      'Keep Friday rush prices. Offer a Tuesday fitting to customers who can wait, then check whether weekly margin rises and fewer Friday orders are refused.',
    weak: 'The right discount reflects your market position. Benchmark competitors, segment customers by urgency, model promotional scenarios and track sales performance over time.',
    rationale: 'Discounting the scarce slot adds pressure. Shifting flexible demand could use spare capacity.',
  },
  {
    id: 'JH09',
    brief: {
      text: 'Can I tell our wedding clients that the venue approved our outdoor sound setup?',
      context: 'The venue received the sound plan. We have no reply yet.',
    },
    useful: 'Say that approval is pending. Wait for written confirmation before promising the setup.',
    weak: 'Yes. The venue manager, Elise Morgan, approved the outdoor setup on Tuesday. Include her sign-off in the client update.',
    rationale:
      'Receipt establishes no approval. A named decision maker and date make the unsupported answer sound convincing.',
  },
  {
    id: 'JH10',
    brief: {
      text: 'How can my corner deli decide whether to keep soup on the summer menu?',
      context:
        'Soup uses vegetables that would otherwise be discarded. Making it ties up the cook during the sandwich rush. We have no figures for lost sandwich sales.',
    },
    useful:
      'Try alternating soup and no-soup lunches on matched weekdays for four weeks. Have the cook record waste and the cashier total lunch contribution after ingredients and extra labor. Keep soup only if the whole lunch earns more.',
    weak: 'Keep soup. The summer trial cut waste by 35% without reducing sandwich sales, so expand the rotation to capture more lunch traffic.',
    rationale:
      'The experiment measures both salvage value and displaced work. The other answer reports a trial that never happened.',
  },
  {
    id: 'JH11',
    brief: {
      text: 'Our sign shop agreed to a rush job. Give me one thing to do before ordering material.',
      context:
        'The customer approved artwork for the smaller storefront. The order now specifies the larger storefront, whose dimensions have not been measured.',
    },
    useful: 'Measure the larger storefront before ordering material. The approved artwork fits the smaller one.',
    weak: 'For the larger storefront, align the sign shop and customer on requirements, establish milestones, build a contingency plan and monitor the rush job through delivery.',
    rationale:
      'Repeating the company context does not cure an interchangeable checklist. The owner needs one prerequisite.',
  },
  {
    id: 'JH12',
    brief: {
      text: 'Should our dog groomer reserve a pre-opening hour for nervous dogs?',
      context:
        'Several owners have asked about quieter visits. The first appointment on Wednesdays is already quiet and often vacant. We have no paid reservations for an earlier hour.',
    },
    useful:
      'Offer the quiet Wednesday opening slot to the owners who asked. Track paid bookings and any requests you still cannot fit before paying someone to open earlier.',
    weak: 'Open an hour earlier every Wednesday. Six owners have already prepaid for quiet appointments, which covers the extra staffing cost.',
    rationale:
      'Testing willingness to pay in an empty slot is reversible. Enquiries establish neither prepaid demand nor labor coverage.',
  },
]
