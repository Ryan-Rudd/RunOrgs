"""Shared interaction contracts for the proposed RunOrgs release family.

The manual renderer consumes pages and actions. An action can appear under
several parents. Change the command once instead of duplicating its effects.
"""

pages = []
actions = []

def sheet(title, intro, *blocks, sources=()):
    pages.append(dict(title=title, intro=intro, blocks=list(blocks), sources=list(sources)))

def matrix(title, intro, columns, widths, rows, sources=()):
    pages.append(dict(title=title, intro=intro, cols=columns, widths=widths,
                      rows=[list(row) for row in rows], sources=list(sources)))

def parts(title, intro, rows, sources=()):
    matrix(title, intro,
           ['Component and consumer', 'Parts and supported content', 'Keyboard and spoken behavior', 'Boundary and recovery'],
           [18, 27, 27, 28], rows, sources)

sheet('One interaction contract', 'Proposed · Apply these rules to every screen, including compact review. A narrower field rule overrides the shared default. Consequences stay visible in every layout.',
    ('Where decisions live',
     'Each visible command has one registered behavior. The button, menu alias, shortcut and assistive action resolve the same command with a company, actor and current selection. Opening an item never grants authority. Only a separate, explicit control can request an effect.'),
    ('What an action means',
     'Select a visible control by click or tap. Reach it by Tab or the documented group keys. Activate buttons with Space or Enter, links with Enter. A focused form field consumes its own editing keys. Activate on release inside the target. Drag out or press Esc before release to cancel. Provide a labeled alternative to every gesture.'),
    ('Which state wins',
     'A lock or lost permission removes protected content first. A running operation keeps its own receipt even after permission changes. Otherwise apply read-only or disabled, invalid, selected, pressed, then hover. Maintain the focus ring independently. A visible pending control keeps focus and rejects a second activation at the command boundary.'),
    ('Size and language',
     'Dimensions are CSS pixels at default zoom. Heights are minimums. Use 36 px controls, 44 px touch surfaces and 8 px between adjacent actions. Count text limits in grapheme clusters after composition. Accept pasted overflow into the editor, highlight excess and block saving. Never silently trim instructions, filenames or identifiers.'),
    ('Failure contract',
     'Show one actionable sentence next to the triggering field. On submission, focus the first invalid input and link the remaining errors from a summary. Preserve other changes. If the outcome is unknown, replace the submit action with Check status. Never convert an uncertain outcome into a retry.'))

matrix('Control states and input priority', 'Proposed · The following state changes layer onto all components. Use explicit words for any change that affects obligations or access.',
       ['State', 'Visible treatment', 'Interaction and proof'], [18, 38, 44], [
    ('Resting and hover', 'Text label and neutral edge. Hover adds a tint and underline for links.', 'The action is discoverable at rest. The pointer changes only over the real target. No critical help appears exclusively on hover.'),
    ('Focus', '2 px solid ring with 2 px separation. Use the theme focus token. Scroll the full target into view.', 'Focus follows keyboard movement, stays visible under sticky headers and persists after a failed edit. High contrast uses the system highlight.'),
    ('Pressed', 'Increase surface contrast while held. Keep the label and geometry fixed.', 'Release outside cancels. Only persistent toggle buttons expose aria-pressed. An ordinary push button never announces a latched state.'),
    ('Selected', 'Tick, text weight and tinted background. Active destination gets a visible marker.', 'Use aria-current on navigation. Use aria-selected in tabs, option lists and selectable grids only. Selection and focus can differ.'),
    ('Checked or mixed', 'Tick for all items. Dash for a subset. Read the selected count aloud.', 'Native checkbox with indeterminate property. Space on mixed selects all eligible visible rows. Another Space clears them.'),
    ('Read-only', 'Normal contrast, fixed value and “Read only” with reason.', 'Allow review and copying where policy permits. Editable widgets use readonly. A locked choice becomes labeled text.'),
    ('Disabled', 'Unavailable action and a visible reason, such as “Connect a model first.”', 'Use native disabled for skipped controls with adjacent explanation. Keep discoverable menu items focusable with aria-disabled and suppress both click and keys.'),
    ('Invalid', 'Field outline, error icon and text below the field. State the needed correction.', 'Set aria-invalid and connect the message with aria-describedby. Validate on blur or attempt, recheck on change. Announce once per new error.'),
    ('Pending', 'Replace the verb with a specific present action, such as “Saving…”. Reserve width.', 'Set aria-busy on the affected region. Use a separate polite status outside that region. Completion reports the returned revision or a specific failure.'),
])

parts('Typing and choosing a target', 'Proposed · Keep the caret in the editor until the owner chooses an item. A result ordered first is still just a suggestion.', [
    ('Text input · company, leads', 'Persistent label, required marker, 36 px field, hint and error. Default 120 characters, 240 for an address line.', 'Native input. Tab leaves, Shift+Tab returns. Enter validates a single field unless a specified reversible form action owns it.', 'No label inside a placeholder. Reject control characters in single-line fields. “Use one line.” Preserve the original for editing.'),
    ('Multiline · instructions, notes', 'Label, 88 px minimum, grows to six lines then scrolls. Show remaining length near the limit and at overflow.', 'Native textarea. Enter and Shift+Enter add lines. In the composer only, Mod+Enter runs the visible non-delivery command.', 'Neither paste nor speech dictation submits. Ignore shortcuts during IME composition. Saving a note never starts work.'),
    ('Combobox · owner, currency', '36 px input, disclosure button and 44 px options. Show primary label and disambiguating metadata, each up to 120 characters.', 'Combobox owns an expanded listbox. Down opens, arrows move active descendant, Enter commits, Esc restores prior value. Tab leaves without an implicit choice.', 'No interactive buttons inside options. If the current ID disappears, show “Choose another option.” Keep the former label only if authorized.'),
    ('Autocomplete · Search', 'Query field plus grouped results with kind, title and short context. Wrap to two lines. Load further matches explicitly.', 'Preserve native caret and word shortcuts. Announce result count after input settles. A selected result opens with Enter. Escape closes suggestions first.', 'Suppress stale results on every query change, company change or lost grant. Offer “Search again” after lookup failure.'),
    ('Mention · assignment', 'Typing @ or choosing Mention opens scoped suggestions. The selected 28 px chip names the employee or record and includes Remove.', 'Combobox keys apply. Backspace beside a chip selects it first. Delete removes it. Describe its type, name and scope. Return the caret to the insertion point.', 'Store an ID and label separately. Pasted text does not become a trusted mention. An unresolved recipient blocks assignment.'),
], [('WAI-ARIA · Combobox', 'https://www.w3.org/WAI/ARIA/apg/patterns/combobox/')])

