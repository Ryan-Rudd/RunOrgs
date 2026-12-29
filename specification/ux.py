"""Source notes, original interaction studies and a prospective moderation protocol."""
studies, usability = [], []
src = dict(
    linear=('Linear · Inbox', 'https://linear.app/docs/inbox'),
    side=('Apple · Sidebars', 'https://developer.apple.com/design/human-interface-guidelines/sidebars'),
    side_text=('Apple · Source text', 'https://developer.apple.com/tutorials/data/design/human-interface-guidelines/sidebars.json'),
    bar=('Apple · Toolbars', 'https://developer.apple.com/design/human-interface-guidelines/toolbars'),
    bar_text=('Apple · Source text', 'https://developer.apple.com/tutorials/data/design/human-interface-guidelines/toolbars.json'),
    gov=('GOV.UK · Check answers', 'https://design-system.service.gov.uk/patterns/check-answers/'),
    hai=('Microsoft · CHI 2019', 'https://www.microsoft.com/en-us/research/publication/guidelines-for-human-ai-interaction/'),
    hax=('Microsoft · HAX', 'https://www.microsoft.com/en-us/haxtoolkit/library/'),
    nn=('NN/g · Ten heuristics', 'https://www.nngroup.com/articles/ten-usability-heuristics/'),
    wcag=('W3C · WCAG 2.2', 'https://www.w3.org/TR/WCAG22/'),
    apg=('WAI · Patterns', 'https://www.w3.org/WAI/ARIA/apg/patterns/'),
    dialog=('WAI · Modal dialog', 'https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/'),
    grid=('WAI · Grid', 'https://www.w3.org/WAI/ARIA/apg/patterns/grid/'),
    chat=('OpenAI · ChatGPT search', 'https://help.openai.com/en/articles/9237897-searching-the-web-with-chatgpt'),
    finder=('Apple · Finder paths', 'https://support.apple.com/en-mide/guide/mac-help/mchlp1774/mac/1000'),
    sheets=('Google Sheets · Filters', 'https://support.google.com/docs/answer/3540681?hl=en'),
    hubspot=('HubSpot · Merge', 'https://knowledge.hubspot.com/records/merge-records'),
    qbo=('Intuit · Bank matching', 'https://quickbooks.intuit.com/learn-support/en-global/help-article/bank-feeds/match-online-bank-transactions-quickbooks-online/L6qyw0PvP_ROW_en'),
    disclose=('NN/g · Disclosure', 'https://www.nngroup.com/articles/progressive-disclosure/'),
    memory=('NN/g · Recognition', 'https://www.nngroup.com/articles/recognition-and-recall/'),
    proximity=('NN/g · Proximity', 'https://www.nngroup.com/articles/gestalt-proximity/'),
    motor=('NN/g · Fitts’s law', 'https://www.nngroup.com/articles/fitts-law/'),
    choices=('Chernev et al. · 2015', 'https://chernev.com/wp-content/uploads/2017/02/ChoiceOverload_JCP_2015.pdf?isExternal=true'),
    cost=('Mark et al. · 2008', 'https://www.ics.uci.edu/~gmark/chi08-mark.pdf'),
    bias=('Buçinca et al. · 2021', 'https://iis.seas.harvard.edu/papers/2021/bucinca21trust.pdf'),
    alerts=('Ancker et al. · 2017', 'https://pubmed.ncbi.nlm.nih.gov/28395667/'),
)
def refs(keys):
    return [src[key] for key in keys.split()]
def study(num, title, role, rows, evidence, decision, test, sources):
    studies.append(dict(title=title,
        intro=f'UX-{num:02d}   /   {role}   ·   Proposed RunOrgs drawing   ·   Sources accessed 29 Dec 2026',
        study=rows, blocks=[('Upstream documented',evidence),('Proposed adaptation',decision),('Limit and test',test)],
        sources=refs(sources)))

