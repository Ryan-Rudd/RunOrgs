# Employee workstation delivery log

## Audit and baseline at f1fbf51

The owner controls an Electron desktop. The primary window projects authorized live company and employee fields through the host into runorgsd. Workspace SQLite stores validated people, options, app preferences and permissions with a versioned migration path. The control ledger keeps separate company, identity, assignment, review, attempt, schedule, session, event and key/value metadata. Desktop records use home:<hash of service namespace, company ID, employee ID>. Hardware is stored with each record. An additive metadata upgrade can leave existing identities, named volumes and snapshots intact. A desktop workspace export alone omits those service volumes.

| Area | Evidence before changes | Assessment |
| --- | --- | --- |
| Runtime | electron/runtime/computers.ts schedules an optional DockerComputer. infra/computer/Dockerfile builds Debian 12 slim with Xvfb, Openbox, XFCE panel, Firefox ESR, LibreOffice and user 1000. Separate Docker Desktop VM on this Mac. | Live single image verified, no environment negotiation. Optional Kata requires a separately configured host. |
| Storage | Private named home, guest work directories, browser profile and settings. SQLite CompanyDrive mediates explicit copies. Offline snapshots and encrypted storage CLI. | Live basic restore verified. Unverified copy followed by destructive replacement is a migration risk. No configuration-bound rollback. |
| Apps | Read-only image packages and two bundled Python tools with approved per-user bytes. | Partial. No employee installation request, role-specific toolchain or launch-qualified catalog. |
| Execution | Coordinator runs scoped Hermes or local tasks with explicit desktop proposals, version-bound approvals and budgets. Work starts a guest on demand. | Live. No job-specific provisioning. Permission and owner lease checks belong on the service. |
| Lifecycle | Permanent home, temporary container, priority queue, 5-second sample, automatic stop and preview. | Partial. A telemetry failure can force a stop. Crashed service marks old active instance paused and removes it. No rolling adjustment or host headroom beyond Docker limits. |
| Networking | No guest NIC. An independent broker renders approved research text. Chrome viewer is a separate environment. | Partial. No live guest internet or guest account flow. |
| Viewer and secrets | Two ordered Docker exec channels, JPEG frames, input generation and 45-second owner lease. Private mode gates frames and password fill. | Live controls. No automatic session guarantee. Service and volume backup confidentiality matter. |
| Product | Employee creation, guided appointment, profile and desktop controls, company opt-in, status cards, activity, static hardware, snapshots and allocated time. | Partial. Job title preset only. Browser demo and its synthetic computers must remain separate. |
| Verification | Computer tests, native proof, apps, files, takeover, recovery, resource benchmark scripts. | Local Docker available. No configured managed-cloud or Windows workstation provider. |

Baseline run on macOS Darwin 25.6.0, M3 arm64, 8 threads, 16 GiB, 41 GiB free on host volume, Docker 27.4.0 with 8 CPUs and 7,837 MiB. One 1-CPU 1,024-MiB desktop using the existing cached image. Other local services left running. See [raw measurements](workstation-before.jsonl). A ping checks display availability. The editor interaction is a separate check.

## Implementation checklist

- [x] 1. Read source, inventory data risks and measure cached desktop before editing.
- [x] 2. Specification, catalog, capabilities, safe legacy adoption.
- [x] 3. Real Linux images, software delivery and health checks.
- [x] 4. Recommendation and hiring integration.
- [x] 5. Host safety, scheduling, telemetry, leases, resource adjustment and sleep.
- [x] 6. Dashboard, viewer, applications, network and owner controls.
- [x] 7. Backup verification, migration, recovery and private temporary work.
- [x] 8. Run acceptance scenarios 1–12, benchmarks, screenshots, regression tests and document boundaries.

## Results on the local arm64 host

The [measurement log](../workstation-benchmarks.md) distinguishes launch, first frame and real interaction. The legacy baseline took **270 ms to start plus 379 ms to the first frame**. The post-change sample took **687 ms plus 326 ms**. Both used 122 MiB at idle. The second run had lower host headroom and additional ownership and image validation. These are single samples. They do not establish an improvement. The 8 GiB configuration could not fit within this Docker engine. The initial image download was already cached and was not timed. [Build observations](../workstation-images.md) include layer times and sizes.

The maximum tested provider load was ten simultaneous lightweight editor sessions, each at half a CPU and 512 MiB. During the four-second cursor and frame exercise the provider reported a total of 1,448 MiB, 403% CPU and a p95 of 80 ms across 858 input-to-frame samples. This bypasses the company scheduler. The application defaults to two active computers. The separate two-browser exercise used 970 MiB. A browser plus development guest compiling with its preview open used 1,031 MiB. [Raw legacy samples](workstation-after.jsonl) and [new guest samples](workstation-benchmark.jsonl) include the observed limits, checks and interruptions.