parts('Files, money, dates and ownership', 'Proposed · Labels stay adjacent to their values. Field-specific limits in the screen dictionary win over these defaults.', [
    ('File drop · Work, Business', 'Add file button plus drop target at least 88 px high. Show filename, type, size and per-file state. Display up to 255 characters with the extension visible.', 'Native file picker via button. Tab reaches Remove or Cancel upload. Announce the file count and completion. Provide a text equivalent for drag status.', 'Treat dropped URLs as text. Reject folders and unsupported types. A canceled transfer removes staging bytes. Do not attach partial objects or automatically forward them.'),
    ('Money · proposal, invoice', '36 px right-aligned field, visible three-letter currency, amount and field-level rounding note. Up to 12 whole digits unless the record sets a lower cap.', 'Text input with decimal keyboard. Speak amount and currency together. Tab validates. Escape reverts this pending cell. Never step amounts with a wheel.', 'Parse using the active locale. Disallow ambiguous separators, exponents and excess precision. “Enter an amount in USD with up to 2 decimal places.”'),
    ('Date and time · Work, routines', '36 px segmented date, 36 px time, zone and calendar trigger. Typed ISO date accepted. Show weekday, date, time and zone in the confirmation.', 'Name each part. Arrows move a day in the calendar, Page Up or Down changes month. Enter chooses. Esc closes the calendar without changing the date.', 'Reject impossible dates and missing times. Offer both offsets for a repeated time. Calendar-only dates remain dates when the viewer changes zone.'),
    ('Owner · record, assignment', 'Picker plus role, current load timestamp and clear action where optional. Person label may wrap to 120 characters.', 'Combobox plus separate clear button. Announce “Assigned to Mia” only on server acknowledgement. Until then use “Proposed owner”.', 'Only eligible targets appear. Suggesting a manager grants no inherited rights. Refuse a reassignment that would leave blocked work with no responsible party.'),
    ('Filter · lists', '36 px button, count, removable criteria and Clear filters. Maximum 20 criteria. Each chip has a complete accessible name.', 'Enter opens the editor. Tab traverses clauses. Apply filters updates results. Escape drops pending criteria. Announce result and selection counts.', 'Default to AND across fields and OR within one field. Never silently convert a filtered selection into all records.'),
])

parts('Acting, switching and reading status', 'Proposed · Pair the action with its object. A state label cannot stand in for a button, and a warning cannot be the only place that names the recipient.', [
    ('Button · every form', '36 px high, 12 px side padding. Verb plus object, typically 36 characters. Wrap enlarged text.', 'Native button. Space or Enter once. A submit focuses the returned change or first error. Secondary Cancel returns to the opener.', 'Name destructive actions explicitly. Reserve destructive styling for final review. Never default Enter to destruction or transmission.'),
    ('Split action · export', 'Two 36 px targets with a visible divider. Name the safe default, such as Preview. Name the arrow “More export options”.', 'Separate tab stops. Arrow opens menu. Escape returns there, preserving the primary button.', 'Do not split Send, Pay or Post. A remembered file type must never change the scope or destination.'),
    ('Switch · preferences', '40 × 24 track, 44 px target. Fixed label and visible On or Off.', 'Native checkbox with switch semantics. Space requests change. Announce pending and confirmed state separately. Restore the prior state on explicit rejection.', 'No switches for transfer, destructive actions or permissions needing review. Use a form checkbox followed by a review.'),
    ('Segmented choice · views', 'One selected option, 36 px high. Each option up to 28 characters. Replace with a labeled select when wrapping would split the control.', 'Radio group for a single setting. Arrow keys change selection. Tab exits. A view change updates immediately and keeps focus.', 'Segments never commit material changes. Use tabs for distinct panels.'),
    ('Status label · inbox, jobs', 'Short phrase and 16 px icon. Up to 48 characters before wrap. Give timestamp and source where stale.', 'Read as text beside the object. Dynamic changes use one live region. Repeated chips do not each announce the same event.', 'Never use color as the only signal. “Submitted” needs the destination. “Delivered” requires separate provider evidence.'),
    ('Link · sources, records', 'Underlined text with destination type. Name and external indicator. Preserve full URL in the inspection view.', 'Native anchor. Enter follows an internal route after access checks. External links present the destination before opening the system browser.', 'No links that mutate records. Reject unsupported schemes. An unavailable source leaves the report in place.'),
])

parts('Menus and overlays', 'Proposed · One layer owns dismissal. Escape closes the topmost transient surface and restores its trigger before reaching a parent.', [
    ('Menu · overflow, context', 'Trigger, 36 px items, separators and shortcut hints. Use a minimum width of 208 px, wrapping long translated labels. No arbitrary free text.', 'Announce expansion. Enter, Space or Down opens at first item, Up at last. Arrows, Home, End and typeahead move. Enter activates.', 'Right opens a submenu. Left closes one level. Escape restores trigger. Tab closes and moves on. Never auto-activate a hovered option.'),
    ('Tooltip · icon definitions', 'Optional hint, 160 characters, 280 px wide. Show on focus and hover. Remain while hovered.', 'Describe the trigger. Esc hides without moving focus. Include hint in Help for touch.', 'No controls, blockers or required consequences in tips. Remove on trigger blur and pointer exit.'),
    ('Banner · connection or risk', 'Inline heading, two lines of cause, recovery link. Start at 52 px, expand for full text. Keep beside the affected object.', 'Name the region. Announce blocking failures once. Background events cannot take focus.', 'Dismiss only advisory updates. Keep unresolved delivery, loss of access or offline warnings visible.'),
    ('Toast · harmless feedback', 'Single 120-character message, up to 400 px wide. Leave a persistent equivalent in activity or beside the changed field.', 'Polite status without focus movement. Confirm copy immediately. Dismiss after eight seconds, pausing on hover.', 'No time-limited Undo, failure detail, decision or exclusive proof. Never display a customer name over a locked surface.'),
    ('Dialog · discard or revoke', 'Heading, object and impact, optional comparison, Cancel and named action. Preferred width 480 px within viewport. Wrap all values.', 'Named modal dialog. Make background inert, trap Tab and restore focus. Start destructive review on Cancel. Escape cancels before submission.', 'Avoid nested dialogs. Outside click never confirms. Closing after a request does not withdraw it. Return to its status.'),
    ('Side panel · inspection', '400 px wide, heading, Close, body, sticky action area. Content scrolls independently. Move to a full view when space runs out.', 'Named nonmodal region. F6 cycles panels. Keyboard opens at title. Close restores row.', 'Keep required inputs visible. Explain missing rows. Focus next authorized row.'),
], [('WAI-ARIA · Menu button','https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/'),
    ('WAI-ARIA · Modal dialog','https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/')])

parts('Dense content with a predictable reading order', 'Proposed · The common case is a document or a short table. A spreadsheet-like grid is justified only when an owner edits several cells.', [
    ('Table · results, history', 'Caption, scoped headers, sort buttons, 44 px minimum rows, row heading and actions. Wrap variable text, keep units together.', 'Native table. Tab stops on actionable elements only. Announce sort direction via aria-sort on the current header. Columns retain stable identities.', 'No grid role for a static table. Use horizontal scrolling within the table only. Provide an equivalent stacked row view with labeled values.'),
    ('Grid · mapping and line items', 'Header row, fixed row names, 44 px cells and 36 px cell editors. Page by 50 records. Expose full row and column counts when known.', 'One roving tab stop. Arrows traverse cells. Home or End moves to row edge. Enter or F2 starts editing. Escape restores the cell. Tab commits locally and advances.', 'Never intercept caret keys during editing. Invalid input keeps focus. At the final cell Tab leaves. Provide Edit row as a form alternative.'),
    ('Tree · reporting lines', 'Disclosure, name, role, child count and selection marker. Minimum 44 px row. Indent 16 px per level. Provide full path in detail.', 'Tree items expose level, sibling position and expanded state. Up and Down visit visible rows. Right expands or enters. Left collapses or ascends. Enter opens detail.', 'Collapsing a focused descendant returns focus to its ancestor. The list view must offer the same reporting actions without dragging.'),
    ('Tabs · employee detail', 'Tablist, 36 px minimum tabs, labels up to 36 characters and controlled panels. Scroll selected tab into view.', 'Arrows move focus. Enter or Space activates. Home and End reach boundaries. Tab enters the visible panel. Use manual activation for remote content.', 'Preserve the prior scroll position per tab. Never save edits merely because the owner changed tabs.'),
    ('Timeline · activity', 'Ordered entries with actor, time, verb, outcome and references. 44 px minimum entry. Load 50 at a time and preserve the reading anchor.', 'Use ordered list and semantic time. Each item may contain a disclosure button. Newer items wait behind Show new activity unless already at the newest item.', 'Never reorder by arrival alone. De-duplicate by event ID. Show “History incomplete” until gaps are reconciled.'),
], [('WAI-ARIA · Grid','https://www.w3.org/WAI/ARIA/apg/patterns/grid/'),
    ('WAI-ARIA · Tree view','https://www.w3.org/WAI/ARIA/apg/patterns/treeview/')])

