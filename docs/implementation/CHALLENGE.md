# Cove Desk · Seven-day business rehearsal

**CEO decision after review — keep this a discovery project.** Five practices have public websites. No one has agreed to a conversation, paid for a pilot or supplied call logs. The first-five-customer objective is at **0 of 5**. The founder has a proposed $1,000 of capital, one hour daily, low risk tolerance and **zero authorized expenditure**. No outreach, live telephone connection, purchases, agreements, sales or revenue occurred. The three execution samples lasted 94.5, 162.5 and 61.2 seconds. The seven days below are a proposed work schedule.

[Try the offline callback demonstration](../../examples/cove-desk/index.html) · [Practice brief](../../examples/cove-desk/brief.html) · [Sales presentation](../../examples/cove-desk/deck.html) · [Interview and proposal guide](../../examples/cove-desk/sales.md)

[![Fictional callback intake](../../examples/cove-desk/proof/desktop.png)](../../examples/cove-desk/README.md)

## Evidence and the open question

An independent South Florida office with a small front desk and a named owner for callbacks is a possible customer. The initial product would put a routine request in front of a person for confirmation. Its value depends on delays the existing phone system and booking page fail to resolve. A practice manager would need to demonstrate the problem. A practice owner would need to approve the offer. The phone or practice-management provider and a privacy reviewer could each rule it out.

