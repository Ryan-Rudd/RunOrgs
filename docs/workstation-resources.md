# Workstation resources

The execution service schedules the employee computers it manages on one host. It measures the host, the Docker engine and each active workstation separately. Scheduling across unrelated Docker contexts or separate execution services requires a separate coordinator. Independent Docker clients can change available capacity outside this scheduler.

## What the numbers mean

| Reading | Source and units |
| --- | --- |
| Physical capacity | Logical processors and physical RAM from the execution host OS |
| Provider capacity | Docker engine processor count and MemTotal in MiB, including the Docker Desktop VM ceiling where applicable |
| Available memory | Linux MemAvailable, the larger of macOS free memory and the sum of free and inactive pages, or the OS free-memory lower bound |
| Pressure | macOS memory_pressure query or Linux full memory pressure stall average over ten seconds where available |
| CPU load | Host busy time from successive OS counters. Docker CPU percentage uses 100% per core |
| Memory in use | Docker stats working-set reading in bytes. The configured maximum is a separate value |
| OOM events | Docker's killed state and, when readable, cgroup v2 memory.events oom_kill count |
| Storage | Apparent file bytes in the employee home. Free space comes from the host temporary filesystem. This cannot establish free space inside a separate Docker VM disk |
| Reserved | Scheduling commitments for running or starting workstations and tracked maintenance. Limits constrain usage without preallocating the whole amount of physical RAM |
| Runtime | Elapsed time and allocation-weighted CPU and memory time. These measure assigned capacity over time, independently of utilization samples |

Look under **Computers** for the current limits, measurements, queue reason and recent history. The scheduler keeps up to 72 samples per private workstation key in the host's control database. At the usual five-second interval this represents about six minutes of active sampling. Maintenance, provider latency and stops can create gaps. Historical samples retain their timestamps and the allocation in effect when measured. No screen pixels, paths, credentials or document content enter this history. Host capacity probes are shared and cached for up to three seconds.

Storage is monitored. The Docker provider does not enforce a per-volume hard quota, so writes can cross a threshold between samples. Paid-provider prices are unavailable here. The local resource controller neither purchases infrastructure nor changes the selected provider.

## Scheduling and lifecycle

The scheduler checks the minimum of host and engine capacity, then reserves half a CPU and the greater of 512 MiB or 10% of that memory by default. The default host free-disk threshold is 1024 MiB. The safety policy also limits simultaneous starts to one and intensive workloads to three by default. An owner can adjust these margins. A change applies to subsequent admissions and increases. Existing sessions are not terminated to enforce a new margin.

The controller blocks new admissions on critical memory pressure, inadequate headroom or host CPU utilization at or above 96%. Elevated memory pressure prevents additional live memory growth. On macOS the pressure bands use the OS query's percentage below 15% and 8%. On Linux they use full memory stall averages above 0.5% and 2%. These are scheduling thresholds chosen by RunOrgs. Available host memory also constrains startup and memory growth.

Company active slots, CPU, RAM and storage apply in addition to host limits. Adaptive workstations can start between their approved floor and preferred settings when capacity is constrained. Fixed profiles require their configured size. A request too large for the provider or company receives a configuration error. A temporary shortage stays queued with an explanation.

Queue order incorporates configured priority, imminent assignment deadlines, recent full-size viewing or control, and one additional point for every 15 seconds waiting. Aging is unbounded, so a steady stream of new higher-priority requests cannot permanently overtake an older eligible request. Resource availability is still required. Idle reclamation is limited to workstations that pass the lifecycle and guest safety checks. A running process, unsaved document or active operation can prevent reclamation. A paused workstation can still hold resources. Stopping releases compute while retaining the private filesystem. No checkpoint of process memory is claimed.

## Adaptive limits