parts('Documents and live proof', 'Proposed · The owner must be able to reconstruct what changed without comparing two windows or watching the employee operate a computer.', [
    ('Document preview · quotes', 'Filename, record version, page controls and Fit width. Preferred 640 px preview. A full text view repeats headings and reading order.', 'Label the preview with record ID and version. Tab reaches Previous page, Next page and zoom. Provide page number entry with a real page count.', 'Render untrusted files inert. Block active content. A stale preview loses approval controls until the current version is rendered.'),
    ('Version comparison · review', 'Field, old value, proposed value and reason. Stack old then new on narrow screens. Preserve unchanged fields behind Show unchanged.', 'Use a table with named columns. Previous change and Next change move focus to the changed field heading. Read both values and their units.', 'No red and green alone. Never auto-merge recipient, price, policy, approval or attachment conflicts.'),
    ('Live status · active work', 'Heading, current verified step, last event time and Check status. Show determinate progress only when numerator and denominator are known.', 'Use a named progress element for measured work. Announce stage changes politely, and changed owner requirements once. Keep Stop in the tab order.', 'Do not invent percentages or elapsed activity. Mark stale state when the connection misses its deadline. Reconnect to the existing run.'),
    ('Receipt · any effect', 'Object and revision, operation ID, authorized actor, destination, state, timestamp and evidence link. Wrap identifiers without omitting characters.', 'Use a description list. Copy reference copies only the operation ID. Link back to the originating review and its current state.', 'A local save and a provider receipt use different labels. If delivery is uncertain keep the record unresolved until checked.'),
    ('Disclosure · evidence', '36 px button, status text, expanded body and optional source link. Cite exact record version or document page beside the claim.', 'Button exposes expanded state and controls its region. Space or Enter toggles. Collapsing returns focus to the disclosure before hiding descendants.', 'Opening a source checks access again. A revoked source shows “Source unavailable” and removes its excerpt from the cache.'),
])

sheet('Read a figure as an operator', 'Proposed · A visible consequence belongs next to its control. The disclosure underneath it can explain why.',
    ('Scope and applicability',
     'The view-state tables apply to every screen and each independent panel. An unavailable optional capability is a local state. For example, a disconnected model blocks generation while the owner may still inspect local drafts. Setup before company creation uses a device profile. Offline examples use an isolated sample profile. Neither can open another company’s objects.'),
    ('Visible before action',
     'Evaluate release, company entitlement, membership, role, record access, lifecycle, version and connection in that order. Hide inaccessible records and unrelated commands. If the owner could fix a missing prerequisite, show the command unavailable with the reason and a direct route. Do not show a disabled control that reveals a hidden record.'),
    ('While a request runs',
     'Recheck the same gates before dispatch and before applying the reply. Pin actor, company and request ID. Show a pending label immediately. An operation pending in another window must reconcile by the same ID. The previous revision remains visible and marked until the authority responds. Never allow a late reply to replace a newer revision.'),
    ('What counts as proof',
     'A local preference changes only the device. A saved draft needs a version. A queued instruction needs an assignment ID. Submission needs a request ID and state. Acceptance needs evidence from the destination. Completion needs the promised artifact, reconciled state or explicit result. Screen transitions alone prove none of these.'),
    ('Exit and return',
     'Save the invoking window, route, row ID, scroll anchor, field name and filter set. Recheck access before restoration. If the item vanished, use the nearest visible row, then the list heading. Never fall back to a different company.'))

matrix('View states · arrival and freshness', 'Proposed · Substitute the names and times supplied by the current scope. Use the time of the last authoritative read. Never show a sample timestamp as live data.',
       ['State and trigger', 'Exact copy pattern', 'Available action and background behavior', 'Acceptance probe'], [19, 25, 33, 23], [
    ('First use · never configured', '“Start with your own records or try an example.”', 'Offer local setup. Try an example isolates sample data. Keep setup progress separate from results.', 'New profile sees no live jobs, customer names or invented results.'),
    ('Empty · read succeeded', '“No items here yet.” Filtered variant “No matches for these filters.”', 'Offer the permitted creation action or Clear filters. Keep search and Back. Home may override with its quiet-day wording.', 'No access failure or loading state may briefly appear as an empty inbox.'),
    ('Loading · read in flight', '“Loading records…” After five seconds, “Still checking. You can go back.”', 'Keep the heading and Back. Mark the result region busy. Stop waiting cancels this read only. At the read deadline, show timeout.', 'Leave during load. Ignore the late response and keep the destination focused.'),
    ('Populated · current read', '“Updated at {time}.”', 'Show the current count and its scope. Restore valid selected IDs. Announce significant changes, suppress repeated refresh notices.', 'Refresh with the same rows and verify that focus and selected IDs survive.'),
    ('Partial · one part missing', '“{n} of {total} checked. {reason}.” If total is unknown, “Some results are missing.”', 'Mark unknown fields beside verified rows. Recheck repeatable reads only. Block approval without required evidence.', 'Omit one dependency. Count only supported results and retain all valid artifacts.'),
    ('Stale · snapshot expired', '“Last checked {time}. These values may have changed.”', 'Refresh performs a scoped read. Permit local edits using a visible base revision. Require a fresh comparison before applying any material change.', 'Change a price on another client. Cached approval cannot execute.'),
    ('Sync delay · event gap', '“Catching up. Last confirmed change at {time}.”', 'Replay from cursor or refresh snapshot. Hold out-of-order events. Show Check status and last verified value.', 'Deliver the second event before the first. No counter rises twice or rolls back.'),
    ('Offline · host unreachable', '“Host offline. Saved drafts are available. New work is paused here.”', 'Offer Reconnect or View saved drafts if authorized. Otherwise show a locked shell. Never queue a send from the offline screen.', 'Disconnect while a remote job runs. Its state becomes unconfirmed, never automatically stopped.'),
])