| What we checked | What it supports | What remains open |
|---|---|---|
| [Weave](https://www.getweave.com/ai-receptionist/) | Its product page advertises 24-hour handling, appointment requests, booking and a shared inbox. | Vendor-reported. No independent reliability test or verified price in our evidence. |
| [Arini](https://www.arini.ai/) | The site shows scheduling for new and returning dental patients. | Live product access, pricing and local office adoption were untested. |
| [ADA office hours](https://www.ada.org/resources/practice/practice-management/office-hours) and [cancellations](https://www.ada.org/resources/practice/practice-management/cancellations/) | Scheduling coverage and cancellations are operational concerns. | Neither establishes a local missed-call rate or willingness to buy. |
| [HHS business associate guidance](https://www.hhs.gov/hipaa/for-professionals/privacy/guidance/business-associates/index.html) | Before real data, have qualified counsel review the proposed data flow, relevant roles and required agreements. | No legal determination, patient intake, recording, clinical advice or compliance certification. |

A generic promise to answer after hours overlaps both incumbents. Test a narrower hypothesis. Can a practice manager audit each unconfirmed request, assign a callback and see whether it was acknowledged without replacing the booking system? A negative signal would be a team that already closes every request in one inbox. A primary failure mode is adding a second queue that nobody monitors.

### Public leads in the local CRM

The [fixture](../../scripts/challenge-company.mjs) stores the original organization URLs, a specific question, a qualification caution, one unsent draft and an open follow-up per row. These public pages were manually inspected. The replay uses the recorded observations without crawling. No phone numbers, email addresses or patient records are included. Verify independent ownership, current operations, procurement authority, permission and need before considering contact.

| Public organization | Discovery question |
|---|---|
| [MD Dental](https://md.dental/contact/) | Who owns a request submitted just after Saturday closing? The page says staff confirm times. |
| [Tavory Family Dentistry](https://www.tavorydentistry.com/) | Does someone reconcile web requests and calls about the same appointment? |
| [Sunshine Smiles Dental Clinic](https://www.sunshinesmilesmiami.com/) | How do staff route routine calls across services while keeping urgent calls with people? |
| [iSmile Boca](https://www.ismileboca.com/book-an-appointment/) | What happens when a caller cannot find a suitable time online? |
| [Cielo Family Dentistry](https://cielofamilydental.com/contact/) | Who takes responsibility for replying after hours? |

### Economics to test

A proposed $199 monthly price per office is a hypothesis. For a sensitivity check only, assume $35 monthly fixed support per office, 300 handled minutes at $0.20 and $60 one-time onboarding labor. Contribution before general overhead would be $104 per office per month and $44 in month one. At 600 minutes this falls to $44 and −$16 respectively. A $149 price with 600 minutes leaves −$6 before onboarding. Five paying offices at $199 would represent $995 monthly revenue. All figures are hypothetical. No carrier, inference or labor quote was obtained. Do not infer allowable spend from capital or a projected contribution.

## Reviewable sequence

| Day | One owner hour | Current evidence and stop rule |
|---|---|---|
| 1 | Review founder constraints, named alternatives and likely buyer. | The CEO produced an opportunity brief. Reject the recommendation to contact offices without permission. |
| 2 | Check five source pages and qualifying questions. | Five records, five drafts, five follow-ups. A contact page is insufficient to qualify a lead. |
| 3 | Walk through the intake with synthetic requests. | The locally authored website handles six preset choices and staff handoff. The product has no telephony, calendar write, persistence or patient input. |
| 4 | Compare an interview draft, reviewer notes and revised text. | A manager and writer worked from actual earlier outputs. The owner must remove internal notes and approve a channel and recipient separately. |
| 5 | Walk through the proposed proposal and economics. | Verify costs, support capacity and escalation coverage before quoting. An unanswered invitation would provide no pricing evidence. |
| 6 | Check operating readiness and run a failure exercise. | Assign callback ownership and an escalation deadline. On uncertainty, route to a human. On outage, revert to the practice’s current process, preserve a minimal incident log and reconcile missed requests with a supervisor. No live cutover. |
| 7 | Decide whether further discovery is worth the time. | Review weekly. Seek three documented examples of delays from five **authorized** interviews and two requests for an explicitly priced walkthrough before considering a pilot. Revisit the premise if practices already have effective routing. No outreach schedule is active. |

Before any real onboarding, document the authorized contacts, business hours, exclusions, data retention, escalation path and recovery process. Verify the phone provider's supported handoffs in a test tenant and require staff sign-off on synthetic cases. A practice's system remains authoritative for actual appointments. The demonstration never promises a booking.

## Actual execution

The [desktop proof](../../scripts/desktop-business.mjs) walked through the exact idea, checked the extracted customer, capital and time and then loaded a separate reviewed company fixture. The [challenge script](../../scripts/business-challenge.mjs) materialized the plan with three hires, three draft assignments and four milestones, added a reviewer, and explicitly authorized six text jobs. The script supplies the research, review sequence and owner intervention. The CEO suggests a sequence but does not execute it autonomously. The separate [nested delegation run](DELEGATION.md) tests the manager chain.

| Role and output | First local tokens | Replay tokens | Inspection |
|---|---:|---:|---|
| CEO opportunity brief | 1,526 | 1,515 | The first answer conflated capital and a monthly cap. The replay proposed outreach despite the constraint. Reject both recommendations. |
| Analyst comparison | 887 | 934 | Both vendors identified. The missing demand data concern our supplied evidence, not the vendors' internal metrics. |
| Writer invitation | 888 | 948 | Local text only. Keep internal analysis out of prospective correspondence. |
| Review manager | 978 | 1,040 | Both original reports supplied. Requested a more specific question about out-of-hours handling. |
| Writer revision | 1,023 | 1,087 | Initial revision omitted the interview duration. The replay included “10-minute” yet repeated internal instructions. It still needs editing. |
| CEO comparison | 1,151 | 1,197 | Both versions and the review supplied. No evidence of a customer result. |
| **Total** | **6,453** | **6,721** | Each run used six one-cent accounting estimates under a 16-cent test ceiling. No billed amount was observed. |

Each employee had a separate Hermes home and session file. The script stored each report privately in Company Drive, verified denial to a colleague, granted view access and verified byte equality. It reopened SQLite after review and checked the two report fingerprints and four persisted files before revision. On the replay the employee computer opened a 371-byte research report and returned identical bytes. The scripted owner drove the guest file operations. Generated raw state stays under ignored QA directories. The [teaching](AUTOMATION.md) and [recurrence](RELIABILITY.md) exercises tested employee computer execution separately.

The monthly limit and required phrase checks were added after the initial run. A subsequent outreach warning now flags the observed day-one instruction in a regression test. The replay predates that last guard. A final run after the guard completed six turns in 61.2 seconds at 6,545 reported tokens, six estimated cents and no actual charges. It verified four separate homes and a 285-byte desktop round trip. The initial answer recommended a synthetic exercise. The final CEO comparison suggested sending a revised invitation. It had a different brief and no sending capability. That suggestion was rejected. These targeted checks can miss paraphrases and do not certify copy. The branded demo and materials were authored as review examples during engineering. The model did not build those assets. [Case B](WEBSITE.md) separately demonstrates employee-generated source and a working local preview.

## Reproduce

Use a locally installed model, trusted Hermes checkout and prebuilt computer image. No provider credentials are needed. The loopback port is an example. Use your own running service. Omit the desktop flag to skip the guest.

```sh
npm run build
export RUNORGS_TEST_HERMES="$HOME/.hermes/hermes-agent"
export RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756
export RUNORGS_TEST_MODEL=qwen3:4b-instruct
npm run business:challenge -- --desktop
npm run business:ui
node examples/cove-desk/verify.mjs
```

The enterprise controls, third-party services, commercial outcomes and elapsed-week reliability required for production remain unverified. Review [remaining dependencies](BLOCKERS.md) before adapting this scenario.
