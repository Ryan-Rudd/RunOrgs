# Independent employee computers

## Try one assignment

Enable **Allow Hermes desktop actions** under **Computers → Linux desktops** in a live company. Use a graphical desktop with Firefox and LibreOffice. In chat choose **Supervised → Independent** beside the model. This is one choice per employee, or set the default in **Computer approvals**. The owner can leave the viewer closed. The execution service must remain awake.

> Visit https://example.org/ in Firefox on your computer. Write the page title and the first sentence from the page in a new Writer document. Leave the document open.

Choose **Open document**. The test compares the saved ODT against the exact title and sentence. A model draft alone cannot satisfy this check.

| [Work style](../media/independent-style.png) | [Read back the saved file](../media/independent-document.png) |
| --- | --- |
| ![Changing James's work style in chat](../media/independent-style.png) | ![A preview of the verified Writer file](../media/independent-document.png) |

## Five delivery phases

| Phase | Earlier behavior | Implemented and checked | Limits |
| --- | --- | --- | --- |
| Dispatch | The worker pool could run several assignments. Waiting work lacked an explanation. | Capacity, policy, shift, busy computer, parent and owner states reach chat. Two separate employee jobs ran simultaneously. Stopping one left its sibling working. | One active assignment per employee. Host budgets and explicit one-worker configurations still apply. |
| Access | Separate public and file switches, private takeover and one-time input | Inherited work style, expiry and revocation, scoped Vault submission on approved private forms, task-specific return and read consent, credential paste checks. Tested with synthetic accounts and a disposable browser. | A retained browser session cannot establish the current account by itself. Human confirmation is still required for signed-in reads, security challenges and returning control. |
| Computer work | Individual browser and application operations | Bounded readiness waits, load diagnostics, verified pagination, a first public navigation checkpoint, web-to-office drafts, row comparison, literal cells, optional decimal checks and read-only file verification. | Recovery deliberately skips search replay, private input and uncertain writes. Only supported pages and task-owned windows have typed actions. |
| Collaboration | Sequential desktop handoffs and separate schedules | Parallel direct reports, combined activity in the manager's chat, eligible assignments saved as drafts, schedule caps, time zones, pause, version and policy checks. | Parallel work needs independent assignments. Sharing private files still needs its own decision. A routine starts from reviewed instructions. Arbitrary recorded UI actions are excluded. |
| Release | Development previews | Separate Apple silicon package, code signature verification, packaged runs and refreshed screenshots. Tests use disposable profiles and fresh guest homes. | Local ad hoc signature. No Apple notarization or distribution build was requested. |

## Verified on Apple silicon

Hermes 0.17.0 at revision `9259d1e5` ran with `qwen3:4b-instruct` through loopback Ollama. Docker ran the graphical `runorgs-computer:runorgs-v2` image. Each packaged test starts an isolated company and checks the profile before assigning work. The packaged test processes use a mock keychain. The separate Vault test exercised OS encryption. No personal accounts, real suppliers or customer data were used.

An intervention is an action the owner must take after assigning work. Setup, starting an automated test and voluntarily opening a result are excluded. The cancellation test deliberately injects one stop. Harness timings include startup and polling and are individual observations.

| Packaged test | Verified outcome | Interventions | Disposable task IDs, first eight characters |
| --- | --- | --- | --- |
| [Wikipedia](../media/employee-firefox-history.png) | James searched for Boca Raton, followed **History**, [answered May 26, 1925](../media/employee-wikipedia-reply.png) and left the page visible. The network returned offline. Completion observed at 36.5 s. | 0 | `2f0929e2` |
| [Public page to Writer](../media/independent-document.png) | James visited Example Domain, saved and reopened a new ODT, and the harness read the bytes and opened the chat preview. Completion observed at 39.0 s. | 0 | `16cae46e` |
| [Two concurrent computers](../media/independent-team.png) | The CEO delegated to James and Sofia. Separate Galculator windows returned 851 and 288. Their execution attempts overlapped for 11.702 s. | 0 | `52adc7c1`, `5a3d4f28` |
| Stop one worker | After both Hermes sessions initialized, the harness stopped James. His attempt ended 460 ms later. Sofia completed independently with 288. | 1 deliberate stop, 0 approvals | `c457d713`, `39bddbc1` |
| Scheduled task | The test prepared and published the schedule through the app handlers. One Hermes Calculator job ran on the guest and disabled its schedule at the one-run cap. | 0 after setup | `1573807d` |

The scripts write per-run JSON evidence and applicable captures into private, ignored `qa/computer-*` directories. The public draft test keeps a copy of the verified `Example Domain.odt` there. The scripts remove their disposable app profiles and desktops. The linked captures use fictional employee names.

### What was verified separately

- **User interface.** All 29 browser tests passed against the production preview. The packaged tests above separately exercised the native runtime and computers.

- **Three-page report.** The real coordinator and Hermes worker used **synthetic browser observations** from three pages. Four rows became three after removing one exact duplicate. A real guest created the spreadsheet and summary. Independent read-only copies matched every expected cell and the entire Writer document. A separate DOM fixture exercised the extractor and page links. This does not establish compatibility with a live supplier site.
- **Failure cases.** Twenty consecutive runs of 24 selected tests passed. They cover first navigation recovery, intervention during inference, manual approvals, verified public drafts, invalid tables, changed headers, pagination and permission changes. The scheduler separately completed 20 of 20 simulated runs with no duplicate launches. These repeat counts apply to the fixtures. Live-site repeatability across 20 runs remains unmeasured.
- **Actual applications.** Twenty paired Calc and Writer saves succeeded over four cold starts at 2 GiB. Keeping 40 documents open in one fixed 2 GiB guest caused an out-of-memory termination on batch 19. The unchanged 20-pair workload passed at 2.5 GiB. Production memory settings were preserved. The direct app tests do not include model inference.
- **Recovery.** Saved Calc and Writer files survived clean logout and forced guest termination. Offline snapshot restoration removed a later change. A restarted service reattached to the same guest after a forced daemon exit. It rejected expired control and kept automation paused until explicit return. The saved document retained the edit.
- **Private access.** Synthetic sign-in checks exercised a focused private form, disconnect and lease expiry, site storage after replacement, isolation between employees, grant rotation and revocation. Public Instagram and GitHub login pages loaded in guest Firefox. No live third-party login or MFA challenge was submitted. The credential detector cannot recognize every unlabeled secret.
- **Quality.** The standard app suite passed 1,770 tests with 11 opt-in checks skipped. With all checks enabled, 1,780 of 1,781 passed. The [existing text-only comparison](RUNTIMES.md) failed alphabetical sorting on both local Qwen routes, including a separate Thorough rerun. The expected order remains unchanged. The website's five Node tests passed separately. Type checking, lint and production build passed. Vite still reports the large main bundle.

## Reproduce

Use a local graphical Mac with the pinned [Hermes checkout](../compatibility.md), Docker and a loopback Ollama server with local Qwen weights. Substitute the actual port. The website package uses Node's test runner. Desktop Vitest discovery excludes the website and generated QA copies.

```sh
npm run build
npm run lint
npm test -- --maxWorkers=2
node_modules/.bin/playwright test --output=qa/independent-ui-checks
node_modules/.bin/electron-builder --dir --mac --arm64 --config.directories.output=release/independent --config.electronDist=node_modules/electron/dist
codesign --verify --deep --strict release/independent/mac-arm64/RunOrgs.app
export RUNORGS_TEST_HERMES="$HOME/.hermes/hermes-agent"
export RUNORGS_TEST_OLLAMA=http://127.0.0.1:18781
export RUNORGS_TEST_APP="$PWD/release/independent/mac-arm64/RunOrgs.app/Contents/MacOS/RunOrgs"
RUNORGS_TEST_INDEPENDENT=1 node scripts/computer-wikipedia.mjs --approve-wikipedia
RUNORGS_TEST_INDEPENDENT=1 node scripts/computer-wikipedia.mjs --approve-example-draft
node scripts/computer-parallel.mjs --approve-calculators
node scripts/computer-parallel.mjs --approve-stop
node scripts/computer-parallel.mjs --approve-routine
RUNORGS_TEST_TABLE_REPORT=1 npm test -- electron/runtime/interactiveCoordinator.test.ts -t "public table reports"
RUNORGS_TEST_GUEST_APPS=repeated npm test -- electron/runtime/guestApps.test.ts
RUNORGS_TEST_GUEST_APPS=soak npm test -- electron/runtime/guestApps.test.ts
npm run computer:recovery
node scripts/workstation-service-recovery.mjs --reattach
node scripts/computer-private.mjs
node scripts/computer-vault.mjs
node scripts/private-form.mjs
RUNORGS_TEST_MODEL=qwen3:4b-instruct RUNORGS_TEST_TABLE_REPORT=1 RUNORGS_TEST_GUEST_APPS=1 RUNORGS_TEST_CHROME=1 npm test -- --maxWorkers=2
```

## Boundaries and rollback

- New settings are optional. Existing SQLite job, schedule and policy records remain readable. Use **Company default** in employee chat and **Use individual settings** at company level to restore prior settings. Select **Supervised** to require review. Revoke login grants separately in **Vault**. Pause or remove new schedules before moving to a prior build. Keep a workspace backup. A downgrade with active schedules has not been validated.
- Browser navigation is limited to approved destinations. Temporary public HTTPS is shared by applications on the same desktop. Review [network rules](../workstation-network.md) before enabling it. Sensitive screens and sign-in credentials must stay out of chat and screenshots.
- Signed-in data sharing is task-specific. The automatic grant for a login concerns form submission alone. Keep financial commitments, publishing, arbitrary uploads and destructive operations outside unattended use. The full private supplier example, automatic cross-task private reads, live multi-account verification and crash recovery of arbitrary external writes remain unverified or unsupported.
- Closing the viewer leaves regular work running. Sleeping the host or stopping its execution service can interrupt jobs. One safe anonymous first page can be reacquired after a restart if authority is unchanged. Later observations, account pages and in-progress writes require inspection. Inspect existing artifacts before manually retrying a failed write.