matrix('View states · permission and outcome', 'Proposed · The same failure reached from Home, an alert or a second window uses the same status. An unresolved effect takes precedence over a generic timeout.',
       ['State and trigger', 'Exact copy pattern', 'Available action and background behavior', 'Acceptance probe'], [19, 25, 33, 23], [
    ('Disconnected integration', '“{service} needs reconnecting. {operation} is paused.”', 'Offer Reconnect or Ask owner. Preserve unrelated records. Recheck account and scope before resuming.', 'Reconnect the wrong mailbox. Keep the work paused.'),
    ('Permission missing or revoked', '“You no longer have access. Return to Home.”', 'Remove names, figures, thumbnails, search results and pending file URLs. Return to an authorized route. Never auto-request a broader grant.', 'Revoke during preview. A cached Back action cannot restore the record.'),
    ('Read-only · view allowed', '“Read only. {reason}.”', 'Allow inspection, policy-permitted export and Back. Limit Request change to permitted users with reviewers.', 'Attempt Edit using shortcut, context menu and deep link. No change succeeds.'),
    ('Conflict · revision changed', '“A newer version is available. Compare changes.”', 'Open a field comparison. Retain permitted local edits. Reapply selected fields onto the new base, revalidate and require a fresh save.', 'Two people edit the same customer. The second save never silently wins.'),
    ('Provider rate limit', '“{provider} is limiting requests. Next check {time}.”', 'Use provider delay when available. Otherwise show “Waiting for provider capacity.” Offer Stop. Resume only eligible operations within policy and remaining limits.', 'A restart preserves the earliest permitted time. No provider switch.'),
    ('Timeout · no receipt', 'Read “Couldn’t load. Try again.” Write “Outcome unknown. Checking status.”', 'Retry a read. For a write, consult the operation receipt. For delivery use “Delivery unconfirmed. Checking with the provider.” Block blind resubmission.', 'Drop a provider acknowledgement. One authorized attempt remains visible.'),
    ('Success · authority replied', '“{object} v{revision} saved.” Draft variant adds “Nothing sent.”', 'Replace pending state. Announce once, update every projection and restore the changed field. Link to the artifact or receipt.', 'Duplicate the response. No second activity entry or notification.'),
    ('Interrupted operation', '“Work interrupted. Checking the last confirmed step.”', 'Restore the checkpoint. Verify worker status and any effect before offering Resume. Keep canceled items canceled.', 'Terminate between record write and response. Reopening finds the original revision.'),
    ('Feature unavailable', '“{action} isn’t available here. {reason}.”', 'Offer a permitted alternative such as Export PDF. Never represent a future capability as installed. Remove empty menu groups.', 'Open a future route directly on R1. Show a safe exit and no command dispatch.'),
])

matrix('Drafts belong to the person and company', 'Proposed · A recovery copy is private, device-local and encrypted. It never counts as a shared save, an approval, a worker assignment or an instruction to transmit.',
       ['Boundary', 'Visible contract', 'Persistence, exit and failure'], [20, 33, 47], [
    ('Typing and blur', 'Show “Editing” while changed, then “Saved on this device” only after a durable checkpoint.', 'Checkpoint after 500 ms idle, blur or exit. Key by user, company, window, object, base revision and draft ID. Exclude passwords, codes and temporary grants.'),
    ('Escape', 'Revert active cell, then close suggestions and top layer.', 'Offer Keep editing, Save for later and Discard changes. Focus Keep editing. Esc keeps editing and preserves history.'),
    ('Back or route change', 'Return to the original row with a Private draft marker.', 'Checkpoint ordinary edits. Prompt for unfinished decisions. Save for later retains edits, clears consent, batch selection and approval intent.'),
    ('Outside click', 'A clean popover closes. A dirty dialog stays. A panel outside a modal may lose focus.', 'Never discard a draft or execute a default action. A backdrop click cannot accept or transmit. Restore the invoking control when dismissed.'),
    ('Switch company', '“Draft kept in Forma Studio.” Open the destination Home without a recipient, record or search.', 'Flush or prompt. Clear history, app-owned clipboard, previews, badges, suggestions and streams. Switch only the initiating window.'),
    ('Window close or quit', '“Couldn’t save this draft on this device.” Offer Keep editing or Discard changes on write failure.', 'Flush private changes before closing. Clear credentials and unsaved permission intent. A running job keeps its service identity. Quitting does not count as a stop request.'),
    ('Crash or restart', '“Recovered a private draft from {time}.” Offer Review or Discard.', 'Unlock same account and company. Reauthorize, compare versions, restore last checkpoint. Never replay a press or send.'),
    ('Sign out or lock', 'Hide all sensitive surfaces immediately. A new account starts with its own empty history.', 'Close streams. Clear in-memory buffers and app-owned clipboard contents where possible. Keep protected drafts locked. Revoked membership purges cached records and makes local drafts unavailable.'),
    ('Save or discard', 'Save shows the returned version. Discard restores the last authoritative record or blank new form.', 'Remove recovery only on matching receipt or discard. Preserve conflicts and other windows’ edits.'),
])

sheet('How navigation survives a busy day', 'Proposed · Each window has its own company scope and Back history. All windows share authoritative changes. A second window gives no additional permissions.',
    ('Destination and focus order',
     'Place Skip to content first. The sidebar begins with the company switcher, then Home, Inbox, Work, Team and Business. Put Search, Settings and Help in fixed positions. Tab moves into the contextual toolbar, content and any open inspector. F6 and Shift+F6 cycle visible panes. A collapsed sidebar becomes a Navigation button with exactly the same order.'),
    ('Back, close and return',
     'Back pops the most recent internal route after draft handling. In a compact full-screen inspector it first closes detail. A deep-linked window without prior history returns to the parent list. Closing a window never closes another. Reopening uses the last authorized route, otherwise Home. Prompt for unlock before restoring protected content.'),
    ('New window and concurrent actions',
     'Open in new window copies only a typed internal route and object ID. Reauthorize there. Never copy draft buffers, selection, grants, control of an employee computer or unresolved confirmations. A new revision invalidates every older approval view. A stale window displays the replacement revision and a read-only comparison.'),
    ('No window is open',
     'If the client remains active, activating its Dock or taskbar entry restores a window. When it exits, remove its status menu. A separately installed service may continue while its host is awake. If it stops, show the last verified event. The client never guesses that overdue work ran.'),
    ('Accessible escape',
     'Esc always offers a route out of transient UI. When keyboard pass-through is active, a visible release control and the viewer-specific escape sequence take priority. A controller must hand back explicitly. A closed viewer must never transfer a password field or unfinished challenge to an employee.'))

sheet('Platform menus and keyboard ownership', 'Proposed · Use native window controls and menus. The app owns shortcuts only when its window is active, the command is permitted and a narrower control did not consume the key.',
    ('Menu order',
     'macOS order is RunOrgs, File, Edit, View, Window, Help. Windows order is File, Edit, View, Window, Help. Windows moves application preferences and exit into File and information into Help. Use standard system menus for window management, text services and accessibility. Their system-generated items vary by device.'),
    ('Reading the action register',
     'Each numbered parent group ends with a divider before the next nonempty group. Follow printed row order. Remove doubled and trailing dividers after filtering. “Menu” in the keys column means no direct shortcut. The parent trigger, arrows and Enter always remain available. A trailing ellipsis signals additional input or review.'),
    ('Platform overrides',
     'Mod is Command on macOS and Ctrl on Windows. Alt opens the Windows menu bar, then F, E, V, W or H opens its menu. On Mac use system keyboard navigation to the menu bar. Function keys may require Fn. Back uses Command+[ on Mac or Alt+Left on Windows. Respect system remaps, text editing and assistive shortcuts.'),
    ('Priority',
     'The operating system wins, then active composition, secure control, dialog, focused editor, composite widget, current screen and finally the shell. Do not capture system lock, Spotlight, app switching, screen reader or hardware controls. Show the reachable menu path for an unavailable shortcut. Never use a global hotkey to send, pay or post.'),
    ('Evidence and verification',
     'Upstream documented · Apple and Microsoft describe standard platform actions. The mappings in this book are proposed. Before release test VoiceOver and Full Keyboard Access on macOS, Narrator and high contrast on Windows, and a non-US keyboard on both. Accessed 29 Dec 2026.'),
    sources=[('Apple · menu bar','https://developer.apple.com/design/human-interface-guidelines/the-menu-bar'),
             ('Apple · Mac shortcuts','https://support.apple.com/en-us/102650'),
             ('Microsoft · Windows shortcuts','https://support.microsoft.com/en-us/accessibility/windows/keyboard-shortcuts-in-windows')])