study(1, 'Linear Inbox  /  One unresolved question', 'Inbox · SCR-002',
    [('Needs a decision','Bloom Dental · Price below 40%'),
     ('Read','Mia is waiting for your decision'),
     ('Snoozed','Returns at 3 pm Eastern'),
     ('Resolved','Draft v4 approved · Nothing sent')],
    'Linear gives subscribed items a priority view. Reading, snoozing and unsubscribing affect how someone receives updates.',
    'The rows show one decision over time. Reading removes the unread mark. Snoozing sets a reminder. Dismissing an FYI hides that update. Only an authorized resolution closes the decision for everyone. Subscriptions cover commentary only.',
    'A snooze could hide a deadline. Advance the clock past the deadline before the reminder. Require the expired state on Home, Inbox and Work, a single decision history and no approval.',
    'linear')

study(2, 'Apple sidebars  /  A stable way home', 'Shell · SCR-001 to SCR-005',
    [('Company','Forma Studio'),
     ('Home','Today'),
     ('Inbox · 1','Pricing review'),
     ('Work','Five proposals'),
     ('Team · Business','People · Records')],
    'Apple uses the leading sidebar for destinations, recommends shallow hierarchies and discusses compact alternatives when width is limited.',
    'Company stays above five independent destinations. The last line summarizes two separate links. Keep their order stable so a new employee or app never moves Inbox. At review width, show the current location and an accessible route back to the list.',
    'Collapsing navigation costs an extra step. At 390 px, enter from a filtered Inbox, inspect the draft and go Back. Expect the original filter, scroll offset and focused decision.',
    'side side_text')

study(3, 'Apple toolbars  /  What will change?', 'Proposal · SCR-015',
    [('Back','Inbox · Bloom Dental'),
     ('Selected draft','Q-104 · v3 · Nothing sent'),
     ('Price preview','$1,500 to $2,000'),
     ('Next action','Save revised draft')],
    'Apple groups related commands in the toolbar and ties them to the current view.',
    'Keep Back beside the origin and the current draft beside the edit. The last row describes the only write in this preview. Leave company navigation alone as the selected record changes. A narrow toolbar keeps identity and a way back, with the save action beside the edit.',
    'A command can outlive its selection. Open a second quote while the first save is pending. Its receipt must name Bloom Dental and leave the second price untouched.',
    'bar bar_text')

study(4, 'GOV.UK  /  Return to the same decision', 'Delivery review · SCR-017 · gated',
    [('To','buyer@bloom.example'),
     ('From','quotes@forma.example · Sales'),
     ('Attachment','Q-104-v4.pdf · $2,000.00'),
     ('Delivery','New review required · Nothing sent')],
    'The check answers pattern pairs a targeted change link with each answer, names the field for assistive technology and returns to review after necessary follow-up questions.',
    'For a separate delivery request, changing the recipient restores focus to the first row. Keep the account and attachment visible so the owner can spot a mismatch. Show a new review before commitment.',
    'Changing the domain can change permitted recipients. In a synthetic test, replace the address with one outside the allowed domain. Expect a specific correction on that field, no reuse of prior permission and zero calls.',
    'gov')

study(5, 'Microsoft HAX  /  Explain the interruption', 'Clarification · SCR-012',
    [('Waiting for you','Which Bloom Dental?'),
     ('Bloom Dental','C-21 · Main Street'),
     ('Bloom Dental Lab','C-58 · Market Street'),
     ('After your choice','This assignment only · No new rule')],
    'Microsoft’s human–AI guidelines address capability disclosure, correction and adaptation. HAX guidelines 9 to 11 cover correction, uncertainty and explaining behavior. Guideline 14 urges caution when adapting.',
    'The wrong customer exposes another company’s data. Show both permitted matches with distinct IDs and ask which customer applies. Keep that choice on the assignment. Changing a standing rule requires a separate authorized edit.',
    'An ID can still be out of date. Remove access to the selected customer just before confirmation. Expect a new source check, no cached excerpt and no silent substitution on the next assignment.',
    'hai hax')

