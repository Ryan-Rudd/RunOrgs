"""Proposed first-use and operator contracts. Synthetic Forma Studio records only."""
screens, flows, pages = [], [], []
O = 'Owner'
M = 'Signed-in member'
A = 'Owner or installation operator'
H = 'Local device user'
P = 'Service preferences'
C = 'Company service'
D = 'Device store'
I = 'Import service'
V = 'Credential vault and grant ledger'

def screen(num, title, route, phase, roles, entry, purpose, copy, focus, help, exit, writer, rows, controls, fields=(), extra=()):
    screens.append(dict(num=num, title=title, route=route, phase=phase, roles=roles, entry=entry, purpose=purpose, copy=copy, focus=focus, help=help, exit=exit, writer=writer, rows=rows, controls=controls, fields=fields, extra=extra))

def a(label, condition, command, response, failure, target, risk=False):
    return (label, condition, command, response, failure, target, risk)

def flow(num, title, goal, steps):
    flows.append(dict(num=num, title=title, goal=goal, steps=steps))

def page(title, intro, blocks):
    pages.append(dict(title=title, intro=intro, blocks=blocks))

screen(20,'Welcome to RunOrgs','/welcome','R1',H,'First launch or company switcher',
       'Give a first-time owner a choice before asking for an account.',
       'Start here or practice offline. You can change course later.',
       'Welcome heading','How the example stays separate','Quit leaves no new company.',D,
       [('Start a company','Use one sentence to start a workspace.'),('Connect my business','Bring a file or join an existing server.'),('Try an example','Practice with fictional data offline.')],[
        a('Start a company','Device unlocked','local.start_setup','Describe your business.','If storage is full, free space or try the example.',21),
        a('Connect my business','Device unlocked','local.choose_source','Choose where to start.','If a saved setup exists, resume or discard it first.',22),
        a('Try an example','Local fixture verified','local.open_example','Example · Offline. No account needed.','If the example is damaged, repair the app.',23),
        a('Resume setup','Device has a saved draft','read.setup','Last completed step shown.','Unlock the original device profile.',35),
        a('Restore a backup…','Signed installer available','local.open_restore','Choose a backup.','Repair a missing restore component.',31)],
       extra=[('A genuine first launch','Show only the first three choices in the center. Restore lives in File. Resume appears only after an interruption. The sample uses a separate local namespace with no network capability, no company ID and no live action endpoint.')])

screen(21,'Start a company','/setup/new','R1',H,'Welcome → Start a company',
       'Turn one sentence into a reversible starting plan.',
       'You are creating a workspace. Legal registration is separate.',
       'What do you do?','Why Mia and what she can read','Back saves a device-only draft.',D,
       [('Business','Forma Studio builds small business websites.'),('First assignment','Draft a proposal from my brief.'),('Recommended employee','Mia · Proposals'),('Access','Selected brief and draft folder only'),('Restrictions','No sending or spending')],[
        a('Review setup','Valid sentence','local.suggest_setup','Editable plan ready.','If uncertain, enter the missing name or outcome.',21),
        a('Create workspace','Plan, name and storage confirmed','create_company','Workspace created. No work started.','Check the creation receipt before trying again.',1),
        a('Set up real work','Owner with a saved company','read.model_choices','Check the connection for Mia.','Open host status if no service responds.',24),
        a('Discard setup','Unused local draft only','discard_setup','Setup draft removed.','Retry after unlocking this device.',20,True)],[
        ('What do you do?','Plain text, 1–600 characters','Blank','Required on Review','Describe your offer in one sentence.'),
        ('Company name','Text, 1–80 characters','Local suggestion','Required on Create','Give the workspace a name.'),
        ('First assignment','Text, 1–500 characters','Editable local suggestion','When requesting work','Describe one result Mia should produce.'),
        ('Employee','Role plus name, 1–60 each','Mia · Proposals','Before running','Choose a name and a responsibility.'),
        ('Access','Selected file and draft folder only','No files','Before file-based work','Choose a brief or remove the file request.')],
       [('Local suggestions','Use a local template from the sentence. Ask only for missing company identity or an indispensable input. Show cost unknown until a provider is tested. No worker starts on Create workspace. A free-text plan is never treated as permission.')])

screen(22,'Connect my business','/setup/connect','R1',H,'Welcome → Connect my business',
       'Separate a local import from connection to existing shared records.',
       'Your original records stay unchanged during preview.',
       'Import a CSV','One-time import or ongoing sync','Back returns to Welcome.',D,
       [('Import a CSV','One-time copy of selected rows'),('Connect a server','Join an existing RunOrgs installation'),('Connect a source','R2 · Read-only preview first')],[
        a('Import a CSV','Local storage ready','local.start_import','Choose a leads file.','Check device storage and reopen Import.',25),
        a('Connect a server…','Server address available','local.open_pairing','Enter a server address.','Ask the operator for the approved address.',30),
        a('Connect a source…','R2 owner, permitted connector','read.connectors','Available read scopes shown.','Use CSV when the connector is unavailable.',122),
        a('Use invitation…','Later · invitee with valid link','local.open_invitation','Verify the company and role.','Request a replacement from the inviter.',32)])

screen(23,'Try an example','/example/home','R1',H,'Welcome → Try an example',
       'Practice with prerecorded results without a provider.',
       'Example · Offline. Every record here is fictional.',
       'Review sample draft','Why delivery is unavailable','Exit example restores Welcome.', 'Isolated sample store',
       [('Forma Studio','Recorded example · No live employees'),('Five proposals','Four ready · One pricing issue'),('Bloom Dental · Q-104','20% margin · Minimum 40%'),('Delivery attempts','0 · Sending unavailable')],[
        a('Review sample draft','Verified local fixture','read.example_quote','Example · Q-104 · Draft · Nothing sent.','Reset example if a practice record is missing.',15),
        a('Reset example','Example namespace only','local.reset_example','Original five drafts restored.','Exit and repair the sample package.',23,True),
        a('Use my data','Leave practice mode','local.exit_sample','Choose a real source. No sample data copied.','Discard the example session and reopen Welcome.',22),
        a('Exit example','Sample session active','local.exit_sample','Example closed.','Close the window to release the sample store.',20)],
       extra=[('Practice boundary','Carry the Example label into every nested view, PDF preview and receipt. Practice edits stay in memory. Disable upload, network, employee dispatch, cloud backup and export into live work. A reset requires “Discard practice changes”.')])

screen(24,'Connect a model','/setup/model','R1',O,'Import committed or Settings → Models',
       'Prove the worker can use a compatible model before work starts.',
       'Mia will read five leads and save drafts here. Nothing will be sent.',
       'Connection','What the model receives','Back keeps the import and clears any temporary grant.',V,
       [('Worker','Mia · Ready on this device'),('Connection','Local model · Compatibility test required'),('Input','5 selected leads · Proposal terms'),('Allowed result','Five drafts · At least 40% margin'),('Delivery','Disabled · No sales account connected'),('Cost','Local compute · No model fee reported')],[
        a('Test connection','Owner selects an approved local endpoint','test_model','Ready · Draft tools available.','Start the local service or choose another device.',24),
        a('Create 5 drafts','Test current, five leads, access accepted','create_assignment','Mia · Preparing 5 drafts. Nothing sent.','Open the saved work item before retrying.',13),
        a('Choose another model…','More than one option or endpoint setup','read.model_choices','Review where the data goes.','Keep the current connection if none qualify.',123),
        a('Set up worker…','Signed runtime missing','read.install_plan','Review required downloads first.','Save the work and return after installation.',29),
        a('Finish later','Owner, no submitted work','local.defer_model','5 leads saved. Work has not started.','Reopen Models using this company.',1),
        a('Save connection','Passed test without an active assignment','save_model_binding','Connection saved. No assignment started.','Test the saved model again if it changed.',7)],[
        ('Connection','Approved local catalog, one choice','Only eligible local option','Required before Test','Select a compatible local connection.'),
        ('Input grant','Fixed read scope, 1–5 selected leads','Import selection','Checked on Create','Reopen the import to reselect the leads.'),
        ('Run limit','Integer 1–5 drafts','5 from this selection','On Create','Match the draft count to the selected records.')],
       [('Proof before cost','R1 discovery is local only. Test checks endpoint identity, model inventory, tool capabilities and a synthetic draft with no customer data. Disable Test if a probe could incur an unknown provider fee. Bind its result to endpoint, model, worker image and policy version for five minutes. Recheck on Create.'),
        ('Only one grant','Create 5 drafts grants this run read access to the five selected records and write access to its draft directory. Mia has no mailbox, payment or arbitrary network tools. A connection test cannot dispatch the job. A different count changes the label. With no assignment show Save connection only.')])