sheet('Menus share the same decisions', 'Proposed · Resolve an action by command and current context. A menu alias cannot introduce another way to approve or override a disabled action.',
    ('Placement and collapsed controls',
     'Keep the primary action, Back and Pause visible where applicable. Move remaining toolbar commands from the end into More, preserving original order. Use only one overflow level. On narrow screens a submenu replaces its parent with a titled list and Back. Returning restores the highlighted item. Long menus scroll the active row into view.'),
    ('Checked and dynamic entries',
     'Show a check beside the active destination, active window and current company. Settings toggles show their persisted value. A pending choice keeps the old check and says “Saving…”. Use a radio item for exclusive choices and a checkbox for independent options. No checks for one-time actions.'),
    ('Context menu',
     'Secondary click, Control-click on Mac, Shift+F10 or the context key opens the same row menu as More. Right-click on an unselected row scopes that menu to the clicked row and shows its name. Never enlarge a batch implicitly. Text selection opens the standard editing menu instead. Outside click dismisses without changing selection.'),
    ('Dynamic lists',
     'Company names sort by localized display name and ID. Windows sort by most recently focused. Recent items use current company, actor and recency and exclude secrets, personnel and revoked records. Show at most eight entries then Search. A missing or removed target returns to the parent with “This item is unavailable.”'),
    ('Unavailable and dangerous items',
     'Hide groups outside the release. Show recoverable prerequisites at the point of need. A stale selection disables mutating actions with a reason. Opening a consequence from a menu always shows the full current review. No notice, jump list, recent document or tray item provides approval.'))

sheet('Deep links, alerts and search results', 'Proposed · Opening a route is a read. Opening a decision may mark it read, but its status, version and permission remain unchanged.',
    ('Link shape',
     'Use a registered internal scheme, for example runorgs://open/c/C-01/decision/D-104. Parse against an allowed route table and opaque IDs. Reject malformed encoding, fragments, unexpected queries, unknown schemes, embedded file paths, verbs or tokens. Reject links from outside the app until the platform association and target are validated.'),
    ('Open with another company active',
     'Unlock first. Confirm access before revealing the company name. Offer “Open in Forma Studio” or Cancel. Open in a separate scoped window after confirmation. A refusal leaves the original route and draft intact. A forbidden or nonexistent object returns “This link is unavailable.” Do not distinguish the two.'),
    ('Notification behavior',
     'A locked notification says “RunOrgs needs your review.” Omit company, names, values, preview and attachment. Deduplicate by account, company, decision and version. An updated revision replaces its earlier prompt. Default click opens the authorized current item. Clearing the OS alert never resolves or snoozes the underlying decision.'),
    ('Search and keyboard access',
     'Search lists enabled destinations and permitted commands above matching records. Selecting a command that needs input opens its form. A search term can never trigger a write. Preserve a typed query only in the local company window. Clear results and rerun authorization before showing a preview or reopening a saved view.'),
    ('Failure test',
     'Open a notification while offline, revoke its grant on the host, then reconnect. Expect no stale recipient or document preview. The resulting route shows the generic access message. An old notice for a changed revision opens the latest decision with an explicit version-change warning.'))

matrix('Common record list and detail contract', 'Proposed · All Business modules inherit this behavior. A module may tighten scope, block an action or require additional fields. Immutable financial documents use their own correction path.',
       ['Surface', 'Exact starting behavior', 'Action, proof and recovery'], [21,36,43], [
    ('New list', 'Recent first by last authoritative update then stable ID. Default columns are Name or ID, State, Owner and Updated, plus module-specific values.', 'Show 50 per page and authorized result count. Previous and Next preserve sort and filters. A removed row moves focus to the nearest available item.'),
    ('Local search', 'Search records matches authorized names, record IDs and module search fields. Query length 1–160. Empty restores list. Explicit Enter performs immediate search.', 'Announce result count once. A delayed reply must match the company, query and request generation. Clear search preserves applied filters.'),
    ('Filter builder', 'Field, comparison, value. Text uses contains or equals, dates use before, after or inclusive range and enums use is any of. Empty uses is blank.', 'Validate at Apply filters. Reject reversed ranges with “Start must precede end.” Clear filters resets to the authorized unfiltered list.'),
    ('Sort and Columns', 'One visible primary sort then stable ID. Repeated column activation reverses direction. Missing values sort last. Keep record identity and state visible.', 'Column checkboxes change the private view. Use Move up and Move down for order. A removed permission removes that column and its cached values.'),
    ('Save view…', 'Name, 1–60 characters after trimming, unique within person, company and module. Store criteria, sort and visible column IDs. Never store result rows.', 'Use Save view. A duplicate name offers Rename or Replace after preview. Delete view removes only the preset. No effect on business records.'),
    ('Detail and related records', 'Open the heading, ID, lifecycle, revision and current authority. Related records lists permitted links grouped by type, newest first.', 'Back restores search and row position. Recheck each relationship at open. Hide counts for restricted object types. A broken relation offers Refresh.'),
    ('Edit in place', 'Start from current version and show the editor beside the old value. Record edits stay private until saved. Approval controls remain separate.', 'Check edit permission and version. On conflict compare fields, preserve edits and require a new save. Activity records the version and actor.'),
])

matrix('Selection, export and reversible removal', 'Proposed · Scope is an explicit set of records. An update to a list must never increase the number of records an owner is about to change.',
       ['Operation', 'User contract', 'Enforcement and failure'], [19,39,42], [
    ('Select records', 'Select page checks eligible visible records. A second control says “Select all {n} matching records”. Show a persistent count and Clear selection.', 'Capture IDs, revisions and a query snapshot. Exclude ineligible records with reasons. Changing company, module or filters clears selection after explaining what will be cleared.'),
    ('Select all matches', 'Show result total, excluded count and action scope. Additional matches after the snapshot remain unselected.', 'Revalidate each selected ID. A changed record is removed from the action and listed for review. Never silently replace it.'),
    ('Batch action', 'Show only actions common to selected items. Preview exact changes and exclusions. Consequential actions require a separate authorized decision.', 'Only reversible same-kind edits share one confirmation. Keep successes and give each failure its own recovery. Never rerun the whole batch to fix one row.'),
    ('Import…', 'Preview source, mapping, duplicates and ignored rows. Importing a file never silently enables ongoing sync.', 'Apply module-specific validation and write permissions per row. Keep source and import IDs. After interruption reconcile saved rows before retry.'),
    ('Export…', 'Review scope, visible permitted columns, format and destination. Default to selected rows if any, otherwise current filtered list. Show count before saving.', 'Recheck every field at export. Treat spreadsheet text as literal, never executable formulas. Write to a temporary file then commit once. A failed save leaves the original intact.'),
    ('Archive…', 'Preview dependencies, affected schedules and retained history. Confirm using Archive. Hide the archived record from active results.', 'Block orphaned responsibilities and forbidden lifecycle changes. Never use generic archive to reverse a ledger entry. Restore needs an authorized revision check.'),
    ('Restore…', 'Show the destination, duplicate risk and missing links. Confirm Restore only after resolving collisions.', 'Return the record to a permitted state. Require separate reactivation for schedules, access and approvals. Keep archive history.'),
])