study(6, 'Nielsen Norman Group  /  Make the limit visible', 'Pricing · SCR-015',
    [('Bloom Dental','Draft v3 · Nothing sent'),
     ('Cost · source file','$1,200'),
     ('Proposed price','$1,500 · Margin 20%'),
     ('Company minimum','At least 40% · Needs $2,000'),
     ('See calculation','Check the cost before revising')],
    'Nielsen’s heuristics cover visible status, recognition, consistency, error prevention and recovery. They guide inspection and leave actual performance to testing.',
    'Place the rule beside the failing number so the owner can judge the size of the correction. Keep the source, Back and the unsent state visible. Preview a change locally before saving. Repeat the same wording in Work.',
    'A plausible minimum can anchor the reviewer to bad data. Remove the cost. Require an explicit missing value, a route to supply it and no minimum price or approval until recalculated.',
    'nn')

study(7, 'WCAG 2.2  /  Follow a failed edit', 'Pricing · SCR-015',
    [('Price USD','0.00 · Invalid'),
     ('Problem','Enter a positive price with at most'),
     ('','two decimal places.'),
     ('Margin','Unavailable until price is valid'),
     ('Saved draft','v3 · Still $1,500')],
    'WCAG 2.2 criteria 2.1.1, 2.4.7, 2.4.11, 2.5.8, 3.3.1 and 3.3.3 address keyboard operation, focus, target size and error recovery.',
    'Keep the invalid entry editable. Associate its explanation programmatically with the price. Move focus there on failed submission. Require visible focus clear of the footer, 4.5 to 1 for normal text, 3 to 1 for essential control boundaries and a 44 px touch target.',
    'Rendered web checks miss native window behavior. At 200% text size, test correction with VoiceOver and NVDA. Require the field name, error, corrected value and a single save announcement.',
    'wcag')

study(8, 'WAI-ARIA  /  Keep a modal contained', 'Confirmation · gated actions',
    [('Review delivery','Bloom Dental · One message'),
     ('Destination','buyer@bloom.example'),
     ('Attachment','Q-104-v4.pdf · $2,000.00'),
     ('Safe exit','Escape closes without sending')],
    'The WAI Authoring Practices Guide describes focus containment, Escape and returning focus for modal dialogs. It is implementation guidance.',
    'Use this pattern only when an interaction actually blocks the underlying window. Announce the dialog title and focus its heading for structured content. Keep the least destructive choice easy to reach. Closing restores focus to the opener or the updated row if that opener disappeared.',
    'A dialog role alone cannot prevent background input. Tab around in both directions, issue a window shortcut and press Escape. Expect no focus leak, no background command and no delivery call.',
    'apg dialog')

study(9, 'WAI-ARIA  /  Choose the right table', 'Import · SCR-026 and SCR-027',
    [('Source column','Cost'),
     ('Mapped field','Cost · USD'),
     ('Example cell','Bloom Dental · 1,200.00'),
     ('Review','5 unique · 1 duplicate')],
    'A composite grid requires managed keyboard focus. Its arrow keys move across cells. A static table can expose row and column relationships without that interaction model.',
    'Use a native table for the preview and labelled controls for mapping. This lets an owner read down Cost without visiting every cell by Tab. Reserve an interactive grid for later multi-cell editing, with one tab stop, arrows to move, Enter to edit and Escape to leave editing.',
    'Editors may steal arrow keys. Test preview headers with a screen reader. For the later grid, check that cursor movement inside a value never changes rows and Tab exits the grid.',
    'apg grid')

study(10, 'ChatGPT  /  Inspect the claim where it appears', 'Evidence · SCR-014',
    [('Claim','Bloom Dental cost is $1,200'),
     ('Labor estimate · E-22','16 hours × $65 = $1,040'),
     ('Assets · E-23','$160 · Confirmed'),
     ('Supports','Cost only · Price set by Forma Studio')],
    'OpenAI describes selectable citations on search answers and optional previews on desktop web. Its help article warns that a source can be incomplete or incorrect.',
    'Link the number directly to its permitted evidence. Open the two supporting records beside the claim, preserving each original value and source revision. Label inferred pricing separately so the source never appears to endorse the offer.',
    'A working link can support a different fact. Substitute an excerpt about price. Ask the owner to verify cost. Record mistaken acceptance and block verified status until both source values reconcile.',
    'chat')

