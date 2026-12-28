# Recurring work and reliability checks

Observed December 28, 2026 UTC on an eight-core arm64 Mac with 16 GiB RAM, Darwin 25.6.0 and Node 24.7.0. Two complementary checks exercise [the coordinator](../../electron/runtime/coordinator.ts). G uses a genuine local model, process restart and desktop. K uses a deterministic in-process adapter to measure control-service behavior at several identity counts. Neither test uses a personal organization, a provider credential or a paid endpoint.

## G — Recurring receiving reports

[The recurrence script](../../scripts/competitive-recurrence.mjs) builds the daemon and local client in a fresh temporary directory. It requires the trusted Hermes checkout at `9259d1e5dacbaae8f6692d9e910c190e64f234a9`, a running loopback Ollama server with `qwen3:4b-instruct` locally installed and the existing `runorgs-computer:1` image on a local Docker engine. It does not install dependencies, pull an image or start a model server.

```sh
RUNORGS_TEST_HERMES="$HOME/.hermes/hermes-agent" \
RUNORGS_TEST_OLLAMA=http://127.0.0.1:18756 \
node scripts/competitive-recurrence.mjs
```

One synthetic receiving clerk is assigned a 60-second responsibility with missed occurrences coalesced to one. The prompt requests a Writer report using the order saved in the employee profile. It contains neither order number nor quantity. The employee requires a desktop for assignments while hardware follows an automatic power policy. One vCPU, 1,024 MiB and a one-minute idle timeout are configured. The desktop uses a private home volume and has networking disabled.

1. The daemon starts work on the due timer. Hermes proposes a document. The test checks the scheduled job, selected runtime, employee, attempt, exact filename, order reference and carton count before acting as the owner to approve that internal file only. It repeats the same decision and requires rejection.
2. The service starts the Linux desktop and saves an ODT using LibreOffice Writer. The test reads the actual guest file, opens its ZIP container and checks the order number and carton count in `content.xml`.
3. After the first report the test changes the pending order in the employee profile, then shuts down and relaunches the daemon. It verifies a new service session, the same schedule ID and the next due timestamp. It sends no new organization sync, provider configuration, wake or job submission after restart.
4. The second report must reflect the changed order. The document directory must contain exactly the two expected ODT paths. The test removes the schedule and waits for automatic idle shutdown and a restore point, then removes the disposable computer and its storage.

The review decision is a scripted owner check. The model writes both proposals. Context restoration here means the saved organization and employee profile survived restart. The two occurrences use independent conversations. This exercises approved local file creation. It provides no guarantee about external effects if a process dies between a remote operation and its receipt.

### Observed result

The final run passed with Docker 27.4.0, Hermes 0.17.0 and Qwen3 4B Instruct Q4_K_M, local model digest `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0`.

| Occurrence | Verified Writer file | Expected quantity found | Dispatch delay | Reported tokens | Duplicate approval |
| --- | --- | ---: | ---: | ---: | --- |
| Before service restart | WREN-418.odt | 18 cartons | 632 ms | 1,160 | Rejected |
| After service restart | TERN-902.odt | 32 cartons | 576 ms | 1,157 | Rejected |

The ledger recorded two calls, two approvals, 2,317 tokens, two completed jobs and zero remaining workers or queued jobs. Across 266 state requests the slowest daemon snapshot took 18.08 ms over the local socket. The broker recorded 71 seconds of computer usage. The second idle shutdown and automatic restore point were observable 67.10 seconds after removing the schedule.

An earlier run passed both document checks but cleanup attempted to terminate storage immediately after the display reported stopped. The broker still had a snapshot in progress and refused termination. The two synthetic volumes were identified by their creation timestamps and report files, then removed. The harness now waits for the automatic restore point and retries the specific busy response. The repeat completed cleanup and exited successfully.

## K — Identity scale, dispatch and recovery

[The reliability harness](../../scripts/competitive-reliability.mjs) builds an isolated current-source bundle with the repository's installed esbuild. Run from the repository root with Node 24 and installed dependencies.

```sh
node scripts/competitive-reliability.mjs
node scripts/competitive-reliability.mjs --sizes 10,25,50,100,150,250 --soak-seconds 65
```

Each size uses a fresh Node child, independent SQLite files and synthetic employees. The real coordinator creates the identities, compiles assignments, checks limits, leases work, settles the budget ledger, updates snapshots and closes storage. The test adapter waits 30 ms and returns a fixed acknowledgement. Its route metadata enables a local estimate of one synthetic cent per turn. No network request, model process, token, charge or desktop is used in K.

