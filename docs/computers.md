# Persistent employee computers

[RunOrgs](../README.md) · [Deployment](computer-host.md) · [Backups](computer-storage.md) · [Applications](computer-apps.md) · [Benchmark results](computer-benchmarks.md) · [Provider comparison](computer-options.md)

This is a single-owner preview for trusted work. An employee keeps their Linux home directory between assignments. Starting a computer attaches that directory to a fresh Linux desktop. Stopping it removes the running container. A stopped employee has no dedicated desktop process, CPU reservation or allocated guest RAM. The Docker engine, its shared VM on macOS, the execution service and any separately loaded model can still use host resources.

**Trust boundary.** The default desktop shares a kernel with other Docker workloads. A malicious application or privileged host operator is outside the protection offered by this setup. Use synthetic data until you have verified the isolation, encryption, backup and account policies for your deployment. Guest networking starts offline. Compatible graphical images can use an owner-approved HTTPS relay. The public reader runs independently on the execution host.

## Choose equipment by task

1. Enable **Computers → Linux desktops → Allow Hermes desktop actions** in a live company. Review employee permissions. In **People** describe the employee’s actual responsibilities, required software and formats. Leave their profile on **Automatic** to compare compatible installed images or select **Fast**, **Balanced**, **Powerful**, **Specialized** or **Custom**. Review any missing capabilities before asking for computer work.
2. Under **Computers**, open the employee’s settings. Compare requested and installed software, capacity, and startup policy. Set company network policy separately. A profile cannot authorize website access.
3. Choose **Start computer** to start it now or assign work using **Use desktop**. Observe the live desktop or take control. Save changes in the guest before shutdown. A headless worker has files and status without a graphical viewer.

| Topic | Details |
| --- | --- |
| [Hiring and templates](workstation-hiring.md) | Reusable company configurations, customization and validation |
| [Planning](workstation-planning.md) | Evidence from responsibilities, optional hints, constraints, alternatives and blocked requests |
| [Environment matrix](workstation-images.md) | Debian 12, RunOrgs OS, Ubuntu, Alpine and app bundles |
| [Application requests](workstation-requests.md) | Employee proposals, approval, verification and resumption |
| [Scheduling](workstation-resources.md) | CPU and memory changes, capacity, queues, pressure evidence and limits |
| [Accounts and networking](workstation-network.md) | Public HTTPS, policy changes, private sign-in and restrictions |
| [Safe changes](workstation-recovery.md) | Verified migration, interrupted operations, recovery and temporary work |
| [Test record](implementation/WORKSTATIONS.md) | Measurements, acceptance scenarios and remaining limits |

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
4. In live chat, enable **Use desktop** on the assignment. An example is “Ask our researcher to check https://example.org/ and put the source and its guidance in a spreadsheet. I will add a reference. Then ask our writer to prepare a handbook paragraph from the approved sheet.” The CEO needs delegation permission, a researcher needs browsing and file access, and a writer needs file access. Use direct reports and a model that follows structured instructions. Inspect the proposed URL before approving it.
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