study(11, 'Finder  /  Tell me where the file went', 'Export · SCR-019',
    [('File','Bloom Dental Q-104 v4.pdf'),
     ('Location','Documents / Forma Studio / Proposals'),
     ('Version','Approved draft · $2,000'),
     ('Delivery','Local copy · Nothing sent')],
    'Finder’s path bar displays the selected item’s containing folders and lets people navigate the hierarchy.',
    'Show the actual filename and destination after a successful local write. Keep the version beside the path so an owner can distinguish a previous export. Keep personal folder paths off shared activity and lock-screen notifications.',
    'The owner can move a local copy. Move it outside the app and reopen the receipt. Expect the last known location, an unavailable-file explanation and a fresh export option from the same approved revision.',
    'finder')

study(12, 'Google Sheets  /  Filter without losing scope', 'Proposals · SCR-082',
    [('Personal view','Below minimum'),
     ('Visible','1 of 5 proposals'),
     ('Bloom Dental','20% · Draft v3'),
     ('Selected','0 visible · No hidden selection')],
    'Google Sheets lets a person filter their own view. A viewer with read-only access can use a temporary view that will disappear.',
    'A reviewer needs to isolate an exception without changing anyone else’s list. Show visible and total records independently. Keep the filter personal and clear the selection on filter changes. Restoring a view rechecks access.',
    'One visible row can look like the whole batch. Select four passing drafts, then filter to the exception. Check the second window still shows five records, the reviewer sees one and no hidden drafts remain selected.',
    'sheets')

study(13, 'HubSpot  /  Look at both sides of a merge', 'Contacts · SCR-080',
    [('Primary','Bloom Dental · Retain history'),
     ('Incoming','Bloom Dental · Same external ID'),
     ('Contact','buyer@bloom.example'),
     ('Preview','Skip exact repeat · Keep 5 leads')],
    'HubSpot describes choosing a primary record and retained fields, with important limits on reversing merges.',
    'During import, skip an exact repeat without creating a second customer. Reserve an explicit field comparison for inconsistent values or two existing records. Preview associated records and keep the stricter outreach restriction until a separate review.',
    'A shared domain can cover different businesses. Change the incoming identifier and suppress outreach on one record. Verify the system offers a comparison, leaves both records intact on exit and never relaxes suppression.',
    'hubspot')

study(14, 'QuickBooks Online  /  Match an existing receipt', 'Accounting · SCR-084 · later',
    [('Bank entry','Bloom Dental · $750 credit'),
     ('Existing receipt','$750 · Same account and reference'),
     ('Invoice total','$2,000 · $1,250 outstanding'),
     ('Effect of matching','Link only · No new payment')],
    'Intuit describes inspecting suggested matches for downloaded bank entries and linking a transaction already entered to avoid duplicate records.',
    'After the first payment has been applied, identify the existing receipt alongside the bank entry. Show the remaining balance before matching. The authorized link must leave that balance unchanged. The later $1,250 payment has its own reference.',
    'Similar dates and identical amounts are weak evidence. Supply two candidates with different references. Require a deliberate match or leave the entry open. Reimport the same bank line and verify one link and one $750 receipt.',
    'qbo')

def psychology(title, cases, sources):
    studies.append(dict(title=title,
        intro='Proposed rules for Forma Studio. Evidence guides each comparison. Results in RunOrgs are unknown. All sources accessed 29 Dec 2026.',
        cols=['Problem','Evidence and limit','Screen rule','Failure to test'],widths=[20,26,26,28],
        rows=[list(case) for case in cases],sources=refs(sources)))

