import type { ProfessionalExample } from './types'

// Original teaching examples. The businesses, figures and outcomes are fictional.
export const examples: ProfessionalExample[] = [
  {
    id: 'example.website',
    title: 'Service website for a neighborhood frame shop',
    domain: 'design',
    matches: ['website', 'web site', 'homepage', 'home page', 'service site', 'web design', 'website redesign'],
    good: '“Custom framing in Oak Park. Bring your art to a free 20-minute fitting.” A mobile visitor can choose “Book a fitting” or browse “What framing costs.” Each finished piece opens to its dimensions, materials and price at the time of framing. The booking page carries over the selected piece as a reference.',
    poor: 'A full-screen slideshow of finished pieces leads to “Explore.” Frame sizes and prices live in a downloadable catalog. The contact form asks for a frame style by name.',
    why: 'A visitor can judge fit and price from the same piece, then show the framer which details caught their eye without knowing the trade vocabulary.',
    defect:
      'The gallery drops the visitor’s selection and asks them to find the same style again in another format.',
    lesson:
      'Link each project photo to scope and cost, then carry the chosen example into the inquiry so the customer can point to what they like.',
    limitation:
      'For confidential work, use approved samples and explain what changes a quote. Avoid sharing client details.',
  },
  {
    id: 'example.landing-page',
    title: 'Landing page for a first pottery lesson',
    domain: 'design',
    matches: ['landing page', 'sales page', 'signup page', 'sign-up page', 'campaign page', 'booking page'],
    good: '“Throw your first bowl this Sunday. $68 covers clay, instruction and firing.” A close view of a beginner’s bowl sits beside the two open class times. “Choose a time” opens the seat picker. A note above checkout says “Pick up your fired bowl here in three weeks.”',
    poor: '“Sunday pottery from $48.” A gallery of faculty work leads to the full class calendar. Checkout adds the $20 firing fee and explains that pieces stay at the studio.',
    why: 'The visitor sees an attainable result, the full commitment and a direct way to book the class the ad promised.',
    defect:
      'The fee and return trip surface after the visitor has spent time finding a class. The gallery sets expectations using expert work.',
    lesson:
      'Match the ad’s specific offer. Show the full price and any return visit beside the available times, with a direct route to reserve one.',
    limitation:
      'Custom commissions need discovery before a binding price. Show the estimate process and a typical range if supported.',
  },
  {
    id: 'example.product-interface',
    title: 'Product interface for a partially completed label batch',
    domain: 'design',
    matches: [
      'product interface',
      'user interface',
      'dashboard',
      'app design',
      'ui',
      'ux',
      'bulk action',
      'error state',
    ],
    good: '“18 of 20 labels ready.” The primary action downloads those 18. A separate “2 need addresses” view highlights the exact missing fields, preserves the edits and offers “Create 2 remaining labels.” Each successful row links to its existing label.',
    poor: '“Batch failed. Check the highlighted rows and try again.” All 20 rows remain selected. The action still says “Create labels.”',
    why: 'The shipper can finish completed orders immediately and see exactly which orders a retry will affect.',
    defect:
      'A single failure message hides partial success. The operator risks buying duplicate postage on the next attempt.',
    lesson:
      'For partial success, show the completed count and usable output. Keep edits and scope retry to the failed rows, with the count in the action.',
    limitation:
      'If the whole batch rolled back, say that nothing changed. Reconcile unknown results before allowing a retry.',
  },
  {
    id: 'example.sales-proposal',
    title: 'Sales proposal for a café menu redesign',
    domain: 'sales',
    matches: [
      'sales proposal',
      'client proposal',
      'proposal',
      'project quote',
      'quotation',
      'scope of work',
      'statement of work',
    ],
    good: '“For $1,200 we’ll deliver a two-sided lunch menu as a print-ready PDF and an editable source file. Send final copy and your printer’s template by May 3 for a May 8 proof. One round of edits is included. You approve the proof before release. Your printer bills you separately. Reply with the name of the proof approver to reserve the slot.”',
    poor: '“Our $1,200 menu package includes custom design, revisions and final art. We can meet your May opening. Let us know if you’d like to move forward.”',
    why: 'The café and studio can work backward from the opening date, agree on what counts as delivery and identify who can approve the proof.',
    defect:
      'The opening depends on printing and customer inputs. The proposal leaves both responsibilities and the revision limit open.',
    lesson:
      'Tie each price to tangible files, client inputs, a proof date, included edits and exclusions. Give the buyer one concrete step to accept.',
    limitation:
      'A formal tender may prescribe an acceptance process and pricing table. Follow those requirements first.',
  },
  {
    id: 'example.brand-guidelines',
    title: 'Brand guidelines for a bakery’s one-color packaging',
    domain: 'design',
    matches: [
      'brand guidelines',
      'brand guide',
      'brand identity',
      'style guide',
      'logo usage',
      'logo',
      'brand standards',
    ],
    good: '“On kraft bags, print the solid wheat mark in black. Leave one grain’s width clear on each side. Below 24 mm wide, switch to the plain wordmark. On the 18 mm bread seal, print the wordmark alone. Reject the proof if ink closes the opening in the lowercase e.”',
    poor: '“Our wheat mark expresses warmth and craft. Use the full logo on every bag and sticker. Keep generous space around it and size it to fit.”',
    why: 'The printer can make the same choice across bag sizes and check a physical proof against a visible failure condition.',
    defect: 'Subjective spacing and a single detailed mark leave the smallest application to guesswork.',
    lesson:
      'Include the smallest real application in the guide. Specify a fallback mark, a repeatable spacing unit and a visible proof check.',
    limitation:
      'Determine size limits from the actual artwork and print tests. A millimeter threshold does not carry over to screen icons.',
  },
  {
    id: 'example.product-spec',
    title: 'Product specification for a delivery cutoff',
    domain: 'software',
    matches: [
      'product specification',
      'product spec',
      'prd',
      'feature spec',
      'product requirements',
      'acceptance criteria',
      'user story',
    ],
    good: '“For weekday orders, use the store’s local clock at submission. With space available, 10:59:59 qualifies for today and 11:00:00 moves to the next delivery day. If checkout spans the cutoff, show the new date and require confirmation before charging. Test with a buyer in a different time zone.”',
    poor: '“Show same-day delivery for orders placed before 11. Refresh the delivery estimate during checkout and handle time zones correctly.”',
    why: 'Engineering and support can predict the exact date shown to a traveling customer and agree on what happens when checkout crosses the boundary.',
    defect:
      'A developer could reasonably use the browser clock or freeze the date at cart creation. Both can produce an unfulfillable promise.',
    lesson:
      'Specify whose clock controls the rule, the event that fixes eligibility, examples on both sides of the cutoff and what changes require consent.',
    limitation: 'A reserved delivery slot may honor an earlier quote. Model its expiry and release separately.',
  },
  {
    id: 'example.financial-model',
    title: 'Financial model for a six-seat sewing class',
    domain: 'finance',
    matches: [
      'financial model',
      'financial modeling',
      'unit economics',
      'break-even',
      'breakeven',
      'contribution margin',
      'profitability',
    ],
    good: '“Assume $55 per seat, $15 in supplies per student and $160 for the room and instructor per class. Class contribution = paid seats × ($55 − $15) − $160. At 3, 4 and 6 seats the results are −$40, $0 and $80. Capacity is 6. Monthly overhead remains uncovered until total class contributions pay for it.”',
    poor: '“Six seats at $55 bring in $330. After the $160 room and instructor bill, each class earns $170. Run four a month for $680 profit.”',
    why: 'The owner can test demand against the four-seat threshold and see the ceiling on what one session can contribute to overhead.',
    defect:
      'The forecast assumes every seat sells, omits consumables and labels the remainder as profit before monthly costs.',
    lesson:
      'Model paid units × (price − variable cost) minus session costs. Test a slow day, break-even and physical capacity before projecting monthly earnings.',
    limitation:
      'If another instructor or room becomes necessary above a threshold, model the cost increase at that point.',
  },
  {
    id: 'example.research-report',
    title: 'Research report on missed first appointments',
    domain: 'research',
    matches: [
      'research report',
      'research findings',
      'customer interviews',
      'customer research',
      'interview findings',
      'survey results',
      'research summary',
    ],
    good: '“April’s booking log shows 12 missed visits among 80 first appointments. We called all 12 customers and reached five. Three of those five had used the old entrance on a map listing. Correct the listing and ask the next 20 arrivals which directions they used. The seven customers we missed may have faced other barriers.”',
    poor: '“Most customers who miss their first appointment get lost. Our interviews show that a map update should prevent 60% of missed visits.”',
    why: 'The reader can trace the claim from the booking log to the reachable customers and choose a small follow-up that checks the proposed explanation.',
    defect:
      'Three accounts from five respondents become a prediction about all missed appointments. The interviews cannot establish the effect of changing the map.',
    lesson:
      'Keep total cases, people reached and people reporting the issue separate. Use the interview pattern to design a check before forecasting impact.',
    limitation:
      'A follow-up with arrivals still misses absentees. Include both groups when estimating the effect on attendance.',
  },
  {
    id: 'example.client-presentation',
    title: 'Client presentation on a florist’s delivery options',
    domain: 'documents',
    matches: [
      'client presentation',
      'client deck',
      'presentation',
      'slide deck',
      'client slides',
      'presentation slides',
      'slides',
    ],
    good: '“1. Approve $220 for a second driver over two Saturdays. 2. Last Saturday’s dispatch sheet shows 8 of 34 deliveries arrived late, all on the outer route.” A route map marks those eight stops. “3. At $110 per Saturday, the trial fits the event budget. On Monday after the trial, review cost per delivery and the late share on each route before extending.”',
    poor: '“1. Our delivery process. 2. Total deliveries by month. 3. A map of all routes. 4. Staffing options. 5. Questions.”',
    why: 'A client can inspect the geographic pattern behind a limited request and see exactly what the trial will cost.',
    defect:
      'The topic headings never identify the service failure or the decision expected in the room. Monthly totals obscure a Saturday problem.',
    lesson:
      'Use slide titles that carry the argument. Open with the decision, show the evidence at the scale of the problem and close with cost and review criteria.',
    limitation:
      'In an exploratory workshop, present the competing explanations before asking participants to choose a test.',
  },
  {
    id: 'example.sales-communication',
    title: 'Sales follow-up after a sample request',
    domain: 'sales',
    matches: [
      'sales email',
      'sales communication',
      'sales outreach',
      'follow-up email',
      'outreach email',
      'prospecting email',
      'sales message',
      'sales follow-up',
    ],
    good: '“Mina, you mentioned the jam labels peel in the cooler. I can include two adhesive samples in Friday’s shipment so you can compare them on the same jars. Are the jars already cold when you apply the labels? That will help me choose the pair.”',
    poor: '“Mina, thanks for your interest in our premium labels. I’d be happy to walk you through our adhesive options. Are you free for a 30-minute call on Friday?”',
    why: 'A one-line reply changes what the seller sends. The buyer can compare samples during normal work without scheduling a meeting.',
    defect:
      'The follow-up asks for calendar time before resolving the one missing fact that would make the samples useful.',
    lesson:
      'Refer to a problem the buyer actually described. Ask one question that changes the sample, estimate or next step, and say how the answer will be used.',
    limitation:
      'For cold outreach, verify any observation independently. Never imply that a conversation took place.',
  },
  {
    id: 'example.product-photography',
    title: 'Product photography shot list for a canvas tool roll',
    domain: 'design',
    matches: [
      'product photography',
      'catalog photography',
      'product photo',
      'product image',
      'product shot',
      'shot list',
      'packshot',
    ],
    good: '“01. Photograph the closed roll on warm gray paper with the buckle facing camera. 02. Lock the camera overhead and open the roll beside a ruler so all eight pockets are visible. 03. Show the longest pocket in use with a 25 cm wrench. Caption it ‘Tools sold separately.’ 04. Use light from the side to show the double stitching at a pocket corner.”',
    poor: '“Shoot four angles of the filled roll on a workbench at dusk. Keep the tools in every shot for context. Use shallow focus throughout for a premium feel.”',
    why: 'The sequence answers distinct buying questions about appearance, capacity, fit, included items and construction with one tabletop setup.',
    defect:
      'Repeated styled views leave the buyer guessing about pocket depth and what arrives in the box. Shallow focus can obscure the seams.',
    lesson:
      'Give each frame a buying question. Include an unobstructed view, a scale reference, a fit demonstration and a detail shot. Label props sold separately.',
    limitation:
      'Editorial images can prioritize mood when separate product views already document contents and size.',
  },
  {
    id: 'example.creative-campaign',
    title: 'Creative campaign for a local clothing repair studio',
    domain: 'marketing',
    matches: [
      'creative campaign',
      'marketing campaign',
      'ad campaign',
      'social campaign',
      'campaign concept',
      'social media campaign',
      'advertising campaign',
    ],
    good: '“One more season.” A window poster pairs a frayed cuff with the same cuff repaired. A six-second vertical clip follows the last stitch into that same final frame. Both offer “Bring your jacket for a Saturday repair estimate.” Separate booking links track attended fittings from the window and the clip. Stop paid promotion once the tailor’s 12 slots fill.',
    poor: '“One more season.” Put the same landscape poster in the window and every social feed. Invite people to follow the studio, shop the collection or book a fitting. Report total impressions.',
    why: 'One visible repair anchors the idea. Each format uses its own strengths and the studio can compare attended fittings against actual capacity.',
    defect:
      'The wide poster loses detail on a phone, and impressions cannot tell the tailor whether anyone showed up.',
    lesson:
      'Keep the proof and offer consistent while adapting the creative to each channel. Attribute completed visits and stop promotion when capacity fills.',
    limitation:
      'A brand awareness campaign needs a different outcome measure. Tagged links also miss some walk-ins and shared referrals.',
  },
  {
    id: 'example.engineering-documentation',
    title: 'Engineering documentation for a catalog import',
    domain: 'software',
    matches: [
      'engineering documentation',
      'technical documentation',
      'api documentation',
      'developer guide',
      'integration guide',
      'api reference',
      'developer documentation',
    ],
    good: '“In the test store, POST a CSV to /imports/preview with the header sku,price_cents and two rows A7,450 and B2,4.50. Expect one valid row and a line 3 error for a noninteger price. Neither row is saved. Change 4.50 to 450 and repeat. Expect two valid rows. Only POST /imports/{previewId}/commit writes the reviewed version.”',
    poor: '“Send the price list to the preview API, correct invalid entries and commit when ready. Prices should follow our standard format.”',
    why: 'A developer can reproduce the validation error, check that the preview leaves data intact and recognize the exact request that persists changes.',
    defect:
      'The guide leaves units and write behavior implicit. A well-formed decimal could be interpreted at the wrong scale.',
    lesson:
      'Document a tiny input with a deliberate error, the expected response, the corrected retry and the exact operation that persists changes.',
    limitation:
      'Use a disposable test environment. For an integration without preview, document side effects and recovery before the first write.',
  },
  {
    id: 'example.business-procedure',
    title: 'Business procedure for a short supplier delivery',
    domain: 'operations',
    matches: [
      'business procedure',
      'standard operating procedure',
      'sop',
      'operating procedure',
      'receiving checklist',
      'work instructions',
      'receiving process',
    ],
    good: '“At receiving, count cartons against the purchase order before posting stock. If 9 arrive against 10, receive 9 and leave 1 open. Record the packing slip number. The shift lead checks for a split shipment before contacting the supplier. At handoff, list the missing carton and owner until a receipt or credit closes the difference.”',
    poor: '“Check deliveries against the order. Mark the order received and report any shortages to management so they can follow up.”',
    why: 'The warehouse can use the nine cartons on hand, while the remaining one stays visible to the next shift until someone resolves it.',
    defect: 'Closing the entire order can inflate available stock and remove the only record of the shortage.',
    lesson:
      'Walk through a real exception with quantities. Show what to record, what stays open, who follows up and which evidence closes the issue.',
    limitation:
      'If a system only accepts whole orders, use its approved discrepancy workflow and reconcile before making stock available.',
  },
  {
    id: 'example.customer-onboarding',
    title: 'Customer onboarding email for a scheduling app',
    domain: 'documents',
    matches: [
      'customer onboarding',
      'client onboarding',
      'onboarding email',
      'welcome email',
      'onboarding materials',
      'getting started guide',
      'onboarding message',
    ],
    good: '“Before sharing your calendar, try one booking. Under Availability, add a 30-minute slot tomorrow. Choose ‘Preview as guest’ and book it with your own email. A test appointment should appear under Upcoming. If the time looks wrong, check the studio time zone in Settings. Delete the test before sharing the link.”',
    poor: '“Welcome aboard! Start by completing your profile, inviting staff and exploring our calendar integrations. Visit the help center for a full tour.”',
    why: 'The customer can verify the guest experience, recognize success and correct a common configuration issue before inviting clients.',
    defect:
      'The tour lists features without helping the customer discover whether a booking will reach the right calendar at the right time.',
    lesson:
      'Guide the customer through one reversible task. Name the visible success signal, likely fix and cleanup step before inviting real users.',
    limitation: 'Use a sandbox if a test booking would charge money, contact staff or displace a customer.',
  },
  {
    id: 'example.product-launch',
    title: 'Product launch plan for a bakery’s prepaid bread club',
    domain: 'marketing',
    matches: [
      'product launch',
      'launch plan',
      'launch checklist',
      'rollout plan',
      'launch strategy',
      'go-to-market plan',
      'gtm plan',
    ],
    good: '“Monday, the manager tests one signup, cancellation and refund. Tuesday, invite regulars to fill 12 Saturday pickups. The baker compares paid orders to the bake list Friday. If counts differ, pause sales and reconcile each order before baking. After two pickups with all orders accounted for, the baker can release eight more places within the 20-loaf limit.”',
    poor: '“Monday, announce the club to our mailing list. Tuesday, open signups. Saturday, post pickup photos. Review subscriber growth next month.”',
    why: 'A small first group lets the team check payment and fulfillment together. Expansion depends on a repeatable handoff and a known oven limit.',
    defect:
      'Publication dates alone leave no owner for a count mismatch and no limit on how many paid orders the bakery could owe.',
    lesson:
      'Test signup and reversal, cap the first group at a level the team can serve, name who pauses sales and define what earns a wider release.',
    limitation:
      'The pilot size and release criteria depend on actual capacity, failure costs and the time needed to see repeat use.',
  },
  {
    id: 'example.executive-communication',
    title: 'Executive memo on a temporary scheduling gap',
    domain: 'documents',
    matches: [
      'executive communication',
      'executive update',
      'executive memo',
      'decision memo',
      'board memo',
      'leadership update',
      'executive summary',
    ],
    good: '“Please approve up to $900 by Thursday for 30 hours of contract editing. We have 110 booked hours and 80 available before the catalog deadline. Moving the internal newsletter frees only 8 hours. If you decline, I’ll ask the catalog client for an extension on Friday. Priya will check remaining hours each afternoon.”',
    poor: '“The editing team is experiencing capacity challenges this month. We are evaluating a contractor and possible schedule adjustments. Management input would be appreciated soon.”',
    why: 'The recipient can check the shortfall, judge why a cheaper option falls short and understand what a delay in approval means.',
    defect:
      'The update gives no size, deadline or precise decision. Even an immediate reply could leave the editor unsure how much to commit.',
    lesson:
      'Open with the decision, spending cap and deadline. Quantify the gap, compare the nearest alternative and name who handles a decline.',
    limitation:
      'For an information-only update, identify what changed and the next checkpoint. Skip the approval request.',
  },
  {
    id: 'example.business-plan',
    title: 'Business plan for a mobile knife-sharpening route',
    domain: 'business',
    matches: [
      'business plan',
      'business idea',
      'business model',
      'new venture',
      'startup plan',
      'business viability',
      'business opportunity',
    ],
    good: '“Trial one Tuesday route with three restaurant kitchens on the same block. Ask each to book a paid $90 stop. Our target is $180 after supplies, travel and owner time, so total route costs must stay within $90 at three stops. Log time door to door. Rent the equipment for the trial and include rental in the cost cap. Defer purchase until two routes clear the target and kitchens rebook.”',
    poor: '“There are 400 restaurants in town. Capturing 5% at $90 per visit gives us $1,800 per month. Buy a van and advertise across the county.”',
    why: 'A founder with limited cash can check paying demand, travel burden and repeat bookings before buying equipment.',
    defect:
      'The projection turns an arbitrary market share into monthly visits without validating purchase frequency or the distance between stops.',
    lesson:
      'For a route business, test paid stops in one small area. Measure door-to-door cost and repeat demand before committing to equipment.',
    limitation:
      'Route density matters less for remote services. Test the constraint that actually governs delivery and repeat use.',
  },
  {
    id: 'example.cash-flow',
    title: 'Cash flow forecast for a print studio',
    domain: 'finance',
    matches: [
      'cash flow forecast',
      'cash flow',
      'cashflow',
      'cash budget',
      'working capital',
      'cash balance',
      'cash shortfall',
    ],
    good: '“Start Monday with $2,400. Paper due Tuesday costs $1,700, leaving $700. Friday payroll of $1,100 takes the balance to −$400 before next Monday’s expected $2,000 receipt. Ask for a $600 deposit before ordering paper. If it clears, Friday’s balance is $200 and the remaining receipt is $1,400.”',
    poor: '“Opening cash of $2,400 plus a $2,000 invoice covers paper and payroll of $2,800. We’ll have $1,600 left, so the job can start.”',
    why: 'The dated sequence exposes an interim cash gap. The deposit scenario moves part of the receipt forward and preserves the same ending balance.',
    defect:
      'The ending balance is correct, but the studio would run short before payroll. The invoice total alone says nothing about when funds clear.',
    lesson:
      'Sequence payments by clearing date and find the lowest balance. When testing an advance, subtract it from the later receipt to avoid counting it twice.',
    limitation:
      'Confirm settlement timing and other commitments. An unconfirmed deposit belongs in a separate scenario.',
  },
  {
    id: 'example.incident-update',
    title: 'Customer incident update for a delayed order feed',
    domain: 'operations',
    matches: [
      'incident update',
      'service outage',
      'status page',
      'incident communication',
      'outage notice',
      'customer advisory',
      'service disruption',
    ],
    good: '“Since 9 a.m. Eastern, some shops have seen new orders in checkout but not on packing screens. Keep each checkout receipt and avoid submitting the order again. We’re comparing the two lists. Our next update will appear here by 10 a.m. Eastern, even if the delay continues.”',
    poor: '“An upstream outage is causing minor delays. Our team is working hard to restore service shortly. Please try again later.”',
    why: 'Shop staff can recognize the symptom, preserve the information needed for reconciliation and know when to check back.',
    defect:
      'The note guesses at a cause and recovery time. “Try again” could prompt a second order while the first is still processing.',
    lesson:
      'Describe the observed symptom and affected window. Give a safe interim action and the next update time. Reserve root cause and recovery claims for verified facts.',
    limitation:
      'When the scope is uncertain, say what has been observed so far. Verify that the workaround is safe before recommending it.',
  },
]