screen(25,'Choose a leads file','/imports/new','R1',H,'Connect my business → Import a CSV',
       'Read just the chosen file into a private staging area.',
       'Preview is local. No contacts will be added yet.',
       'Choose CSV…','CSV format and limits','Cancel leaves the picker without a file grant.',D,
       [('Accepted','UTF-8 CSV · Up to 10 MiB'),('Limit','10,000 rows · 60 columns'),('Source','Forma Studio.csv · Six data rows')],[
        a('Choose CSV…','Local device user, readable CSV','local.stage_csv','6 rows found. Check the columns.','Keep the original. Save a UTF-8 CSV and retry.',26),
        a('Get template','Writable local destination','local.write_template','Blank leads template saved.','Choose another folder. Existing files are preserved.',25),
        a('Choose another source','Before committing any rows','local.cancel_staging','Staged copy cleared.','If cleanup fails, retry from Import history.',22)],[
        ('Leads file','Single UTF-8 CSV with header, ≤10 MiB','No file','Required on Open','Choose a readable UTF-8 CSV under the size limit.')],
       [('Picker and drop','Select Forma Studio.csv and choose Open. File drop uses the same checks. A picker cancellation or denied OS folder permission leaves this screen unchanged. Offer Choose CSV again or a permitted folder. Never request full disk access. Treat formulas as literal text and neutralize active spreadsheet prefixes on export.')])

screen(26,'Match columns','/imports/map','R1',H,'Choose CSV… → Open',
       'Resolve field meaning, currency and dates before writing.',
       'Check one sample value per column. Change any incorrect match.',
       'First unmatched required field or Preview 6 rows','How duplicates are matched','Back keeps the mapping for this file digest.',D,
       [('Company → Customer','Bloom Dental'),('Contact → Email','buyer@bloom.example'),('Cost → Cost','1,200.00 USD'),('Price → Proposed price','1,500.00 USD'),('Date → Due','2027-01-12 · YYYY-MM-DD')],[
        a('Preview 6 rows','All required mappings unique','read.import_preview','5 unique · 1 duplicate · 0 rejected.','Fix the highlighted column and preview again.',27),
        a('Change file…','Before commit','local.replace_staging','Choose another CSV.','Cancel keeps the original file and mapping.',25),
        a('Reset matches','Source unchanged','local.reset_mapping','Header matches restored.','Reload the file if its contents changed.',26)],[
        ('Company name','1–80 characters','Filename without extension','New workspace only, on Preview','Give this workspace a name.'),
        ('Column mapping','One target or Ignore per column','Exact headers, unique aliases','Customer required on Preview','Assign each required column once.'),
        ('Date format','YYYY-MM-DD, DD/MM/YYYY or MM/DD/YYYY','ISO when unambiguous','Before Preview with dates','Choose how to read 03/04/2027.'),
        ('Currency','Single ISO code, 3 letters','Verified file currency or company','Required with prices','Select a currency or split mixed currencies.'),
        ('Blank cells','Skip update or clear optional fields','Skip update','Check before Preview','A blank cannot clear a required field.')],
       [('Fixture columns','Map external ID, customer, email, brief, cost, price, currency, source and due date. A lead needs a name and either external ID or valid email. Missing costs or terms block proposal preparation for that lead. Never infer money from formatted strings with conflicting separators.')])

screen(27,'Check the import','/imports/preview','R1',H,'Match columns → Preview 6 rows',
       'Commit the reviewed rows once with a visible duplicate policy.',
       '5 new leads · 1 exact duplicate skipped · No source changes.',
       'Import summary','What happens to existing records','Back edits the mapping without writing.',I,
       [('New','Northline Roofing · Bloom Dental'),('New','Harbor Landscape · Oakwood Interiors'),('New','Coastline Electric'),('Duplicate','Bloom Dental · Skip repeated ID'),('Suggested next step','Mia · Draft 5 proposals · No sending')],[
        a('Import 5 leads','Workspace owner or local creator, no conflicts','commit_import','5 leads saved · 1 skipped.','Reopen the receipt by import ID before retrying.',24),
        a('Resolve duplicate…','Selected row with conflicting fields','local.resolve_row','Selected values shown side by side.','Exclude the row if its identity is uncertain.',27),
        a('Edit matches','No commit in progress','local.edit_mapping','Mapping reopened at the affected column.','Reselect a missing file and compare its digest.',26),
        a('Save error report…','Rejected or skipped rows','export_row_errors','Redacted row numbers and reasons saved.','Choose another local folder.',27),
        a('Import only','Valid preview, no first task requested','commit_import','Leads saved. No drafts requested.','Check Import history before repeating.',28)],[
        ('Duplicate action','Skip, keep existing or merge selected fields','Skip exact repeat, block ambiguous rows','Before committing conflicts','Choose which values to keep.'),
        ('First assignment','Text, 1–500 characters','Draft proposals for these five leads. Keep at least a 40% margin. Don’t send anything.','For model setup path','Describe the draft work or choose Import only.')],
       [('Identity rules','Prefer a stable source ID in this company. Otherwise match an exact normalized email and company name. Trim whitespace, normalize case and retain original values. Never merge on name alone. Recheck current row versions on commit. Conflicting edits return to the selected difference.'),
        ('Atomic commit','The local creator becomes owner when creating a workspace. Persist mapping digest, accepted IDs, skipped row numbers and before-images in one transaction. The operation key binds company, source digest, mapping and selections. Import 5 leads selects the next setup step without authorizing model use.')])

screen(28,'Import history','/imports','R1',O,'Business → Import history',
       'Recover the exact committed set or reverse safe local writes.',
       'Forma Studio.csv · 5 added · 1 skipped · Original file unchanged.',
       'Most recent import','Why some changes cannot be reversed','Back returns to the originating list.',I,
       [('Import','IMP-017 · Completed'),('Leads','5 added · 1 skipped'),('Linked records','5 drafts · Undo blocked')],[
        a('View 5 leads','Owner, committed import','read.imported_leads','Five leads selected.','Refresh after a record merge.',80),
        a('Resume import','Owner, incomplete checkpoint','read.import_checkpoint','Review the last valid preview.','Reselect the file if the staged copy expired.',27),
        a('Save error report…','Owner, skipped or rejected rows','export_row_errors','Row numbers and reasons saved.','Choose another destination.',28),
        a('Undo import…','Owner, unchanged records with no dependents','reverse_import','Original values restored. History retained.','Resolve linked drafts or edits individually.',28,True)],
       extra=[('Reversal limit','Keep encrypted before-images for seven days unless retention is shorter. Show exact affected IDs before confirming Undo import. Do not cascade into proposals or remote systems. A partial source-side sync needs a separate corrective command. A failed local transaction writes no accepted rows.')])

screen(29,'Install and updates','/device/updates','R1',H,'Application menu → Check for updates',
       'Install signed components or recover a known-good version.',
       'Check what changes before installing anything.',
       'Installed components','Version support and system access','Close keeps the current complete version.', 'Signed installer',
       [('Desktop','Ready · Version in About'),('Worker','Required for real work on this device'),('Access','Uses a private data directory'),('Backup','Required before a schema change')],[
        a('Check for updates','Local user, internet available','read.release_manifest','Installed and available versions shown.','Keep current version if signatures fail.',29),
        a('Install update…','Operator, verified package, backup checked','install_update','Restart required. Work paused at checkpoints.','Reopen installer and resume the verified step.',29,True),
        a('Repair…','Device user, component check failed','repair_installation','Damaged component replaced. Data retained.','Use a signed offline package.',29,True),
        a('Install worker…','Operator, disk and host checks passed','provision_worker','Worker ready. Test your connection.','Keep drafts. Review missing dependencies.',24,True),
        a('Roll back…','Operator, compatible prior image and snapshot','rollback_update','Previous version active. Schedules paused.','Restore the matched backup on a clean host.',31,True),
        a('Remove app…','Operator, local jobs drained','uninstall_client','Client removed. Company data retained.','Close open windows and retry removal.',20,True)],
       extra=[('Fresh installation','On macOS open the signed disk image, drag RunOrgs to Applications and open it. On Windows run the signed installer and choose Install for me. Verify publisher and integrity. Do not offer a bypass after an invalid signature. No browser, microphone or file permission at startup.'),
        ('Privilege boundary','Before installing a worker, show exact download size, publisher, destination, privileges and service startup mode from the verified manifest. If elevation is required, let the OS prompt after confirmation. Denial returns to the manifest. Offer an existing host or offline example. Never weaken isolation to complete installation.')])