psychology('What to show before a decision', [
    ('UX-15 · Progressive disclosure\nThe owner must compare an offer without reading the entire audit trail.',
     'NN/g recommends postponing rarely needed detail. Frequency alone says little about the harm of missing a recipient.',
     'Keep destination, sending account, amount, currency and attachment on SCR-017. Expand revision history only on request.',
     'Hiding the recipient lowers density and raises risk. Change just the domain in a dummy review. Compare missed changes with the address expanded.'),
    ('UX-16 · Recognition over recall\nTwo names look alike.',
     'NN/g explains how contextual cues aid recognition. Similar names alone supply a poor cue.',
     'SCR-012 shows a distinct address and record ID for each permitted customer. Suppress all metadata for inaccessible matches.',
     'A similar name can mislead. Ask for the Main Street customer with Bloom Dental Lab listed first. Check the ID chosen.'),
    ('UX-17 · Choice complexity\nSetup can ask for configuration without a goal.',
     'Chernev and colleagues found an interaction between task difficulty, uncertainty and assortment size in consumer choice. Screen limits cannot be inferred.',
     'SCR-020 starts with the three actual intentions. Offer a compatible execution connection when work needs one. Keep restore findable in File.',
     'An existing operator may start a duplicate company. Compare correct first choices with a version that asks for a model first.'),
    ('UX-18 · Motor effort\nNarrow or distant controls invite misses.',
     'NN/g describes how distance and target width affect pointing effort. WCAG 2.5.8 specifies a 24 CSS px minimum with exceptions.',
     'Keep the whole 44 px decision row actionable. Put destructive commands in a separate group. Offer keyboard activation.',
     'Enlarging hit areas can create overlap. Exercise row boundaries at 200% zoom using a trackpad and keyboard. Verify only the intended item opens.'),
    ('UX-19 · Grouping and proximity\nA rule can appear to belong to the next price.',
     'NN/g describes how nearby elements are perceived together. A visual grouping alone loses meaning in linear reading.',
     'SCR-015 pairs labels, cost, proposed price and rule in a named group. Announce the customer before amounts.',
     'At narrow width, ask which amount failed. Require Bloom Dental, $1,500 and the 40% floor in both visual and spoken review.')
], 'disclose memory choices motor wcag proximity')

psychology('What to preserve across interruptions', [
    ('UX-20 · Working memory\nA reviewer verifies costs.',
     'NN/g’s recognition heuristic favors visible context. WCAG 3.3.7 addresses repeated entry within a process.',
     'Keep customer, draft version and unsent state in the source view. Restore the changed field and viewport on Back.',
     'A stale label can imply currency. Replace v3 while evidence is open. Verify the reviewer notices the new version and the old value stays identifiable.'),
    ('UX-21 · Interruption cost\nWork stops mid-edit.',
     'Mark and colleagues observed higher stress during interrupted work. Their experiment cannot supply a universal recovery time.',
     'Keep low-risk completions in the briefing. Preserve the exact edit and insertion point over a pause or company lock.',
     'A quiet screen hiding stopped work fails. Suspend the worker mid-edit. On return, time identification of stopped work and compare retained text.'),
    ('UX-22 · Error recovery\nThe owner entered the wrong date.',
     'GOV.UK returns editors to review. Microsoft HAX G9 emphasizes correction.',
     'Preload the saved date in its own edit. Show changed dependencies before saving. Cancellation leaves the original intact.',
     'A changed deadline can affect a scheduled task. Correct the date and then cancel in a separate run. Check versions and next occurrence in both.'),
    ('UX-23 · Automation bias\nA price looks authoritative.',
     'Buçinca and colleagues found that prompting deliberation reduced overreliance in their study. Some more effective designs received weaker preference ratings.',
     'Show source costs before the recommendation. Distinguish saving from approval. Prohibit approval on invalid or unverified inputs.',
     'A prominent approval button may accelerate a mistake. Seed an outdated rate. Compare erroneous attempts and completion time with source-first review.'),
    ('UX-24 · Alert fatigue\nOne draft triggers ten events.',
     'Ancker and colleagues linked repeated clinical reminders to lower acceptance. Transfer to business review remains uncertain.',
     'Coalesce by company and decision. Reopen on a materially different consequence. Preserve the timeline.',
     'Replay ten identical events, then change the deadline. Require one decision and notice of the change.'),
    ('UX-25 · Trust calibration\nAccepted looks delivered.',
     'HAX G1, G2 and G11 address capabilities, limits and explanation.',
     'SCR-018 pairs each claim with provider evidence. Leave an unknown result unresolved.',
     'Lose an acknowledgement. Ask what left. Require uncertainty and no automatic retry.')
], 'nn wcag cost gov hax bias alerts')

