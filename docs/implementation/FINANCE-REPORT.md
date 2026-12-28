# Dispatch service profitability · Fictional case D

> Revenue is increasing, but we're making less money. Find out why.

Net sales changed by +$30,000.00. Operating profit changed by −$17,800.00, from $34,000.00 to $16,200.00. Gross margin moved from 46.0% to 34.0%.

## Monthly results

| Posted USD | 2026-03 | 2026-04 | Change |
| --- | ---: | ---: | ---: |
| Net revenue | $150,000.00 | $180,000.00 | +$30,000.00 |
| Direct costs | $81,000.00 | $118,800.00 | +$37,800.00 |
| Gross profit | $69,000.00 | $61,200.00 | −$7,800.00 |
| Operating expenses | $35,000.00 | $45,000.00 | +$10,000.00 |
| Operating profit | $34,000.00 | $16,200.00 | −$17,800.00 |

Operating margin moved from 22.7% to 9.0%. Revenue excludes customer refunds. Collections and reported subtotals do not increase revenue.

## Reconciliation of operating profit

| Change | Effect |
| --- | ---: |
| Net sales growth at prior margin | +$13,800.00 |
| Customer mix at prior segment margins | −$21,600.00 |
| Changes in segment margins | $0.00 |
| Operating expenses | −$10,000.00 |
| Total movement | −$17,800.00 |

Sales growth uses the opening gross margin. Mix reprices the closing sales distribution at opening segment margins. The remaining gross profit change measures shifts within segments.

| Segment | Opening sales | Closing sales | Opening GM | Closing GM | Change in gross profit |
| --- | ---: | ---: | ---: | ---: | ---: |
| Service contracts | $120,000.00 | $96,000.00 | 55.0% | 55.0% | −$13,200.00 |
| On-demand customers | $30,000.00 | $84,000.00 | 10.0% | 10.0% | +$5,400.00 |

| Operating cost | Change in expense |
| --- | ---: |
| Cloud compute · Dispatch hosting | +$9,000.00 |
| Application subscription · Fleet software | +$1,000.00 |
| Other operating expense · Office payroll | $0.00 |

## Decisions to investigate

- On-demand customers grew from 20.0% to 46.7% of sales at a 10.0% gross margin. Review discounts and delivery costs on the next renewal cohort. Test a minimum contribution per contract and track wins lost to price.
- Cloud compute · Dispatch hosting increased by $9,000.00. Match invoice quantities and unit rates before changing capacity. Verify any savings against the next bill.

## Limits of this analysis

- This comparison explains the arithmetic. It cannot establish why customers changed their purchases. Check contract terms, cost allocation and invoice timing.

## Journal and supporting references

| Date | Segment | Entry | Source | Value | Status |
| --- | --- | --- | --- | ---: | --- |
| 2026-03-28 | Service contracts | Revenue | 2026-03 SL-11 | $120,000.00 | Owner record |
| 2026-03-28 | On-demand customers | Revenue | 2026-03 SL-12 | $30,000.00 | Owner record |
| 2026-03-28 | Service contracts | Direct costs · Field labor | 2026-03 WL-71 | $54,000.00 | confirmed |
| 2026-03-28 | On-demand customers | Direct costs · Subcontractors | 2026-03 WL-72 | $27,000.00 | confirmed |
| 2026-03-28 | Shared | Cloud compute · Dispatch hosting | 2026-03 AP-31 | $9,000.00 | confirmed |
| 2026-03-28 | Shared | Application subscription · Fleet software | 2026-03 AP-32 | $6,000.00 | confirmed |
| 2026-03-28 | Shared | Other operating expense · Office payroll | 2026-03 PR-81 | $20,000.00 | confirmed |
| 2026-03-28 | Shared | Payments collected | 2026-03 CR-90 | $147,000.00 | Owner record |
| 2026-04-28 | Service contracts | Revenue | 2026-04 SL-11 | $96,000.00 | Owner record |
| 2026-04-28 | On-demand customers | Revenue | 2026-04 SL-12 | $84,000.00 | Owner record |
| 2026-04-28 | Service contracts | Direct costs · Field labor | 2026-04 WL-71 | $43,200.00 | confirmed |
| 2026-04-28 | On-demand customers | Direct costs · Subcontractors | 2026-04 WL-72 | $75,600.00 | confirmed |
| 2026-04-28 | Shared | Cloud compute · Dispatch hosting | 2026-04 AP-31 | $18,000.00 | confirmed |
| 2026-04-28 | Shared | Application subscription · Fleet software | 2026-04 AP-32 | $7,000.00 | confirmed |
| 2026-04-28 | Shared | Other operating expense · Office payroll | 2026-04 PR-81 | $20,000.00 | confirmed |
| 2026-04-28 | Shared | Payments collected | 2026-04 CR-90 | $158,000.00 | Owner record |

Only confirmed expenses from the owner journal enter these calculations. The model dispatch ledger is separate. Verify source references before relying on the result.
