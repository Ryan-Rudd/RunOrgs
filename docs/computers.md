# Persistent employee computers

[RunOrgs](../README.md) · [Deployment](computer-host.md) · [Backups](computer-storage.md) · [Applications](computer-apps.md) · [Benchmark results](computer-benchmarks.md) · [Provider comparison](computer-options.md)

This is a single-owner preview for trusted work. An employee keeps their Linux home directory between assignments. Starting a computer attaches that directory to a fresh Linux desktop. Stopping it removes the running container. A stopped employee has no dedicated desktop process, CPU reservation or allocated guest RAM. The Docker engine, its shared VM on macOS, the execution service and any separately loaded model can still use host resources.

**Trust boundary.** The default desktop shares a kernel with other Docker workloads. A malicious application or privileged host operator is outside the protection offered by this setup. Use synthetic data until you have verified the isolation, encryption, backup and account policies for your deployment. Guest networking starts offline. Compatible graphical images can use an owner-approved HTTPS relay. The public reader runs independently on the execution host.

## Choose equipment by task

1. Enable **Computers → Linux desktops → Allow Hermes desktop actions** in a live company. Review employee permissions. In **People** describe the employee’s actual responsibilities, required software and formats. Leave their profile on **Automatic** to compare compatible installed images or select **Fast**, **Balanced**, **Powerful**, **Specialized** or **Custom**. Review any missing capabilities before asking for computer work.
2. Under **Computers**, open the employee’s settings. Compare requested and installed software, capacity, and startup policy. Set company network policy separately. A profile cannot authorize website access.
3. Choose **Start computer** to start it now or describe the computer work in chat. Observe the live desktop or take control. Save changes in the guest before shutdown. A headless worker has files and status without a graphical viewer.

