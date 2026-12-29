# Employee computers · Workspace tab

Use **Workspace** to read a public source, inspect an employee’s output or take private notes. Switch to **Linux desktop** to work inside Firefox, Mousepad or Calculator. Both tabs belong to the selected employee.

| Goal | Where to go |
| --- | --- |
| Ask about a public page without Docker | **Workspace** and the public reader below. |
| Work with a passage you select from your own account | **Linux desktop → Take control privately → Firefox**. [Share only the selected text](linux.md#one-off-work-from-your-own-account). |
| Read a recurring report | **Linux desktop → Take control privately → Connect employee account**. Leave interactive access off and [approve one read-only page](linux.md#repeated-work-on-one-account-page). |
| Interact with a trusted signed-in site | **Linux desktop → Take control privately → Connect employee account → Allow interactive website access**. Use a dedicated low-privilege account and [choose automatic or reviewed steps](linux.md#use-a-signed-in-website). |
| Perform several document or calculator steps | **Linux desktop → Control Text Editor** or **Control Calculator**. [Try an example](linux.md#work-inside-a-linux-app). |

**Linux website access** starts with your explicit permission. For an active employee and company, **Handle routine steps automatically** is preselected when granting interactive access. To check actions first, select **Review every step**. While the employee is idle, use **Change website access → Save website access** to switch without a new sign-in. **Return and stay paused** turns automation off. Reactivating the employee leaves review on until you change it.

The controls and limits below apply to the **Workspace** tab.

Open a live company. Choose **Team → an employee → Computer** or open the computer from **Work**. The offline example cannot start a computer. An employee is a real local Hermes process during a run. Its computer is a restricted RunOrgs window with a public text reader, current work, results, shared files and a separate private editing surface. A sleeping display does not stop a running employee.

![A public source in the employee reader](../output/verification/reader.png)

Reader test source — [Boca Raton, Florida, History on Wikipedia](https://en.wikipedia.org/wiki/Boca_Raton,_Florida#History). Article text belongs to its contributors.

## Follow a real assignment

1. [Connect local Hermes and Ollama](hermes.md). **Team → employee → Usage → Compare models** lists compatible local options. Selecting a model runs a check. A personal choice overrides the company default on new work. Existing attempts keep their original model. Recheck paused routines after changing a model.
2. Choose **Assign work**, expand **Public website**, and supply a public HTTPS page. For the test above, use the article URL without the fragment and ask “Open the History section and tell me what year Boca Raton was incorporated.” The owner authorizes the source. A selected section or one optional related link on that site bounds the read. The service fetches and extracts text. The employee works from those excerpts.
3. Open the work result to compare the answer with its sources. The article mentions two dates and different spellings. A single unqualified answer loses context. If a source has changed, reading it again is a new request.
4. **Start computer** opens the employee application. **Watch live** attaches to an awake window. Frames come from that window. No camera, microphone or copy of your own desktop is involved. Use **Zoom in**, **Zoom out** or **Fit**. **Stop stream** ends observation. **View last image** shows a dated, in-memory frame when available.

## Intervene and return

**Take control privately** blocks new assignments for that employee, asks any current process to stop and waits for exit. If the process is still stopping, check the work status before reopening. Another employee may continue. The owner window has its own keyboard control, Find, page history and a private scratchpad. No shared clipboard or automatic transfer of private notes is available.

- Save a note privately. A snapshot lets you switch back to an earlier note. A snapshot does not roll back work, source data or a model run.
- Share an intentional copy in Files and grant access to the specific employee and revision. Attach it to work that needs it. The copy inherits the company’s minimum file retention period when one is set. A change to a shared file requires a fresh grant. Revocation blocks future reads and clears access in the viewer. It cannot undo previously disclosed text.
- **Keep private** leaves control with you. Closing a private window, locking the app or losing the private session keeps the employee on hold. Reopen private control to release it. This prevents a crash from granting access.
- **Return and continue** rechecks the saved inputs and starts an interrupted assignment from the beginning as another attempt. **Return and stay paused** keeps work stopped. Check Work if an input was revoked or a limit changed. A dispatched Linux website step is an exception. It may already have changed the account. Check the site before creating another assignment. Handback cannot replay the step.

## What lasts

| Event | Result |
| --- | --- |
| Stop watching | The worker can continue. An exclusive viewer ticket expires after 15 seconds without refresh. The live view requests another frame about 700 ms after each update. |
| Inactivity | An idle private window locks after five minutes. An idle public display sleeps after ten minutes. |
| Restart or recreate display | Restart retains the current public page where available. Recreate starts a clean display. Saved work and grants survive. |
| Quit or change companies | Windows and memory-only frame history close. Durable company records, saved private notes, snapshots and holds survive a normal restart. The app must be running and awake to dispatch work. |
| Archive and delete | Archive an idle computer to prevent new work. Restore it to use it again. The private-data removal action requires the employee name and clears the note and snapshot. Copies already shared and previous work remain separate. |

Private scratchpad text, its snapshot and private browsing history stay out of encrypted backups, readable exports and diagnostic previews. Sharing a copy deliberately creates a separate company file. Encrypted backups include that file. Restoring clears employee grants.

## Boundaries

The reader accepts bounded public HTTPS text up to 8 MiB. It declines private network destinations, credentials, active scripts and forms. A JavaScript-only or signed-in site may have no readable text. Do not enter passwords or codes. Choose **Linux desktop → Take control privately → Firefox** for site sign-in. The employee process has no independent browser, shell, mailbox or payment tools.

Employee state is scoped separately under one trusted OS account. A compromised runtime is outside this isolation boundary. The app is intended for one local owner. See [tests and limits](verification.md).
