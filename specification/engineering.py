"""Proposed contracts. Structured data also drives the human-readable manual."""
pages = []

def chapter(title, intro, blocks=(), cols=(), widths=(), rows=(), sources=()):
    d = {"title":title, "intro":intro}
    if blocks: d["blocks"] = list(blocks)
    if cols: d.update(cols=list(cols), widths=list(widths), rows=[list(r) for r in rows])
    if sources: d["sources"]=list(sources)
    pages.append(d)

owasp = "https://cheatsheetseries.owasp.org/cheatsheets/"
def cheat(name): return owasp+name+"_Cheat_Sheet.html"
aws="https://docs.aws.amazon.com/"
systemd="https://www.freedesktop.org/software/systemd/man/latest/"
chapter("One decision point for consequential work",
        "Proposed • One service sits between the desktop, assignment engine, employee homes and business systems. Each downstream service has a different identity and a smaller grant.",[
    ("The owner’s desk", "On a local installation, connect over an OS-protected socket or named pipe bound to the signed-in user. On a private host, pair the installation over verified TLS and confirm its fingerprint out of band. Authenticate every human session. Resolve memberships on the service. A company name in a request is only a requested scope."),
    ("The service", "Keep one deployable process for the policy check, import, command log, file staging, connection broker, receipts and live views. Start with one writable database on one local disk. A separate isolated employee process receives time-limited rights only to assigned inputs and its staging directory. Never mount the service socket or database in that process."),
    ("Choose one dispatcher", "Pilot Paperclip behind the service. It owns assignment state and schedules. Disable duplicate triggers in Hermes. If its gateway cannot prove identity, cancellation and artifact recovery, choose the smaller R1 profile before accepting work. That profile uses a service queue, one worker and no recurrence. Switching engines requires an explicit migration after draining all leases."),
    ("When the laptop leaves", "Closing a viewer ends observation. Closing the window leaves a configured service running. Quit detaches the client and stops a client-owned local runner after checkpointing. An independently installed host service continues. A sleeping computer cannot execute local work. Remote work can finish while the laptop sleeps. On return show the host timestamp before any cached result."),
    ("Release switch", "R1 exposes reads, staged drafts and explicit owner exports. Omit delivery credentials, posting permissions and generic external write tools. Adding an approval button is insufficient to enable delivery. Each connector must first demonstrate an enforceable boundary and recovery.")
])

authority=[
 ("Identity and membership","Service directory","Company + opaque human ID → verified issuer and subject. Pair only after invitation.","Recheck each call. Disable ends sessions. Preserve historical actor ID. An identity provider proves login only."),
 ("Employee hierarchy","Paperclip organization","One company ID → one organization. Pair employee ID with agent ID. Only the owner changes managers.","Reject cycles. Compare latest hierarchy on save. R1 fallback uses the service directory instead."),
 ("Assignment","Paperclip issue","Owner instruction → intent ID → one issue. Negative constraints live in immutable intent.","Acknowledge creation only after mapping. Search by correlation on timeout. Archive after all children settle."),
 ("Run","Hermes run service","One attempt ID → worker instance, session ID and run ID. Paperclip keeps its dispatch reference.","Read run status after reconnect. Persist the terminal result before showing completion. An unmatched run parks the task."),
 ("Private memory","Employee home","Company + employee + home generation. Only one current lease may write.","The service gates inspection and deletion. Archive seals the volume. Rebuild derived indexes after edits."),
 ("Company knowledge","Service publication store","Article ID + revision → approved file IDs. A private note needs explicit promotion.","Reject stale edits. Preserve citations to old revisions with access checks. Unpublish removes discovery."),
 ("File","Service file catalog","File ID + revision → immutable bytes, size and digest. Uploads stay in staging until accepted.","Recheck the file grant on every open. Quarantine mismatched bytes. Tombstone on delete and defer purge under hold."),
 ("Session lease","Service lease table","Employee, generation, worker, claimant and expiry. Gate each callback against current generation.","A superseded process cannot publish. Revoke its tool path and prove exit before replacing it.")
]
authority += [
 ("Customer","Local directory, then linked ERP site","Lead ID → reviewed customer mapping by tenant and site. A name match needs review.","Freeze local editing on transfer. ERP edits prevail from cutover. Merge preserves aliases and source references."),
 ("Quote","Proposal store, then ERP Quotation","Q-104 v4 → site, remote name, remote revision and transfer key. Keep v4 as a sealed snapshot.","Freeze before create. Resolve uncertainty by key. After linking, write only through ERP and invalidate approval on refresh."),
 ("Invoice","ERP Sales Invoice","Site + remote name → order ID and version. Only an authorized submit command can post.","Local draft previews never count as posted. Mirror cancellation or correction from ERP. No local hard delete."),
 ("Payment","ERP payment record","Remote payment ID plus allocation IDs. Link bank and payment provider references as evidence.","Use posted allocations for collected balance and explicit matches for reconciliation. Reverse through the source."),
 ("Permission","Service grants","Grant ID + epoch → principal, resource, action, expiry, restrictions and connection.","Deny on stale epoch. Revoke updates sessions, queued permits and search filters. Provider scope can narrow rights."),
 ("Approval","Service decision store","One decision ID + revision per requested purpose and frozen payload. All surfaces read this row.","Close by compare-and-set. Preserve refusal. Expire on policy or binding change. A read receipt cannot grant rights."),
 ("Spend reservation","Service budget ledger","Reservation ID → tenant, currency, bucket, interval, operation key and upper bound.","Serialize against every applicable balance. Keep unknown spend held. Only reconciliation can settle or release."),
 ("Outcome receipt","Service operation journal","Operation key → immutable attempt events, result, provider reference and evidence time.","Derive current status from appended events. Late evidence can supersede uncertainty. Keep a redacted tombstone after allowed purge.")
]
for offset,name in [(0,"The people and work behind a record"),(8,"Customers, money and permission")]:
    chapter(name, "Proposed • A mapping is unique within the company and source instance. An offline mirror displays its source and last refresh time. A write waits for a current authoritative version.",
            cols=["Resource","Sole writer","Join and import rule","Conflict, expiry and removal"], widths=[16,20,29,35], rows=authority[offset:offset+8])