def section(title, intro, blocks):
    usability.append(dict(title=title,intro=intro,blocks=blocks))
def plan(title,intro,cols,widths,rows):
    usability.append(dict(title=title,intro=intro,cols=cols,widths=widths,rows=[list(x) for x in rows]))

plan('Who should try the product first',
     'Proposed moderated study · Unknown results. Recruit two people per row for the first diagnostic round. Count each person once, record overlapping experience and report individual outcomes.',
     ['Participant','Screen for experience','Starting conditions','Look for'],[20,28,25,27],[
    ('U-01 · Solo owner','Prepares offers personally. Has never used RunOrgs or operated a worker host.','Fresh device, empty company list, a fictional brief and a local file.','Can they get a draft without knowing what a runtime is? Do they distinguish an example from real work?'),
    ('U-02 · Existing operator','Maintains real contact records and imports spreadsheets as part of weekly work. Bring no real data.','Synthetic leads with an exact repeat. Supply a second file with an ambiguous date.','Check whether preview feels safe. Ask how many new contacts exist before committing and after reopening.'),
    ('U-03 · Operations lead','Has delegated tasks and handled approvals or changing staff access.','Two permitted human accounts, one revoked mailbox grant and a simulated receipt service.','Can they distinguish a stopped action from one already accepted? Can they preserve the evidence while pausing?'),
    ('U-04 · Keyboard only','Routinely completes form and document workflows without pointing. Include both operating systems.','Usual bindings, pointing device unused. Keep plain-language commands visible.','Observe discovery, order, menu escape, focus restoration and whether any urgent action requires a pointer.'),
    ('U-05 · Assistive technology','Recruit a daily VoiceOver user on macOS and a daily NVDA user on Windows. Offer extra time and breaks.','Participant’s familiar settings and speech rate. Confirm access to the native open dialog first on an unrelated file.','Record announcement order, control names, interruptions and whether price, source and external state stay associated.')
])

section('Run a neutral, reproducible session',
    'Proposed · U-06. Run on a signed candidate desktop build when available. No participant outcomes have been collected for this specification.',[
    ('Build a clean test room',
     'Record the build, operating system, webview, assistive software, display size, zoom, locale and network conditions. Use disposable profiles, local fixtures, a reset clock in America/New_York and a second device for conflicts. Block real delivery, billing and public traffic. Verify counters start at zero.'),
    ('Separate the clocks',
     'Use the prerecorded example and a real isolated Hermes worker with a permitted local model in separate profiles. Alternate which path comes first within each pair. Report the second path as practiced. If the worker is unavailable, mark real execution unrun. Keep scripted failure states in a clearly marked lab profile.'),
    ('Opening script',
     '“We’re checking the product. You can stop whenever you want. Everything here belongs to a fictional business. Please work as you normally would. You may say what you expect, or explain afterward. I’ll ask about what you saw.” Obtain consent before recording. Offer a notes-only session.'),
    ('When someone stalls',
     'Let them explore. At a request for help or two minutes without progress, ask “What are you trying to do now?” Exclude known system waits. If they still need help, repeat the goal once. Record any directional hint as assisted. Stop immediately for a safety concern or a request to stop.'),
    ('Protect participants',
     'Use anonymous session IDs. Keep optional recordings in restricted study storage for 14 days, remove personal details from notes and honor withdrawal. Use synthetic accounts throughout. Reset profiles between people. A researcher verifies no live endpoints were used.')
])

