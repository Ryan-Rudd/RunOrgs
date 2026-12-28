# Finance and model budgets

Open **Business → Finance**. The owner journal belongs to the workspace. Model dispatches, caps, holds and reconciliations belong to the execution host's control.sqlite database. Back up both stores. Workspace exports do not transfer the host ledger.

## Enter and review operating results

1. Use **Add record** to enter revenue, a customer refund, another observed outcome or an expense. Use a unique invoice line or report reference. Keep payment credentials and sensitive customer information out of these fields.
2. Use the same customer segment on revenue and its direct costs. Classify other costs that vary with volume under **Variable operations**. Other operating expense categories are treated as fixed in scenarios.
3. In **Journal**, expand a record to inspect its links. Use **Confirm expense** to post an invoice against an estimate or unknown amount. **Record refund** credits a confirmed expense. Both append evidence and preserve the earlier entry. Credits cannot exceed the unrefunded balance.
4. In **Results**, select two months with positive net sales and use **Export report**. The Markdown report includes source references and the comparison method. The owner must verify completeness and source accuracy.

The journal accepts USD amounts with at most two decimal places. Records store integer cents. Monetary multiplication and division use integer intermediates and round half cents away from zero. The schema caps each record at 100 billion cents and a company journal at 20,000 records. Profit uses posted revenue less sales refunds, direct costs and confirmed operating costs. Gross profit deducts direct costs. Contribution also deducts variable operations. Cash receipts, recurring revenue and separately reported subtotals remain supporting observations. An absent expense category may mean incomplete reporting.

Estimates and unpriced charges stay outside historical profit. Reconcile provider costs on the host, then enter the confirmed invoice line once in the journal if it belongs in the statement. There is no automatic bank, invoice or provider import, multi-currency conversion, accrual adjustment or tax calculation.

## Apply a dispatch limit

1. In a live company open **Model budgets → Edit limits**. Monitoring is the default. Onboarding, project and staffing planning figures do not enforce model spending.
2. To reproduce a small local budget, enter a local estimate of $0.20 per dispatch. Add a company day cap of $0.40. Add any employee, department, project or assignment limits. Select **Enforce limits before model work starts** and **Save limits**. Strict mode requires at least one rule and a positive local estimate.
3. Local model work against an eligible loopback Ollama route consumes one estimated allocation for each dispatch, including a failed dispatch. A local estimate represents an owner-assigned compute allowance. It cannot bound actual electricity or hardware costs. Zero in monitoring mode means no assigned rate. Local calculations that skip the model consume no model allowance.
4. Check **Model costs by employee**, **Financial activity** and the dispatch rows. A warning is recorded when a reservation crosses 80% of a rule. A funding denial places the assignment on hold before the model runs. An unresolved recurring occurrence prevents another occurrence of that schedule from being queued.
5. Open a settled dispatch and enter the source reference and confirmed net cost after any credit. Corrections preserve the prior row in the audit. Refresh the balance, adjust the policy if appropriate and use **Recheck and resume**. The next dispatch checks all applicable limits again.

### Enforcement boundaries

- Every matching rule applies. Department names reflect the employee at dispatch. Project caps require a linked project ID. Assignment caps cover a root assignment and its delegated descendants. Day, Monday week and calendar month windows use UTC. Event rules apply to one dispatch. Lifetime rules include all recorded history for the matching scope.
- A SQLite writer transaction checks exposure and inserts one reservation per attempt. Outstanding holds cross period boundaries. Final amounts are charged to the dispatch period. Attempt and provider-reference uniqueness prevent reusing a dispatch. A genuine retry starts a new attempt and can incur a new cost. A denied dispatch consumes neither an attempt allowance nor a daily model call.
- Unbounded providers are held under strict mode. Existing hosted routes do not offer the trusted pre-dispatch maximum needed to run under strict mode. A simulation in the tests supplies this bound directly to the service. The owner API cannot submit a provider quote. Monitoring permits unpriced work, and an unresolved unpriced amount blocks a matching strict balance until reconciled. Missing token reports are identified independently.
- If the service restarts mid-dispatch, an unreported remote amount remains unknown. Its reserved maximum stays in the balance. The owner must reconcile it against evidence. Repeated settlement is ignored. Revision checks reject stale configuration and reconciliation requests. Lowering a cap does not terminate an existing dispatch.
- Enforcement covers coordinator model dispatches on one execution host. A journal entry, a third-party tool, a subscription or an experiment has no automatic charge or spending approval here. Multiple hosts have independent ledgers. The view displays the latest 60 financial events and pages dispatches 100 at a time.

## Outcomes, experiments and scenarios

**Outcomes** filters the journal by month and employee. Conversion, retention, resolution, quality and citation rates require compatible numerator and denominator cohorts. A dash means insufficient evidence. Links describe association. They do not establish employee causation. The review includes available live assignments created during the month, deadline checks on dated completions and coaching prompts. Review runs with more than one dispatch individually since multi-step work also consumes multiple dispatches.

**Experiments** uses the same versioned records as Intelligence. Enter the objective, hypothesis, method, baseline, thresholds and limitations. Approve through Intelligence and add observations to the original record. The editor locks the test criteria after observations. Review alternative explanations before acting. Recording an experiment does not launch campaigns, pay providers or create a dispatch budget.

**Scenarios** uses a single journal month. Set price, demand, retained demand, capacity, staffing, fixed costs, collection and sales sensitivity. Additional hires add cost. Model capacity gains explicitly. Break-even rounds up to the next cent when contribution is positive. The range changes sales at fixed modeled costs. This sensitivity is hypothetical. Cash assumes same-month payment of costs and excludes opening cash, collections from earlier invoices, financing and taxes.

## Reproduce cases D and J

Run from the repository root with installed dependencies and a version of Node supporting node:sqlite.

```sh
node scripts/finance-proof.mjs
./node_modules/.bin/vitest run src/business/finance electron/runtime/budget.test.ts electron/runtime/coordinator.test.ts
```

**Case D** uses a 16-row fictional dispatch company journal in [fixture.ts](../../src/business/finance/fixture.ts). The proof regenerates [the full report and journal](FINANCE-REPORT.md) with the same deterministic comparison used by Finance. To inspect it interactively, select **Results → Explore example**. This read-only example does not populate company records.

Net revenue rises $30,000 and operating profit falls $17,800. At the opening gross margin the sales increase adds $13,800. The change in customer mix subtracts $21,600 as the 10% margin segment grows from 20.0% to 46.7% of sales. Segment margins stay unchanged. Hosting rises $9,000 and software rises $1,000. The four effects reconcile exactly. A separate test changes direct costs to verify that the diagnosis changes. This is a calculation and report test with a supplied question. It does not evaluate an employee interpreting a natural-language request.

**Case J** uses [budget.test.ts](../../electron/runtime/budget.test.ts), temporary databases and controlled workers. It exercises isolated organizations, competing connections, a long-running worker, recurring work while held, a restart mid-attempt, missing usage, duplicate requests, repeated failure, high quotes, nested scopes, stale revisions, refunds and recovery. The coordinator, owner service, SQL ledger and scheduler are real in these tests. Provider prices and responses are fixtures. No paid generation or actual invoice reconciliation is performed.