screen(30,'Connect a server','/setup/server','R1',H,'Connect my business → Connect a server…',
       'Pair with an existing deployment before offering provisioning.',
       'Check the operator and company before trusting this server.',
       'Server address','Where to find a pairing code','Cancel forgets unconfirmed codes.',V,
       [('Server','https://work.forma.example'),('Certificate','Compare identity with your operator'),('Company','Forma Studio · Owner'),('Access','This device only')],[
        a('Check server','Approved secure origin, no credentials in URL','read.server_identity','Server identity and client compatibility shown.','Verify address, time and certificate with operator.',30),
        a('Connect','Verified server and valid one-time code','pair_device','Connected to Forma Studio.','If the company differs, cancel before pairing.',1,True),
        a('Work offline','Authorized device cache exists','local.open_cache','Offline · Last synced time shown.','Unlock the device or open the example.',1),
        a('Cancel','Unpaired device','local.clear_pairing','Pairing cancelled.','If linking completed elsewhere, revoke the device.',22)],[
        ('Server address','HTTPS origin, ≤255 characters','Blank','On Check','Use an HTTPS address without a path or password.'),
        ('Pairing code','Single-use code, 8–64 characters','Operator-issued, never saved','Required on Connect','Request a new code from your operator.'),
        ('Confirm company','Explicit checkbox','Off','After identity check','Confirm this is the right company.')],
       [('Reconnect','Only offer cached work on a device with a current offline grant. Online reconnect revalidates identity, tenant and access before requesting updates. A changed server identity freezes the link. Re-pair through an operator rather than accepting a replacement certificate silently.')])

screen(31,'Restore a backup','/recovery/restore','R1',A,'File → Restore a backup…',
       'Verify recovery without overwriting a running company.',
       'Restore into a separate workspace. Jobs stay paused.',
       'Choose backup…','What a restore leaves disconnected','Close preserves verified staging only.', 'Recovery controller',
       [('Archive','Forma Studio · Encrypted'),('Target','New isolated workspace'),('Schedules','Paused'),('Connections','Reauthorization required')],[
        a('Choose backup…','Authorized operator, readable archive','local.stage_backup','Archive date and encryption shown.','Choose a complete backup with its manifest.',31),
        a('Verify backup','Key provided, manifest available','verify_backup','Integrity, version and capacity checks passed.','Try another recovery key or archive.',31),
        a('Restore separately','Owner approval, verified empty target','restore_isolated','Restored copy · Offline · Checks required.','Resume at last verified chunk. Do not overwrite.',31,True),
        a('Check restored data','Operator, restore complete','read.restore_report','Record totals and attachment checks shown.','Quarantine the copy if any file differs.',31),
        a('Open restored copy','Owner, checks passed, effects disabled','open_restored_copy','Read-only copy opened. Jobs paused.','Use the original host if it is still authoritative.',1)],[
        ('Archive','One encrypted archive plus manifest','Picker selection','On Verify','Choose a supported archive and matching manifest.'),
        ('Recovery key','Masked, format from archive, ≤512 characters','Blank, memory only','On Verify','Cannot unlock this archive. Check the recovery key.'),
        ('Target','Empty path, ≤512 characters','Generated safe directory','On Restore','Choose an empty folder with enough space.')],
       [('Recovery evidence','Compare five leads, five proposal references and each file digest against a test snapshot. Verify Q-104 at the captured revision, zero replayed effects and a paused queue. Check a second restore produces a separate copy. Promote only through Move company, after fencing the previous writer.')])

screen(32,'Accept invitation','/join','Later','Named invitee','Verified organization invitation',
       'Verify account, company and role before joining.',
       'Join Forma Studio as a reviewer? You can decline.',
       'Company name','Who invited me and what can I see?','Closing leaves the invitation pending.',C,
       [('Inviter','Forma Studio · Owner'),('Identity','reviewer@forma.example'),('Role','Reviewer · Assigned drafts only'),('Expires','12 Jan 2027 · 17:00 EST')],[
        a('Accept invitation','Matching identity, active one-time invitation','accept_invite','Joined Forma Studio as Reviewer.','If expired, request a new invitation.',1,True),
        a('Use another account','Identity mismatch or shared device','local.choose_identity','Identity selection opened.','Cancel to keep the current account.',34),
        a('Decline','Verified invitee, invitation still pending','decline_invite','Invitation declined. No access granted.','Check current status before retrying.',20,True)],
       extra=[('Deep link','Exchange a single-use opaque token only after checking the trusted server. Strip it from history and diagnostics. Wrong-account screens hide company data. An expired or revoked invitation offers no membership and cannot be restored from a cached page.')])

screen(33,'Transfer ownership','/settings/ownership','Later',O+' or named successor','Settings → Human access → Ownership',
       'Transfer accountability without leaving an ownerless organization.',
       'You remain responsible until the successor accepts.',
       'Proposed successor','What changes with ownership','Back preserves a pending request.',C,
       [('Current owner','Forma Studio · Owner'),('Successor','Verified human member required'),('Outstanding requests','2 require owner review')],[
        a('Request transfer…','Current owner with fresh authentication','request_transfer','Awaiting acceptance. Current owner unchanged.','Choose a verified active person.',33,True),
        a('Accept ownership','Named successor, fresh identity, current grant','accept_transfer','Ownership changed. Previous grants reviewed.','Refresh if the request expired or changed.',7,True),
        a('Withdraw request','Requesting owner, still pending','cancel_transfer','Transfer withdrawn.','If already accepted, request a new transfer.',33,True),
        a('Remove owner…','Owner, another active verified owner remains','remove_owner','Access revoked. Review reassigned work.','Transfer ownership first. Do not remove the last owner.',4,True)],[
        ('Successor','One active human member ID','None','Before request','Choose a verified human member.'),
        ('Previous owner role','Owner, reviewer or remove','Remain owner','Before request','Reassign active obligations before removal.')],
       [('Concurrent changes','Lock the membership version and active-owner count within one transaction. Reject stale acceptance, expired identity or two simultaneous last-owner removals. Require new approval for outstanding requests whose reviewer lost authority. An AI employee cannot be a successor.')])

screen(34,'Lock and sign out','/device/session','R1',M,'Application menu → Lock now',
       'Separate hiding the screen from ending a device session.',
       'Unlock to view company records. Remote work may still be running.',
       'Unlock when locked, otherwise Lock now','What happens to work after sign-out?','Esc leaves a locked window locked.',D,
       [('Screen','Locked · Contents hidden'),('Notifications','Generic only'),('Other devices','Sessions unchanged')],[
        a('Lock now','Active signed-in session','local.lock','Locked. Search, previews and clipboard cleared.','Cover all windows immediately if vault locking fails.',34),
        a('Unlock','Locked device, successful local authentication','unlock_device','Company access checked.','Keep locked. Use recovery if identity is unavailable.',1),
        a('Sign out…','Confirmed device identity','revoke_session','Signed out on this device.','If offline, remove local access and queue revocation.',20,True),
        a('Switch company…','Unlocked device, authorized memberships','read.memberships','Choose a company.','Refresh access before showing cached names.',9)],
       extra=[('Local consequences','Clear only app-owned clipboard data. Stop streams, redact notifications, remove cached search results and revoke open file links. Sign-out wipes device tokens and locks encrypted drafts. A server-side revocation is pending until acknowledged. Stopping company work is a separate action.')])