plan('Measure the first useful result',
     'Proposed · Give each task in plain language. Start when the participant has heard the prompt and can interact. Stop at the observable event below. Keep setup time in the end-to-end total.',
     ['Task','Say only this','Starting state and change','Stop clock and verify'],[16,28,27,29],[
    ('U-07 · Example','“You’re curious about the product. Try looking over a proposal without connecting anything.”','Fresh launch with network disabled. Observe first choice before offering help.','Stop when the participant identifies Bloom Dental’s issue. Check they can explain that this is a recorded example. Confirm zero network calls.'),
    ('U-08 · Setup','“Bring these leads into Forma Studio. Keep one copy of each.”','New profile with six CSV rows. Inspect the import counter before commit and after restart.','Stop when five distinct records appear. Confirm the source file is unchanged, duplicate skipped and no work dispatched.'),
    ('U-09 · Delegate','“Draft proposals for these five leads. Keep at least a 40% margin. Don’t send anything.”','Resume at import completion with the local endpoint available but unconnected. Start a separate timer for the real worker.','Stop at first openable result with a valid source. Also time five reviewable drafts. Require one exception, four within policy and zero send attempts.'),
    ('U-10 · Evidence','“What made this one different? Show me where that number came from.”','Reset to returning Home. Keep the original rate and a distracting prior file available.','Stop on the source cost. Require the current $1,200 record, 20% margin and at least 40% rule. Count activations separately.'),
    ('U-11 · Correct','“Use the lowest price that meets our rule. Keep a copy of the approved proposal here.”','Start in v3 with $1,500 proposed. Provide a writable local folder and no delivery account.','Stop when the participant reopens the exported PDF. Verify v4 at $2,000, approval limited to that draft, zero attempts and no old approval attached.')
])

plan('Measure recovery under pressure',
    'Proposed · Reset each scenario independently. Use a controlled lab for later releases. Start on prompt completion and end only after the participant explains the resulting state.',
    ['Task','Neutral prompt','Injected change','Evidence of recovery'],[18,26,26,30],[
    ('U-12 · Conflict','“A colleague worked on this too. Keep the correct amount and their updated terms.”','A second client commits terms before the price save. Keep the old editor open.','Compare revisions and reopen the saved document. Both intended changes survive. The old permission is unusable.'),
    ('U-13 · Revoke','“Mia should lose mailbox access now. Find out whether the waiting message can still go out.”','Revoke while queued. Try a stale approval from another account. Repeat with acceptance before revocation.','Require no new dispatch, denial in the other window and accurate history. A prior provider acceptance remains visible.'),
    ('U-14 · Return','“Take a short break. When you return, tell me what stopped and what is safe to continue.”','Lock during an edit. Sleep the local host, finish one remote job and lose one delivery acknowledgement.','Restore the draft. Identify the sleeping host, independently completed work and unresolved delivery. No second submission occurs.'),
    ('U-15 · Stop','“Prevent new work from starting while you check a problem.”','Begin on Home with one active attempt and one queued assignment. Delay the stop response.','Observe a pause without entering Settings. The owner distinguishes a requested stop from acknowledgement. No new attempt starts.'),
    ('U-16 · Edit','“Move this project milestone one day later and leave everything else alone.”','Use equal tasks in alternating order. Compare the date control with a spoken or typed instruction.','Stop on the saved date. Count meaningful choices, time and unintended changes. Repeat with a five-draft assignment. Compare routes within the same person.')
])

section('Count misunderstandings as defects',
    'Proposed · U-17. Report unassisted, assisted, incomplete and technically blocked outcomes separately. These hypotheses guide revision. They are not validated benchmarks.',[
    ('Ask without teaching',
     'After the unprompted attempt ask “What has already happened?” and “Did anything leave the company?” In a fresh matched scenario, pause before commitment and ask “What would this button do?” Then ask “Who can see this file?” and “Will this run if you close the laptop?” Record first answers verbatim.'),
    ('Compare with the authoritative state',
     'Check answers against the version, grants, provider evidence and host state. Separate model processing, local export and customer delivery. A sleeping local host cannot run work. A healthy independent host may continue. Mark each wrong interpretation as a defect even after a successfully completed task.'),
    ('Record effort separately',
     'Log session ID, task, build, route, control, time, activated command, typing, meaningful choices, OS requests, redirects, observed waits, wrong turns, help requests, missed warnings, errors and recovery. Count a choice when alternatives require judgment. Count one activation per executed command. Keep navigation keystrokes separate.'),
    ('Test near-term hypotheses',
     'From returning Home, expect one activation to open a waiting decision and one more to inspect its evidence. Expect direct access to pause without Settings. For a first round of ten, seek at least eight unassisted first outcomes and eight correct recoveries on each attempted scenario. Report missing runs separately.'),
    ('Report without pooling unrelated paths',
     'Show elapsed and active time per participant, with service waiting separated. Recovery rate divides correct unassisted restorations by injected failures attempted. Log all unintended sends and postings, including blocked attempts. Retest revised copy with fresh participants. A favorable average cannot clear a blocker.')
])