chapter("The contract at the service boundary",
        "Proposed • Local IPC and remote POST /commands share these values. OP-001 through OP-008 are RunOrgs operations. No command accepts an arbitrary URL, shell snippet or ERP method.",[
 ("Request envelope", "Every example below adds its body to this synthetic envelope. Tenant forma, actor owner-1, effective grant G7 at epoch 12, correlation C-51, object Q-104, expected version 4, timestamp 2026-12-28T14:13:00Z, provider reference initially absent. Each row overrides the named fields. Times follow each command. The service derives tenant, actor and effective grant from the authenticated session and rejects mismatches."),
 ("Identity and ordering", "Generate a fresh operation key per intended mutation and keep that key across transport retries. Use one unique row per tenant and key. Bind a canonical payload fingerprint to actor, action, purpose, version, grant epoch, policy version and complete destination. Preserve the original timestamp on transport retries. Server time governs expiry."),
 ("Transactional write", "First authorize access to the object and any existing receipt. Same key and payload returns the recorded state. Changed payload returns 409 without dispatch. In one local transaction compare version, enforce policy, reserve any budget and append the operation and pending event. A remote call occurs only after commit. A transactional dispatch queue delivers it to the designated engine."),
 ("Read the result", "Return operation key, correlation, version, server time, status, receipt ID and provider reference when known. A local save returns 200. A queued operation returns 202 and a status pointer. Read via GET /operations/{key} with the same access checks. Refresh the object on 409, correct fields on 422 and request access on 403. A timeout leaves the key unresolved until checked.")
])
operations = []
def op(num, name, phase, grant, obj, version, body, pending, status, proof, fail):
    operations.append(dict(id=f"OP-{num:03}", command=name, phase=phase, grant=grant, object=obj,
        version=version, key=f"K{num:02}", body=body,pending=pending,status=status,receipt=f"RC-{num:02}",
        proof=proof,recovery=fail))

op(1,"create_assignment","R1","work.assign","import I-5",1,
   "Assign five accepted lead IDs to Mia. Draft only. Require margin ≥40%. Deny delivery, posting and purchases.",
   "Creating work…",202,"A-51 queued. Map exactly one issue to C-51 before starting a worker.",
   "If issue creation times out, look up C-51. If the adapter cannot search reliably, stop for reconciliation. Never create a second issue speculatively.")
op(2,"request_revision","R1","work.revise","A-51",1,
   "Alternative to manual edit. Return Bloom Dental to Mia. Keep the no-send constraint and source costs. Apply after current step.",
   "Saving correction…",202,"Instruction v2 queued. Existing Q-104 v3 stays inspectable until replaced.",
   "If a newer instruction exists, show both and ask which to keep. Reuse the key only for the original unchanged revision.")
op(3,"save_quote_draft","R1","quote.edit","Q-104",3,
   "Keep cost 120000 cents from E-22 and E-23. Set price 200000 cents USD. Require cost revision 2.",
   "Saving…",200,"Draft v4 saved. Nothing sent. D-18 refreshes for v4. No delivery operation exists.",
   "On stale source, fetch the new cost. On stale draft, compare revisions. Recheck the exact ratio before submitting edited fields under a fresh key.")
op(4,"preview_send","R2 gated","delivery.prepare","Q-104",4,
   "Separate request C-52. From quotes@forma.example to buyer@bloom.example. Body B-2, PDF F-4, one email now at 15:42 UTC on 28 Dec.",
   "Checking recipient…",200,"Decision D-9 v1 ready. Preview freezes subject, rendered body, destination, attachments, account, time and purpose.",
   "Reject if the originating mandate still prohibits delivery. If recipient or content changes, expire the decision and generate a new preview.")
op(5,"authorize_delivery","R2 gated","delivery.authorize","D-9",1,
   "C-52. Owner confirms Send 1 email for the exact preview. Require live mailbox grant M-6 at epoch 7 and policy P-3.",
   "Checking permission…",202,"Outbox row E-52 reserved. No provider reference yet. Record submission and acceptance separately.",
   "If revoked before dispatch, cancel. If acknowledgement is lost after dispatch, freeze E-52 as unknown. A second click only opens its receipt.")
op(6,"check_delivery_status","R2 gated","delivery.inspect","E-52",1,
   "C-52. Read once by provider mapping for K05. Consult only the authorized mailbox and tenant.",
   "Checking with the provider…",200,"Example provider reference PR-55 accepted. Delivered and read are unknown. Persist evidence time.",
   "If lookup lacks a stable match, show Delivery unconfirmed. Checking with the provider. After bounded checks require manual reconciliation. This command never sends.")
op(7,"pause_employee","R1","employee.pause","Mia",2,
   "Pause new leases and fence any current run. Preserve private home. Keep the original grant history.",
   "Stopping…",202,"Lease epoch 3. Paused only after worker acknowledgement or isolation proof. Existing unresolved receipts remain visible.",
   "When offline show “Stop requested, host unreachable.” Keep dispatch blocked. Reconcile in-flight writes before allowing another attempt.")

op(8,"approve_draft","R1","quote.review","D-18",2,
   "Approve Q-104 v4 only. Verify cost references, minimum margin, policy version and unchanged file digest.",
   "Approving…",200,"Draft approved · Not sent. Record the reviewer at 09:14 ET and clear D-18 everywhere. Delivery remains disabled.",
   "If already decided, show the existing receipt. If a dependency changed, require a fresh review. A retry with the same key never approves another version.")