- Future workload hints include spreadsheets, builds, installations and media work. Where permitted, heavy work or repeated high readings for the same workload request additional capacity before execution. Direct guest applications without a corresponding hint still contribute measured demand.
- Automatic growth requires an adaptive policy. Exceeding preferred capacity also requires explicit burst permission. A legacy fixed configuration retains fixed limits. Company caps and host headroom take precedence over temporary increases.
- Three recent readings spanning at least eight seconds are required for reactive increases. Mean CPU use must reach 78% of the current limit with no reading below 60%, or each memory reading must reach 78% of its limit. A reactive step adds up to 0.5 vCPU or 256 MiB. Brief spikes are ignored. Normal adjustments have a 30-second cooldown.
- An owner boost requests the approved maximum, subject to headroom and a 60-second cooldown before automatic release. Six quiet CPU samples spanning at least 25 seconds can return extra CPU to the pool when control, viewing and intensive work no longer require it.
- Docker updates target the inspected container ID. A successful readback must show the same running container and the requested CPU and memory limits. Pending changes reserve the larger of current and requested allocations. An unverified update retains that conservative reservation until inspection. The manager never lowers memory live. Extra RAM capacity remains reserved until the next safe restart.
- Resource recommendations depend on observed CPU or memory pressure, OOM intervals, light use, storage growth, application failures, recurring waits or repeated boosts. Suggested size changes require owner review. Dismiss hides one kind for a day, keeping the configuration hides it for 30 days, and disabling a kind persists until restored. Utilization alone never changes guest OS or permissions.

## Controlled resource-pressure test

The following commands use a repository with installed dependencies. The second requires the locally built, native, unprivileged Debian computer image and a local Docker socket. It creates a disposable execution root and two private test identities, with one active slot and a maximum of 1.5 vCPU and 1,280 MiB for a running test guest. It uses a bounded 28-second CPU loop inside the disconnected guest, with no model or network request. It does not deliberately exhaust memory.

```sh
./node_modules/.bin/vitest run electron/runtime/resource*.test.ts electron/runtime/computers.test.ts
node scripts/workstation-pressure.mjs
```

### Observed test 5 result

One successful trial used Darwin 25.6.0 on arm64, 8 logical processors, 16,384 MiB physical memory and Docker Engine 27.4.0. Docker reported 8 CPUs and 7,837 MiB, leaving a scheduling budget of 7.5 CPUs and 7,053 MiB. The cached image was `runorgs-computer:1` with digest `sha256:d1e34b3206d4ed382ff47d1528e72570947bd18d138dada6e5ca1ae1a7131cc9`.

| Observation | Measured result |
| --- | --- |
| Host readings before load | 3,589 MiB estimated available memory, 39,148 MiB free disk, 79% CPU, normal pressure |
| Initial wake to ready | 799 ms, one sample |
| First owner input plus 720-pixel frame request | 202 ms, one sample |
| Contention | The second request waited because all company slots were occupied |
| CPU adaptation | Docker verified an automatic change from 1 to 1.5 vCPU after 15,748 ms |
| CPU samples during the exercise | 105.73%, 100.21%, 99.70%, 101.86%, 100.80%, 3.44% |
| Working-set samples in the same order | 130, 131, 126, 126, 125, 124 MiB |
| Owner interaction under load | 14 input and frame round trips. Median 24.5 ms, maximum 123 ms |
| Live memory update | Owner boost verified a change from 1,024 to 1,280 MiB |
| Integrity | Unchanged container ID, zero restarts, zero reported OOM kills and the same marker-file bytes |
| Host readings after load | 3,359 MiB estimated available memory, 39,001 MiB free disk, 30% CPU, normal pressure |
| Stabilization | Docker verified a return to 1 vCPU. The live memory limit stayed at 1,280 MiB |
| Queue recovery | The next employee started after owner release and the first computer's graceful stop |
| Service event-loop probe | 20 ms sampling resolution, 21 ms p95 and 47 ms maximum interval |
| Cleanup | Zero company reservations and both test homes and containers removed |

The interaction timing includes an acknowledged mouse move and a subsequent JPEG frame response. It does not measure a visually detected cursor change. This short exercise checks the scheduling, resizing and control path. It cannot establish a maximum safe fleet size, rule out all host instability, or demonstrate a speedup for a single-threaded application. The live memory increase was requested by the owner. Reactive memory demand, cooldowns, failure paths and reductions are separately exercised by controlled tests. Earlier preflight attempts encountered a restricted Docker socket and a CPU sample taken too soon after process startup. The host probe now measures over at least 350 ms before evaluating the first CPU reading.