sheet('Numbers the owner can trust', 'Proposed · Preserve entered meaning, authoritative units and the exact value used for each rule. A formatted number is never an authorization input.',
    ('Amount and margin',
     'Store USD amounts as integer cents. Compute minimum margin by comparing integer products for the same currency and cost basis. For Q-104 at cost $1,200, “at least 40%” permits $2,000. “Above 40%” first permits $2,000.01. At two display decimals both margins can read 40.00%. Show the comparator, minimum price and exact pass result beside the rounded value.'),
    ('Precision and missing values',
     'Show currency codes at the table header and each mixed-currency value. Align by decimal with tabular numerals. Preserve zero as 0.00. Show “Unknown” when absent and “Not applicable” only when the field does not apply. Never calculate a percentage against zero or a missing denominator. Exclude incomplete values from totals and state the omitted count.'),
    ('Time and dates',
     'Use the viewer’s locale and a visible zone for dated commitments. Store an instant and the named source time zone for scheduled events. Show the date whenever viewer and company days differ. Display a short relative age only alongside an accessible full timestamp. Render “29 Dec 2026” instead of an ambiguous numeric date in cross-regional decisions.'),
    ('Consequence and text expansion',
     'Reserve space for translation. Test 50% longer labels and a right-to-left locale. Wrap destinations, amounts, deadlines, permissions and warnings before moving controls. Isolate IDs, URLs and currency in bidirectional text. Never shorten a recipient to a display name or use the same ellipsis for an unseen amount and an unavailable value.'),
    ('Verification',
     'At 200% text size and 400% browser zoom, reach the current price, cost basis, revised price, exact threshold, decision scope and Cancel using only the keyboard. A table may pan within its own frame. The page itself must reflow without horizontal scrolling.'))

# Parent order is menu order. The final number on a parent identifies a group.
# Resolved destinations stay in the active scope unless a route is specified.
def group(parent, rows):
    for line in rows.strip().splitlines():
        label, command, keys, condition, response, failure, target, *phase = line.split('|')
        actions.append(dict(label=label, parent=parent, command=command, keys=keys or 'Menu',
            condition=condition, response=response, failure=failure, target=int(target),
            phase=phase[0] if phase else 'R1'))

group('RunOrgs · Mac · 1', '''
About RunOrgs|local.about||App running|Show version, build and notices.|Show installed metadata offline.|0
Check for updates|read.release_manifest||Update access|Show verified version and channel.|Keep current build. Check connection.|29
''')
group('RunOrgs · Mac · 2', '''
Settings…|read.settings|Mod+,|Unlocked|Show scoped settings.|Unlock to continue.|7
''')
group('RunOrgs · Mac · 3', '''
Services|local.services||OS offers services on permitted text|Open OS service submenu.|Deny sharing protected fields.|0
''')
group('RunOrgs · Mac · 4', '''
Hide RunOrgs|local.hide|Command+H|App visible|Conceal windows. Tasks retain state.|Restore from Dock.|0
Hide Others|local.hide_others|Option+Command+H|Other apps visible|Ask OS to hide other apps.|Keep focus in RunOrgs.|0
Show All|local.show_all||Hidden apps|Ask OS to restore hidden apps.|Use app switcher.|0
''')
group('RunOrgs · Mac · 5', '''
Quit RunOrgs|local.quit|Command+Q|App running|Checkpoint and exit client only.|Keep editing on save failure.|0
''')
group('File · 1', '''
New assignment|local.compose|Mod+N|Assignment access|Focus empty scoped composer.|Keep draft if host is offline.|11
New window|local.window|Mod+Shift+N|Unlocked|Open same company Home with fresh context.|Unlock again if expired.|1
Open recent|local.recent||Current company unlocked|Open Recent submenu.|Show No recent items.|0
''')
group('File · 2', '''
Import leads…|local.import_leads||Lead import permission|Open file preview. No rows saved.|Keep current list if canceled.|25
Save draft|local.stash|Mod+S|Private editable draft|Saved on this device.|Keep open. Check device storage.|0
Export PDF…|local.export_review||Approved version, export grant|Review document and destination.|Refresh changed version.|19
''')
group('File · 3', '''
Switch company…|read.memberships|Mod+Shift+K|Signed in|List permitted companies.|Show cached scope locked if offline.|9
Lock now|lock_device||Unlocked|Hide all local windows.|Close protected views on failure.|34
Sign out…|local.signout_review||Signed in|Review local drafts before signing out.|Stay locked if session cannot be checked.|34
''')
group('File · Windows · 4', '''
Settings…|read.settings|Mod+,|Unlocked|Show scoped settings.|Unlock to continue.|7
''')
group('File · 5', '''
Close window|local.close|Mod+W|Window open|Checkpoint drafts and close only this window.|Keep editing on save failure.|0
''')
group('File · Windows · 6', '''
Exit|local.quit||App running|Checkpoint and exit client only.|Keep editing on save failure.|0
''')
group('Recent · 1', '''
{record name}|read.record||Recent permitted ID|Open current detail by type.|Remove stale entry and refresh.|0
Search|local.search|Mod+K|Unlocked|Find another record.|Clear inaccessible matches.|6
''')
group('Recent · 2', '''
Clear recent|local.clear_recents||Scoped history present|Remove this company’s recent links.|Refresh local history.|0
''')

