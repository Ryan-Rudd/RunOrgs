# Employee computer benchmarks

The [computer benchmark](../scripts/computer-benchmark.mjs) uses the [Docker provider](../electron/runtime/dockerComputer.ts) directly. Each run creates new, randomly named homes and checks the actual X11 desktop. The workload opens Mousepad, types and saves a unique file, reads it back, then moves the pointer and checks the cursor in each returned JPEG. This measures a local editing and viewing workload. Browser, LibreOffice and model workloads need separate sizing.

## Observed on Apple silicon

Apple M3, eight logical CPUs, 16 GiB RAM, macOS 26.6.2 and Node 24.7.0. Docker Engine 27.4.0 reported eight CPUs and 7,837 MiB inside its ARM64 VM. The shared image had ID prefix `69111a7738ff` and a reported size of 1,340,318,433 bytes. Host memory headroom started at 39%. Other work was running. Each row represents a single observation and cannot establish a ranking between profiles. The Developer profile requires 8,192 MiB, exceeding this engine's capacity.

**Ten concurrent desktops passed** at 0.5 vCPU and 512 MiB each. This was the largest tested batch. Five was the largest tested with Micro limits. Each group saved its own files and returned to zero running benchmark containers after shutdown. The harness verified zero residual benchmark volumes after cleanup.

### Lifecycle

Times in milliseconds cover the whole batch, from dispatch until the last desktop completes each step. The first JPEG is additional to boot time.

| Batch | vCPU / MiB each | Provision | Boot | First JPEG | JPEG after idle | Stop |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 Micro | 1 / 1024 | 18.30 | 460.97 | 83.26 | 14.28 | 1451.46 |
| 1 Standard | 2 / 2048 | 24.41 | 491.35 | 53.47 | 24.86 | 1505.54 |
| 1 Professional | 2 / 4096 | 21.52 | 384.29 | 19.61 | 22.43 | 1964.79 |
| 3 Micro | 1 / 1024 | 34.67 | 634.85 | 74.23 | 22.82 | 1770.12 |
| 5 Micro | 1 / 1024 | 69.90 | 654.45 | 72.76 | 33.16 | 1731.85 |
| 10 custom | 0.5 / 512 | 90.48 | 1333.15 | 177.16 | 59.11 | 2238.32 |

**Inactive storage.** Fifty empty home volumes took 827.94 ms to provision. One hundred took 1,441.30 ms cumulatively. Neither check found an active benchmark computer. These volumes had yet to receive their first login or user files.

**Recovery.** After the first Micro shutdown, `du -sb` reported 110,079 apparent bytes including the home directories. Taking an offline snapshot took 282.64 ms. Rebooting against the saved home took 394.60 ms. An offline restore took 651.88 ms and passed both file checks. These are full copies of a small test home. They provide no estimate for copying a populated browser profile.

**Hermes.** A separate genuine 0.17.0 worker initialized ACP, listed sessions and opened a new session in 1,931.11 ms. Sampled peak RSS was 182.73 MiB. Shutdown took 305.52 ms with zero remaining tracked resident memory. No model prompt was sent.

### Guest and host load

CPU and memory are totals across all guests in that batch. The host timer's baseline p95 delay was 1.12 ms with a maximum of 1.25 ms.

| Batch | Idle / active CPU, % | Idle / active memory, MiB | Host p95 / max delay during stream, ms |
| --- | ---: | ---: | ---: |
| 1 Micro | 0.12 / 80.02 | 112.2 / 133.6 | 1.14 / 1.91 |
| 1 Standard | 0.07 / 79.58 | 112.4 / 134.8 | 1.72 / 50.50 |
| 1 Professional | 0.05 / 75.23 | 112.3 / 135.1 | 2.09 / 62.23 |
| 3 Micro | 0.47 / 227.93 | 336.9 / 410.1 | 1.25 / 2.00 |
| 5 Micro | 0.25 / 381.56 | 565.0 / 678.4 | 1.03 / 1.71 |
| 10 custom | 1.34 / 485.10 | 1127.3 / 1368.6 | 1.86 / 8.00 |

