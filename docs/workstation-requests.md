# Employee software requests

Assign work on the employee's computer and name the desired result. For example, ask an employee with the file already in their private Documents folder to “Group Documents/Orders.csv by Branch and sum Units into Documents/Grouped.csv.” The employee can request a supported operation. The execution service checks the live guest inventory against the trusted software catalog before presenting an approval.

## Reviewing a request

Look in **Approvals** for the employee's reason, the application and version, package size, cost and intended work. For structured data the card shows the source, grouping column, amount and new destination. For a build it shows the new project folder and expandable source. Review any supplied source as untrusted text.

- **Approve** authorizes the reviewed operation once. It expires after 24 hours if undecided. An incompatible permission change invalidates it.
- **Choose alternative** appears when the same capability has more than one compatible handler. Picking one resets the permission checkbox. The operation and arguments stay fixed.
- **Allow similar requests for 7 days** authorizes future installs or repairs of the same version and package size for the same capability, employee, company and policy. It starts only after successful work. File and computer permissions still apply. Reinstallation can therefore require another review.
- **Deny** ends this assignment. It leaves the installed software and files alone.

A matching installed app can be used without an installation approval. The broker still checks company rules for the task itself. Compiling source, substituting apps, using attached knowledge and acting on non-owner assignments always require review. Automatic CSV operations also require the owner to name both file paths. Owners can suspend access by disabling the employee's computer or file permission.

The review stores the options in the local execution database. The client sends an option ID and a remember flag. The execution service checks the review version, company, permissions and control state again, then re-reads the guest inventory. The operation fails if the software no longer matches. Installation progress and verification appear in task activity. The same assignment continues only after the guest confirms installation. A failed follow-up can leave a successfully installed application in place. Inspect the employee computer before retrying.

## Supported work

| Employee request | What the computer does |
| --- | --- |
| Open an application | Launches the supported image editor, text comparison tool, text editor or Writer. Text viewing and editing can offer compatible alternatives. A launch result confirms opening the tool. It does not attest to any subsequent editing. |
| Group and total a CSV | Reads a UTF-8 CSV under Documents, groups by one column and sums another using decimal arithmetic. Creates a new CSV under Documents. The guest limits input to 4 MiB, 50,000 data rows and 128 columns. |
| Build a TypeScript project | Creates a new Projects subfolder, initializes local Git metadata and writes source, a private package manifest, compiler config, compiled JavaScript and HTML. Source and optional HTML are limited to 12,000 characters each. The offline compiler does not execute employee code. Inspect generated content before opening it. |

The application broker accepts a small set of typed operations. A catalog entry alone does not confer access. The chosen environment must already contain the tool or a trusted installation payload and its dependencies. The current handlers require no download, paid subscription or external sign-in. Employees cannot supply package commands, install URLs, executable paths or privilege requests. Changing an OS or adding a development layer is a separate owner operation. Legacy Debian 12 supports the original optional desktop apps. The new structured-data operation requires a compatible v2 image.

Active work uses the scheduler's operation lease. Taking control interrupts pending automation. New commands must pass the current lease checks and the service discards stale model proposals after an intervention. A saved Calc sheet can be read again when control returns. Unsaved edits may remain visible only in the application. Save changes before returning control.

## Reproducing the checks

With dependencies installed and the corresponding local Docker images built, run each command separately. The script creates a disposable company, employee, database and volume. It records local evidence under `qa/workstations` and removes the synthetic computer and volume on exit. It does not need a model account.

```sh
node scripts/workstation-requests.mjs
node scripts/workstation-requests.mjs --legacy
node scripts/workstation-requests.mjs --development
node scripts/workstation-requests.mjs --headless
node scripts/workstation-requests.mjs --handoff
```

The worker replies and owner decisions are scripted. The execution coordinator, SQLite approvals, resource manager, Docker computers, applications and saved files are real. These checks measure the execution path. They do not measure a language model's ability to select tools.

### Installation and continuation

The RunOrgs OS trial installed Text Diff 1.0.0 (4,693 bytes) and Structured Data 1.0.0 (4,661 bytes). The employee opened Text Diff. The scripted owner exported a comparison of two synthetic shipping policies. The second request resumed the specified CSV task after installation and wrote North 14 and West 9. Each request used one worker response. The broker rejected an unreviewed application ID, approval during owner control and a repeated decision.

After a clean stop and recreation with a different container ID, the same private volume retained both apps, the exported comparison and the CSV files. Removing the apps prevented Text Diff from launching and preserved the files. The full RunOrgs OS trial took 7.442 seconds on one local run. The older Debian 12 trial covered Text Diff alone in 9.206 seconds. These times include the scripted owner interaction and recreation. The first RunOrgs OS trial blocked graceful shutdown on a background file manager. The successful rerun used the corrected idle check.

![Text Diff showing the saved shipping policy comparison on the disposable employee desktop](media/workstation-text-diff.png)

### Automatic development workstation

The planner selected Powerful and the RunOrgs OS development image for a software engineer building TypeScript websites. The guest reported Git 2.47.3, Node.js 24.24.0, npm 11.21.3 and TypeScript 5.9.3. The worker proposed a small bike service booking page. The guest compiled its TypeScript offline. Only the scripted owner opened that known test page in Firefox. The script checked the window title set by the compiled JavaScript. No appointment was submitted. Both source and build output survived recreation.

The script constrains the starting hardware and permits temporary increases up to 2 vCPU and 2,048 MiB. Docker inspection measured 1 vCPU and 1,536 MiB before approval, 1.5 vCPU and 1,792 MiB after the build and 1 vCPU and 1,536 MiB after restart. During compilation the manager reported one active build and the same increased allocation. An earlier trial with temporary increases disabled retained 1 vCPU and 1,536 MiB throughout. The test with increases requires available host capacity. See [Workstation resources](workstation-resources.md) for the scheduling rules.

![Firefox showing the compiled local booking example on the development workstation](media/workstation-build.png)

### Automatic headless workstation

The planner selected Fast and Alpine for an automation operator processing CSVs without a GUI. Docker's process list showed no Xvfb, Xfce, Openbox or Firefox. The frame request was rejected. Structured Data produced the groups A 3.6 and B 10 from three rows. The scripted owner requested a clean stop after completion. Docker confirmed the container stopped, and reopening the volume in a fresh container recovered the same CSV bytes. This check tests explicit compute release. It does not measure the idle timer.

### Takeover during analysis

The employee created Inventory.ods and opened the sheet in Calc. The scripted owner took control twice and saved a distinct random reference in A3 each time. The second takeover occurred during a paused worker response. Each takeover blocked a competing lease and invalid input. Input with the previous lease failed after return. The execution log recorded two separate saved-sheet reads, each detecting one changed cell. The coordinator discarded the stale reply and issued a new worker request containing the second edit. The final response matched the saved value and only one spreadsheet existed.

![Calc after the second saved owner edit in cell A3](media/workstation-saved-edit.png)