The script submits one job per identity plus one over-budget probe. It enforces a daily limit at half the size, waits for all active leases to finish, closes the coordinator and opens a new one on the same database. It verifies the session changed, then replays every request ID, including queued and completed requests. It increases the daily count limit while retaining the strict company budget. The extra request must be held before adapter invocation. The harness checks the exact estimated spend, zero outstanding reservations, zero duplicate calls and one attempt per completed job. It cancels the intentional hold and checks that no queue, active lease, partial output or worker remains.

### Measurements

Cold start includes loading the coordinator bundle and provisioning employees. It excludes bundling, process startup and Electron. Idle sampling runs three ticks over approximately 750 ms. CPU uses process user plus system time divided by elapsed time, with 100% representing one fully occupied core. RSS covers the Node child. Active RSS is sampled at dispatch ticks. Disk counts logical file bytes including SQLite journals when present.

| Identities | Start ms | Idle CPU % | Idle RSS MiB | Active CPU % | Peak active RSS MiB | Active disk bytes | Closed disk bytes |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 66.73 | 1.94 | 106.88 | 55.79 | 113.83 | 1,119,016 | 290,816 |
| 25 | 70.61 | 2.09 | 101.16 | 43.91 | 116.95 | 2,424,648 | 434,176 |
| 50 | 80.33 | 1.92 | 109.02 | 39.22 | 118.70 | 4,356,088 | 667,648 |
| 100 | 99.83 | 1.98 | 110.08 | 37.96 | 118.56 | 5,123,552 | 1,183,744 |
| 150 | 124.05 | 1.78 | 109.30 | 38.55 | 116.61 | 5,701,232 | 1,683,456 |
| 250 | 158.43 | 1.81 | 109.63 | 39.29 | 135.56 | 6,696,536 | 2,711,552 |

The 250-identity case includes its extra observation in the closed disk count. On the shorter cases RSS immediately after database close ranged from 107.73 to 118.69 MiB. Node retains allocations for reuse. The harness checks explicit lease and worker release, exits each child and deletes its temporary state. It does not require the heap to shrink immediately.

Queue wait runs from job creation to dispatch. Throughput includes submissions, the pause at the daily cap, reopening storage and replay. The coordinator is ticked on an accelerated loop with a 10 ms wait. The production daemon uses a 500 ms timer. These rates describe this harness and cannot predict the rate of model inference, computer tasks or desktop interaction.

| Identities | Restored queue | Reopen ms | Wait p95 ms | Completed/s | Snapshot p95 ms | Longest tick ms | Max timer lag ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 6 | 3.37 | 154 | 49.13 | 0.25 | 41.50 | 32.04 |
| 25 | 14 | 3.62 | 254 | 73.00 | 0.33 | 39.91 | 30.49 |
| 50 | 26 | 2.92 | 528 | 83.55 | 0.78 | 39.70 | 30.30 |
| 100 | 51 | 3.02 | 1,035 | 87.70 | 0.85 | 39.22 | 29.88 |
| 150 | 76 | 3.79 | 1,543 | 88.13 | 1.34 | 43.82 | 36.36 |
| 250 | 126 | 4.27 | 2,681 | 85.59 | 2.02 | 40.66 | 75.20 |

Across these six cases **585 of 585 authorized jobs completed**, with zero failures (0%), zero duplicate executions on 591 repeated submissions and six intentional budget holds. Peak concurrency was four test-adapter workers in every case. All six recovered the expected pending jobs after reopening storage. Each reached its cap of one estimated cent per allowed job. No real money was spent.

The snapshot measurement covers an in-process full state read. Timer lag measures event-loop delay during dispatch. Neither includes the renderer, frame timing or user-perceived responsiveness. Queue wait includes work intentionally deferred across restart. A short idle window and a handful of snapshot probes are useful for regression triage. They cannot establish a steady-state capacity target.

### Longer observation

`--soak-seconds` adds a continuous observation to the final size only, retaining the same organization and database. It queues one task every 15 seconds, checks for disk headroom, reopens the coordinator every fourth result and resubmits the same ID to check deduplication. It emits JSON lines with elapsed time, completion count, RSS and disk usage. The default is zero added seconds. `--workers` accepts 1–16 and `--sizes` accepts comma-separated counts between 2 and 500.

```sh
node scripts/competitive-reliability.mjs --sizes 100 --workers 4 --soak-seconds 3600
```

The observed extension lasted **65 seconds** at 250 identities. Five additional jobs completed, with one coordinator reopen and zero duplicate executions. At the end of the extension the process used 69.23 MiB RSS and the open database directory contained 2,905,104 bytes. The hour-long command is an example. No seven-day or thirty-day availability claim follows from these tests. Further checks should cover abrupt failure during an external write, UI responsiveness under load, multiple physical machines and a sustained real-model workload.