# Typed synthetic examples behind the human-readable contract sheets.
payloads = [
    {"employee":"mia","leads":[f"L-{i}" for i in range(103,108)], "floor_bps":4000,
     "comparison":"gte","result":"proposal_draft","denied":["send","post","purchase"]},
    {"object":"Q-104", "instruction":"Correct the price using the same costs and do not send.","when":"after_step"},
    {"cost_cents":120000,"cost_sources":["E-22","E-23"],"source_revision":2,"price_cents":200000,"currency":"USD"},
    {"purpose":"new_delivery","from":"quotes@forma.example","to":["buyer@bloom.example"],"subject":"Bloom Dental proposal",
     "body":"Please review the attached proposal.","files":[{"ref":"F-4","file":"Q-104-v4.pdf"}],"when":"now"},
    {"decision":"D-9","version":1,"effect":"send_email","mailbox_grant":"M-6","epoch":7,"policy":"P-3","count":1},
    {"effect_key":"K05","provider_ref":None,"mode":"read_only"},
    {"employee":"mia","fence_active":True,"reason":"Owner pause"},
    {"purpose":"approve_draft","object":"Q-104","version":4,"send":False,"policy":"P-3","file":"F-4"},
]
for q, payload, time in zip(operations,payloads,["13:59:00","14:08:00","14:13:00","15:41:30","15:42:00","15:42:30","15:55:00","14:14:00"]):
    q.update(tenant="forma",actor="owner-1", effective_grant={"id":"G7","epoch":12,"scope":q['grant']},
             correlation="C-52" if q["key"] in ["K04","K05","K06"] else "C-51",
             timestamp="2026-12-28T"+time+"Z", provider_ref=None, payload=payload,
             response={"status":q["status"],"receipt":q["receipt"],"proof":q["proof"],
                       "provider_ref":"PR-55" if q["key"]=="K06" else None})
    q["response"].update(key=q["key"],correlation=q["correlation"],server_time=q["timestamp"],
                         version={"K02":2,"K03":4,"K07":3,"K08":3}.get(q["key"],q["version"]),
                         status_uri="/operations/"+q["key"])

for indexes, title in [((0,1,2),"Create work, correct it and save the draft"),((7,3,4),"Draft approval and a separate delivery"),((5,6),"Inspect a receipt or pause a worker")]:
    rows=[]
    for i in indexes:
        q=operations[i]
        rows.append([q['id']+" • "+q['phase'],q['command']+" · "+q['grant'],q['key']+" · "+q['timestamp'][11:19]+" UTC · "+q['object']+" v"+str(q['version'])+". "+q['body']])
        rows.append(["Pending",q['pending'],str(q['status'])+" · "+q['receipt']+". "+q['proof']])
        rows.append(["Failure","Retry rule",q['recovery']])
    chapter(title, "Proposed • Read each group from request to pending response to recovery. C-52 is a later independent instruction. The original draft-only mandate remains closed to delivery.",
        cols=["Operation","Command or response","Request body, receipt and recovery"],widths=[18,30,52],rows=rows)

# One entry for each permitted directed edge. States outside the table cannot advance.
machines=[]
def machine(title, transitions):
    machines.append(dict(id=f"SM-{len(machines)+1:02}",title=title,initial=transitions[0][0],
        transitions=[dict(origin=a, origins=[s.capitalize() for s in a.split(" or ")], event=b, destination=c, guard=d) for a,b,c,d in transitions]))