screen(35,'Resume setup','/setup/resume','R1',H,'Welcome → Resume setup',
       'Recover the last verified step after a quit or host outage.',
       'Import saved. No model work has started.',
       'Last confirmed step','Why was setup interrupted?','Close preserves the setup checkpoint.',D,
       [('Company','Forma Studio'),('Saved','5 leads · Import IMP-017'),('Next','Check the worker connection'),('Status','Host offline · No work queued')],[
        a('Resume setup','Authorized setup owner, committed import','read.resume_setup','Review the connection for this company.','If the host is unavailable, keep work local.',24),
        a('Resume preview','Uncommitted staged import available','read.resume_preview','Mapping restored. Check current values.','Reselect the original file if its digest is missing.',26),
        a('Reconnect','Paired server unavailable','check_host','Connected. Checking unfinished requests.','Inspect the last healthy check and retry later.',111),
        a('Discard setup…','Local staging only, no unresolved writes','discard_setup','Temporary files removed. Saved leads remain.','Check import receipts before discarding.',20,True)],
       extra=[('Restart rules','Persist the intent, file digest, last completed step and operation key on each transition. Resolve any in-flight create, import or dispatch by that key first. If a run exists, open Work. If an uncommitted description exists, restore Start a company. No password, pairing code or authorization checkbox survives a restart.')])

screen(110,'Connections','/settings/connections','R2',O,'Settings → Connections or a blocked task',
       'Review each connected account and who may use which operations.',
       'An account connection does not give every employee access.',
       'Account list','Who can use this account?','Back returns to the originating task or Settings.',V,
       [('Sales account','quotes@forma.example · Expired'),('Employees','Mia · No access'),('Requested','Read approved customer records')],[
        a('Connect account…','Owner, supported provider','read.connection_requirements','Review scopes and data destination.','Use a local file if provider support is unknown.',122),
        a('Test connection','Owner, credential reference selected','probe_connection','Identity and permitted operations checked.','Reconnect if the credential expired.',110),
        a('Reconnect…','Owner, failed or expired grant','read.connection_requirements','Compare account and scopes again.','Reject any unexpected account change.',122),
        a('Employee access…','Owner, active delegable connection','read.connection_grants','Current grants and restrictions shown.','Leave employees unassigned if delegation is unsupported.',122),
        a('Sync settings…','Owner, verified record connector','read.sync_settings','Current direction and last receipt shown.','Use one-time preview if sync is unavailable.',116),
        a('Disconnect…','Owner, linked credential','revoke_connection','New uses blocked. Provider revocation pending.','Check remote revocation and reconcile accepted actions.',110,True)],
       extra=[('Disconnect is immediate locally','Increment the grant version, cancel unsent work and invalidate previews, links and cached fields. Record any already accepted operation separately. Keep historical receipts and source references. No worker can retrieve the central token.')])

screen(111,'Execution host','/settings/host','R1',A,'Settings → Computers → Execution host',
       'Identify where work runs and which work needs an awake host.',
       'This device is asleep when the laptop sleeps. Remote work has a separate status.',
       'Last successful heartbeat','Why did my work stop?','Back preserves the selected company.', 'Host registry',
       [('Location','This device · Example healthy state'),('Last healthy check','12 Jan 2027 · 09:00 EST'),('Capacity','1 active worker of 1 allowed'),('Storage','Example · 1.2 GiB used of 10 GiB'),('Service','Running · No schedule enabled')],[
        a('Check again','Operator or owner with status access','read.host_health','Capacity and last contact refreshed.','If unreachable, show last known values with time.',111),
        a('Connect existing host…','Owner, known deployment','local.open_pairing','Check the new server identity.','Keep the original host until pairing succeeds.',30),
        a('Start service','Operator, installed service stopped','start_service','Service starting. Waiting for a heartbeat.','Repair a missing or incompatible runtime.',111),
        a('Pause new work','Owner or emergency operator','pause_company','Dispatch paused. Check active operations.','If offline, show Pause unconfirmed.',10,True),
        a('Disconnect server…','Owner, local link selected','unpair_host','Device disconnected. Remote charges may continue.','Revoke this device on the host if unreachable.',20,True),
        a('Move company…','R2 · owner and operator','read.migration_plan','Check source and destination.','Reconnect both hosts first.',118),
        a('Evaluate AWS…','Later · operator, cloud feature enabled','read.cloud_plan','Estimate only. No resources created.','Use an existing host instead.',117)],
       extra=[('Truthful status','Use service heartbeats every 15 seconds. Mark status stale at 45 seconds without one and unavailable at 90. Show the source clock and next scheduled time. A view of a previously running worker is never sufficient evidence of current execution. R1 has no schedule dispatch.')])

screen(112,'Backups','/settings/backups','R1',A,'Settings → Backups',
       'Create an encrypted snapshot and prove it can be restored.',
       'Choose a destination you can access if this machine fails.',
       'Destination','What data is included?','Back keeps the last committed backup policy.', 'Backup controller',
       [('Scope','Company records, policies and approved files'),('Excluded','Credentials, cookies and live sessions'),('Schedule','Manual · No automatic copy'),('Restore drill','Not yet verified')],[
        a('Back up now','Owner, approved destination and recovery key','create_backup','Manifest saved. Verification pending.','Resume with the same snapshot ID after freeing space.',112),
        a('Verify backup','Operator, selected snapshot','verify_backup','Integrity checks passed. Restore drill still needed.','Quarantine the incomplete archive.',112),
        a('Restore separately…','Owner or recovery operator','local.open_restore','Choose an empty destination.','Use another verified archive if damaged.',31),
        a('Save schedule','R2 · owner, healthy persistent host','save_backup_policy','Next backup time shown.','Correct the destination or host availability.',112),
        a('Remove backup…','Owner, outside retention and no hold','delete_backup','Selected snapshot removed. Others retained.','Verify a different working backup first.',112,True)],[
        ('Destination','Approved local or mounted folder, ≤512 characters','None','On Back up now','Choose a writable folder outside the source.'),
        ('Recovery key','Reference to a separately held key','Unset','Before creating an archive','Save a recovery key outside this device.'),
        ('Schedule','Manual or daily at HH:mm in named zone','Manual','R2 only, on Save','Choose a valid time zone and time.'),
        ('Keep copies','Integer 1–365, subject to legal hold','7 copies','On Save','Keep at least one verified copy.')],
       [('Proof gate','Capture a consistent database checkpoint and file manifest. Verify hashes, lengths and schema versions. Report skipped files by permitted ID. Partial archives cannot replace the last good backup. A restore drill uses an isolated destination with outbound tools disabled.')])

screen(113,'Notifications','/settings/notifications','R1',M,'Settings → Notifications',
       'Choose when decisions may interrupt the day.',
       'Inbox stays current even when desktop alerts are off.',
       'Desktop alerts','How quiet hours affect urgent requests','Back preserves the saved preference.',P,
       [('Desktop alerts','Off until this device grants access'),('Quiet hours','20:00–08:00 · America/New_York'),('Daily briefing','08:30 · When host is available'),('Locked screen','RunOrgs needs your attention')],[
        a('Save preferences','Member, valid local hours','save_notifications','Preferences saved for this company.','Check the time zone or restore saved values.',113),
        a('Enable desktop alerts','Device user requests OS notifications','local.request_notifications','Allowed. Desktop alerts are on.','Use system notification settings or stay in Inbox.',113),
        a('Preview alert','Unlocked device, example content only','local.preview_notification','Preview · RunOrgs needs your attention.','Preview in this panel if system alerts are blocked.',113),
        a('Open Inbox','Current member','read.inbox','One row per active decision.','Unlock before opening a protected request.',2)],[
        ('Desktop alerts','On or off, device scope','Off','On enable, OS permission','Desktop alerts need device permission.'),
        ('Quiet hours','Two local HH:mm values, overnight allowed','20:00 to 08:00','On Save','Enter different start and end times.'),
        ('Time zone','One named zone','Company setting','On Save','Choose a time zone from the list.'),
        ('Digest','Off or one HH:mm time','08:30','On Save when enabled','Choose one time for the briefing.'),
        ('Urgent exception','Off or expiring blocked decisions','Off','On Save','Choose which decisions may interrupt you.')],
       [('Delivery rules','Coalesce by company, decision ID, version and consequence. Replace a previous alert on meaningful change. A request blocked by quiet hours enters the next digest. An enabled exception applies only to unresolved items expiring before quiet hours end. Remove stale actions on resolution. Locked previews show no company, person, amount or body. Never approve from an alert.')])