### Full-resolution stress test

The harness requests frames as fast as each desktop can respond. These are direct provider measurements, independent of the app's viewer refresh rate. Latencies pool the inputs across the batch. Bandwidth is aggregate for each row.

| Batch | Verified frames | FPS each | Input acknowledgment median / p95, ms | Input to JPEG median / p95, ms | JPEG / base64 KiB/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 Micro | 321 | 80.14 | 2.58 / 3.54 | 10.35 / 12.72 | 5658 / 7544 |
| 1 Standard | 230 | 57.36 | 3.15 / 8.01 | 12.25 / 26.20 | 4051 / 5401 |
| 1 Professional | 181 | 44.96 | 4.01 / 11.14 | 16.68 / 33.97 | 3175 / 4233 |
| 3 Micro | 745 | 61.89 | 2.99 / 5.86 | 12.59 / 21.02 | 13110 / 17480 |
| 5 Micro | 1107 | 55.24 | 3.69 / 5.84 | 14.76 / 20.91 | 19502 / 26003 |
| 10 custom | 1021 | 25.34 | 7.51 / 21.51 | 31.79 / 64.28 | 17888 / 23851 |

Ten displays saturated nearly all of their combined five-core allowance. Use lower-resolution thumbnail requests for background displays and reserve full-size frames for the focused computer.

## Reproduce

Use a local Linux Docker engine or Docker Desktop on macOS. Install the repository's Node dependencies and build the [guest image](../infra/computer/Dockerfile). Run from the repository root on a quiet machine.

```sh
docker build -t runorgs-computer:1 infra/computer
node scripts/computer-benchmark.mjs
node scripts/computer-benchmark.mjs --all
node scripts/runtime-benchmark.mjs hermes
```

The default run measures one Micro desktop, shutdown and snapshot recovery. The full run adds 50 and 100 inactive homes, single-computer profiles and batches of 3, 5 and 10 desktops. Each active batch closes before the next. The harness reserves one Docker CPU and 1 GiB of Docker RAM and checks for at least 20% reported host memory headroom. If ten Micro limits exceed capacity it tries ten smaller desktops. A skipped row records the limiting condition. The final command runs a separate [Hermes ACP startup test](benchmarks.md#reproduce-the-measurements) with no inference.

Results are newline-delimited JSON on standard output. Cleanup targets the unique prefix printed on standard error. The harness checks for running benchmark containers and residual volumes. After a forced interruption, inspect that prefix before removing any leftover test resources.

## What the measurements mean

- **Provisioning** creates empty homes against an already built image. The 100-home time includes the first 50. The harness creates five at a time and verifies each volume by name without starting a desktop.
- **Boot** ends at provider readiness. The first frame measures an additional capture round trip. Idle frame time measures a new request to a running display after a quiet interval. Restart reconstructs a fresh session from saved files. There is no memory-image resume measurement.
- **Input** measures time to acknowledgment and time through receipt of the following full-resolution 1280 × 800 JPEG at quality 78. Each stream runs a serial input and frame loop for at least four seconds and five frames. Throughput includes cursor verification. Payload rates omit protocol overhead. These measurements exclude Electron rendering, owner lease negotiation and remote network transport.
- **Guest resources** are [Docker CLI samples](https://docs.docker.com/reference/cli/docker/container/stats/) summed over each batch. CPU at 100% corresponds to one core. Memory excludes inactive file cache. Each phase has one sample, so short peaks can escape measurement. **Host delay** measures time beyond a 20 ms Node timer interval, a proxy for host responsiveness.
- **Storage** measures the persisted home independently of shared image layers. After snapshot creation the test restarts, verifies the editor output, adds a marker and stops again. A restore passes only if the original file survives and the newer marker disappears. Stopping all benchmark containers releases their processes. The Docker VM, host cache and persistent storage can remain allocated.