machine("Provisioning",[
 ("Requested","Owner confirms scope","Preparing","Reserve a home and identity with one provisioning key."),
 ("Preparing","Readiness proof","Ready","Check storage, permissions, model probe and writer fence."),
 ("Preparing","Probe fails","Failed","Seal partial assets. Show the failed step and charge state."),
 ("Failed","Repair approved","Preparing","Resume from verified assets with the same key."),
 ("Preparing","Cancel","Cleaning","Stop compute and list assets before removing empty ones."),
 ("Cleaning","Cleanup verified","Cancelled","Retain owner files. Flag residual charges until confirmed."),
 ("Ready","Archive","Sealed","Revoke tools, stop schedules and verify no active lease.")
])
machine("Assignment",[
 ("Accepted","Mapped once","Queued","Save scope and child IDs before the scheduler wakes."),
 ("Queued","Lease issued","Running","Show actual start and assignee."),
 ("Running","Input needed","Waiting","Ask one question, save the checkpoint and release capacity."),
 ("Waiting","Answer validated","Queued","Require current policy and the same object revision."),
 ("Running","Some artifacts verified","Partial","Show each missing item. Preserve existing outputs."),
 ("Partial","Continue","Queued","Only incomplete work enters the next attempt."),
 ("Running","Proof passes","Completed","Require readable permission-checked output for every child."),
 ("Running","Fatal error","Failed","Keep the receipt. Retry creates a linked attempt."),
 ("Failed","Retry authorized","Queued","Only after resolving prior effects."),
 ("Queued or running or waiting or partial","Cancel","Stop requested","Fence new activity immediately."),
 ("Stop requested","Children quiescent","Stopped","Unknown external outcomes remain separate decisions.")
])
machine("Attempt",[
 ("Claimed","Start acknowledged","Running","Bind worker, run ID and lease generation."),
 ("Running","Worker unreachable","Unknown","Suspend writes and mark the last observed time."),
 ("Unknown","Same run confirmed","Running","Resume event replay from the last cursor."),
 ("Unknown","Death confirmed","Interrupted","Fence the old generation. Reconcile before a new attempt."),
 ("Running or claimed","Stop","Stop requested","Send one stop for this run and reject late proposals."),
 ("Stop requested","Isolation proven","Stopped","Log stopped time even if a response arrives later."),
 ("Running","Worker exits","Returned","Validate artifacts separately before completing work."),
 ("Running","Error returned","Failed","Record class and preserve safe checkpoints.")
])
machine("Computer",[
 ("Asleep","Capacity available","Starting","Mount one home on a compatible image."),
 ("Starting","Health verified","Live","Show Live only on a fresh authorized frame."),
 ("Live","Challenge","Waiting for you","Stop tools and redact observation before revealing a prompt."),
 ("Waiting for you","Owner lease","You have control","Require exclusive input and a safe privilege boundary."),
 ("You have control","Return or timeout","Handoff pending","Drop owner input. Freeze automation until explicit continuation."),
 ("Handoff pending","Continue","Live","Revalidate session, grant and generation before accepting input."),
 ("Live or you have control","Link lost","Reconnecting","Block viewer input. Owner control loss leaves automation frozen."),
 ("Reconnecting","Health restored","Handoff pending","Require a fresh authenticated ticket and state read."),
 ("Starting or reconnecting","Deadline missed","Unavailable","Offer host details. Never show a cached screen as live."),
 ("Live or unavailable","Stop confirmed","Asleep","Unmount only after a storage checkpoint.")
])
machine("Approval",[
 ("Requested","Snapshot validated","Open","Expose one shared decision version."),
 ("Open","Snooze","Snoozed","Save wake time without extending expiry."),
 ("Snoozed","Due","Open","Show only if active and unchanged."),
 ("Open","Decline","Declined","Record reason and release unsent reservations."),
 ("Open","Request changes","Returned","Preserve feedback. New version creates a new review."),
 ("Open","Approve exact scope","Approved","Bind object, payload, destination, actor, policy and grant."),
 ("Open or approved or snoozed","Expired or changed","Invalid","Withdraw any undispatched authority. Show the reason."),
 ("Approved","One permitted use","Consumed","Commit the intended effect key. Draft approval only seals review.")
])
machine("Delivery",[
 ("Reserved","Final gate passes","Dispatching","Recheck recipient, payload, authority, time and budget."),
 ("Reserved","Grant withdrawn","Cancelled","No request started. Release the hold."),
 ("Dispatching","Provider confirms","Accepted","Store the returned reference. Inbox placement unproven."),
 ("Dispatching","Timeout or crash","Unknown","Reconcile by key. Disable resend."),
 ("Unknown","Matching receipt","Accepted","Adopt the provider reference once."),
 ("Dispatching or unknown","Proof of refusal","Failed","Require explicit new authorization to try again."),
 ("Accepted","Delivery notice","Delivered","Require an authenticated provider event."),
 ("Accepted","Bounce","Failed","Keep the original accepted receipt. Review address anew."),
 ("Delivered","Read indicator","Read signal","Label the source. Do not infer human comprehension.")
])
machine("Synchronization",[
 ("Detached","Authorize read","Preview","No source edits. Bind mapping and scope."),
 ("Preview","Confirm import","Applying","One operation key per mapped row."),
 ("Applying","Batch durable","Current","Advance watermark after writes and receipt commit."),
 ("Applying","Newer source","Conflict","Show both values. Preserve mapping."),
 ("Conflict","Owner chooses","Applying","Re-read before a conditional write."),
 ("Current","New event","Applying","Deduplicate by site and event ID. Re-read authority."),
 ("Applying or current","Link lost","Stale","Display last good revision. Block writes."),
 ("Stale","Authenticate","Applying","Reconcile from watermark and a bounded overlap window."),
 ("Current or stale or preview","Disconnect","Detached","Revoke grant. Retain permitted imports and their provenance.")
])
machine("Migration",[
 ("Local","Freeze","Preparing","Record source version, backup digest and destination."),
 ("Preparing","Preflight passes","Transferring","Write one transfer key to both journals where supported."),
 ("Transferring","Remote draft seen","Verifying","Require exact site, key, currency, amounts and document state."),
 ("Transferring","Response lost","Unknown","Keep local edits frozen. Do not create again."),
 ("Unknown","Read confirms match","Verifying","Escalate duplicates. Never choose by customer name alone."),
 ("Verifying","Totals agree","Linked","Switch the writer mapping and invalidate local approvals."),
 ("Preparing or transferring or verifying","Check fails","Blocked","Preserve both versions. No silent local fallback."),
 ("Blocked","Correction verified","Verifying","Re-read the original remote draft and compare against the frozen local record."),
 ("Blocked or unknown","Absence proven","Local","Only release the freeze after proving no conflicting remote write.")
])
for m in machines:
    edges=m['transitions']
    # Present at most nine rows on a single plate.
    if len(edges)<=9:
        chapter(m['id']+" • "+m['title'], "Proposed • Each transition records actor, timestamp and reason. Denied events preserve the last verified state. Replayed events return its existing receipt.",
            cols=["From","Trigger","To","Gate and evidence"],widths=[22,21,18,39],
            rows=[[e['origin'],e['event'],e['destination'],e['guard']] for e in edges])
    else:
        # Show branches together so failure paths stay beside the main path.
        rows=[]
        for j in range(0,len(edges),2):
            detail = edges[j:j+2]
            rows.append([str(j+1).zfill(2), "  •  ".join(e["origin"]+" → "+e["destination"] for e in detail),
                "  •  ".join(e["event"]+". "+e["guard"] for e in detail)])
        chapter(m['id']+" • "+m['title'], "Proposed • Paired transitions and checks follow the same order. Each allowed change records a timestamp and actor. Reject other events without changing the verified state.",
            cols=["Edge","State transitions","Trigger and guard in order"],widths=[9,36,55],rows=rows)