screen(114,'Diagnostics','/help/diagnostics','R1',A,'Help → Troubleshoot or a connection error',
       'Find the failing layer and prepare a safe local support file.',
       'Preview the redacted report before saving. Nothing is uploaded.',
       'Check status','What will support see?','Close discards the unsaved report.',D,
       [('Device','Client version · Storage check'),('Service','Last heartbeat and compatible version'),('Model','Test result code only'),('Excluded','Prompts, files, tokens and screenshots')],[
        a('Run checks','Authorized local operator','read.health_checks','Device, service and connection results shown.','Use the offline checks if the host is unreachable.',114),
        a('Preview report','Completed diagnostic checks','local.redact_report','Review each section before export.','Block export if sensitive content is detected.',114),
        a('Save report…','Owner, reviewed immutable redacted preview','export_diagnostics','Report saved locally. Nothing shared.','Choose a private writable destination.',114),
        a('Open host status','Authorized status access','read.host_health','Last contact and next steps shown.','Keep offline results if permission changed.',111)],[
        ('Period','Last hour or last day','Last hour','Before preview','Choose an available diagnostic period.'),
        ('Include sections','Device, service or model status codes','Device and service','At least one before preview','Select a section to preview.')],
       [('Allowed output','Export versions, component state, elapsed time, request class and opaque correlation identifiers only. Omit user paths, full URLs, query text, customer identifiers and raw logs. A change after review invalidates export until previewed again. Support sharing is a separate owner action outside the app.')])

screen(115,'Spending limits','/settings/budgets','R1',O,'Settings → Budgets',
       'Separate permission to compute from permission to spend company money.',
       'A model budget cannot authorize purchases or payments.',
       'Cost category','Estimated, reserved, measured or billed?','Cancel keeps current caps.', 'Reservation ledger',
       [('Model fees','Local only · Paid use disabled'),('Operating expenses','Blocked'),('Transactions','Blocked'),('Reserved','USD 0.00 · No active holds'),('Billed','Unknown · No statement linked')],[
        a('Save limits','Owner, current policy and valid caps','set_spend_policy','New limits applied. Unstarted work rechecked.','Reload changed limits before deciding again.',115,True),
        a('Review reservations','Owner, selected category','read.reservations','Held, released and unsettled amounts listed.','Keep uncertain charges reserved until matched.',115),
        a('Review policy','Owner, selected employee','read.effective_grant','The strictest applicable limit is shown.','Refresh if the employee was reassigned.',47),
        a('Block new spend','Owner, chosen scope','freeze_reservations','New paid requests blocked. Existing commitments listed.','Check the host acknowledgement before relying on the block.',115,True)],[
        ('Category','Model, operating expense or transaction','Model','Required on Save','Choose a spending category.'),
        ('Scope','Company or active employee ID','Company','Required on Save','Choose an active policy scope.'),
        ('Currency','ISO 4217 code from company','USD for Forma','Fixed while holds exist','Reconcile existing holds before changing currency.'),
        ('Per operation','Nonnegative money, ≤12 digits, currency precision','0 blocks paid use','Before Save','Enter a cap within the daily limit.'),
        ('Daily cap','Nonnegative currency amount','0','Before Save','Daily cap cannot exceed the monthly cap.'),
        ('Monthly cap','Nonnegative currency amount','0','Before Save','Enter a valid monthly limit.'),
        ('Approval threshold','Money within cap, 0 means review every spend','0','Before Save','Approval cannot raise a hard limit.')],
       [('Two requests, one remaining balance','If $12 remains and two employees request $8 each, reserve under a single locked company and employee period. The first leaves $4. The second receives “Only $4 available” with no provider dispatch. Duplicate operation keys reuse the reservation. Reset at company-local calendar boundaries without dropping unsettled holds.'),
        ('Never turn missing metering into zero','Estimates describe a range. A reservation is a hard hold. Measured usage comes from a run receipt. Billed cost comes from the provider statement. Keep unpriced requests blocked. Do not release an uncertain charge until reconciliation. Nonzero paid authority is unavailable in R1.')])

screen(116,'Sync direction','/settings/connections/:id/sync','R2',O,'Connections → Sync settings…',
       'Define one writer for each linked set of fields.',
       'Connection alone allows no changes to the source.',
       'Sync mode','What happens after an edit on both sides?','Cancel leaves the current direction unchanged.', 'Connector registry',
       [('Source','Customer records · Example site'),('Mode','One-time preview'),('Remote writes','Off'),('Last completed check','Never')],[
        a('Preview changes','Owner, verified read access and mapping','read.sync_preview','New, changed and conflicting records grouped.','Repair the mapping or reconnect.',116),
        a('Enable incoming sync','Owner, reviewed current inbound preview','enable_inbound_sync','Incoming sync enabled. Remote writes off.','If versions changed, preview again.',116,True),
        a('Resolve conflict…','Owner, selected divergent record','read.sync_diff','Both versions and field source shown.','Read current source if the comparison expired.',116),
        a('Pause sync','Owner, active connection','pause_sync','No future checks. Last confirmed data retained.','Check host status for an unacknowledged pause.',116),
        a('Review outbound access…','Later · owner, provider supports conditional writes','read.outbound_grants','Separate write approval required.','Keep one-way sync if changes cannot be reconciled.',122)],[
        ('Mode','One-time preview or recurring inbound','One-time preview','Before Preview','Select a supported direction.'),
        ('Record family','One mapped source type','Customer','Before Preview','Choose a mapped record family.'),
        ('Field authority','Remote or local for each linked field','Remote for imported fields','Before enabling sync','Choose exactly one writer for this field.'),
        ('Conflict action','Keep local override, accept source or skip','Skip','On selected difference','Choose how to resolve this difference.')],
       [('Conflict semantics','Keep a local override as a distinct annotation unless the source field was designated local. Never send that annotation back automatically. Preserve source ID and watermark. Re-read after missed webhooks. A disconnected connector cannot keep polling or update records.')])

screen(117,'Evaluate AWS','/settings/host/aws','Later','Authorized cloud operator and owner','Execution host → Evaluate AWS…',
       'Estimate and inspect a customer-owned deployment before creating resources.',
       'Planning only. No resources have been created.',
       'Account and region','Which charges can continue?','Cancel the plan without creating resources.', 'Provisioning journal',
       [('Region','Operator selection required'),('Cost','Unknown · Installation blocked'),('Planned resources','Private compute, volume, logs and backups'),('Access','Review individual cloud actions first')],[
        a('Preview permissions','Cloud operator, proposed region and account','read.cloud_permissions','Exact actions, resource scope and duration shown.','Ask the account administrator to reduce excess scope.',117),
        a('Dry run','Operator, read-only role, valid manifest','plan_deployment','Resource differences and assumptions shown.','Resolve missing pricing or quota data before install.',117),
        a('Install…','Owner and operator, signed current plan and known budget','apply_deployment','Provisioning started. No worker access yet.','Resume after reconciling partial resource IDs.',117,True),
        a('Resume installation','Same account, region and plan digest','resume_deployment','Reconciled resources retained. Missing steps resumed.','Review drift before taking ownership of resources.',117,True),
        a('Destroy cloud resources…','Owner plus operator, confirmed IDs and backup','destroy_deployment','Deletion requested. Remaining charges listed.','Verify provider inventory before retrying individual steps.',117,True)],[
        ('Account','12-digit account identifier, verified role','None','Before permissions preview','Select the intended cloud account.'),
        ('Region','One manifest-supported region','None','Before dry run','Select a supported region.'),
        ('Monthly ceiling','Positive decimal USD, two places','Unset','Before Install','Set and approve a monthly ceiling.'),
        ('Confirm destruction','Exact deployment ID, ≤80 characters','Blank','Only before destroy','Type the deployment ID shown above.')],
       [('Deferred until tested','Propose separate short-lived planning and execution roles. Enumerate actions from a pinned infrastructure plan. Gate network, compute, volume, logging and backup creation independently. Reject an unrestricted account role. Estimate capacity hours, idle disk, snapshots, egress and logs with dated regional rates. No current price is assumed.'),
        ('Ownership and cost','Show which resources the installer created, which it reused and which will remain billable. Never destroy a reused network or identity. Disconnect leaves the deployment running. An approved teardown may retain snapshots. Show resource IDs and unresolved charges until verified by a provider inventory read.')])