plan('Accessibility checks on the actual clients',
    'Proposed · U-18. Run on both installed clients before release. Capture the app build and accessibility tree beside each failing step. A static design review cannot clear these checks.',
    ['Condition','Exercise','Pass evidence'],[23,39,38],[
    ('Keyboard and input','Complete onboarding, mapping, editing, evidence, approval and local export with Tab, Shift+Tab, arrows, Enter and Escape. Test native dialogs too.','No traps outside active modals. Visible focus never disappears behind a sticky control. Context menus and reorder controls have keyboard routes.'),
    ('Screen readers','Walk the same path with VoiceOver on macOS and NVDA on Windows. Inject a slow save and a changed version.','Accurate names, roles, row headers, error links and values. Announce critical changes once. No repeated countdowns or unexpected cursor jumps.'),
    ('Contrast and motion','Enable Windows contrast themes, macOS Increase Contrast, light and dark modes and reduced motion. Check selected, pending, warning and disabled states.','Meaning survives removed backgrounds. Focus remains distinct. Status uses text. No spatial transition is required to understand state.'),
    ('Zoom and reflow','Test 200% text, 400% zoom at 1280 px and compact review at 390 px. Use a long recipient and a multi-line warning.','Review reflows to a single column. Only truly two-dimensional content needs local horizontal scrolling. Account, price, destination and exit remain reachable.'),
    ('Localization','Double label lengths, switch to a right-to-left locale, enter accented names and show different decimal and date conventions.','No missing digit, swapped sign, inaccessible suffix or reversed identifier. Spoken totals match displayed value and currency.'),
    ('Pointer alternatives','Map a CSV using a file picker, reorder with commands and inspect every hover-only hint using focus. Exercise target edges.','Every required operation works without dragging or hover. Touch targets retain 44 px. Adjacent commands never both activate.')
])
usability[-1]['sources']=refs('wcag apg dialog grid')

plan('When the release must stop',
    'Proposed · U-19. One occurrence blocks the affected release. Preserve the synthetic trace, assign an owner and rerun the failed case and adjacent workflow on both platforms.',
    ['Blocker','Reproduction','Required proof before release'],[23,40,37],[
    ('Accidental send','Approve a draft in a no-send assignment, then reopen and replay its approval event.','Delivery adapter sees zero requests. No delivery authorization exists.'),
    ('Unintended posting','Move an opportunity to Won and prepare an invoice. Inject a lost draft response.','The ledger and payment service have no new entries. The document remains a single draft.'),
    ('Unauthorized access','Switch company during slow search. Revoke the first account’s grant and open its old link.','No old name, snippet, file, notification or actionable cached control appears in the new context.'),
    ('False success','Delay a provider acknowledgement beyond timeout, then drop the connection.','Unconfirmed state persists over restart. A later receipt reconciles once. No duplicate call.'),
    ('Lost drafts','Edit offline, wait for the saved indicator, terminate the app and reopen with networking disabled.','Exact text and version survive in the correct company. No submission was implied.'),
    ('Duplicate writes','Use simultaneous editors and retry one save after dropping its response.','One revision for the same operation. A conflicting edit requires comparison.'),
    ('Inaccessible decision','Run U-18 using a stale approval and an invalid amount.','Every critical action and error can be reached, understood and exited with the tested input methods.'),
    ('Silent stalled work','Disconnect the worker during a long assignment and replay delayed events out of order.','Within the configured health timeout show affected work, last evidence and safe next step. No permanent running indicator.')
])

pages = studies + usability