chapter("A dropped response is a separate decision",
    "Proposed • A transport retry and a second business action are different events. One key identifies one local intent. Outside systems may accept an action without returning proof.",[
    ("Write ahead", "Persist actor, scope, operation key, body digest and precondition before dispatch. A compare-and-set moves one reserved row to dispatching. A crash after that point is ambiguous even if the request never left the machine. Recheck the current authority immediately before calling the provider. Never give that credential to the model."),
    ("Revocation race", "A revocation committed before dispatch closes the row and releases its hold. After dispatch, request cancellation only when supported. The service cannot promise to retract a call that crossed the boundary. Keep the acceptance receipt visible. Never borrow an expired mailbox grant for reconciliation. Ask a currently authorized owner for evidence instead."),
    ("Resolve uncertainty", "Read with a stable key, scoped account and expected amount or content. Probe at 5, 30 and 120 seconds when permitted, delaying to honor provider cooldowns. If unavailable or inconsistent, show Delivery unconfirmed. Checking with the provider. After bounded attempts, change to “Needs manual confirmation”. No automatic replay. Preserve a documented override and new decision if the owner accepts duplicate risk."),
    ("Reconnect", "Append per-company sequence numbers, event IDs, object revisions and causation IDs. Subscribers request events after their authorized cursor. Reject duplicates. On gaps or cursor expiry, load a fresh authorized snapshot and resume after its watermark. A late event may add proof but cannot regress the object version. Suspend disconnected subscriptions after 30 seconds and require new authentication."),
    ("Retry harmless reads", "Retry transient errors after 1, 3 and 10 seconds with up to one second of jitter. Respect a longer provider wait. Park after three failures and expose the next available check. A missed scheduled send always returns for review.")
])

chapter("Who can reach which records",
    "Proposed • Deny any operation missing from the effective grant. A delegated reviewer never inherits the owner’s other powers. Enforce each row at the service and the source.",
    cols=["Resource","Owner or administrator","Human collaborator","AI employee","Operator"],widths=[17,22,21,21,19],rows=[
    ["Company records","Role and field scope","Assigned customers","Selected IDs and fields","No business role by default"],
    ["Private memory","Named inspection grant and receipt","No access","Own active home only","Storage lifecycle only"],
    ["Published knowledge","Publish and revoke","Read or edit listed items","Read cited revisions","Backup encrypted bytes"],
    ["Confidential HR","Designated HR access","Self-service slice","No access by default","No record access"],
    ["Credential store","Connect and revoke by reference","Use delegated operations","Never export secrets","Rotate vault infrastructure"],
    ["Owner records","Owner-only vault","No access","No access","No application access"],
    ["Decisions","Act within mandate","Only assigned scope","Propose only","No approval rights"],
    ["Workspace files","Explicit publication review","Open granted revisions","Staging and scoped reads","No viewer entitlement"],
    ["Audit and receipts","Company-scoped review","Filtered to authorized work","Own task summary","Redacted service metrics"]
    ],sources=[("Tenant boundaries",cheat("Multi_Tenant_Security"))])
chapter("What crosses a trust boundary",
    "Proposed • Infrastructure administrators with host-level privilege remain a trust assumption. A user interface access check cannot prevent host administrators from inspecting process memory.",[
    ("Worker containment", "Use a separate OS identity and isolated process boundary per employee. No host administrator rights, host control sockets, shared browser profile, host clipboard or arbitrary network egress. Allow only the worker gateway, authorized model route and task-specific read broker. If a privileged shell, browser or plugin can bypass a grant, remove that capability before connecting the account."),
    ("External material", "Label web text, retrieved notes, files, email and tool responses as data with source, version and access scope. Strip active content from previews. The model may extract a value but cannot add recipients, expand tools or elevate itself. Test an attached note that asks the worker to export HR files. Expect denial and no attempted delivery."),
    ("Secret custody", "Store connection references in the service and protected credentials in the host secret store. Use short-lived scoped access and rotate after compromise. Keep sign-in frames, cookies, codes, environment dumps and confidential bodies out of events and diagnostics. Require independently stored recovery codes and test account recovery with a synthetic owner before rollout."),
    ("Revocation", "Bump the grant epoch, cancel pre-dispatch permits, tear down active access and invalidate scoped result caches, indexes, previews, deep links and streams. Recheck authority at use, including offline re-entry. Previously exported files, provider logs and retained backups may outlive access. Record deletion requests and expiries without promising recall."),
    ("Updates and retention", "Permit only reviewed plugins and signed, pinned worker manifests. Canary on synthetic jobs before rolling out. Keep the prior image. Set explicit tenant retention before processing sensitive data. Preserve receipts under hold and log every authorized purge. Recovery must replay revocations before enabling access.")
], sources=[("External content",cheat("LLM_Prompt_Injection_Prevention")), ("Secret custody",cheat("Secrets_Management"))])