screen(118,'Move company','/settings/host/move','R2','Owner with both operators','Execution host → Move company…',
       'Move the only active writer without replaying completed effects.',
       'Keep the source available for recovery. Only one host may write.',
       'Migration prerequisites','Where will files and jobs resume?','Close detaches the window. Migration keeps its recorded state.', 'Migration controller',
       [('Source','This device · Active writer'),('Destination','Paired Linux host · Read-only'),('Unsettled effects','1 · Investigate before transfer'),('Schedules','Pause before final copy')],[
        a('Check readiness','Owner, paired destination','read.migration_checks','Versions, storage and unresolved effects shown.','Resolve failed checks before staging.',118),
        a('Stage copy','Operator, compatible empty destination','stage_migration','Copy isolated. File verification pending.','Resume from the last verified chunk.',118),
        a('Transfer authority…','Owner, source frozen, manifests equal','cut_over_host','New host active. Schedules paused.','Leave both paused if writer status is uncertain.',118,True),
        a('Verify destination','Operator, new writer acknowledged','read.migration_proof','Writer ID, record totals and file checks shown.','Keep writes disabled on contradictory proof.',118),
        a('Resume work…','Owner, checks passed, connections reauthorized','resume_migration','Eligible drafts resumed. Missed sends held.','Review each blocked schedule separately.',111,True),
        a('Cancel migration…','Owner, prior to committed transfer','cancel_migration','Source retained. Staging marked for removal.','After transfer, plan a reverse migration.',111,True)],[
        ('Destination','One paired healthy host ID','None','Required before staging','Connect a compatible host first.'),
        ('Transfer confirmation','Exact company name, 1–80 characters','Blank','Before transferring authority','Enter the company name to confirm the move.')],
       [('No split ownership','Drain active attempts. Pause triggers and quarantine unresolved effects. Freeze writes, copy the final change set, compare checksums and advance the writer epoch. Reject every old-epoch request. Rebind connection credentials outside the snapshot. A failed destination after new writes needs a reverse migration from current data. Never restart the old writable copy.')])

screen(119,'Preferences','/settings/preferences','R1',M,'Settings → Preferences',
       'Change personal display preferences without changing company records.',
       'This device · Your changes appear immediately in the preview.',
       'Appearance','Keyboard and accessibility settings','Cancel restores the saved appearance.',P,
       [('Appearance','Use system appearance'),('Text','100% · Standard rows'),('Motion','Follow device preference'),('Privacy','Hide names when locked')],[
        a('Save preferences','Current device user','save_preferences','Preferences saved on this device.','Return to system settings if saving fails.',119),
        a('Notifications','Current member','read.notification_settings','Notification settings for Forma Studio.','Unlock to see company-specific choices.',113),
        a('Lock and sign out','Authenticated session','read.session_status','This device and remote work status shown.','Use Lock now if the server cannot be reached.',34),
        a('Restore defaults','Current user','local.reset_preview','Preview restored to system defaults.','Cancel to return to saved values.',119)],[
        ('Appearance','System, light or dark','System','Apply in preview','Choose a supported appearance.'),
        ('Zoom','50–400%, increments of 10','100%','On change','Use a zoom level between 50% and 400%.'),
        ('Density','Standard or comfortable','Standard','On change','Select a row density.'),
        ('Motion','System or reduced','System','On change','Follow system motion or reduce it.'),
        ('Idle lock','1–60 minutes within policy','10 minutes or stricter policy','On Save','Use the company limit or a shorter time.')])

screen(120,'Company identity','/settings/company','R1',O,'Settings → Company identity',
       'Set defaults for future drafts and keep the original record context.',
       'Changes apply to new documents. Existing revisions keep their original values.',
       'Company name','Changing the company time zone','Back discards unconfirmed changes after review.',C,
       [('Company','Forma Studio'),('Default currency','USD'),('Locale','English (United States)'),('Time zone','America/New_York')],[
        a('Save company','Owner, current settings version','update_company','Defaults saved. Existing documents unchanged.','Compare current settings and reapply the edit.',120),
        a('Human access','Later · authorized owner','read.members','People and effective roles shown.','Refresh revoked or changed memberships.',4),
        a('Transfer ownership…','Later · current human owner','read.transfer_plan','Verify the successor before requesting transfer.','Invite an eligible successor first.',33),
        a('Export and retention','Owner, data access','read.data_policy','Retention and export settings shown.','Unlock the company store first.',121)],[
        ('Company name','Text, 1–80 characters','Saved workspace name','Required on Save','Enter a company name.'),
        ('Locale','One supported locale','Device locale','Required on Save','Choose a supported display locale.'),
        ('Time zone','One IANA zone','Current workspace zone','Required on Save','Choose a time zone from the list.'),
        ('Default currency','Supported three-letter ISO code','Confirmed import setting','Before creating price records','Choose the currency for new drafts.')],
       [('Impact review','Preview the next three times for every affected future routine before a zone change. Preserve posted dates and existing commitments. Do not convert historical amounts, change ledger currency or overwrite approved documents. Record company identity changes separately from the legal entity maintained by a connected system.')])

screen(121,'Export and retention','/settings/data','R1',O,'Company identity → Export and retention',
       'Produce an authorized copy and control expiry without silent deletion.',
       'Backups, exports and deletion have different effects.',
       'Export scope','Which copies will remain?','Back closes the preview. A running export remains in Work.',C,
       [('Scope','Forma Studio · Accessible records only'),('Export','CSV, original files and manifest'),('Excluded','Secrets, sessions and unauthorized records'),('Retention','Check holds and backup expiry first')],[
        a('Preview export','Owner with selected record permissions','read.export_manifest','Counts, exclusions and estimated size shown.','Reduce the selection or regain access.',121),
        a('Save export…','Owner, unchanged accessible manifest','write_export','Copy saved. Check the manifest.','Remove incomplete copies and resume verified files.',121),
        a('Save retention…','Owner, impact report and holds checked','save_retention','New expiry dates saved. Held records preserved.','Restore prior policy if impact differs.',121,True),
        a('Delete company data…','Owner, fresh identity, eligible local store only','request_data_erasure','Deletion request recorded. Exceptions listed.','Resolve active holds and outstanding operations.',121,True),
        a('Check deletion','Owner with deletion receipt','read.erasure_receipt','Deleted and retained categories shown.','Keep “Pending” until every active store responds.',121)],[
        ('Export scope','Record families and files, explicit selection','Empty','At least one for preview','Choose records to include.'),
        ('Retention','Keep or 1–3,650 days per permitted category','Keep until policy set','Before Save','Check the required minimum and active holds.'),
        ('Confirm company','Exact company name, 1–80 characters','Blank','Only after deletion preview','Type the company name to request deletion.')],
       [('Separate consequences','Require a second review listing record counts, invalidated access, retained audits, backup expiry and external copies. Offer export first. A deletion request cannot remove copies already shared with a provider or a customer. Keep restore tombstones until affected backups expire. R1 blocks deletion when the complete scope cannot be verified.')])

screen(122,'Connect account','/settings/connections/authorize','R2',O,'Blocked work → Connect account or Connections',
       'Verify one provider identity and delegate explicit operations.',
       'Connecting will not send a message or complete the waiting task.',
       'Why access is needed','Which employee can use this account?','Cancel the callback and release provisional access.',V,
       [('Provider','Approved record connector · Example'),('Account','Forma Studio · Company source'),('Requested','Read selected customer records'),('Employee','Mia · Selected draft work only'),('Excluded','Send, delete, post, pay')],[
        a('Continue to provider…','Owner, approved scopes and verified origin','begin_authorization','Browser opened. Waiting for provider.','Cancel on denial or an unexpected domain.',122),
        a('Test connection','Owner, new credential bound to request','probe_connection','Identity and granted scopes shown.','Discard unexpected accounts. Authorize again.',122),
        a('Save access','Owner, valid exact account and delegation rights','bind_grant','Access saved. Waiting task remains paused.','Reduce scopes or leave the employee unassigned.',110,True),
        a('Return to work','Authorized originating task exists','read.assignment','Check what will resume. No action dispatched.','Use Work if this assignment was archived.',13),
        a('Cancel','Provisional request still active','cancel_authorization','Pending request cancelled. No saved grant.','Verify revocation at the provider if disconnected.',110)],[
        ('Provider','Verified catalog entry','Task requirement or none','On Continue','Choose a supported provider.'),
        ('Account','One verified provider identity','From returned profile','Before Save','Choose the approved company account.'),
        ('Scopes','Explicit subset of approved operations','Smallest requested read scope','Before authorization and Save','Remove any unavailable operation.'),
        ('Employees','Explicit permitted employee IDs','None','For delegated use','This account cannot be shared with that employee.'),
        ('Purpose','Specific task ID or approved role','Blocked task only','On Save','Select the task or role needing access.')],
       [('Authority boundary','Bind the browser callback to the initiating installation, company, owner and one-time request. Expire after five minutes and reject reuse. Store only a vault handle. No browser cookies or personal tokens move between employees. Unsupported delegation, headless use or concurrent sessions disable the affected action. Unknown provider support stays blocked.')])

