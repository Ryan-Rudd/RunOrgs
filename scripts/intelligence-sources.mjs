// Synthetic demonstrations only. These are supplied public references.
// Do not preload them into live organizations or count them as employee web reads.
export const sources = {
  A: [
    {
      url: 'https://www.arini.ai/blog/open-dental-integration-guide',
      summary:
        'Arini advertises call answering and direct calendar booking for Open Dental practices. Its product description gives a competitor baseline. Test outcomes independently.',
    },
    {
      url: 'https://www.opendental.com/site/apiappointments.html',
      summary:
        'Open Dental documents slot lookup and appointment creation. The create request needs a patient number, operatory and date/time. Confirm permissions and test with synthetic patients.',
    },
    {
      url: 'https://www.hhs.gov/hipaa/for-professionals/privacy/guidance/business-associates/index.html',
      summary:
        'U.S. HHS explains written safeguards when a covered entity shares protected health information with a business associate. Have qualified reviewers assess the actual service and data flow.',
    },
  ],
  B: [
    {
      url: 'https://www.roofingbycurry.com/roof-repair',
      summary:
        'Roofing by Curry names its Sarasota service area, describes common leak problems and directs visitors to a form for a free estimate. Confirm the owner’s actual offer and location.',
    },
    {
      url: 'https://bakerroofing.com/homeowner-services/',
      summary:
        'Baker separates roof repair and replacement, lists service cities and offers estimate scheduling. These are examples of service navigation, with no conversion data.',
    },
    {
      url: 'https://www.w3.org/WAI/tutorials/forms/labels/',
      summary:
        'W3C recommends explicitly associating form labels with their controls. For an estimate form, test that each label’s for value matches the intended input ID.',
    },
  ],
  C: [
    {
      url: 'https://dcsa.org/standards/track-and-trace',
      summary:
        'DCSA specifies a common event model for container shipping, including shipment, transport and equipment events. Confirm access to historical event and arrival timestamps.',
    },
    {
      url: 'https://www.project44.com/platform/visibility/ocean/',
      summary:
        'project44 describes using carrier and forwarder data to estimate arrival times and provide alerts. No accuracy on a prospective customer’s routes follows from this product page.',
    },
    {
      url: 'https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html',
      summary:
        'The scikit-learn guide describes chronological train/test splits and warns against training on future observations. Comparable folds in this implementation require equally spaced samples.',
    },
  ],
  I: [
    {
      url: 'https://www.cozi.com/calendar/',
      summary:
        'Cozi advertises one color-coded family calendar covering school events, appointments and practices. Interview caregivers about changes or handoffs this existing option misses.',
    },
    {
      url: 'https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query',
      summary:
        'Google Calendar documents an authorized query for busy intervals across calendars. Test whether availability alone suffices before requesting detailed event data.',
    },
    {
      url: 'https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions',
      summary:
        'FTC guidance distinguishes child-directed services from general services that knowingly collect personal information from children under 13. Review audience and data flows before collecting data.',
    },
  ],
  J: [
    {
      url: 'https://www.gea.com/en/heating-refrigeration/marine/',
      summary:
        'GEA describes marine cooling applications on fishing vessels, cruise ships and refrigerated cargo ships. Validate parts demand separately for each fleet type.',
    },
    {
      url: 'https://www.sabroe.com/services-and-support/parts',
      summary:
        'Sabroe lists EasyParts as an ordering channel for compressor parts, kits and service sets. Check distributor terms and compressor compatibility with the supplier.',
    },
    {
      url: 'https://www.bitzer.de/en-bz/services/digital-services/mybitzer',
      summary:
        'BITZER describes ePARTS for identifying original spares and a portal for technical documents and production lead times. Confirm the exact part and actual stock before quoting.',
    },
  ],
  L: [
    {
      url: 'https://www.coxautoinc.com/insights/q4-2024-ev-sales/',
      summary:
        'Cox Automotive reports a Kelley Blue Book estimate of 1,301,411 U.S. EV sales in 2024, or 8.1% of sales. The commentary distinguishes pure EVs from plug-in hybrids.',
    },
    {
      url: 'https://www.anl.gov/ev-facts/model-sales',
      summary:
        'Argonne reports over 1.5 million U.S. EV sales and a 9.9% share in 2024. Its light-duty vehicle series includes battery-electric vehicles and plug-in hybrids. Align definitions before comparing.',
    },
  ],
}