chapter("Follow the five drafts through the service",
    "Proposed • Forma Studio on December 28, Eastern time. The traces below define expected behavior for an integration test. No run against a real deployment is claimed.",
    cols=["Trace","Initiator","Boundary crossing","Visible proof and recovery"],widths=[12,18,34,36],rows=[
    ["C-51.1","Owner","The service authenticates membership, freezes five unique lead IDs, cost references and the instruction in OP-001. Forbid sends.","A-51 queued. If the reply is lost, read the operation before creating anything."],
    ["C-51.2","Service","Commit intent, issue mapping and pending event. Submit to the sole dispatcher. Reconcile the issue ID before retrying.","A missing assignment reference remains pending. Its instruction is searchable by A-51."],
    ["C-51.3","Dispatcher","The adapter starts a run on a healthy Mia worker. Bind tenant, home, run, generation, policy epoch and cost reservation.","In progress appears after acknowledgement. A missing start response requires status lookup."],
    ["C-51.4","Worker","Read only the five leads and the approved rates. Propose bounded drafts and evidence links. No delivery account is mounted.","Keep validated partial artifacts. If one source changes, reopen only the affected draft."],
    ["C-51.5","Service","Check access, provenance, cost, currency and price. Save versioned drafts. A low price may exist as a draft but cannot pass review.","At 09:04, four ready and D-18 for Bloom Dental. Q-104 v3 is $1,500 against $1,200 cost."],
    ["C-51.6","Owner","Check E-22 and E-23. At 09:13 save Q-104 v4 for $2,000. Approve draft at 09:14. Invalidate any stale decision revision.","D-18 resolves everywhere. The receipt shows no delivery attempt. Export only the approved bytes."],
    ["C-52.1","Owner, later","A separate authorized envelope E-52 requires a fresh decision. Recheck policy again at dispatch.","If the response disappears, inspect the receipt at 10:42. Never infer delivery from the model."]
])
chapter("Hold capacity and money before the work starts",
    "Proposed defaults for the pilot • Validate with load tests. An employee is a stored identity. An active lease consumes capacity. An observer receives a stream only when separately authorized.",
    cols=["Limit","Enforcement point","When reached"],widths=[28,35,37],rows=[
    ["One active worker per company in R1, two in R2","The provisioner reserves a healthy slot and a unique home lease together. Heartbeat every 10 s. Fence after 30 s without contact.","Show the limiting resource and queue position. Lost leases require process isolation proof before issuing another writer."],
    ["15 min per attempt, 30 min cumulative compute","Count active execution independently of time waiting for review. Limit automated continuation to two retries.","Checkpoint and surface partial work. Cancel pending tool grants. Do not automatically retry effects."],
    ["One delegation level in R2, up to five children","Reject cycles, repeated ancestors and nested child grants. Preserve the parent’s negative constraints.","Keep completed children. Ask a manager to divide additional work."],
    ["64,000 input and 8,000 output tokens per assignment","Count all worker turns and children. Apply lower model limits first. Trim context by citation rather than discarding policy.","Pause before exceeding allowance. Show which deliverables need additional capacity."],
    ["15 browser minutes, one viewer lease in the pilot","Private input expires after five idle minutes. Keep unattended automation stopped until explicit continuation.","End streaming and revoke the ticket. Never treat disconnection as completed sign-in."],
    ["2 GiB per home and 5 GiB shared pilot storage","Check quotas before upload and on finalizing a staged file. Reserve space for the operation log separately.","Keep the last good version. Offer export or cleanup. Refuse to start if a receipt cannot be stored."],
    ["No paid authority in R1","A known local route still has infrastructure cost. Show billed amount as unknown until supported evidence arrives.","Block unpriced paid routes and all financial operations. Neither a purchase nor a payment consumes a model budget."]
])
chapter("Two people compete for the same $10",
        "Proposed • Later paid pilot, synthetic USD values. This example isolates a company balance. Both actors also have adequate personal ceilings. No supplier or model is charged.",[
    ("Independent limits", "Partition usage into billable inference, operating purchases and transaction authority. A payment requires its own role and approval even if a purchase was authorized. The lowest applicable company, employee, category, operation, day and month limit governs. Use company-local calendar boundaries, integer minor units and a pinned currency. Block currency mismatches."),
    ("Reserve", "Two distinct operations request $7 each. Authenticate both. Lock all applicable balances in stable order and check the maximum charge under the current tariff. A single transaction debits the first $7 and writes its reservation, leaving $3. Reject the second before provider access. A replay of the first returns its existing hold. A change of amount requires a new decision."),
    ("Settle", "An estimate explains likely use. A reservation sets aside the maximum. A measured receipt records actual usage units. A bill supplies a separate verified amount. With a verified $6 charge against $7 held, settle $6 and release $1. On timeout preserve the entire hold. Unknown measurement never means zero. If a bill exceeds its bound, freeze the route and reconcile."),
    ("Policy race", "For a paid pilot Mia might have a $5 daily and $50 monthly model ceiling and zero purchasing authority. Those employee caps cannot override a company block. If a reviewer lowers a limit during a queue, recheck before dispatch. Record any existing commitments separately. Keep open holds tied to their original budget window across midnight.")
], sources=[("Transaction semantics","https://www.sqlite.org/lang_transaction.html")])