The inspected [pinned adapter](hermes.md) runs on the execution host. RunOrgs passes typed proposals through the [coordinator](../electron/runtime/coordinator.ts) and the [policy checks](../electron/runtime/actions.ts). The model receives authorized bounded text and cells. It does not receive desktop screenshots, authentication fields, browser profiles or raw X11 access. No host desktop driver is enabled. Setup checks [Ollama model metadata](https://docs.ollama.com/api-reference/show-model-details) for reported image support. The tested Qwen model reported no vision support. Other providers or missing capabilities display as unverified. Even a vision model gets no screen pixels in this implementation. The model chooses the actions and content. Invalid proposals fail closed and model output still needs human review.

- **Research** uses the existing public reader. The service requires approval and checks the optional exact HTTPS domain list. It refuses private addresses and redirects. The guest opens a locally saved, escaped copy of the approved text in Firefox. This is a visible offline reader. For an interactive site, use an eligible desktop and review the separate [website policy](workstation-network.md).
- **Office work** uses [LibreOffice UNO](../infra/computer/office.py) over a guest-local pipe. It opens actual app windows and writes literal spreadsheet values or a Writer document. It limits supported imports, disables macros and prevents silent replacement of an existing file. For desktop tasks the bounded sheet supports 80 rows by 16 cells, with 640 characters per cell.
- **Owner intervention** invalidates pending input. For a sheet review, returning control rereads the saved table, compares its revision, and gives Hermes the actual changes before another decision. An approved handoff rechecks the rows and grants the named recipient read access. The recipient opens a local copy of the authorized bytes, and the coordinator checks the approved cells. A later grant revocation cannot recall an already copied file. Keep private information out of reviewed sheets. The whole document is transferred, including metadata.
- **Limitations** include no general-purpose visual agent, cross-provider capability detection, accessibility-tree driver, agent terminal, arbitrary interactive business app integrations or autonomous slide generation. The owner can use installed apps directly. File references in chat identify a location. They do not grant the model general access to a file or its contents.

### Storage and access

Home volumes persist Desktop, Documents, Downloads, Pictures, Projects, Work, Shared and private application profiles. [Docker volumes](https://docs.docker.com/engine/storage/volumes/) persist after container removal. Container image layers are shared. Home snapshots are full offline copies. The service takes at most one automatic snapshot each day on an eligible graceful stop, retains two automatic points and accepts up to 12 total. Manual restore first creates a recovery point and therefore needs a free slot and space. Keep independent [encrypted backups](computer-storage.md). The backup tool was tested on disposable volumes. A home backup excludes the coordinator, company drive, external credentials and Vault.

**Files** offers My Computer, Company Drive, Department Drive, Shared with Me, Recent Files and Trash. The [drive](../electron/runtime/drive.ts) stores bounded binary file versions, grants, ownership and activity in SQLite. Grants support individual, department and company audiences. The owner can inspect access as an employee. Version checks reject stale writes. Permissions cover view, edit, create, delete, share and manage. Previewing ODS and ODT renders bounded text. Transfers are explicit, capped at 4 MiB per file, and require a running computer for home access. Drive copies do not synchronize automatically. Employee removal and revocation do not delete history or reclaim independent copies.

**Vault** uses the Electron credential store for encrypted login grants. Encrypted persistent storage is required for this path. Grants expire, can be revoked and are invalidated by changing the login. The owner must take control locally, select private input, focus the correct password field and authorize delivery. A focused guest application can see what is typed. The broker cannot verify the destination field or protect a compromised guest. Use only disposable accounts on the shared-kernel provider. Signing out of existing sessions and revoking upstream tokens remain separate actions. Cookies and documents on the Docker volume are not encrypted by RunOrgs. Protect the host, disk, snapshots and backups accordingly.

**Offboarding** starts by pausing work, revoking upstream sessions and Vault grants, reviewing drive copies, taking an approved backup if necessary and stopping the desktop. In Advanced settings confirm the employee name to remove the home and registered snapshots before archiving the employee. This is logical deletion, with no guarantee of forensic erasure. A hardware duplicate starts with a fresh home. It does not copy credentials, profiles or documents.


## Deployment and provider boundary

The [native Linux installation guide](computer-host.md) covers systemd, automatic restart, service health, mTLS pairing and maintenance. The execution process needs access to its local Docker Unix socket. Access to that socket is privileged. Do not mount it in an employee computer. The earlier controller-only Compose recipe has no such access. **Never expose an unauthenticated Docker API.**

Ordinary Docker Desktop uses a shared Linux VM on this Mac. Native Engine uses the server kernel. An operator can request a configured Kata runtime using `RUNORGS_DOCKER_RUNTIME=io.containerd.kata.v2` or the registered `kata-runtime` alias on a suitable host. The provider passes that selection to launches and snapshot helpers, with no automatic fallback. Verify the actual shim, guest kernels, storage and resource constraints on that host. No Kata deployment was verified in this run.

The open-source core keeps its Apache 2.0 license. There is no subscription, cloud account, paid provisioning or billing requirement for local desktop operation. The provider interface separates volume and instance lifecycle, resource measurement and authenticated control. The ledger records approximate cumulative allocation time, CPU-seconds and MiB-seconds for capacity planning. They are allocation estimates, especially across crashes, with no billing authority. An external managed provider would need durable capacity reservations, cost authorization before provisioning, authenticated tenant identities, key management, usage reconciliation and independent network and VM isolation. The [cloud roadmap](cloud.md) describes that separate product.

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
