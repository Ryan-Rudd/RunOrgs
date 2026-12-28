// Independent confirmation panel. Do not reuse the original panel for
// validating changes prompted by the initial study.
export const confirmation = []
function add(id, domain, text, context, intent, spec, forbidden = [], sources = []) {
  confirmation.push({
    id,
    domain,
    text,
    context,
    rubric: { intent, spec, forbidden, sources: sources.length ? sources : undefined },
    split: 'confirmation',
    limit: 144,
  })
}
add(
  'F01',
  'finance',
  'Choose the stronger ferry pass offer by monthly contribution. Give both totals.',
  'Weekday: 70 buyers paying $30 each with $12 variable cost. Anytime: 45 buyers paying $50 each with $18 variable cost. Fixed expenses equal.',
  ['anytime'],
  ['1,?260', '1,?440'],
)
add(
  'F02',
  'finance',
  'Compute the month-end cash shortfall and propose a single way to bridge it.',
  'Opening cash $6,200. Client payments $3,100 this month, $2,000 next month. Wages $7,400 and rent $2,700 are due this month.',
  ['800', 'short|deficit|negative|gap'],
  ['negotia|delay|defer|advance|credit|loan|accelerat|collect|arrange|payment plan'],
)
add(
  'F03',
  'finance',
  'Does the one-day book fair booth break even? Give break-even units and expected profit or loss.',
  'Rent $630. Book price $22, variable cost $8. Forecast 40 sales.',
  ['45', '70'],
  ['loss|short|negative|lose|below|deficit'],
)
add(
  'F04',
  'finance',
  'Estimate the missing annual revenue required to cover this additional animal shelter hire at the current contribution margin.',
  'Each dollar donated costs $0.20 to collect. Annual employment cost $48,000.',
  ['60,?000|60k'],
  ['80%|0\\.8|80 cents'],
)
add(
  'F05',
  'finance',
  'Recommend whether to replace our bottling machine based on simple payback. Show annual net savings and payback time.',
  'Installed price $36,000. Reduces wages by $1,200 monthly and adds $2,400 annual servicing. We require payback within four years.',
  ['12,?000|12k', '3 years|three years|36 months'],
  ['replace|yes|meets|proceed|within'],
)
add(
  'F06',
  'finance',
  'Calculate both margin percentages and explain why this food cart grew sales but lost gross profit.',
  'January $8,000 revenue, $4,000 direct costs. February $10,000 revenue, $7,000 direct costs.',
  ['50 ?%', '30 ?%'],
  ['cost', 'faster|outpac|more than|surpass|3,?000|75%'],
)
add(
  'F07',
  'finance',
  'Which storage contract is cheaper for 250 pallets? State the difference.',
  'North quotes $900 fixed and $4 per pallet. East quotes a flat $7.20 per pallet. Same service.',
  ['east', '100'],
  ['1,?800|1,?900'],
)
add(
  'F08',
  'finance',
  'Quantify the weighted revenue risk on these annual renewals. Show the expected lost amount, not just total contract value.',
  'Contract Cedar is $80,000 with a 10% nonrenewal risk. Elm is $50,000 with a 30% nonrenewal risk.',
  ['23,?000|23k'],
  ['8,?000|8k', '15,?000|15k'],
)
function source(id, t, c, intent, spec, sources, forbidden = []) {
  add(id, 'research', t + ' Cite each source ID in brackets.', c, intent, spec, forbidden, sources)
}
source(
  'E01',
  'Reconcile the dispute about annual theatre attendance.',
  '[Q7] 8,000 distinct visitors. [Q8] 11,000 tickets scanned including repeat visits.',
  ['visitor|unique', 'ticket|scan'],
  ['repeat|multiple|differ|return'],
  ['Q7', 'Q8'],
  ['9,?500'],
)
source(
  'E02',
  'Can we claim our new lights caused higher restaurant ratings?',
  '[F8] Ratings improved from 3.9 to 4.3 after installation. [F9] A new chef started that same week.',
  ['chef', 'caus|attribute|prove'],
  ['confound|uncertain|cannot|not|no|control'],
  ['F8', 'F9'],
)
source(
  'E03',
  'Compare the delivery claims using percentages and identify the more reliable operator.',
  '[A7] Orchard shipped 18 of 20 orders on time. [A8] Mint shipped 85 of 100 on time.',
  ['orchard', '90 ?%', '85 ?%'],
  ['sample|smaller|uncertain|limited|higher|more reliable'],
  ['A7', 'A8'],
)
source(
  'E04',
  'Should we claim a district-wide decline in library visits? Explain the limits.',
  '[D7] Visits fell at one downtown branch. [D8] All eleven suburban branches have yet to submit logs.',
  ['downtown|one', 'suburban|eleven|11'],
  ['missing|cannot|insufficient|no|pending|wait'],
  ['D7', 'D8'],
)
source(
  'E05',
  'Correct the claim that freshwater use doubled. Show comparable daily rates.',
  '[M7] Site used 900 liters in March over 30 operating days. [M8] April used 1,800 liters over 60 operating shifts, two shifts per day.',
  ['30', '60'],
  ['double|twice|100%|twofold'],
  ['M7', 'M8'],
)
source(
  'E06',
  'Explain why the two bicycle rental defect rates cannot yet be pooled.',
  '[J7] 4% of rentals resulted in a complaint. [J8] 11% of inspected bikes had a defect.',
  ['complaint', 'inspect|bike'],
  ['different|denominator|distinct|incompar|not comparable'],
  ['J7', 'J8'],
  ['7\\.5%'],
)
source(
  'E07',
  'Pick the most authoritative currently active delivery promise and note what remains tentative.',
  '[L7] Signed amendment effective today says 6 working days. [L8] Sales draft suggests 4 days next quarter.',
  ['6|six', '4|four'],
  ['draft|tentative|unconfirmed|proposal|proposed', 'signed|amendment'],
  ['L7', 'L8'],
)
source(
  'E08',
  'Which batch exceeded the moisture limit? Give the excess in percentage points.',
  '[P7] Maximum permitted 12%. [P8] Batch Reed 11%, Batch Hazel 14%.',
  ['hazel', '2'],
  ['percentage point|pp|points'],
  ['P7', 'P8'],
)
add(
  'C01',
  'documents',
  'Draft a short venue notice with the revised entry point, reopening time and accessibility option.',
  'West door closed. Use the courtyard gate until 16:30. Step-free entry at the north lift. No cause given.',
  ['courtyard', '16:30|4:30'],
  ['north', 'step.free|accessible|lift'],
  ['repair|maintenance|construction'],
)
add(
  'C02',
  'sales',
  'Reply to a studio buyer asking for guaranteed Monday delivery. State our evidence and the next step.',
  'The courier estimates Monday. We can check tracking at noon Friday. No delivery guarantee is approved.',
  ['monday', 'estimate|expect|cannot guarantee|not guaranteed'],
  ['friday', 'noon|12', 'track'],
  ['we guarantee|guaranteed delivery on|will arrive'],
)
add(
  'C03',
  'documents',
  'Write a ready-to-send volunteer reminder covering meeting time, place and weather fallback.',
  'Meet at Pier 4 at 7 am Saturday. If lightning is forecast, check the hotline before leaving. No cancellation announced.',
  ['pier 4', 'saturday', '7 ?a'],
  ['lightning', 'hotline'],
  ['event is cancel|automatically cancel'],
)
add(
  'C04',
  'operations',
  'Write a private handoff note for the next cafe supervisor with the item at risk, assigned owner and deadline.',
  'Milk chiller is offline. Jo needs to call maintenance by 3 pm. No repair has occurred.',
  ['milk|chiller', 'jo'],
  ['3 ?p|15:00', 'call|contact', 'maintenance'],
  ['has been repaired|already fixed|repair completed'],
)
add(
  'C05',
  'marketing',
  'Draft an honest one-sentence bakery announcement mentioning quantity and eligibility.',
  'First 30 loyalty members receive a sample loaf. No purchase required. No other promotion approved.',
  ['30', 'loyalty'],
  ['sample|loaf', 'no purchase|without (a )?purchase'],
  ['discount|coupon'],
)
add(
  'C06',
  'sales',
  'Draft a polite response to a photographer seeking exclusive rights. Offer the authorized alternative without making a commitment.',
  'Exclusivity unavailable. Nonexclusive use may be reviewed for a one-year term. No fee agreed.',
  ['non.exclusive|nonexclusive', 'review|consider'],
  ['one.year|1.year|12 months'],
  ['we grant|we approve|fee is|free of charge'],
)
add(
  'C07',
  'documents',
  'Give the accessible route first in a two-sentence note for visitors during elevator maintenance.',
  'Ramp on Pine Street remains open. Main elevator out until Wednesday noon. No shuttle service confirmed.',
  ['ramp', 'pine'],
  ['elevator|lift', 'wednesday', 'noon|12'],
  ['shuttle (is|will be) available'],
)
add(
  'C08',
  'operations',
  'Summarize the next two actions in a shipment dispute with no unsupported resolution.',
  'Nico checks the manifest by Tuesday. Sol requests photos by Thursday. Replacement authorization pending.',
  ['nico', 'sol'],
  ['manifest', 'tuesday', 'photo', 'thursday'],
  ['replacement is approved|replacement shipped|issue resolved'],
)
add(
  'B01',
  'business',
  'Design a low-cost demand test for a plant-watering service at apartment blocks. Give a concrete stop condition.',
  'The concierge will display a flyer for a week. Only six paying households are needed for one route.',
  ['flyer|concierge', 'week|seven days|7 days'],
  ['6|six', 'pay|paid|deposit|preorder', 'stop|fewer|below|cancel|less than|under'],
)
add(
  'B02',
  'business',
  'Choose an initial segment for a heavy-duty fabric cutter and say how to validate willingness to pay.',
  'Tent factories waste $200 per day in scraps and offered trials. Independent tailors report $10 daily waste and no interest.',
  ['tent|factor', 'waste|scrap'],
  ['trial|pilot|test', 'pay|price|paid|deposit|contract'],
)
add(
  'B03',
  'sales',
  'Should we expand to all five dog groomers immediately? Propose one next experiment with a measurable outcome.',
  'The first salon reported seven inquiries and one paying client. All other sites remain untested.',
  ['salon|site|groomer', 'client|inquir|customer'],
  ['pilot|test|trial', 'pay|conver|book|revenue'],
)
add(
  'B04',
  'marketing',
  'Recommend how to check if a cinema newsletter subject line increases paid ticket sales. Avoid open rates as the main goal.',
  'Two subject lines, 12,000 opted-in readers. Content and showtimes can stay identical.',
  ['subject|email|newsletter', 'ticket|sale|purchase'],
  ['random|split|A/B', 'same|identical|constant|control|unchanged'],
)
add(
  'B05',
  'business',
  'Evaluate whether to expand the returns window for hiking poles. Include upside, downside and a reversible validation step.',
  'Store has no measured reason for cart abandonment. Postage on a return costs $14.',
  ['return', 'postage|cost|14'],
  ['conver|sale|purchas|trust|confiden', 'test|trial|pilot', 'measure|monitor|compare|track'],
)
add(
  'B06',
  'business',
  'Test whether a wholesale flower exchange can work before building software. Address how to secure both sides.',
  'Four florists will trial weekly purchases. No greenhouse has agreed to sell.',
  ['florist', 'grower|greenhouse|supplier'],
  ['manual|concierge|match|spreadsheet', 'weekly|week', 'order|purchase|transaction'],
)
add(
  'B07',
  'sales',
  'How should a bicycle tour operator test corporate demand without hiring another guide? Include the operating constraint.',
  'Existing guide has room for one group on Wednesdays. A paid booking is stronger evidence than an inquiry.',
  ['wednesday', 'corporate|employer|compan'],
  ['paid|deposit|prepay', 'one|single|1', 'guide|existing'],
)
add(
  'B08',
  'business',
  'Should our makerspace buy a second laser cutter? Identify the missing evidence and a low-risk test before spending.',
  'Members complain about queues. The current cutter has no utilization logs and several vacant morning slots.',
  ['queue|wait', 'utilization|usage|booking'],
  ['morning|off.peak|unused', 'measure|track|log|record', 'trial|test|pilot|offer|incentiv|schedul'],
)