group('Edit · 1', '''
Undo|local.undo|Mod+Z|Editor has a prior operation|Restore previous local value.|Do not reverse a saved operation.|0
Redo|local.redo|Mac Mod+Shift+Z, Win Ctrl+Y|Editor has a redo step|Restore local edit.|Start fresh after another edit.|0
''')
group('Edit · 2', '''
Cut|local.cut|Mod+X|Editable copyable selection|Copy permitted text then remove it locally.|Keep text if clipboard fails.|0
Copy|local.copy|Mod+C|Permitted selection|Copy chosen text or cells.|Explain blocked copying.|0
Paste|local.paste|Mod+V|Editable field|Insert plain content for validation.|Flag invalid content in place.|0
Select all|local.select_text|Mod+A|Focused text region|Select text inside this region only.|Leave batch selection unchanged.|0
''')
group('Edit · 3', '''
Find in view…|local.find|Mod+F|Readable view|Find in loaded text. Show match count.|Offer Search for unloaded data.|0
Find next|local.find_next|Mac Command+G, Win F3|Find query active|Move to next match. Announce wrap.|Show No matches.|0
Find previous|local.find_previous|Mac Shift+Command+G, Win Shift+F3|Find query active|Move to previous match.|Show No matches.|0
''')
group('View · 1', '''
Back|local.back|Mac Command+[, Win Alt+Left|Prior route or parent|Restore origin and focus.|Use nearest accessible parent.|0
Forward|local.forward|Mac Command+], Win Alt+Right|Forward stack present|Reopen authorized next view.|Clear invalid forward history.|0
Refresh|read.refresh|Mod+R|Refreshable view|Show latest scoped revision.|Keep private edits. Mark cache stale.|0
''')
group('View · 2', '''
Home|read.home|Mod+1|Company access|Show changes and decisions.|Show freshness warning offline.|1
Inbox|read.inbox|Mod+2|Company access|Show waiting decisions.|Retry the scoped read.|2
Work|read.active|Mod+3|Company access|Show current work and results.|Mark unverified jobs.|3
Team|read.team|Mod+4|Team view access|Show people and responsibilities.|Remove stale profiles.|4
Business|read.business|Mod+5|Business access|Show permitted records and tools.|Recheck source access.|5
Search|local.search|Mod+K|Unlocked|Focus company search.|Clear inaccessible results.|6
''')
group('View · 3', '''
Pause work|local.pause_review|Mod+Shift+P|Authorized company operator|Review scope before stopping new work.|Show last verified host state.|10
Show sidebar|local.sidebar||Wide window|Toggle sidebar. Check when shown.|Use Navigation in compact layout.|0
''')
group('View · 4', '''
Zoom in|local.zoom_in|Mod++|Below 400%|Increase one zoom step.|Keep 400% at upper bound.|0
Zoom out|local.zoom_out|Mod+-|Above 100%|Decrease one zoom step.|Keep 100% at lower bound.|0
Actual size|local.zoom_reset|Mod+0|Zoom enabled|Reset app zoom to 100%.|Preserve OS text scaling.|0
Enter full screen|local.fullscreen|Mac Ctrl+Command+F, Win F11|Supported window|Toggle full screen. Label becomes Exit full screen.|Keep window size.|0
''')
group('Window · 1', '''
Minimize|local.minimize|Mac Command+M|Visible window|Move window to Dock or taskbar.|Use native window control.|0
Zoom|local.maximize||Mac resizable window|Toggle native window size.|Preserve layout if unsupported.|0
Maximize|local.maximize||Windows resizable window|Fill work area. Label becomes Restore.|Use native window control.|0
Next pane|local.next_pane|F6|Visible panes|Focus next pane cyclically.|Stay in active dialog.|0
Previous pane|local.prev_pane|Shift+F6|Visible panes|Focus prior pane cyclically.|Stay in active dialog.|0
''')
group('Window · 2', '''
Bring All to Front|local.raise_all||Mac windows present|Restore app windows without unlocking.|Keep protected windows masked.|0
{company} · {view}|local.raise||Open window|Focus selected window. Mark active one.|Use generic Locked entry if protected.|0
''')
group('Help · 1', '''
RunOrgs Help|local.guide|F1|App running|Open local help for this view.|Open local index if no topic.|8
Keyboard shortcuts|local.keys||App running|Show current platform key list.|Keep menu alternatives visible.|8
Check connection|read.host||Permitted host view|Show last verified health check.|Explain host unavailability.|111
Preview diagnostics|local.diagnostics||Diagnostic permission|Review redacted export before saving.|Exclude unavailable logs.|114
''')
group('Help · Windows · 2', '''
Check for updates|read.release_manifest||Update access|Show verified version and channel.|Keep current build. Check connection.|29
About RunOrgs|local.about||App running|Show version, build and notices.|Show installed metadata offline.|0
''')

group('Company · 1', '''
{company name}|open_company||Active permitted membership|Switch this window. Start at Home.|Keep previous company on error.|1
Try an example|local.sample||Example installed|Open separate offline workspace.|Repair missing example files.|23
''')
group('Company · 2', '''
Start a company|local.start_company||Owner may create|Start a private setup draft.|Resume existing setup first.|21
Connect my business|local.connect_business||May connect|Show sources and CSV preview route.|Use local CSV if connection fails.|22
Accept invitation|local.invitation||Invitation available|Verify company and role.|Request replacement if expired.|32|Later
''')
group('Company · 3', '''
Lock|lock_device||Unlocked|Hide local content immediately.|Close protected views on failure.|34
''')
group('Search · 1', '''
{destination or action}|local.open_command||Visible command with matching query|Navigate or show the action form.|Drop disabled results and refresh.|0
{record or decision}|read.search_hit||Scoped result|Open latest authorized item.|Remove stale result.|0
Load more|read.search_page||Next cursor available|Append authorized matches.|Retry same cursor.|6
''')
group('Search · 2', '''
Ask a question|local.question||Allowed records in scope|Review query as a question.|Remove unavailable context first.|11
Save view|save_search||Current scope and unique name|Store query criteria privately.|Rename duplicate view.|6
Clear recent|local.clear_recents||Scoped history present|Clear scoped history.|Refresh local history.|6
Close|local.back|Esc|Search open|Return to origin.|Use accessible parent.|0
''')
group('Tray / menu bar · 1', '''
Open RunOrgs|local.restore||Client running|Restore last window or request unlock.|Open welcome if no scope.|0
Inbox|read.inbox||Unlocked active company|Show waiting decisions.|Retry scoped read.|2
Pause work|local.pause_review||Unlocked authorized operator|Show company and effect review.|Show last verified host state.|10
''')
group('Tray / menu bar · 2', '''
Lock now|lock_device||Unlocked|Hide all local windows.|Close protected views on failure.|34
Quit RunOrgs|local.quit||Client running|Checkpoint and exit client only.|Keep editing on save failure.|0
''')
group('Dock / taskbar · 1', '''
Open RunOrgs|local.restore||App installed|Restore last permitted workspace.|Unlock first.|0
New window|local.window||Unlocked active company|Open same company with empty context.|Request unlock after expiration.|1
''')
group('Notification · 1', '''
Open|read.notice_target||Authenticated alert target|Open current object and revision.|Unlock or show unavailable link.|0
Snooze…|local.snooze_review||Unlocked actionable alert|Open decision and time choices.|Check expiry before deferring.|2
Dismiss|local.clear_alert||Alert visible|Clear device notification only.|Leave decision pending.|0
''')

