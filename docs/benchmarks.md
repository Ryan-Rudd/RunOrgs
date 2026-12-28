# Runtime benchmarks

The important distinction for sizing is how many people have an open process. A workspace with 100 sleeping employees kept **zero Hermes processes** open. The profile and queue cases each used a single Node process. Opening one real Hermes session took **3.92 seconds** on the test machine. One streamed Chromium session used ten resident browser processes at the idle sample.

## Reproduce the measurements

Run from the repository root with Node 24 and installed dependencies. The [benchmark utility](../scripts/runtime-benchmark.mjs) emits newline-delimited JSON on standard output. Each mode is optional. Without arguments it runs the database cases.

```sh
node scripts/runtime-benchmark.mjs database
node scripts/runtime-benchmark.mjs hermes
node scripts/runtime-benchmark.mjs browser
npm run build
node scripts/runtime-benchmark.mjs desktop
```

- **Database** creates test companies, employee profiles, execution records and conversations using the project's SQLite migrations. It closes both databases, reopens them and checks row counts and queue state.
- **Hermes** requires the [tested checkout](authentication.md#prepare-hermes) and its installed virtual environment. Set `RUNORGS_BENCH_HERMES` to its absolute path if different from `~/.hermes/hermes-agent`. Each process has its own temporary home, workspace and Hermes profile. The launcher receives an inert loopback endpoint and no real credential. It verifies ACP 1, an empty session listing and creation of a new agent session. It never submits a prompt.
- **Browser** needs a locally installed Chrome or Chromium. Each employee gets a fresh profile, an offline document at 1024 × 768 and a live JPEG stream. The script checks the first frame and closes the browser.
- **Desktop** requires a graphical session. It launches the local production bundles through Electron and waits for the welcome screen in a disposable profile. This is a startup probe, independent of provisioning a virtual desktop.

By default the script starts one worker or browser at a time. On an idle test host, opt into concurrent batches with the following command. The worker cohorts are 1, 5 and 10. The browser cohorts are 1 and 3. Each group closes before the next starts.

```sh
RUNORGS_BENCH_WORKERS=10 RUNORGS_BENCH_BROWSERS=3 node scripts/runtime-benchmark.mjs hermes browser
```

The utility needs access to numeric process information through `ps`. It checks available memory before concurrent batches and declines them below 20% reported headroom. The ten-worker batch also requires at least 15 GiB of physical RAM. These are safeguards for the test harness. The script supports macOS and includes a Linux accounting path that still needs validation. It does not support Windows process accounting.

## Measured on Apple silicon

One observation per row on an Apple M3 with eight logical CPUs, 16 GiB RAM, macOS 26.6.2 arm64, Node 24.7.0 and SQLite 3.50.4. Other work was running on the host, including a separate local model. Memory pressure varied substantially. Treat the results as observations of this machine under load. Repeat on your deployment hardware before increasing concurrency.

The standalone coordinator answered its first authenticated local health probe in **107 ms** and reported **66.7 MiB RSS** in a subsequent check. Run `npm run desktop` then `node scripts/test-daemon.mjs` to repeat that case with an empty profile. The script polls at 50 ms intervals, so startup is an upper bound with polling overhead.

| Sleeping employees | Create profiles and register, ms | Save workspace, ms | Reopen workspace, ms | Two SQLite files, KiB | Sampled peak / idle RSS, MiB | Startup CPU, ms |
| -----------------: | -------------------------------: | -----------------: | -------------------: | --------------------: | ---------------------------: | --------------: |
|                  0 |                             0.30 |               7.17 |                 1.34 |                   604 |                67.28 / 37.75 |              90 |
|                  1 |                             1.78 |               8.07 |                 1.70 |                   604 |                67.91 / 54.50 |              80 |
|                 10 |                             8.33 |               5.75 |                 1.61 |                   604 |                71.66 / 56.08 |             100 |
|                100 |                           115.48 |              26.77 |                 2.84 |                   732 |                60.97 / 26.75 |             410 |

Identity registration includes creating private employee directories and syncing the execution ledger. Database sizes exclude directories, temporary files and caches. All four idle samples recorded zero additional CPU time at the available resolution. The smaller resident set in the 100-person row occurred under memory pressure. It does not establish a reduction in the working set.

| Storage case                                                      | Work measured                                                                                                                                                    | Sampled peak / idle RSS, MiB | Startup / idle CPU, ms |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------: | ---------------------: |
| 100 jobs, 10 employees                                            | 20.45 ms to persist 100 job and audit pairs in individual transactions, averaging 0.204 ms per pair. Reopening the ledger and reading the snapshot took 0.80 ms. |                73.94 / 50.42 |                100 / 0 |
| 1,000 conversations, 50,000 messages, 100 employees, 10 companies | Workspace save and close took 523.00 ms. Reopen, reconstruction and validation took 148.77 ms. The workspace file occupied 20,873,216 bytes.                     |               164.48 / 42.45 |                700 / 0 |

The queue case measures direct [ledger](../electron/runtime/ledger.ts) storage overhead. It excludes scheduler dispatch, network transport, model latency and task completion. Reopen timings may benefit from the operating system's disk cache.

| Session                                            | Startup, ms | Sampled peak / idle RSS, MiB | Startup / idle CPU, ms | Close, ms |
| -------------------------------------------------- | ----------: | ---------------------------: | ---------------------: | --------: |
| One genuine Hermes 0.17.0 worker, ACP v1           |    3,915.37 |               135.66 / 10.53 |              2,370 / 0 |    863.77 |
| Google Chrome 159.0.8154.113, one isolated profile |    1,655.53 |              779.73 / 554.13 |            1,620 / 100 |    239.83 |

The [RunOrgs launcher](../electron/runtime/acpLauncher.ts) created one genuine Python agent. Its empty session lookup took 40.73 ms and the ACP `session/new` round trip took 823.09 ms. Both are included in worker startup. The browser's first JPEG was 20,165 bytes. The bench used synthetic business data, no model provider, no cloud resources and no external websites. Active inference and real website load remain unmeasured.

### How to read the numbers

The benchmark samples aggregate resident memory in each selected process tree approximately every 150 ms. Short peaks can escape sampling. Shared pages can count more than once, and compression or paging can sharply reduce resident memory. Startup CPU sums observed process CPU time through readiness. After a 750 ms settling period, a roughly 1.5-second interval measures additional idle CPU and ends with the idle RSS sample. A zero CPU delta means no change at the system counter's resolution. After shutdown, all completed cases had **0 MiB** resident among tracked process IDs at the 350 ms check. This verifies process exit. It cannot measure how much physical RAM the OS immediately returned to other applications.

In an earlier, separate test, five stock `hermes acp` CLI processes completed initialization and empty-session listing in 47.97 seconds, with 959.14 MiB sampled peak RSS. A ten-process CLI attempt exceeded its 60-second timeout and required forced cleanup. All ten processes exited. These CLI checks predated use of the constrained RunOrgs launcher and did not open agent sessions.

When the host reported 16% memory headroom, the guard stopped the three-browser case. A subsequent run after unloading the local model is shown below. No full virtual desktop was provisioned. The current harness allows 180 seconds for startup.

For this host, start with one active worker and one browser when running a local model. Keep other employees asleep and queue work until resources are free. The measured worker and browser cases ran separately. Recheck memory pressure and provider limits under a representative workload before raising either cap.

## Repeat with the local model unloaded

The isolated test model was unloaded from RAM before this series. The OS reported 71% available at the start of the worker and browser runs, and 64% at desktop startup. These are observed cold process launches with filesystem caches potentially warm. Batches opened actual concurrent ACP sessions, each with an empty session and no model invocation. Browser batches opened real Chrome instances and waited for the first frame. Desktop measured an empty Electron profile through the welcome screen.

| Process group | Batch ready / mean per process, ms | Peak / idle RSS, MiB | Startup / idle CPU, ms | Shutdown, ms |
| --- | ---: | ---: | ---: | ---: |
| Desktop | 1,050.30 / 1,050.24 | 515.63 / 511.38 | 1,010 / 10 | 452.14 |
| 1 Hermes worker | 1,599.52 / 1,599.49 | 181.80 / 181.80 | 1,280 / 0 | 281.76 |
| 5 Hermes workers | 1,820.70 / 1,806.77 | 915.91 / 915.91 | 8,570 / 0 | 472.52 |
| 10 Hermes workers | 3,009.73 / 2,918.40 | 1,823.78 / 1,823.78 | 19,850 / 0 | 758.90 |
| 1 Chrome session | 920.63 / 920.61 | 886.94 / 883.78 | 1,150 / 60 | 42.94 |
| 3 Chrome sessions | 1,332.98 / 1,146.37 | 2,657.52 / 2,643.42 | 3,890 / 120 | 68.45 |

All six groups measured zero remaining resident memory in the tracked processes after shutdown. The three browsers used 30 resident processes at the idle sample. No simultaneous ten-way model inference was measured. The [live desktop test](execution-report.md) used one local Ollama model, three sequential workers and a real document read. It completed in 34.04 seconds including startup, review controls, screenshots and cold reopen. This is a single end-to-end observation, unsuitable for a throughput guarantee.