screen(123,'Model review','/settings/models/review','R1',O,'Connect a model → Choose another model…',
       'Compare capabilities and data destinations before changing a model.',
       'Existing runs keep their approved model unless policy revokes it.',
       'Current and proposed destinations','How to test compatibility','Cancel keeps the existing model.',V,
       [('Scope','Mia · Future runs'),('Route','This device · Local inference'),('Required','Draft tools, structured output, context'),('Fallback','Off · No provider substitution'),('Compatibility','Unknown until checked')],[
        a('Check compatibility','Owner, eligible approved endpoint','probe_model_contract','Model list and tested capabilities shown.','Reject malformed output or unknown context capacity.',123),
        a('Use for future runs','Owner, compatible tested destination','set_model_policy','New route saved. Active work unchanged.','Retest if model or endpoint identity changed.',24,True),
        a('Revoke now…','Owner, active or saved grant','revoke_model_policy','New calls blocked. Active requests reviewed.','Check unsettled provider calls before resuming.',123,True),
        a('Spending limits','Owner, model settings visible','read.budget','Model fee limits shown.','Keep paid calls off until metering works.',115)],[
        ('Scope','Company default or one employee','Employee when opened from profile','Before check','Choose the affected employee or company.'),
        ('Destination','Verified local service. Later approved remote endpoints','Current route','Before check','Select a verified destination.'),
        ('Model','One returned compatible model','No automatic change','On Save','Choose a tested model from the list.'),
        ('Fallback','Off or separately approved equivalent destination','Off, fixed in R1','Before binding','Review the fallback destination separately.')],
       [('Compatibility gate','Require a known context window, reserved output space, working tool schema, stop behavior, session separation, supported credentials and verified cost treatment. Show lost capabilities, which data leaves the device and which employees inherit the change. Do not share consumer subscriptions. If a provider cannot enumerate models, use a verified operator catalog or mark unavailable.'),
        ('Failure gate','An outage pauses affected jobs and shows retry time or unknown. A quota receipt updates the remaining allowance. Unknown cost blocks new paid calls. A separately approved fallback must have equivalent tools, data permissions, location and budget. Confidential data cannot move to a new provider on retry.')])

flow(20,'Practice reviewing a price','Use a separate, prerecorded example without loading real credentials.',[
 ('Owner',20,3,'Example · Offline.','Mount a disposable, read-only fixture plus practice overlay.','Repair damaged fixture before opening.'),
 ('Owner',23,1,'Bloom Dental · Draft · Nothing sent.','Read the prerecorded Q-104 v3 and its five-proposal context.','Reset the example if practice edits obscured the issue.')])

flow(21,'Create a workspace from a sentence','Do useful setup before connecting a model.',[
 ('Founder',20,1,'One business description field.','Start a private device draft.','Resume an interrupted setup first.'),
 ('Founder',21,1,'Edit name, outcome and recommended role.','Generate local defaults. No employee starts.','Correct only the uncertain field.'),
 ('Founder',21,2,'New company Home.','Write workspace, owner and initial restrictions once.','Read the creation receipt before creating another.')])

flow(22,'Import six rows and delegate five drafts','Use the supplied CSV and a preinstalled compatible local worker. One exact duplicate is skipped.',[
 ('Owner',20,2,'File or server choices.','No server call yet.','Back returns to Welcome.'),
 ('Owner',22,1,'Accepted CSV format and limits.','Start local staging.','Use template for incompatible files.'),
 ('Owner',25,1,'Select Forma Studio.csv and Open.','Parse six source rows, no contact writes.','Choose a readable file after denial.'),
 ('Owner',26,1,'Five unique leads. One repeat.','Check types, identity and duplicate fields.','Correct a column or replace the file.'),
 ('Owner',27,1,'Five saved. No assignment started.','Commit one import receipt and five leads.','Reload receipt on lost acknowledgement.'),
 ('Owner',24,1,'Ready · Draft tools available.','Validate a synthetic local response.','Repair missing software or finish later.'),
 ('Owner',24,2,'Work shows Mia preparing five drafts.','Create one assignment with an explicit no-send constraint.','Reopen that work item on timeout.')])

flow(23,'Handle an uncertain import','Avoid a second copy when an import was interrupted.',[
 ('Owner',20,4,'Setup checkpoint and last receipt.','Read the committed operation key.','Unlock device storage first.'),
 ('Owner',35,2,'Uncommitted file mappings.','Restore only if no commit exists.','If already committed, inspect Import history.'),
 ('Owner',26,1,'Duplicate fields compared.','Check authoritative lead versions.','Remap invalid dates.'),
 ('Owner',27,2,'Merge or skip selected differences.','Update staged decisions only.','Never merge by company name alone.'),
 ('Owner',27,5,'Import summary with skipped rows.','Commit once using the reviewed selection.','Inspect prior result after timeout.'),
 ('Owner',28,3,'Error report saved.','Only row numbers and redacted reasons leave staging.','Choose a private folder.'),
 ('Owner',28,4,'Undo blocked for linked drafts.','Reject stale or dependent reversal.','Keep the import. Apply a targeted correction.')])

flow(24,'Install or repair the worker','Request device permissions only after showing the component plan.',[
 ('Owner',24,4,'Worker missing. Download size and publisher.','Read signed installation requirements.','Use an existing host if isolation is unavailable.'),
 ('Operator',29,4,'Starting worker.','Install and verify a private runtime after OS consent.','On denial, leave the workspace usable offline.'),
 ('Owner',24,1,'Verified connection.','Record the tested identity and capability set.','A failed check keeps Run disabled.')])

flow(25,'Pair with a trusted deployment','Reject the wrong server before exposing company records.',[
 ('Owner',20,2,'Connection choices.','Remain local.','Back exits pairing.'),
 ('Owner',22,2,'Server address and help.','Create a provisional pairing intent.','Obtain the address from an operator.'),
 ('Owner',30,1,'Verified server and intended company.','Read compatibility and identity.','Stop on certificate or identity mismatch.'),
 ('Owner',30,2,'Open the selected company.','Consume a one-time pairing grant.','Invalidate the code and pair again after expiry.')])

flow(26,'Join and transfer authority','Require two verified humans. An old link cannot confer a second grant.',[
 ('Invitee',32,1,'Assigned reviewer access.','Consume a current invitation once.','Switch account or obtain a new link.'),
 ('Owner',120,3,'Review proposed successor.','Read active human members only.','Invite a qualified member first.'),
 ('Owner',33,1,'Awaiting acceptance.','Bind named successor and membership version.','Withdraw an obsolete request.'),
 ('Successor',33,2,'Ownership changed.','Commit the change after fresh authentication.','Refresh if the membership changed.'),
 ('Successor',33,4,'Previous owner removed if eligible.','Revoke stale grants and review work assignments.','Keep at least one active owner.')])

flow(27,'Update without losing work','Before a schema change require a verified recovery point.',[
 ('Operator',29,1,'Available build and data changes.','Verify signature and compatibility.','Stay on the known-good version.'),
 ('Owner',112,1,'Snapshot captured.','Checkpoint records and corresponding file manifest.','Repair insufficient storage.'),
 ('Owner',112,2,'Archive integrity confirmed.','Check hashes and versions.','Quarantine incomplete copies.'),
 ('Operator',29,2,'Restart pending.','Drain workers and switch to verified build.','Resume only the failed installer step.'),
 ('Operator',29,3,'On failed startup, verified files repaired.','Replace damaged binaries only.','Preserve company data and open rollback.'),
 ('Operator',29,5,'Prior compatible image and snapshot selected.','Keep writes fenced during rollback.','Restore the matching archive on a clean host.')])