group('Record list · 1', '''
New record|local.new_record||Create grant and editable module|Open blank module form with permitted defaults.|Name missing required masters.|0
Search records|read.record_search||Current module, up to 160 characters|Show scoped count and results.|Clear invalid terms or retry read.|0
Clear search|local.clear_query||Query present|Restore filtered rows.|Refresh if snapshot expired.|0
Filter|local.filters||Viewable fields|Open Field, comparison and value.|Remove forbidden fields.|0
Sort|local.sort||Sortable column|Set primary field and direction.|Restore stable default order.|0
Columns|local.columns||Column choices available|Open private column checklist.|Keep identity and state visible.|0
Save view…|local.name_view||Permitted module|Preview criteria and name field.|Remove invalid criteria.|0
''')
group('Record list · 2', '''
Import…|local.import_preview||Module import grant|Preview mapping, skips and errors.|Choose supported source.|0
Export…|local.export_scope||Module export grant|Review format, columns and count.|Refresh if permissions changed.|0
''')
group('Record list · 3', '''
Select page|local.select_page||Eligible rows in view|Toggle eligible page and show total.|List exclusions.|0
Select all {n} matching records|read.selection_snapshot||Filtered set and batch permission|Freeze permitted IDs and revisions.|Refresh expired result set.|0
Clear selection|local.clear_selection||Selection present|Reset count to zero.|Keep current filters.|0
Review changes|local.batch_preview||Common reversible operation|Preview changes and exclusions.|Remove changed or prohibited items.|0
Apply changes|apply_batch_edits||Reviewed eligible set|Show each saved revision and exclusion.|Check unresolved operation IDs separately.|0
''')
group('Record list · 4', '''
Previous|read.page_before||Previous page available|Restore prior page and row focus.|Refresh expired cursor.|0
Next|read.page_after||Next page available|Load next authorized rows.|Retry same cursor.|0
''')
group('Row · More · 1', '''
Open|read.record|Enter|Readable single record|Show current record and revision.|Return to list if removed.|0
Open in new window|local.open_window||Readable single record|Open scoped detail without draft.|Unlock or close empty window.|0
Copy link|local.copy_link||Allowed internal link|Copy reference without granting access.|Explain clipboard refusal.|0
''')
group('Row · More · 2', '''
Edit|local.edit_record||Current writable record|Open versioned local edit.|Inspect read-only reason.|0
Ask about this|local.question||Record readable for this purpose|Show record chip in Ask mode.|Remove revoked context.|11
Related records|read.relations||Permitted relationships|Group authorized related records.|Refresh broken links.|0
Activity|read.activity||History permission|Show allowed changes and timestamps.|Retry missing page of events.|16
''')
group('Row · More · 3', '''
Archive…|read.archive_impact||Current archivable record|Review dependencies and history.|Reassign open responsibilities.|0
Restore…|read.restore_impact||Archived restorable item|Preview repaired links and target.|Resolve ID collision.|0
''')
group('List editor · 1', '''
Add filter|local.add_filter||Fewer than 20 criteria|Add blank clause. Focus Field.|Remove a clause at the limit.|0
Remove filter|local.remove_filter||Clause selected|Drop this criterion from preview.|Keep remaining conditions.|0
Apply filters|read.filtered||Valid values and ranges|Reload and clear affected selection.|Fix first invalid value.|0
Clear filters|read.unfiltered||Any filter|Reset criteria and reload.|Show previous list as stale.|0
''')
group('List editor · 2', '''
{column name}|local.column_toggle||Optional authorized column|Toggle visibility and check mark.|Keep required columns visible.|0
Move up|local.column_up||Movable column above first slot|Shift one position earlier.|Stop at locked column.|0
Move down|local.column_down||Movable column before final slot|Shift one position later.|Stop at list end.|0
''')
group('List editor · 3', '''
Save view|save_module_view||Unique name of 1–60 characters|Add scoped private preset.|Rename or compare existing preset.|0
Rename|local.rename_view||Name collision|Select proposed name for editing.|Keep existing preset unchanged.|0
Replace|replace_module_view||Reviewed own preset at current version|Save settings over previous preset.|Refresh conflicting revision.|0
Delete view|delete_module_view||Own preset and selected confirmation|Remove preset only, keep records.|Check status before retrying.|0
''')
group('Record review · 1', '''
Save changes|save_record||Valid editable current revision|Show saved version and changed fields.|Compare on conflict.|0
Archive|archive_record||Checked version and dependencies|Remove from active list, retain history.|Show blockers or check status.|0
Restore|restore_record||Resolved collisions, restore grant|Show restored item, schedules inactive.|Review missing links.|0
Save export…|export_records||Approved columns, scope and write access|Show final file path and count.|Check destination before repeating.|0
''')
group('Leave form · 1', '''
Keep editing|local.keep|Esc|Dirty form|Return focus to edited field.|Preserve typed values.|0
Save for later|local.stash||Recoverable nonsecret edits|Checkpoint privately then resume navigation.|Keep open if write fails.|0
Discard changes|local.discard||Own dirty form|Drop this private edit and return.|Reload authorized prior revision.|0
''')
group('Recovery · 1', '''
Review|local.recover||Authorized recovered draft|Show draft with current base version.|Compare stale base first.|0
Discard|local.discard||Own recovered draft|Remove this recovery copy.|Keep locked copy if deletion fails.|0
Compare changes|read.diff||Access to both versions|Show each field before and after.|Refresh source changes.|0
Reapply selected fields|local.reapply||Compatible fields explicitly chosen|Stage local edits against new revision.|Require explicit material corrections.|0
Check status|read.operation||Scoped operation reference|Show last evidence and unresolved effects.|Wait for reconciliation.|0
Stop waiting|local.cancel_read||Pending read|Cancel display request only.|Ignore late replies.|0
Reconnect|read.refresh||Offline host and valid pairing|Check health and reload current state.|Show last confirmed timestamp.|0
''')
group('Shared form · 1', '''
Cancel|local.cancel|Esc|Transient input|Close clean form or offer draft choices.|Keep any pending receipt visible.|0
Close|local.close_panel|Esc|Inspector open|Return focus to origin.|Focus list heading if origin vanished.|0
More|local.context|Shift+F10|Focused action row|Open eligible row actions.|Explain read-only status.|0
Edit row|local.edit_record|F2|Editable row|Expose all editable cells as one form.|Keep valid changes when one fails.|0
Mention|read.targets|@|Assignment editor|Offer permitted employees and records.|Keep text if no match.|11
Remove target|local.clear_target||Selected context|Remove chip. Show remaining scope.|Require a target before assigning.|11
Add file…|stage_file||Attachment allowed|Stage selected file privately.|Reject unsupported type or size.|0
Cancel upload|cancel_upload||Pending file|Clear staged bytes and status.|Check cancellation before replacement.|0
Remove|local.detach||Staged attachment|Remove draft link and release staging.|Keep original file untouched.|0
''')

group('Read and compare · 1', '''
Previous page|local.page_before||Page above first|Show preceding page.|Keep first page.|0
Next page|local.page_after||Page before last|Show following page.|Keep last page.|0
Go to page|local.goto_page|Enter|Whole page number in range|Show requested page and count.|Enter a page from 1 to the last page.|0
Fit width|local.fit_width||Preview open|Scale to available document width.|Offer Text view.|0
Text view|local.document_text||Readable preview|Show accessible text in reading order.|Report missing extraction.|0
''')
group('Read and compare · 2', '''
Previous change|local.diff_before||Earlier difference|Focus previous changed field.|Indicate first difference.|0
Next change|local.diff_after||Later difference|Focus next changed field.|Indicate last difference.|0
Show unchanged|local.show_all_fields||Versions visible|Reveal matching fields. Toggle to Hide unchanged.|Keep authorization filter.|0
Copy reference|local.copy_reference||Permitted receipt|Copy operation ID only.|Select the ID for permitted manual copy.|0
Show new activity|read.activity||New authorized events|Move to most recent verified event.|Show gaps and last known event.|16
''')

sheet('How to resolve a shared command', 'Proposed · Read each route together with its field dictionary. Shared actions are a fallback contract for common controls. An explicit module workflow always wins.',
    ('Concrete binding',
     'A record command resolves to the selected type and its registered operation. For example, Edit on a quote opens permitted draft fields. Save revised draft calls the quote-specific command. With a posted invoice, the generic editor is absent. Offer the module’s correction path. Reject unrecognized types before dispatch.'),
    ('Menu aliases',
     'Lock, Lock now, local.lock and lock_device all mask local windows and release live input. Sign out… opens the session review before revocation. File → Save draft stores a private recovery copy. Use the form’s explicit save action to change a business record. Both local.export_preview and local.export_review open the same approved PDF review. A recent or search entry opens the current route for its permitted type.'),
    ('Variable labels',
     'Braces denote substitutions made at render time. Repeat a dynamic entry for each permitted result. Keep original labels as accessible names. Numbered groups follow register order after platform filtering. A dynamic target stays in the current module or opens its named object. Never derive a command name or route from a displayed label.'),
    ('Selection and navigation',
     'A selection of two or more replaces single-record context commands with the eligible list actions in register order. Keep Clear selection first. A qualifying export still opens a preview. No general batch command applies to approval, delivery, credentials, posting, payments, access changes, irreversible removal or record-specific workflow transitions.'),
    ('Platform details',
     'Use 100, 110, 125, 150, 175, 200, 250, 300 and 400% app zoom steps. Alt+F4 closes the active Windows window only. Native window lists and system actions remain OS-owned. Hide optional tray and jump-list aliases when unsupported. Every command remains available inside RunOrgs.'))
