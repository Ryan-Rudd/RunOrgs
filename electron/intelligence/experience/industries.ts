import type { IndustryPack } from './types'
export const industryPacks: IndustryPack[] = [
  {
    id: 'industry.dental',
    title: 'Dental practice scheduling',
    domain: 'business',
    matches: [
      'dental',
      'dentist',
      'dental offices',
      'dental practice',
      'patient scheduling',
      'appointment scheduling',
      'open dental',
    ],
    buyer: 'Practice manager and front desk lead',
    terminology: [
      'Operatory · treatment room or assigned appointment resource',
      'Slot · candidate opening subject to practice rules',
    ],
    steps: [
      'Observe how the desk handles conflicts, urgent calls and handoffs using synthetic patient records.',
      'Map availability checks and booking as separate operations with explicit confirmation.',
    ],
    checks: [
      'Test a slot taken between search and confirmation.',
      'Confirm authorization and privacy obligations with the practice before using patient data.',
    ],
    lesson:
      'Ask who owns missed calls. Rehearse a synthetic booking conflict with front-desk fallback and measure correct handoffs.',
    limitation: 'Published API fields do not imply access, legal clearance or tested scheduling.',
    evidence: [
      { publisher: 'Open Dental appointment API', url: 'https://www.opendental.com/site/apiappointments.html' },
      {
        publisher: 'HHS business associate guidance',
        url: 'https://www.hhs.gov/hipaa/for-professionals/privacy/guidance/business-associates/index.html',
      },
    ],
  },
  {
    id: 'industry.marine',
    title: 'Marine refrigeration spares',
    domain: 'operations',
    matches: [
      'marine refrigeration',
      'commercial refrigeration',
      'reefer spares',
      'replacement compressor',
      'compressor parts',
      'vessel refrigeration',
    ],
    buyer: 'Fleet technical superintendent, service contractor and purchasing agent',
    terminology: [
      'Reefer · refrigerated cargo ship or container, confirm which',
      'Service kit · grouped replacement items for a particular service job',
    ],
    steps: [
      'Separate fishing vessels from refrigerated cargo operations. Collect one actual failed-part request with approved equipment identifiers.',
      'Ask the manufacturer or authorized channel to confirm fit, documentation, available stock and dispatch time to the next port.',
    ],
    checks: [
      'Confirm the commercial right to resell and any applicable class requirements.',
      'Quote freight, customs, spares availability and returns separately.',
    ],
    lesson:
      'Ask a fleet buyer for the last urgent order. Verify model, serial, approved substitute, stock and arrival at the next port before quoting.',
    limitation: 'A catalog listing proves neither compatibility nor authorization to supply a vessel.',
    evidence: [
      { publisher: 'Sabroe parts ordering', url: 'https://www.sabroe.com/services-and-support/parts' },
      { publisher: 'GEA marine refrigeration', url: 'https://www.gea.com/en/heating-refrigeration/marine/' },
      {
        publisher: 'BITZER parts documentation',
        url: 'https://www.bitzer.de/en-bz/services/digital-services/mybitzer',
      },
    ],
  },

  {
    id: 'industry.roofing',
    title: 'Roof repair and replacement intake',
    domain: 'design',
    matches: ['roofer', 'roofing', 'roof replacement', 'roof repair', 'roof inspection', 'roof leak'],
    buyer: 'Property owner and local project estimator',
    terminology: [
      'Repair · targeted work on an existing roof',
      'Replacement · a different project scope requiring its own estimate',
    ],
    steps: [
      'Separate urgent repair from planned replacement. Ask the estimator which locations, materials and requests the team accepts.',
      'Show the coverage area, the next inspection step and who will respond. Carry the selected service into the estimate form.',
    ],
    checks: [
      'Test a mobile inquiry from outside the service area.',
      'Use approved project evidence only. Confirm any warranty, price and license wording.',
    ],
    lesson:
      'Separate repair from replacement. Let homeowners check service area and request an inspection without diagnosing the roof themselves.',
    limitation: 'Another contractor’s offer or operating territory cannot establish this company’s claims.',
    evidence: [
      {
        publisher: 'Roofing by Curry repair intake',
        url: 'https://www.roofingbycurry.com/roof-repair',
      },
      {
        publisher: 'Baker homeowner services',
        url: 'https://bakerroofing.com/homeowner-services/',
      },
      {
        publisher: 'W3C form labels',
        url: 'https://www.w3.org/WAI/tutorials/forms/labels/',
      },
    ],
  },
  {
    id: 'industry.logistics',
    title: 'Freight tracking and late arrival prediction',
    domain: 'software',
    matches: [
      'shipment delay',
      'late shipment',
      'predict shipment',
      'freight',
      'logistics',
      'container tracking',
      'shipping delays',
      'arrival prediction',
    ],
    buyer: 'Dispatcher or shipper managing an exception queue',
    terminology: [
      'ETA · expected arrival timestamp',
      'Event time and receipt time · when something happened and when the predictor could know it',
    ],
    steps: [
      'Define lateness against the promised delivery time. Record the last timestamp an intervention could still change the outcome.',
      'Reconstruct each prediction from data available by that cutoff. Compare with the carrier ETA on a later period by route.',
    ],
    checks: [
      'Measure useful warning time, missed delays and false alerts per dispatcher shift.',
      'Confirm event history, clock conventions, transport mode and authorized use.',
    ],
    lesson:
      'Backtest against the last available carrier ETA on later shipments. Exclude events received after prediction and price false alerts.',
    limitation: 'Container event standards do not guarantee access or accuracy on any customer lane.',
    evidence: [
      {
        publisher: 'DCSA Track & Trace',
        url: 'https://dcsa.org/standards/track-and-trace',
      },
      {
        publisher: 'scikit-learn temporal evaluation',
        url: 'https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html',
      },
    ],
  },
  {
    id: 'industry.family',
    title: 'Shared family calendars',
    domain: 'software',
    matches: [
      'family activity',
      'family calendar',
      'family organizer',
      'parents organize',
      'kids activities',
      'family scheduling',
      'children s activities',
    ],
    buyer: 'Caregiver organizing activities across households',
    terminology: [
      'Free/busy · time intervals that may suffice without event details',
      'Handoff · the responsible adult changes for an event',
    ],
    steps: [
      'Interview adults about a missed handoff. Prototype a schedule change with fictional events and separate household roles.',
      'Check whether availability alone will solve the task. Map who sees an invitation, cancellation or pickup change.',
    ],
    checks: [
      'Test removing access and overlapping pickup assignments.',
      'Verify age, consent, retention and applicable privacy rules before collecting family information.',
    ],
    lesson:
      'Prototype a changed pickup with two adults and synthetic events. Verify the handoff and prevent unintended calendar disclosure.',
    limitation: 'Parent-facing copy cannot establish privacy compliance. Check actual users and data flows.',
    evidence: [
      {
        publisher: 'Cozi shared calendar',
        url: 'https://www.cozi.com/calendar/',
      },
      {
        publisher: 'Google Calendar free/busy API',
        url: 'https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query',
      },
      {
        publisher: 'FTC COPPA guidance',
        url: 'https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions',
      },
    ],
  },
  {
    id: 'industry.subscriptions',
    title: 'Subscription software economics',
    domain: 'finance',
    matches: [
      'subscription',
      'saas',
      'customer churn',
      'recurring revenue',
      'monthly plan',
      'paid subscribers',
      'monthly price',
    ],
    buyer: 'Subscriber or account administrator deciding whether to renew',
    terminology: [
      'Paid customer-month · one paying account active for one month',
      'Cohort · accounts sharing an entry or renewal period',
    ],
    steps: [
      'Reconcile billed seats, collected receipts, discounts, refunds and service cost for the same period.',
      'Model price and unit contribution separately. Compare equal retention windows for new subscribers and existing accounts.',
    ],
    checks: [
      'Report missing cost inputs and model a demand decline as well as growth.',
      'Set a reversible offer, tracking window and minimum acceptable total contribution.',
    ],
    lesson:
      'Compare contribution per paid month before and after the price change. Quantify the volume lift needed, then test a reversible cohort.',
    limitation: 'Revenue parity cannot establish profit parity when service cost or mix changes.',
    evidence: [
      {
        publisher: 'Mailchimp plan transition',
        url: 'https://mailchimp.com/newsroom/ben/mailchimps-evolution/',
      },
      {
        publisher: 'Costco renewal methodology, a cross-industry comparison',
        url: 'https://www.sec.gov/Archives/edgar/data/909832/000090983225000101/cost-20250831.htm',
      },
    ],
  },
  {
    id: 'industry.marketplace',
    title: 'Business service marketplaces',
    domain: 'business',
    matches: ['marketplace', 'consultant matching', 'two sided platform', 'two sided market', 'provider network'],
    buyer: 'Procurement lead purchasing a defined service from a specialist',
    terminology: [
      'Fill rate · share of qualified requests served in time',
      'Bypass · repeat work moves outside the matching service',
    ],
    steps: [
      'Concentrate requests in one narrow buyer problem. Manually shortlist suppliers with verifiable work before adding automation.',
      'Define acceptance, dispute handling and what repeat buyers gain by staying. Measure completed, paid matches.',
    ],
    checks: [
      'Check time to first suitable quote and paid reorders.',
      'Deduct screening, support and dispute cost before assuming a viable fee.',
    ],
    lesson:
      'Start with one buyer segment and vetted suppliers. Track qualified requests that become paid matches, repeat use and off-platform leakage.',
    limitation: 'Early matches do not demonstrate liquidity across categories or durable fee revenue.',
    evidence: [
      {
        publisher: 'Etsy Wholesale closure',
        url: 'https://www.etsy.com/seller-handbook/article/319339570254',
      },
      {
        publisher: 'Paul Graham on early Airbnb recruitment',
        url: 'https://paulgraham.com/ds.html',
      },
    ],
  },
  {
    id: 'industry.service',
    title: 'Field service capacity',
    domain: 'operations',
    matches: [
      'field service',
      'hvac',
      'cleaning company',
      'local service',
      'service territory',
      'dispatch',
      'route planning',
    ],
    buyer: 'Dispatcher allocating trained staff across local jobs',
    terminology: [
      'Route density · nearby jobs per service window',
      'Callback · a repeat visit to correct or complete work',
    ],
    steps: [
      'Estimate available technician time after driving, setup, absence and callbacks. Map paid jobs by area.',
      'Compare adding a route day with opening a new location. Check repeat demand within a small radius.',
    ],
    checks: [
      'Measure contribution per crew-hour after travel.',
      'Confirm training, insurance and licensing requirements locally.',
    ],
    lesson:
      'Map paid work by ZIP code and subtract travel and callbacks. Test one additional route day before committing to a new branch.',
    limitation: 'A lead outside the current service area may consume more travel than the job can support.',
    evidence: [
      {
        publisher: 'SBA Cole Air profile',
        url: 'https://www.sba.gov/success-story/cole-air-appliances-co',
      },
      {
        publisher: 'SBA Superb Maids profile',
        url: 'https://www.sba.gov/success-story/cleaning-homes-helping-employees-purchase-them',
      },
    ],
  },
  {
    id: 'industry.manufacturing',
    title: 'Small-batch production',
    domain: 'operations',
    matches: [
      'production line',
      'factory',
      'manufacturing',
      'bakery',
      'changeover',
      'batch production',
      'packing line',
    ],
    buyer: 'Operations supervisor balancing promised orders against capacity',
    terminology: [
      'Changeover · elapsed time from the last good unit to the first good unit of the next run',
      'Yield · acceptable units relative to total production',
    ],
    steps: [
      'Time a complete shift across batches. Capture waiting, rework, scrap and the reason for each interruption.',
      'Compare one change to sequencing or setup with a similar shift using the previous process.',
    ],
    checks: [
      'Measure good units per paid hour and customer delivery dates.',
      'Confirm safety and quality requirements with qualified staff before changing the process.',
    ],
    lesson:
      'Observe the slowest handoff during a changeover. Compare accepted units per staffed hour with a matched shift before adding equipment.',
    limitation: 'Machine speed alone cannot establish profitable output or acceptable quality.',
    evidence: [
      {
        publisher: 'NIST MEP packaging case',
        url: 'https://www.nist.gov/mep/successstories/2023/scaling-bakery-manufacturer',
      },
      {
        publisher: 'SBA food manufacturing profile',
        url: 'https://www.sba.gov/success-story/sharrocks-bakery-produces-40k-packages-crumpets-weekly',
      },
    ],
  },
  {
    id: 'industry.retail',
    title: 'Online retail and fulfillment',
    domain: 'marketing',
    matches: [
      'online shop',
      'online store',
      'ecommerce',
      'e commerce',
      'checkout',
      'shipping offer',
      'free shipping',
      'retail store',
    ],
    buyer: 'Shopper comparing delivered cost and arrival time',
    terminology: [
      'Basket contribution · receipts less order-level costs',
      'Fulfillment promise · the delivery terms shown before purchase',
    ],
    steps: [
      'Follow one customer from product page to final total. Compare the displayed shipping promise with actual dispatch capability.',
      'Estimate contribution after picking, shipping, payment fees, damage and returns by basket size.',
    ],
    checks: [
      'Record checkout errors, paid orders and returns over the same period.',
      'Confirm destination restrictions and costs before promising free delivery.',
    ],
    lesson:
      'Test a shipping offer on paid contribution per visitor after freight and returns. Segment small orders and repeat buyers.',
    limitation: 'More checkouts may hide lower net contribution per order.',
    evidence: [
      {
        publisher: 'Amazon Prime launch terms',
        url: 'https://press.aboutamazon.com/2005/2/amazon-com-announces-record-free-cash-flow-fueled-by-lower-prices-and-free-shipping-introduces-new-express-shipping-program-amazon-prime',
      },
      {
        publisher: 'Shopify merchant platform',
        url: 'https://www.shopify.com/news/shopify-launches-api-platform-and-app-store',
      },
    ],
  },
]
