# Evidence for the Intelligence demonstrations

[The demonstration script](../scripts/intelligence-sources.mjs) supplies a small set of public references to six synthetic assignments. The references were selected and checked during development. They demonstrate how a run reasons from supplied material. The [separate public read](intelligence-demonstrations.md#case-r) records a Hermes request, a single-page authorization, retrieval and analysis. The remaining examples use the supplied summaries.

These summaries belong to the demonstration. Keep them outside live company memory. Verify current terms, local requirements and customer-specific permissions before applying a conclusion.

## A · Dental reception

[Arini’s Open Dental integration page](https://www.arini.ai/blog/open-dental-integration-guide) advertises direct scheduling as well as call handling. Buyers may already have that option. A pilot should test a specific advantage such as reliable escalation of unusual calls. The page provides no independent evidence of how often that would happen at a particular practice.

[Open Dental’s appointment API](https://www.opendental.com/site/apiappointments.html) distinguishes a search for available slots from the operation that creates a booking. A synthetic booking test should cover patient identity, the treatment room and appointment time. [U.S. HHS business associate guidance](https://www.hhs.gov/hipaa/for-professionals/privacy/guidance/business-associates/index.html) explains safeguards for disclosures of protected health information. Ask a qualified reviewer to evaluate the practice, vendor roles and data flow before a live pilot.

## B · Roofing website

[Roofing by Curry](https://www.roofingbycurry.com/roof-repair) ties repair symptoms to a specific service area and an online estimate form. [Baker](https://bakerroofing.com/homeowner-services/) offers repair and replacement paths and names the cities it serves. These first-party sites illustrate navigation choices. The prospective roofer must confirm their own service radius, prices, guarantees and credentials. Neither example measures conversion.

[W3C’s labeling tutorial](https://www.w3.org/WAI/tutorials/forms/labels/) gives a testable implementation rule. Pair each form label with its field and verify the association. That check covers one part of form accessibility. Test delivery separately with a controlled destination.

## C · Shipment delay prediction

[DCSA’s event standard](https://dcsa.org/standards/track-and-trace) describes a shared vocabulary for container transport. Ask a potential operator for authorized historical records with both event times and the times the events became available. [project44’s ocean visibility page](https://www.project44.com/platform/visibility/ocean/) describes an existing ETA and alert offering. Compare against both the current workflow and a simple baseline before predicting commercial value.

[The scikit-learn time-series guide](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html) explains why training on later observations can contaminate evaluation on earlier ones. Its comparable-fold condition involves equally spaced samples. For irregular shipments, define chronological cutoffs and evaluate held-out shipments by route. An advertised capability does not establish accuracy on these routes.

## I · Family activities

[Cozi’s calendar](https://www.cozi.com/calendar/) already groups family members’ activities in one shared view. Ask caregivers where pickups, last-minute changes or handoffs still fail. [Google’s free/busy API](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query) offers an availability query, useful for testing whether a prototype can avoid importing event descriptions.

[The FTC’s COPPA guidance](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) addresses child-directed services and actual knowledge of collecting personal information from children under 13. Start with adult interviews and synthetic events. Confirm who uses the service, what data it collects and which jurisdictions apply before collecting family information.

## J · Marine refrigeration parts

[GEA’s marine product overview](https://www.gea.com/en/heating-refrigeration/marine/) distinguishes fishing, cruise and refrigerated freight applications. [Sabroe’s parts ordering page](https://www.sabroe.com/services-and-support/parts) describes existing access to compressor spares and kits. [BITZER’s portal](https://www.bitzer.de/en-bz/services/digital-services/mybitzer) describes tools for identifying manufacturer parts. Together these support a supplier discovery plan. They do not establish resale authorization, available inventory or interchangeability.

Start with a single fleet segment. Obtain a sample of actual, authorized requests and check model, part identifier, lead time and supplier terms. Have the manufacturer or a qualified technician confirm fit before any sale.

## L · Two estimates of U.S. EV sales in 2024

| Source                                                                                       | Reported figure                             | Relevant definition                                                                         |
| -------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [Cox Automotive and Kelley Blue Book](https://www.coxautoinc.com/insights/q4-2024-ev-sales/) | 1,301,411 vehicles and 8.1% of sales        | The report distinguishes pure EVs from plug-in hybrids and flags exclusions in its counts.  |
| [Argonne National Laboratory](https://www.anl.gov/ev-facts/model-sales)                      | Over 1.5 million vehicles and 9.9% of sales | Argonne’s light-duty EV series includes both battery-electric vehicles and plug-in hybrids. |

The percentage shares differ by 1.8 percentage points. Product coverage is a plausible contributor. The pages alone cannot assign every unit of the gap to plug-in hybrids. Ask whether the decision concerns battery-only vehicles or all plug-ins. Align vehicle classes, sales denominators and data revisions, then compare like categories. Preserve both original estimates in the meantime. Averaging them would create a figure with no defined market.