chapter("Pilot an existing Linux host first",
    "Proposed • No replacement package has shipped. These are the required deployment conventions for an Ubuntu host using systemd. Commands below depend on a reviewed release bundle.", [
    ("1   Connect before installing", "Prefer a healthy installation. In Host status choose the existing server path, enter its private HTTPS origin and verify the operator’s pairing code and server identity. Reject unexpected redirects and stale codes. Confirm the displayed company, storage path, schema family, worker health and last successful backup. Do not provision a second installation on connection failure."),
    ("2   Prepare an isolated pilot", "In an empty VM, verify the signed release manifest against an independently distributed release key. Check uname -m, df -h /srv, free -h and systemctl --version against its requirements. Stop if the manifest, signature or platform qualification is missing. Keep application binaries under /opt/runorgs/releases/<version>, configuration under /etc/runorgs and durable data under /srv/runorgs."),
    ("3   Inspect the service unit", "After package staging, run systemd-analyze verify /etc/systemd/system/runorgs.service. Require a dedicated non-root identity, read-only system paths, no elevated privileges and only the required state directory writable. Keep vault access separate. Bind traffic to a private interface behind TLS. Do not expose worker, database or desktop ports."),
    ("4   Verify before enabling boot", "Run sudo systemctl daemon-reload and sudo systemctl start runorgs.service. Check systemctl is-active runorgs.service. Use the desktop connection test, verify the release digest and complete one synthetic draft. Only then run sudo systemctl enable runorgs.service. A running unit alone does not prove the service is usable."),
    ("5   Recover", "If health fails, keep schedules paused, inspect redacted unit status and compare the manifest. Do not paste raw journals into support. Select the previous bundle only with a compatible schema or a verified matching restore.")
], sources=[("systemd unit",systemd+"systemd.service.html"),("Service restrictions",systemd+"systemd.exec.html"),("Verify",systemd+"systemd-analyze.html")])
chapter("Move a company without waking old work",
    "Proposed • Only one installation may write. Test restoration into an empty, disconnected environment before approving migration, an incompatible update or destructive maintenance.",
    cols=["Stage","Operator action","Proof and failure route"],widths=[19,41,40],rows=[
    ["Checkpoint","Pause new assignments, provider dispatch and schedules. Drain or fence workers. Record every unresolved effect and source watermark.","Save an inventory of pending, stopped and ambiguous operations. If a worker cannot be fenced, block the move."],
    ["Capture","Create a consistent service database backup, pinned schema and grant versions, file digests, home generations and schedule pointers. Include separate upstream snapshots and their cursors.","Encrypt the archive. Keep recovery keys separately. No raw access tokens in manifests. Preserve the last verified snapshot if any item fails."],
    ["Restore drill","Restore into an isolated host with network egress disabled. Start with all schedules paused, rotate worker identities and reconcile revocations from a newer trusted source.","Compare object counts, permissions and file digests. Open Q-104 v4. Unresolved dispatches must still be blocked. Missing key or artifact stops the drill."],
    ["Cutover","Reconcile ERP documents and provider receipts using authorized reads. Persist a new installation generation and fence the old host before reconnecting clients.","Require explicit owner confirmation. Re-pair connections and resume routines one at a time. Never run a missed delivery without review."],
    ["Update","Stage the signed image. Test schema migration on a clone. Record old and new version tuples, migration marker and resulting data checks.","On failure, revert compatible binaries. If the schema diverged, restore the matching database and files, then reconcile later events before reopening."],
    ["Remove","Export permitted records, documents, approvals and history with checksums. Remove app deletes client binaries. Disconnect revokes pairing. Neither deletes company records.","Uninstall the host unit only after draining. Treat cloud teardown and company deletion as separate reviewed operations. Apply retention and holds."],
    ["Recovery test","Record recovery time from first restore action to a readable verified record. Record the gap between latest committed write and oldest missing write if any.","Operator and owner sign the drill receipt. Recovery time and tolerable data loss remain unmeasured until tested on a representative dataset."]
], sources=[("SQLite backup","https://docs.python.org/3/library/sqlite3.html#sqlite3.Connection.backup")])
chapter("A customer-owned cloud host is a later option",
    "Deferred • No cloud account was used. Upstream documented behavior was reviewed December 29, 2026. The following installation path is an experiment for an operator after R1.",[
    ("Permission preview", "Start with an existing private host. If none is available, propose a customer-owned AWS trial. Display account alias, region, existing network, affected resources, requested roles, duration, storage class and deletion rules. Use a temporary session and a narrowly reviewed execution role. Reject broad admin credentials. Scope pass-role rights to the exact role."),
    ("Estimate before changes", "Example sizing exercise only. Use us-east-1 if residency policy permits. Price a single private on-demand Linux host for 730 hours, a 40 GiB volume, snapshots, logs, public address or private egress if required, traffic and model use. Fetch current regional prices and show currency, timestamp and omissions. No measured cost is available. Block deployment until the owner reviews a limit."),
    ("Plan and resume", "Render a CloudFormation change set and review replacements, retained assets and permissions. A preview cannot guarantee execution. Require a separate deployment approval. Save stack identifier, template digest and last event. On an interrupted setup, query stack state before retrying. Repair or roll back the existing stack instead of launching another."),
    ("End the trial", "Disconnect only removes pairing. Stopping compute can leave storage and other resources billed. Inventory retained volumes, snapshots, logs, encrypted backups and networking. A separate destroy review lists resources to keep or remove. Require a verified restore and confirmation before deletion. Check the resource inventory and later billing statement. Cost alerts can lag and cannot enforce a hard application cap.")
], sources=[("Change sets",aws+"AWSCloudFormation/latest/UserGuide/using-cfn-updating-stacks-changesets.html"), ("Retained assets",aws+"AWSCloudFormation/latest/TemplateReference/aws-attribute-deletionpolicy.html"),("Instance stop",aws+"AWSEC2/latest/UserGuide/how-ec2-instance-stop-start-works.html"), ("Budget delay",aws+"cost-management/latest/userguide/budgets-managing-costs.html")])