| Scenario | Observed behavior | How to reproduce |
| --- | --- | --- |
| 1. Marketing | The native hire produced Balanced on RunOrgs OS. Firefox, Writer and Mousepad opened. The owner controlled the desktop and the saved 189-byte edit survived a fresh container on the same private volume. | Run `npm run workstation:hire` followed by `npm run workstation:dashboard`. [Screenshots](../../README.md#give-an-employee-a-linux-computer) |
| 2. Engineering | Automatic chose Powerful. Both development images included Git, Node and npm, compiled TypeScript and rendered the project in Firefox. The coordinator test verified a temporary 1 → 1.5 CPU and 1,536 → 1,792 MiB increase. | [Application checks](../workstation-requests.md#automatic-development-workstation), `npm run workstation:requests -- --development` |
| 3. Automation | Automatic chose Fast on Alpine. The guest transformed CSV data, lacked a window system, retained output on recreation and released its container on stop. | `npm run workstation:requests -- --headless` and [image checks](../workstation-images.md) |
| 4. Isolation | Separate homes, browser profiles, files and settings. Company Drive permissions controlled the shared copy. Revocation blocked further reads from Drive. | [Recovery and isolation tests](../workstation-recovery.md) and `npm run computer:private` |
| 5. Pressure | A foreground desktop retained its identity and file during a CPU burst and manual RAM increase. The waiting employee started after release. Reservations returned to zero. | [Pressure evidence](../workstation-resources.md), `npm run workstation:pressure` |
| 6. Takeover | Two interventions during the scripted coordinator test prevented stale input and discarded a pending worker response. Calc was reread and the completed document was not recreated. | [Takeover test](../workstation-requests.md#takeover-during-analysis), `npm run workstation:requests -- --handoff` |
| 7. Network | Real Firefox blocked offline access, loaded the allowed HTTPS example site, enforced a changed restriction and accepted standard public HTTPS. Local and infrastructure addresses were refused. | [Network verification](../workstation-network.md), `npm run workstation:network` reads example.org |
| 8. Account | The authenticated local fixture survived guest replacement. Cookies, local storage and IndexedDB stayed with the first employee. The generated secret did not appear in the checked logs or daemon data. | `npm run computer:private` |
| 9. Application | Text Diff opened, exported a comparison, persisted, then was removed without losing output. The v2 CSV operation resumed after approval and installation of Structured Data. | `npm run workstation:requests` and `npm run workstation:requests -- --legacy` |
| 10. Migration | A verified pre-change copy and trial protected the original. The same employee moved from Debian 12 to RunOrgs OS, then rolled back with file and hardware readback. | `npm run workstation:recovery` |
| 11. Recovery | A child daemon exited after real volume creation. Its replacement recovered one stopped home. Separate checks rejected tampered copies and restored a verified fallback. | [Daemon failure procedures](../workstation-recovery.md) |
| 12. Recommendations | 42 planner tests include different requirements under the same title, equivalent duties, unsupported software, invalid hints, absent models, conflicting settings and missing image capacity. | [Decision process](../workstation-planning.md), `npx vitest run src/workstations/plan.test.ts` |

The native tests use a disposable owner and scripted Playwright actions. The coordinator scenarios in `workstation-requests.mjs` use scripted worker replies, actual approvals, a real scheduler, Docker, application windows and output checks. They test whether the software carries out the operation. They cannot measure independent model accuracy.

## Final verification

- The [live end-to-end handoff](../computers.md#live-workstation-handoff) ran through the native UI and Hermes 0.17.0 with local Qwen3 4B Instruct. It took 98.1 seconds and five model calls. The final attempt preserved the owner’s new random edit in the handoff and Writer file, verified the application settings, checked identical saved bytes across restart and cleaned up. The operator was automated. An earlier setup error and two model-quality misses are recorded alongside the screenshots. Human review remains necessary.
- In the [live recovery checks](../workstation-recovery.md#live-recovery-and-idle-sleep), two abrupt daemon exits preserved the container, an unsaved Mousepad change and application inventory. Stale input was rejected. With two simultaneous first-wake requests the Alpine worker used one instance, went to sleep with a verified recovery point in 67.229 seconds and woke with a successful readback in 436 ms.
- TypeScript, ESLint and the production Electron build passed. Vite emitted its large-chunk warning. All 29 Playwright browser checks passed. These browser tests cover workspace behavior separately from the native tests.
- With local Chrome and Hermes enabled, Vitest passed 1,581 tests in 80 files. The one skipped opt-in [live adapter test](../../electron/runtime/adapters/live.test.ts) was then run twice with the same local model as the native test. Both attempts failed the alphabetical sorting assertion for both daemon adapters. Every turn completed, with the first question correct. The [older adapter comparison](RUNTIMES.md) records this same quality failure. No assertion was relaxed.

## Scope and provider development

The additive service metadata upgrade retains the previous employee key and preserves the original Debian 12 volume. The service stores a requested setup, a versioned resolution with a local image ID, observations from the running guest, resource history, and manifests for new points. Only the owner applies a changed configuration. This is separate from the workspace export. Keep a protected backup of the execution ledger and matching volumes. Verify backups before retiring old images.

For a provider implementation start with [ComputerProvider](../../electron/runtime/dockerComputer.ts) and the [shared command and capability types](../../src/runtime/computer.ts). Keep identity and storage independent from running instances. Require trusted image selection, typed commands, explicit leases, confirmed resource limits, safe shutdown, readiness probes, removal checks and isolated migration trials. Integrate capacity and observations with [the scheduler](../../electron/runtime/resourceManager.ts). Report unsupported capabilities explicitly. Re-run the failure, privacy, workload and rollback checks on the target host before offering it in the picker.

**Boundaries.** This preview supports trusted work on one execution host per service. Docker shares a kernel. The optional Kata selector requires external setup and VM verification. No managed cloud service, cloud spending, multi-host placement, Windows or macOS guest, RAM checkpoint or live OS migration is provided. Headless and legacy images stay offline. Storage thresholds are sampled. Snapshots are full local copies. The user must save unsaved app work before a confirmed shutdown. Credentials require private entry, and real provider sign-in, MFA and arbitrary browser session restoration are site-dependent.

Planning uses a deterministic catalog and can accept bounded hints from an approved brief. No new background model service was added. Application delivery covers reviewed image layers and curated user tools. Arbitrary marketplace packages, automated OS upgrades and unrestricted terminal commands from models are unsupported. Secondary workspaces run fixed validation operations against authorized copies. General-purpose additional interactive computers, synchronized shared mounts, per-company custom desktop themes, live cloud prices, advanced account rotation and automated fleet-wide policy rollout remain outside this implementation.