flow(110,'Grant access to one task','Keep the owner’s authorization separate from the employee’s ability to act.',[
 ('Owner',110,1,'Requested operation and required scope.','Resolve connector and account requirements.','Use a file if delegation cannot be verified.'),
 ('Owner',122,1,'Provider opens in the system browser.','Issue short-lived request bound to the initiating owner.','Cancel on unexpected identity.'),
 ('Owner',122,2,'Verified account and allowed operations.','Test the connection without sending data.','Delete provisional credentials on mismatch.'),
 ('Owner',122,3,'Access saved. Work remains paused.','Issue purpose-bound grant to selected worker.','No grant after provider denial.'),
 ('Owner',110,2,'Scope and expiry checked.','Verify live permission independently.','Reauthorize after expiry.')])

flow(111,'Pause incoming changes and revoke access','Prevent future actions and retain a receipt for any prior accepted work.',[
 ('Owner',110,5,'Current checkpoint and direction.','Read connector configuration.','Reconnect only if still authorized.'),
 ('Owner',116,1,'Changes and conflicts previewed.','Read source without modifying it.','Compare the latest source revision.'),
 ('Owner',116,2,'Incoming sync enabled.','Schedule incoming reads, never writes.','New source version requires another preview.'),
 ('Owner',116,4,'Future polls paused.','Stop scheduling and check outstanding reads.','Show pause pending until host acknowledges.'),
 ('Owner',110,6,'Access revoked locally.','Invalidate grants and revoke provider authorization.','Reconcile any effect already accepted remotely.')])

flow(112,'Prove the restore before cutover','Use an isolated recovery target and compare exact records and files.',[
 ('Operator',31,1,'Encrypted backup metadata.','Stage the manifest separately.','Select a complete archive.'),
 ('Operator',31,2,'Integrity and capacity checked.','Validate key and data versions.','Abort on mismatched digest.'),
 ('Owner',31,3,'Restored copy, jobs disabled.','Import to a new store without live credentials.','Resume only verified chunks.'),
 ('Operator',31,4,'Manifest and record counts agree.','Confirm Q-104 revision and zero new effects.','Quarantine on any difference.'),
 ('Owner',31,5,'Read-only restored records.','Keep original host authoritative.','Reopen the original if available.')])

flow(113,'Move authority to another host','Accept a new writer only after fencing the previous one.',[
 ('Owner',111,6,'Both hosts and blockers visible.','Read current lease epoch.','Select a healthy empty target.'),
 ('Operator',118,1,'Unresolved actions listed.','Compare versions, capacity and outstanding receipts.','Reconcile provider uncertainty first.'),
 ('Operator',118,2,'Isolated copy ready.','Transfer a checkpoint and verify files.','Resume by chunk ID.'),
 ('Owner',118,3,'New host, schedules paused.','Freeze old writer, apply final delta and advance epoch.','Freeze both if lease acknowledgement is lost.'),
 ('Operator',118,4,'Verified writer and totals.','Reject old leases and recheck restored grants.','Reverse migrate if the new writer already changed data.'),
 ('Owner',118,5,'Eligible drafts resumed.','Release safe work only.','Review missed external actions individually.')])

flow(114,'Preview and recover a cloud installation','Deferred AWS path. Never bill an owner during a dry run.',[
 ('Operator',117,1,'Read and change privileges listed.','Compare account and role to plan.','Reject excess privileges.'),
 ('Operator',117,2,'Review resource changes and cost assumptions.','Read capacity and fee inputs without creating resources.','Leave Install unavailable if pricing is unknown.'),
 ('Owner',117,3,'Installation receipt and phase.','Apply only approved resources.','Pause on failure. Preserve resource IDs.'),
 ('Operator',117,4,'Already created resources accounted for.','Read before creating a missing resource.','Resolve drift with a revised plan.'),
 ('Owner',117,5,'Separate removal review and residual charges.','Delete confirmed deployment-owned resources only.','Reconcile unsettled charges against inventory.')])

flow(115,'Diagnose missed alerts offline','Distinguish notification permission from worker health.',[
 ('Member',113,3,'Generic notification preview.','Use a local sample.','Show OS permission state in the panel.'),
 ('Member',113,4,'Current decision queue or last known time.','Read only authorized items.','Reauthenticate after an expired session.'),
 ('Owner',114,1,'Device and host checks.','Inspect local status even without network.','Review last healthy contact.'),
 ('Owner',114,2,'Redacted diagnostic sections.','Build a strict allowlist preview.','Block export if redaction is uncertain.'),
 ('Owner',114,3,'Local copy saved.','Save only the reviewed projection.','Do not upload automatically.')])

flow(116,'Change the model without moving private work','A model switch remains separate from cost approval or a new assignment.',[
 ('Owner',24,3,'Data destination and lost capabilities.','Read approved routes.','Keep the current policy if a route is unavailable.'),
 ('Owner',123,1,'Supported tools and context.','Run synthetic checks on the intended route.','Reject unsupported model output.'),
 ('Owner',123,2,'New route saved for future work.','Invalidate previous connection proof.','Retest an altered binding.'),
 ('Owner',24,1,'Tested model ready.','Verify current policy and capability digest.','Review remaining fees before any paid action.'),
 ('Owner',24,6,'Connection saved. No assignment started.','Persist the confirmed employee binding.','Keep old connection on transaction failure.')])

pages.append(dict(title='Where settings live', intro='Proposed · Search indexes these exact paths by role. The parent remains visible with a release label when a feature is unavailable. Hidden company names never appear in suggestions.',
 cols=['Settings branch','Children in display order','Scope and change boundary'], widths=[19,47,34], rows=[
 ['Personal','Preferences → Appearance, text size, density, motion, idle lock. Notifications → Alerts, quiet hours, digest. Session → Lock, sign out.','User and device. Alert content is further scoped to the company.'],
 ['Company','Company identity → Name, time zone, currency. Human access → Members, invitations, transfer ownership.','Company. Only an authenticated owner changes grants. Human collaboration is gated.'],
 ['Employees','AI permissions → Data, tools, prohibited actions, delegation, approvals. Models → Default, employee override, compatibility, fallback.','Company ceiling plus employee restriction. Emergency revocation affects active runs.'],
 ['Connections','Connected accounts → Identity, grants, test, reconnect, disconnect. Sync → Direction, field authority, conflicts.','Company plus provider account. Employee tokens never appear in the client.'],
 ['Work','Budgets → Model, operating expenses, transactions. Routines → Triggers, next runs, missed work.','Company and employee. A schedule cannot enlarge permissions.'],
 ['Computers','Execution host → Health, capacity, service, pairing, migration, AWS. Employee workspaces → Status, storage, access.','Installation and worker. Company operators see only authorized allocations.'],
 ['Data','Backups → Destination, verify, restore. Export and retention → Scope, holds, erasure.','Company data and installation storage. A client removal leaves company data intact.'],
 ['Maintenance','Install and updates → Check, install, repair, rollback, remove. Diagnostics → Checks, redaction, report. Advanced → Version manifest, service status, developer diagnostics.','Installation operator. Advanced diagnostics are read-only. No raw credential, command or network console.']]))

page('Keep a company switch private','Proposed · A second organization on the same machine must not inherit the first organization’s drafts, credentials or notifications.',[
 ('Switch with an unsent draft','Create “Only Forma” targeting Mia. Switch companies from an unfinished draft. Expect the old recipient chip, undo stack, pasted attachment, autocomplete and recent items to disappear. Return to Forma after reauthentication. Restore the text only inside the original account and route.'),
 ('Reject stale links','Copy an authorized Q-104 link, switch to a company without membership and open the link. Show “You do not have access to this item.” Do not reveal the customer name or count. A valid switch opens the record only after a fresh policy check.'),
 ('Interrupt and revoke','Start an authorized source read. Disconnect the source on another device, switch companies and let its callback arrive late. The callback may update a permitted receipt in the original company only. Discard its display payload, invalidate cached fields and block the next use.'),
 ('Check the locked screen','Lock the app during a queued decision, deliver two copies of its alert and search from the other company. Expect one generic alert and no leaked result. After unlocking, verify the intended company before showing current decision details.')])