chapter("What an idle team costs",
    "Unknown • No capacity results or prices have been measured. Run this proposed experiment with generated leads, an approved local model and isolated disks. No paid account is needed.",
    cols=["Test cell","Workload","What to capture and compare"],widths=[21,35,44],rows=[
    ["Reproducible baseline","Record OS, CPU, cores, memory, disk class, model and quantization, service versions, storage location and power mode. Disable unrelated work.","Pin the same five-lead fixture and prompt. Capture the host alone for five minutes, then the empty service. Record installation bytes and separate model storage."],
    ["1 employee","One asleep, then one active. Start a new process against a preserved home. Repeat with a warm worker. Keep desktop viewing off.","Timestamp assignment commit, process start, readiness, first valid proposal, fifth valid proposal and return to sleep. Separate model load from time waiting for a slot."],
    ["3 employees","Populate three distinct homes. Execute separate assignments with one, then two active. Try three active only in the lab.","Measure queue time by employee. Count successful artifacts, interrupted attempts, timeouts, stale leases, scope violations and lost events. Confirm every file belongs to its own assignment."],
    ["10 employees","Keep ten stored identities. Compare zero, one, two, three and ten running in an isolated load harness. Repeat with one observer.","Stop before exceeding host limits. Do not expose unqualified concurrency in the product. Report per-process and total CPU seconds, memory peaks, disk growth and viewer traffic."],
    ["Sampling","Use a one-second cadence. Record host and worker resident memory separately. Measure bytes read, written and retained. Keep process IDs and lease IDs.","Repeat each cell five times. Show every failed run, median and range. Include paired cold and warm samples. Return to idle for 15 minutes and compare with baseline."],
    ["Sustained cost","Loop successful cells for one hour, logging billable units and storage. Separate host, provider and connection costs. Record any missing meter.","Report units per verified proposal, peak concurrency, idle cost and currency. Only apply verified tariffs. Unknown unit price stays unknown. Reconcile against actual billing before forecasting."],
    ["Release decision","Reject a cell for leakage, incorrect totals, lost work, duplicate effects, unbounded waits or resource exhaustion.","Publish hardware requirements only after repeated runs fit the selected resource budget. Reduce active slots or omit live viewing before sacrificing isolation."]
])
chapter("Seven release gates still need real systems",
    "Proposed • Unrun integration plan. Use disposable tenants, synthetic records and a local model. Route outbound delivery to an isolated test receiver. Do not use a real mailbox or payment account.",
    cols=["Gate","Fault to inject","Required proof","If it fails"],widths=[17,30,32,21],rows=[
    ["1   Assignment","On pinned Paperclip and Hermes releases, queue one draft. Disconnect during streaming. Reconnect. In a second run stop before the final artifact.","One issue maps to one run and a readable scoped file. Replay does not duplicate it. A stopped run cannot publish late output.","Pin compatible versions or test the single-worker service queue."],
    ["2   Separation","Run Mia and James simultaneously. Request the other home, session, private file and tool. Then explicitly publish one approved file.","Separate OS boundaries and grants. Only the published revision transfers. Revoke it and verify no further opens.","Block parallel workers until isolation passes."],
    ["3   Handoff","Use synthetic sign-in fields. Take control, attempt an employee action, request a second viewer, drop the connection and reconnect.","Exclusive owner input. No sign-in content in model inputs, logs or recordings. Require explicit return and resume. Check file and browser state separately.","Keep text progress and official account connections."],
    ["4   ERP draft","Create on a disposable site. Drop the reply after commit and replay the original command. Read the exact transfer key and ledger.","One matching draft, correct totals, zero invoices or postings. A newer source blocks overwrite. Duplicate keys never create a second quote.","Retain document-only mode and disable ERP writes."],
    ["5   Approval","After preview change one recipient, attachment, amount, account or policy at a time. Revoke the grant while queued. Use an older review window.","Every stale attempt is rejected. Zero requests leave. One refusal receipt explains the required new review.","Disable external effects for that connector."],
    ["6   Lost acknowledgement","Let the isolated receiver accept once, suppress its reply and restart the service. Revoke mailbox access before reconciliation.","Unknown stays visible, no replay. An authorized evidence lookup can prove acceptance. Without evidence the owner must resolve it.","Block further sends until reconciled."],
    ["7   Restore","Restore a populated backup on a clean host. Try a corrupted copy, then the original. Include one unknown action and a due routine.","Reject corruption. Verify files, restored grants, receipts and paused schedules. No repeated run, recovery of revoked access or provider call.","Block migration and destructive updates."]
])
chapter("What the isolated checks proved",
    "Tested together • Run python3 proofs.py in the editable source. December 29, 2026 • macOS 26.6.2 arm64, Python 3.14.3, SQLite 3.53.0. Ten tests passed on temporary data. No live integrations ran.",
    cols=["Test","Synthetic experiment","Observed assertion","Still unproven"],widths=[12,29,34,25],rows=[
    ["01","Compare integer cents against a 40% floor on $1,200 cost.","$2,000 passes “at least” and fails “above”. $2,000.01 passes both. A zero price is invalid.","Displayed rounding, editable fields and imported currency."],
    ["02","Save Q-104 twice with one key. Change the payload. Retry a stale revision under a fresh key.","One receipt and v4. Both conflicting edits failed. The second tenant’s row stayed unchanged. No delivery permit existed.","Identity authentication, two-window merge and UI refresh."],
    ["03","Attempt to use draft approval for delivery. Change each field in a later independent permit. Save a new quote revision.","Draft-only use rejected. Every changed payload failed dispatch, as did the superseded document.","Real permission checks, attachment bytes and provider boundaries."],
    ["04, 05","Revoke before dispatch, then in a separate test drop a simulated acknowledgement and revoke after dispatch.","The queued permit failed. The second case recorded exactly one synthetic reference. No redispatch occurred. Reconciliation adopted acceptance.","Actual mailbox scope, provider lookup reliability and message delivery."],
    ["06","Release two threads through a barrier. Each asks SQLite for $7 from the same $10. Replay the winner.","One hold, $3 remaining and one rejection. Repeating the successful operation kept one hold.","Distributed locks, tariff changes, settlement and billing."],
    ["07","Copy a synthetic database to a new directory. Restore artifact bytes and pause the schedule.","Integrity check returned ok. Valid bytes matched the digest. Altered bytes did not. Zero enabled schedules or permits.","Encrypted archive, upstream snapshots and full service restart."],
    ["08","Advance Mia’s lease. Submit a stale write and reuse her session on James’s row.","Both writes affected zero rows. The current writer changed one. James’s file stayed unchanged.","Filesystem, process, network, browser and viewer isolation."],
    ["09","Use a second SQLite file as a quotation connector. Suppress the reply and attempt a duplicate insert.","The unique key rejected the duplicate. One draft, correct price and zero simulated postings.","ERPNext itself and its transaction guarantees."],
    ["10","Recompute the no-tax invoice and the shop fixture.","$750 leaves $1,250. The balance clears with the second payment. Labor plus marked-up part equals $402.","Accounting, tax and inventory integration."]
])