| Topic | Details |
| --- | --- |
| [Hiring and templates](workstation-hiring.md) | Reusable company configurations, customization and validation |
| [Planning](workstation-planning.md) | Evidence from responsibilities, optional hints, constraints, alternatives and blocked requests |
| [Environment matrix](workstation-images.md) | Debian 12, RunOrgs OS, Ubuntu, Alpine and app bundles |
| [Application requests](workstation-requests.md) | Employee proposals, approval, verification and resumption |
| [Interactive desktop work](#interactive-desktop-work) | Firefox searches, Calculator, new Writer and Calc files, approvals and privacy |
| [Scheduling](workstation-resources.md) | CPU and memory changes, capacity, queues, pressure evidence and limits |
| [Accounts and networking](workstation-network.md) | Public HTTPS, policy changes, private sign-in and restrictions |
| [Safe changes](workstation-recovery.md) | Verified migration, interrupted operations, recovery and temporary work |
| [Test record](implementation/WORKSTATIONS.md) | Measurements, acceptance scenarios and remaining limits |

## Interactive desktop work

Use a live company, a configured Hermes employee and a graphical [v2 image](workstation-images.md). The legacy Debian 12 computer stays offline and the Alpine worker has no graphical browser. Open the computer from chat to watch the employee work. **Take control** pauses input so you can inspect the result. Save any edits before returning control.

### Look up a public fact

> Go to Wikipedia on your computer, search for “Boca Raton, Florida,” open the article and click the History section. Tell me the year the city was incorporated. Leave the browser open on that section so I can verify it.

1. Review the starting URL and employee navigation sites in **Browse in Firefox**. The Wikipedia portal can navigate to the English wiki. Firefox can load resources such as images and scripts from other public HTTPS hosts within the network rules.
2. Choose **Allow once** if the request matches the assignment. Firefox opens a temporary public profile for this task. Search terms come from the assignment and go to the site. A search may open the matching article directly. The employee can follow an eligible link, scroll and use a contents link or scroll to a named heading.
3. Inspect the displayed article and the chat answer. In this example, compare the city name in the introduction with the incorporation row in the infobox. A year in the early history of a settlement can refer to a different event. If a step fails, check the live page and website rules before retrying.

In a disposable company, James used Hermes 0.17.0 and a local Qwen model. The guest submitted the search, followed the redirect to the article and clicked the contents link. [Firefox remained on History](media/employee-firefox-history.png), and [James reported May 26, 1925 in chat](media/employee-wikipedia-reply.png). The host returned to its offline default. The [Boca Raton article](https://en.wikipedia.org/wiki/Boca_Raton,_Florida#History) is maintained by Wikipedia contributors and available under [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/).

The [interactive controller](../electron/runtime/interactive.ts) limits a browser assignment to 12 steps and a 15-minute session. The [Firefox driver](../electron/runtime/guestBrowser.ts) returns bounded text, headings and eligible same-origin article links. It checks link identity again before clicking. It can miss material in images, embedded documents, collapsed tables or long pages. Changed elements, overlays, unsupported search forms and restricted pages can stop progress. Verification challenges require an owner. This workflow provides no arbitrary script, checkout, account change or submission tool.

A public task leaves Firefox open so you can inspect it. The next browser assignment closes the previous temporary browser if you haven’t taken control of it. RunOrgs preserves employee sign-in windows and windows you’ve taken over. On a small computer, close any windows you’re finished with before starting a separate browser session.

### Work in an application

| Ask in chat | What to inspect |
| --- | --- |
| “Open Calculator, multiply 37 by 23 and leave the result visible.” | Check the calculator display against the reply. The tool accepts two nonnegative integers up to 999,999 and one arithmetic operation. Results must fit 12 integer digits and at most six decimal places. |
| “Open Writer and create a new three-line checklist for a site visit.” | Open **Files → My Computer → Documents** and look for a new `Task-<id>.odt` file. A draft can contain up to 500 lines and 24,000 characters. |
| “Open Calc and create a sheet with Item and Quantity columns. Add 12 chairs and 3 desks, then select the quantity for chairs.” | Inspect the new `Task-<id>.ods` file. The tool accepts a rectangular table of literal values, up to 200 rows, 20 columns, 256 characters per cell and 24,000 characters total. |

The [application controls](../electron/runtime/guestApps.ts) can verify the saved task document, select a Writer line or Calc cell, and scroll within that document. They cannot choose an existing owner file to overwrite. Taking control or restarting can invalidate the task’s access to the window. The saved file remains in the employee’s home. For the separate reviewed spreadsheet handoff, see [what Hermes can see and change](#what-hermes-can-see-and-change).

### Choose who needs approval

In **Computers → Linux desktops → Computer approvals**, configure **Public browsing and search** separately from **New office drafts**. The latter also governs Calculator. Choose **Save computer approvals** and let the execution host sync. Review an individual employee’s **Permissions → Interactive computer approvals** before granting an exception.

- **Use work style** follows the company or employee choice. Choose **Supervised** for reviews or **Independent** for eligible public research and new local drafts. Unconfigured workspaces keep their previous access rules. In employee chat, the current work style appears beside the model.
- **Always ask** requires review for everyone. **Blocked** denies the operation.
- **Automatic** covers eligible employees, including future hires. Employee restrictions, advisory autonomy, required file approvals and applicable company rules still apply.

Approving an action and allowing a network destination are separate decisions. With no company network rule set, approved or automatically permitted interactive sessions give the entire employee computer temporary public HTTPS access. This includes background traffic, third-party resources and redirects. Automated navigation and page reading remain limited to the reviewed sites. An explicit **Offline** policy blocks that access. Company and employee restrictions still apply. Website access affects the guest during the allowed interval. A displayed page may stay open after access closes. Check the [network guide](workstation-network.md) for DNS, redirects and supported destinations.

Public browsing sends selected page content to the configured model. The website sees the search terms and the activity log can contain them. Keep credentials, customer records and confidential queries out of public searches. [Private sign-in](#sign-in-and-return-control) and screenshot review require separate decisions. [Run the opt-in checks](#verify-interactive-work) to test your installation.

### From a public table to two files

On an Office-capable desktop with Independent mode and both scopes allowed, ask “Visit https://example.org/records in Firefox on your computer, collect all unique rows in a new Calc spreadsheet and save a Writer summary.” Replace the example address with the public page you actually want. The example address is a placeholder.

This workflow supports a single static HTML table per page with one plain header, rectangular plain-text rows, matching columns and consecutive numeric Next links on the same path. It removes exact duplicate rows and preserves source order. The Writer report lists the source, counts and columns. The desktop reopens both files for comparison and attaches them to the assignment. It stops on changed headers, ambiguous pagination, unsupported cells or missing access.

Limits are eight pages, 50 rows per page including the header, ten columns, 256 characters per cell, 199 unique records and 24,000 characters across cells. Scrolling grids, private portals, formulas, filtered exports and writes to existing workbooks are outside this workflow. [Read the test evidence](implementation/INDEPENDENT.md).

## Start on Apple silicon

Use a machine with Node 24, Git, a graphical session and a running Docker Desktop engine set to Linux containers. Review [Docker Desktop licensing](https://docs.docker.com/subscription/desktop-license/) for your organization. Install Docker separately. A conventional Linux Engine host can build the same Debian recipe. The desktop app does not install or ship Docker, a VM disk, or a prebuilt OS image.

```sh
npm ci
docker info
npm run computer:build
npm run computer:proof
npm run workstation:build -- runorgs alpine runorgs-development
npm run workstation:verify -- runorgs alpine runorgs-development
npm run build
npm start
```

The first two computer commands exercise the original Debian 12 environment. Skip them on a fresh host that only needs newer images. Builds download distribution packages. Use the image guide for additional variants. The desktop proof creates a disposable volume and guest, sends real X11 text to Mousepad, saves it, removes the container and reopens the document with a new container. Its screenshots stay under the ignored `qa/` directory. Subsequent desktop launches use the local image with pulls disabled. If startup fails, check the execution host's Docker socket, image tag and VM resource limits. Run the build on the machine operating the service. An Electron-only installation still needs that image.

1. [Configure Hermes and a model](execution-report.md#run-it-locally). Live assignments require an available model and approved provider. The existing demo remains simulated. Use a live company.
2. Under **Computers**, choose **Linux desktops**. Enable desktop actions for this company. Review each employee’s computer and file permissions. Choose **Automatic** for an on-demand computer, **Always running** to request a slot on company synchronization, or **No desktop** to keep the employee on text and permitted integrations.
3. Open an employee and select **Start computer**. Watch the actual screen. Choose **Take control** to interact. The settings panel covers hardware, OS, installed software, account access, network policy, storage, recovery and activity. Hardware changes require shutdown. Company limits live under **Advanced**. The regular Chromium viewer remains available separately.
4. Describe what you want done in live chat. An example is “Ask our researcher to check https://example.org/ and put the source and its guidance in a spreadsheet. I will add a reference. Then ask our writer to prepare a handbook paragraph from the approved sheet.” The CEO needs delegation permission, a researcher needs browsing and file access, and a writer needs file access. Use direct reports and a model that follows structured instructions. Inspect the proposed URL before approving it.
5. When the sheet is ready, take control of the researcher’s computer. Change a cell, commit the edit with Enter and save. **Return control** requests a new assessment. Review the recipient, table and employee note before approving sharing. The second employee receives access only after the grant succeeds. Inspect the resulting Writer file in **Files → My Computer → Documents**. No email or publishing capability is enabled by this workflow.
6. Save open documents before shutdown. Wake the desktop again and reopen the files in the associated applications. Window arrangement, unsaved work and running processes are not restored. The system does not hibernate memory.

## Live workstation handoff

A three-person test company ran on the local Hermes 0.17.0 checkout at `9259d1e5` with `qwen3:4b-instruct` through loopback Ollama. A Playwright operator assigned work, approved the reader and edited a cell with real keyboard input. The model chose the delegation, requested the source, proposed the spreadsheet, identified the random edit in the handoff and used it in a Writer document. The operator approved sharing. The service verified the saved cells and file contents before and after an Electron restart. Both employees used fresh containers on their original private volumes. The test verified that neither employee could list the other's private document.

| Owner review of the saved edit | Recipient’s Writer file after restart |
| --- | --- |
| [![Approval before granting access](media/workstation-hermes-handoff.png)](media/workstation-hermes-handoff.png) | [![Reopened Writer document in a new guest](media/workstation-hermes-writer.png)](media/workstation-hermes-writer.png) |

This run took 98.1 seconds through cleanup, using five worker calls. The first attempt correctly rejected an underprivileged test manager. Two subsequent attempts caught missing information in model output, once the exact edited value in a handoff note and once the URL in a source column. After clarifying the instructions the unchanged output checks passed for a new random edit. The successful result retained redundant source text in a header and the short draft still needed editorial review. Treat this as evidence of one end-to-end handoff, with no guarantee of reliable autonomous writing.

## Earlier recorded native run

The successful run took **93.9 seconds** including test setup and cleanup on the Apple M3. It used pinned Hermes 0.17.0 at `9259d1e5`, local Ollama with `qwen3:4b-instruct`, a 65,536-token context and a `q4_0` key/value cache. Two Standard desktops had 2 vCPUs and 2 GiB each. The CEO did not need a desktop. The owner role was driven by Playwright against Electron. All employee proposals and text came from the model. This is one measured run, not a reliability estimate.

[![Eleanor delegated to James and Sofia. The public source required owner approval.](media/computer-delegation.webp)](media/computer-delegation.webp)

1. Eleanor delegated to James, then Sofia. After approval, RunOrgs fetched public text from example.org. The guest Firefox view was checked against an independent capture of the running guest display. The guest had no external network.
2. James created `Report.ods` in Calc. The owner took control through the viewer, entered the randomly generated value `ref494816` in A3, saved and returned control. James’s next assessment identified the value in row 3, column 1. The handoff required a second approval. The service compared the reviewed table and the transferred bytes against the sender’s saved document.
3. Sofia opened the granted spreadsheet in a separate home. Her Writer draft included the source guidance and the new reference. The draft repeated the handoff note and speculated about the meaning of the reference. It still needs editorial review. The test verified provenance, content and persistence. It did not assess writing quality.
4. Both computers stopped, Electron quit, and the test launched RunOrgs against the same workspace. Both volumes returned on new container IDs. The test checked that each private Documents directory excluded the other employee’s file and that macro execution remained disabled. The documents reopened in Calc and Writer. Both computers stopped again. Docker inspection confirmed no running guest processes and the coordinator reported zero active workers.

| Firefox on James’s computer | Owner input in Calc |
| --- | --- |
| [![Approved offline reader](media/computer-reader.webp)](media/computer-reader.webp) | [![The owner changed A3 in the live spreadsheet](media/computer-control.webp)](media/computer-control.webp) |
| **Review before granting access** | **Sofia’s local copy** |
| [![James reports the owner’s edit](media/computer-review.webp)](media/computer-review.webp) | [![Sofia opens Report.ods in her own desktop](media/computer-shared.webp)](media/computer-shared.webp) |
| **Generated draft** | **Writer after cold restart** |
| [![Generated document](media/computer-draft.webp)](media/computer-draft.webp) | [![The same draft reopened](media/computer-restored.webp)](media/computer-restored.webp) |

[![Restored desktop grid with Eleanor unprovisioned and two employee applications running](media/computer-grid.webp)](media/computer-grid.webp)

The grid capture preceded Sofia’s first resource sample. This build now displays a pending measurement for a running computer until sampling completes. The file preview below comes from a separate, owner-driven transfer test using a synthetic publication schedule.

[![A separate real ODS preview in Files](media/computer-files.webp)](media/computer-files.webp)

| Saved document | SHA-256 before shutdown and after reboot |
| --- | --- |
| James’s sheet and the Company Drive transfer | `99a78119eb0f4e1c99654a2021b9fff00feb1bd5fb980f22b29b9f2df1ef66f4` |
| Sofia’s reopened local sheet | `9f43f76aa8c81d27c4e2fe24f7bbcc1b9099f760628339d0a6252e4220613e7a` |
| Sofia’s Writer draft | `e37b2c86242528414c0f279208f2393213ab22a2d4dc0ff9e723d6a9b98edba8` |

Calc can rewrite archive metadata when flushing an edit. The handoff check compared the exact bytes at transfer time, all approved cell values after opening, then each individual file’s bytes across restart.

Earlier runs exposed invalid model actions, missing dependent delegation, a browser disconnect, memory pressure, an incorrect test comparison across two separate Calc saves and a stale LibreOffice lock after reboot. The service refused unsupported proposals. The final image adds an exclusive session lock and reconciles stale Office locks at boot. An independent regression exercised graceful logout, abrupt termination and snapshot recovery. The successful test is a supervised demonstration with explicit employee duties. Repeated runs can choose different actions.

## Runtime architecture

```text
Electron viewer, Files, Vault and chat
    ↕  trusted preload and main process
    ↕  local token + private socket, or token + mutual TLS
runorgsd  ─  SQLite coordinator, approvals, drive, resource scheduler
    ├─ restricted Hermes ACP worker → configured model
    ├─ public reader → approved HTTPS text
    └─ ComputerProvider → local Docker socket on the execution host
                            ├─ read-only image, per-employee home
                            ├─ Openbox, Xfce components and Xvfb
                            ├─ frame capture via Pillow
                            ├─ Firefox controls and scoped HTTPS relay
                            └─ serialized X11 input and LibreOffice UNO
```

[Computers](../electron/runtime/computers.ts) resolves an employee from the authenticated service’s enabled company projection. A random ledger namespace and both IDs identify the [provider](../electron/runtime/dockerComputer.ts) volume independently of an employee's name. Computers provision lazily. A user may provision storage before first use. Renaming an employee keeps the home. Creating another employee with the same display name creates a different identity. Preserve the execution ledger and namespace during migration.

The Debian image uses Openbox, Xfce panel and desktop, Thunar, Mousepad, Firefox ESR, LibreOffice Writer, Calc and Impress, a PDF viewer, calculator, archive manager and screenshot utility. Optional [Image Tools and Text Diff](computer-apps.md) install from the image into the employee's home. The recipe is reproducible from source but Debian package revisions can change. Rebuild and retest periodically. Stop the computer and review the configuration change before adopting a replacement image. Preserve the previous image and encrypted home backup for rollback. Existing profile data may require an application-specific migration. See [image and dependency decisions](computer-options.md).

### Compute and scheduling

The coordinator caps active Hermes workers separately from desktop reservations. An ordinary text turn does not start an automatic computer. Desktop actions request a slot only when a guest operation is due. Requests are ordered by configured computer priority and waiting time. The scheduler checks company CPU, memory and count limits plus the selected engine's reported capacity, retaining a memory margin. It does not reserve RAM for arbitrary third-party workloads or guarantee an unconstrained host will remain responsive.

Company defaults allow two running computers, four vCPUs, 4 GiB of allocated RAM and 100 GiB of monitored home storage. Legacy profiles keep their previous hardware. New plans define minimum, preferred and maximum allocations. Docker enforces CPU and memory limits. Only verified increases are allowed for live memory. Review [Docker’s resource constraints](https://docs.docker.com/engine/containers/resource_constraints/) and [live update behavior](https://docs.docker.com/reference/cli/docker/container/update/) when preparing a new execution host.

Under contention an idle computer can release its slot after 30 seconds. Recent viewing, human control, private input, paused automation, transfers, held work, active guest applications, background operations and always-on mode prevent ordinary idle eviction. Automatic sleep ends guest processes after a safety check. It preserves the saved filesystem. A disconnected paused session may need an explicit shutdown. Pausing automation leaves the guest running and consuming resources.

Home usage is sampled every five seconds with possible overshoot. Above the budget the scheduler can stop an idle, safe guest and blocks new starts. Save active work and free space or raise the budget. Snapshots, backups, the image cache and the separate 256 MiB per-company Drive budget require additional space.

Status tracks boot, resource waits, work, idle, pause, owner control, maintenance, restoration, shutdown and failures. A missed reading preserves the allocation and retries. After a daemon interruption, a verified running container can reconnect with automation paused. A stopped guest releases its reservation after reconciliation. Review interrupted work before restarting. There is no automatic replay of arbitrary actions. An organization emergency stop blocks new dispatch, cancels active tasks and requests forced computer shutdown independently of the viewer. Shutdown can lose unsaved work. Confirm it completed on the execution host.

### Screen and controls

The guest supplies 1280 × 800 JPEG frames from the real display with a pointer marker at the observed X11 cursor position. The viewer adapts width and JPEG quality to size and latency. Frames are polled on demand, with a separate channel from serialized input. Hidden viewers stop requesting frames. Low-frequency grid previews read running desktops and can reuse a timestamped in-memory thumbnail for a stopped employee. There is no permanent screen recording. Thumbnails disappear after daemon restart or private mode. Multiple viewers may observe a non-private screen.

A single owner lease gates input. The service blocks automation first, then waits for an acknowledgement on the serialized command channel before returning a random lease. Mouse, drag, wheel, shortcut and text events target only the authorized employee. Private input requires that lease, rejects other viewers' frames and clears the cached thumbnail. On loss of the viewer the lease times out after 45 seconds without renewal. Input stays paused until a fresh owner takeover and explicit return or a permitted continue. Returning from private input makes the current screen observable again. Hide sensitive content first.

The guest surface has no unrestricted host terminal, host clipboard, mounted personal files, Docker socket, forwarded display or published port. The employee account runs as UID 1000 with dropped capabilities and a read-only base. A person controlling a full Linux session can still run guest programs. The restricted action catalog limits what the model can request. It is not an application sandbox inside the guest.

### What Hermes can see and change

The [pinned Hermes adapter](hermes.md) runs on the execution host. The [coordinator](../electron/runtime/coordinator.ts) checks typed proposals against [company rules and employee permissions](../electron/runtime/actions.ts). The model normally receives text, cells or a verified app result. It has no raw X11 controls, host desktop access, browser profile export or continuous screen feed. Treat suggested actions and answers as proposals to check against the visible result.

**Screenshot review** is separate from watching the desktop. When a supported vision model is available, a task app can capture a still image for owner review. Inspect the image for sensitive material before approving. Only the reviewed frame is eligible for that model request. Decline the image to continue with text. The [image transport](../electron/runtime/acpClient.ts) requires a vision-capable Ollama or ChatGPT/Codex route. Setup checks [Ollama model metadata](https://docs.ollama.com/api-reference/show-model-details) for reported image support. The Qwen model used in the earlier demonstration reported no vision support. Text-only results provide no evidence that a vision provider accepted a screenshot.

- **Interactive research** uses the live guest browser described [above](#look-up-a-public-fact). The service runs fixed Firefox controls over a guest-local connection. The model receives selected rendered text and proposed link identifiers. The driver excludes form values and filters common secret patterns. These filters cannot identify every confidential sentence. Check the scope before allowing access.
- **Single-page research** uses the existing public reader. The service checks approval and the optional exact HTTPS domain list. It refuses private addresses and redirects. The guest opens a locally saved, escaped copy of the approved text in Firefox. The saved copy has no live website interaction. The [host Chrome viewer](browser-environments.md) also has its own controls and profile.
- **Office work** uses [LibreOffice UNO](../infra/computer/office.py) over a guest-local pipe. It opens actual app windows and writes literal spreadsheet values or a Writer document. It limits supported imports, disables macros and prevents silent replacement of an existing file. For desktop tasks the bounded sheet supports 80 rows by 16 cells, with 640 characters per cell.
- **Owner intervention** invalidates pending input. For a sheet review, returning control rereads the saved table, compares its revision, and gives Hermes the actual changes before another decision. An approved handoff rechecks the rows and grants the named recipient read access. The recipient opens a local copy of the authorized bytes, and the coordinator checks the approved cells. A later grant revocation cannot recall an already copied file. Keep private information out of reviewed sheets. The whole document is transferred, including metadata.
- **Limitations** include no general-purpose visual agent, cross-provider capability detection, accessibility-tree driver, agent terminal, arbitrary interactive business app integrations or autonomous slide generation. The owner can use installed apps directly. File references in chat identify a location. They do not grant the model general access to a file or its contents.

### Storage and access

Home volumes persist Desktop, Documents, Downloads, Pictures, Projects, Work, Shared and private application profiles. [Docker volumes](https://docs.docker.com/engine/storage/volumes/) persist after container removal. Container image layers are shared. Home snapshots are full offline copies. The service takes at most one automatic snapshot each day on an eligible graceful stop, retains two automatic points and accepts up to 12 total. Manual restore first creates a recovery point and therefore needs a free slot and space. Keep independent [encrypted backups](computer-storage.md). The backup tool was tested on disposable volumes. A home backup excludes the coordinator, company drive, external credentials and Vault.

**Files** offers My Computer, Company Drive, Department Drive, Shared with Me, Recent Files and Trash. The [drive](../electron/runtime/drive.ts) stores bounded binary file versions, grants, ownership and activity in SQLite. Grants support individual, department and company audiences. The owner can inspect access as an employee. Version checks reject stale writes. Permissions cover view, edit, create, delete, share and manage. Previewing ODS and ODT renders bounded text. Transfers are explicit, capped at 4 MiB per file, and require a running computer for home access. Drive copies do not synchronize automatically. Employee removal and revocation do not delete history or reclaim independent copies.

**Vault** uses the Electron credential store for encrypted login grants on the local desktop. Grants expire and you can revoke them at any time. Replacing the saved password clears all its grants.

- **Manual access** lets the owner take control, choose private input, focus the password field and confirm delivery. The focused guest app can see the password. RunOrgs cannot verify the focused field. Existing manual grants stay manual.
- **Saved sign-in** can submit one matching account on a supported form during an approved private sign-in. It applies to a single employee, company, HTTPS origin and username. The login page and guest can see the credentials. The model receives no password from Vault.

Use disposable accounts on the shared-kernel provider. Sign out or revoke sessions at the provider separately. Cookies and documents on the Docker volume remain unencrypted by RunOrgs. Protect the host, disk, snapshots and backups accordingly.

**Offboarding** starts by pausing work, revoking upstream sessions and Vault grants, reviewing drive copies, taking an approved backup if necessary and stopping the desktop. In Advanced settings confirm the employee name to remove the home and registered snapshots before archiving the employee. This is logical deletion, with no guarantee of forensic erasure. A hardware duplicate starts with a fresh home. It does not copy credentials, profiles or documents.


## Deployment and provider boundary

The [native Linux installation guide](computer-host.md) covers systemd, automatic restart, service health, mTLS pairing and maintenance. The execution process needs access to its local Docker Unix socket. Access to that socket is privileged. Do not mount it in an employee computer. The earlier controller-only Compose recipe has no such access. **Never expose an unauthenticated Docker API.**

Ordinary Docker Desktop uses a shared Linux VM on this Mac. Native Engine uses the server kernel. An operator can request a configured Kata runtime using `RUNORGS_DOCKER_RUNTIME=io.containerd.kata.v2` or the registered `kata-runtime` alias on a suitable host. The provider passes that selection to launches and snapshot helpers, with no automatic fallback. Verify the actual shim, guest kernels, storage and resource constraints on that host. No Kata deployment was verified in this run.

The open-source core keeps its Apache 2.0 license. There is no subscription, cloud account, paid provisioning or billing requirement for local desktop operation. The provider interface separates volume and instance lifecycle, resource measurement and authenticated control. The ledger records approximate cumulative allocation time, CPU-seconds and MiB-seconds for capacity planning. They are allocation estimates, especially across crashes, with no billing authority. An external managed provider would need durable capacity reservations, cost authorization before provisioning, authenticated tenant identities, key management, usage reconciliation and independent network and VM isolation. The [cloud roadmap](cloud.md) describes that separate product.

## Verify interactive work

These checks are opt-in. Use Node 24, a running local Docker engine, an isolated test installation and the `runorgs-computer:runorgs-v2` image. Build the desktop app before running the native scenarios. Follow [the local setup instructions](execution-report.md#run-it-locally) to prepare pinned Hermes and an installed model on a loopback Ollama server. Substitute your actual checkout and port below.

```sh
npm run workstation:build -- runorgs
npm run workstation:verify -- runorgs
npm run build
export RUNORGS_TEST_HERMES="$HOME/.hermes/hermes-agent"
export RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756
export RUNORGS_TEST_MODEL=qwen3:4b-instruct
```

The [native test](../scripts/computer-wikipedia.mjs) launches Electron with a temporary workspace and sends the employee a chat assignment. Each flag authorizes the test to make the corresponding owner decision. Run each command separately.

```sh
node scripts/computer-wikipedia.mjs --approve-calculator
node scripts/computer-wikipedia.mjs --approve-wikipedia
```

To check a packaged build, set `RUNORGS_TEST_APP` to the absolute path of its executable, such as `"$PWD/release/interactive-computer/mac-arm64/RunOrgs.app/Contents/MacOS/RunOrgs"` on Apple Silicon. The test passes a temporary user data directory and verifies the workspace path and packaging status before configuring the test company.

If the computer waits for memory while a local model is loaded, try a smaller context on the dedicated test server. On a 16 GB Mac, the packaged Wikipedia run shown above used `OLLAMA_CONTEXT_LENGTH=16384` when starting Ollama. With 65,536 tokens, the desktop had to wait for the model to unload. This setting applies only to the test server.

The Calculator scenario checks the visible guest application and the multiplication result in chat. The Wikipedia scenario makes a **live public search**. It checks the proposed hosts, decision, navigation history, returned year, browser window and release of temporary network access. Review the screenshots and `evidence.json` in `qa/computer-calculator-*` or `qa/computer-wikipedia-*`. Inspect the actual page and answer before treating the run as successful. A changed site layout, an unavailable image or an incorrect model response can fail the test.

To verify the image approval, select a compatible local vision model in `RUNORGS_TEST_MODEL` and run `node scripts/computer-wikipedia.mjs --review-calculator`. The test stops for review before any image leaves the desktop service. Examine the Calculator preview and destination in `review.png` inside its test directory. Type `SHARE` only if you want to send that image to the selected local model. Calculator also supplies an independently verified result in text.

To check private takeover and the separate reading decision, run `node scripts/computer-acceptance.mjs --approve-example-org --resume-example`. This test returns control on a public Example Domain page without entering any credentials. Append `--close-panel` to test automatic handback from chat. Add `--capture-example` to save the empty private form and the separate reading approval in the test output directory. Run `node scripts/private-form.mjs` with Chrome installed to test form submission using synthetic inputs and locally intercepted requests. The separate session fixture below tests local sign-in storage.

For narrower checks, use these commands individually. They exercise the underlying controls independently of the model’s decisions and the chat interface.

| Command | Scope |
| --- | --- |
| `RUNORGS_TEST_GUEST_APPS=1 npx vitest run electron/runtime/guestApps.test.ts` | Direct Calculator, Writer and Calc operations, document verification, frame capture and task isolation. |
| `node electron/runtime/guestBrowser.fixture.mjs` | Live Wikipedia navigation, search, contents link, scrolling and stale link rejection. |
| `node electron/runtime/guestBrowser.session.fixture.mjs` | A public example.org page and a synthetic guest-local login. Checks the persistent employee profile against a separate public task profile. |
| `npm run computer:private` | Private input through the daemon, lease expiry, restart, second-employee isolation and checks for generated secrets in service data. |

Keep raw screenshots, logs and test profiles private. A direct browser check cannot establish that the employee completed the assignment through Hermes. These checks use no real account credentials and do not verify a third-party MFA flow.

## Earlier Debian 12 verification matrix

Local proof scripts and the native demonstration are separate. A UI fixture, an installed provider, or a successful health endpoint alone cannot establish that autonomous work completed. [Implementation log](computer-implementation.md) · [Captured screens](media/README.md) · [Resource measurements](computer-benchmarks.md)

| Feature | Status | Evidence and limits |
| --- | --- | --- |
| Local Linux desktop | **Implemented and verified** | Apple M3, ARM64 Debian, 1280 × 800 display. Mousepad accepted X11 input and reopened the saved text after container replacement. |
| Storage and recovery | **Implemented and verified** | Separate home volumes, real offline snapshot and restore, authenticated encrypted export and recovery on the same engine. Transfer to a second host requires an independent test. |
| Scheduler and quotas | **Partially implemented** | Unit tests check reservations, priority, owner protection, health and quota responses. Direct provider load tests cover one, three, five and ten active computers plus 50 and 100 inactive volumes. There is no atomic disk quota or cluster-wide resource manager. |
| Streaming and takeover | **Implemented and verified** | Native viewer received real frames. Owner keyboard input changed a Calc cell. Private mode, competing owners, disconnection and lease expiry were tested through the daemon. |
| Hermes tools | **Partially implemented** | Approved public text, Calc, Writer and reviewed Drive handoff. No unrestricted site interaction, terminal or general vision-based agent. Model compliance varies. |
| Installed and optional software | **Implemented and verified** | Real Calc and Writer files, Impress launch, plus offline install, X11 use, restart, repair, removal and retained outputs for two optional apps. |
| Account access | **Partially implemented** | Electron encrypted storage and rotation, time-limited grants and local-only private delivery. A disposable loopback site verified Firefox cookie persistence. Native biometric confirmation, external OAuth and live third-party MFA were not tested. |
| Company Drive | **Implemented and verified** | SQLite grants, version conflicts, trash, recovery, actual file previews and byte-identical native transfers. External collaborators and ongoing folder sync are unavailable. |
| Self-hosted Linux | **Implemented but requires configuration** | Debian staging, ShellCheck, systemd unit verification and server health passed. Local mutual TLS and crash recovery passed. Boot-time service operation and remote desktop traffic between machines need verification. |
| Dedicated VM isolation | **Blocked by external dependency** | Explicit Kata runtime selection exists. A configured KVM host is required to validate it. |
| Managed cloud, Windows and macOS guests, memory hibernation | **Not implemented** | No managed fleet, cloud billing or VM memory images. No paid cloud resources were created. |

### Earlier build and test results

- Node 24 on Apple silicon passed TypeScript, ESLint, Vite and the Electron build. Vite warned that the main JavaScript chunk exceeded 1,400 kB. No installer was signed or published.
- **265 tests passed across 37 files** with the real Chrome and Hermes opt-ins enabled. The production browser suite additionally passed **29 of 29** Playwright tests. The native employee workflow and disposable guest checks ran separately.
- The image, app installation, private lease and Firefox persistence checks passed on the local ARM64 Docker engine. The [backup utility](computer-storage.md) passed same-host recovery and rejected incorrect credentials and modified archives. Standalone mTLS checks ran over loopback.
- The synthetic login tests each used a disposable HTTP fixture inside an isolated guest. The login test checked cookie persistence across container replacement. The separate private control test checked input delivery, wrong leases, public frame denial, expiry and absence of the disposable password, cookie and lease in the scanned daemon data. Native confirmation and OS biometrics were not automated.
- The image, synthetic employee profiles and raw test logs are excluded from the repository. The verified media set contains only reviewed screenshots converted to lossless WebP. All acceptance guests, restore points and test volumes were removed.

### Repeat the checks

Use a private test installation. The scripts create disposable guests or profiles and remove their own resources. Review the image and local Docker context first. A passing test covers only its stated scope.

| Command | Check |
| --- | --- |
| `npm run computer:proof` | X11 screen, actual text entry, save, cold restart and readback |
| `npm run computer:recovery` | Reopen Calc and Writer on the production provider after normal shutdown, forced termination and snapshot restoration |
| `npm run computer:apps` | Optional app install, visible use, restart and removal |
| `npm run computer:login` | Login with a local HTTP fixture inside the disconnected guest, retain a cookie and reject a second login attempt |
| `npm run computer:private` | Local daemon control lease, private input, expiry, reconnect and leak checks |
| `npm run computer:vault` | Encrypted Electron grants and revocation using synthetic credentials |
| `npm run computer:files -- --screenshots` | Native upload, Calc and Writer previews, sharing, download and persistence with owner-created fixtures |
| `node scripts/computer-storage.mjs self-test` | Backup, destination checks, tamper and passphrase failures, restored ownership |
| `npm run computer:benchmark -- --all` | [Measured timings and resource limits](computer-benchmarks.md). Resource-intensive. Run separately from model inference. |
| `npm run lint`, `npm run build`, `npm test`, `npm run e2e` | Project checks. Browser preview tests have a different scope from native Electron tests. |

On the measured 16 GiB Mac the larger cache caused memory pressure. Start the private Ollama server with `OLLAMA_FLASH_ATTENTION=1`, `OLLAMA_KV_CACHE_TYPE=q4_0`, `OLLAMA_NUM_PARALLEL=1` and `OLLAMA_CONTEXT_LENGTH=65536` to match this run.

To include the four optional Chrome and Hermes integration checks with the test suite, run the following from the repository after installing the [pinned Hermes version](hermes.md).

```sh
RUNORGS_TEST_HERMES="$HOME/.hermes/hermes-agent" RUNORGS_TEST_CHROME=1 npm test -- --maxWorkers=2
```

The live acceptance run uses the pinned Hermes checkout, a local Ollama model with 65,536 tokens of context and a Chrome installation. Follow [local setup](execution-report.md#run-it-locally) first. The command below authorizes a public read of example.org for the disposable company. The script drives owner actions in Electron, checks the generated files and captures evidence under an ignored, randomly named directory. It includes no employee replies or prewritten office output. The employee role instructions specify the task format.

```sh
RUNORGS_TEST_HERMES="$HOME/.hermes/hermes-agent" \
RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756 \
RUNORGS_TEST_MODEL=qwen3:4b-instruct \
npm run computer:acceptance -- --approve-example-org
```

Review the resulting `evidence.json` and the screenshots before retaining any evidence. Keep the private profile, raw ledger, archives, model transcripts, account data and Docker volumes outside source control.

## Teaching and recurring verification

From a live computer, take control and follow [Teach an employee](implementation/AUTOMATION.md) for supported list or price comparisons in Mousepad. Private typing and arbitrary demonstrations are excluded. [Recurring receiving reports](implementation/RELIABILITY.md) exercised a real Writer document, service restart, idle shutdown and restoration. These tests used disposable non-sensitive fixtures. A production home needs a separate [backup](computer-storage.md).

## Sign in and return control

Enable employee desktops. Approving sign-in temporarily enables public HTTPS for that computer within its network rules. If you use explicit domain lists, include the login site and required asset hosts. Ask an employee to open the sign-in page on their computer. Approve the exact HTTPS address. The active chat opens the private desktop automatically. If you switched away or closed the panel, choose **Take control privately** in chat. Private input turns on automatically for a pending sign-in. Check the address in Firefox. For a direct sign-in request, use the private form in the chat desktop panel to send a username and password once. This requires a visible, single-page HTTPS login form that posts to the approved origin. The website and the guest can see what you submit. Keep secrets out of ordinary chat, which can be stored and sent to a model. For redirects, multi-step forms and verification challenges, finish in Firefox. Close sensitive screens first. Close the chat computer panel with the × or the chat monitor button to return control without a second prompt. To keep watching, choose **Return control** and confirm. Both paths resume the original assignment subject to its approval rules.

If a new task is waiting on private control, the active conversation opens the viewer once. Choose **Review private session** to reopen it. Take control if needed, then close the panel. Only the controlling viewer can hand back its session. A failed return keeps the panel open for retry. An expired control lease leaves automation paused.

### Reuse a saved login

1. In **Vault → Logins**, save the exact HTTPS sign-in site, username and encrypted password. Website and username are descriptive metadata included in workspace exports.
2. Open that login’s **Computer access** section. Select one employee and a duration. Check **Submit this login on approved private sign-in tasks**, choose **Grant access**, then review the site and account in the native confirmation.
3. Approve the employee’s private sign-in request. Once you have private control in the local app, RunOrgs tries the matching login once. If there are multiple matching grants, choose the account manually. Missing grants, unsupported forms and security challenges require private input.
4. Check the signed-in account in Firefox, finish verification, close sensitive screens and close the panel or choose **Return control**. A submitted form does not establish success. Reconnecting to the same task does not trigger another submission.

The grant expires after its chosen duration and permits at most 128 task attempts. Revoke a grant in **Computer access**. To use a changed site or account, review a new grant. Recognizable credentials pasted into chat are blocked, but arbitrary secrets can look like ordinary text. Use only private entry for credentials.

The managed employee browser can retain supported sessions in the employee’s home. Public research starts in a separate temporary profile. **Return control** only ends private input. On eligible single-site tasks the local owner may choose **Return and share page text** after confirming the active account, the site and the model destination. This combines returning control and a single-task reading decision. A changed task, site, model route or lease invalidates that shortcut.

If the assignment requires further reading, review **Read after sign-in**. Choosing **Allow signed-in text** can disclose private account content to the configured model. Close unrelated views and confirm the active page and requested sites first. Decline if the contents should stay private. You can share an approved excerpt yourself. Never put passwords or MFA codes in chat. Sign out in Firefox or revoke the session with the provider to end saved access.

For eligible single-page public reads, select **Ask every time**, session access or ongoing permission for this employee and exact URL. Session permission lasts until the execution service restarts. Open the original approved request and choose **Ask every time for this URL** to revoke it. This permission excludes interactive browsing and sign-in. Permission changes and policy checks still apply. Sign-in handoffs always need individual review.
