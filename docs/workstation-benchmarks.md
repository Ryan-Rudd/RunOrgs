# Employee workstation measurements

The December 28, 2026 tests used local containers on an eight-core Apple M3 Mac with 16 GiB of memory, Darwin 25.6.0, Node 24.7.0 and an ARM64 Docker engine reporting 8 CPUs and 7,837 MiB. These are provider measurements on one machine. They do not measure the time to finish a Hermes assignment.

## Legacy desktop before and after

The original [desktop runner](../scripts/computer-benchmark.mjs) used the same Debian 12 image digest in both runs. It opened Mousepad, typed into a real file, saved it, verified the content, moved the cursor and checked its position in returned JPEG frames. Each column represents one 1 vCPU, 1,024 MiB computer. [Before](implementation/workstation-before.jsonl) and [after](implementation/workstation-after.jsonl) contain the raw samples.

| Measurement                         |   Before |    After |
| ----------------------------------- | -------: | -------: |
| Provision a new home                |    32 ms |    40 ms |
| Start through provider readiness    |   270 ms |   687 ms |
| Additional time to first frame      |   379 ms |   326 ms |
| Idle memory                         |  122 MiB |  122 MiB |
| Watched editor memory               |  144 MiB |  147 MiB |
| Input to frame, median              |  8.51 ms | 10.77 ms |
| Input to frame, p95                 | 11.64 ms | 23.06 ms |
| Frame samples in about four seconds |      377 |      236 |
| Graceful stop                       | 1,185 ms | 1,515 ms |
| Snapshot                            |   150 ms |   766 ms |
| Restore                             |   196 ms |   549 ms |
| Existing home restart               |   268 ms |   343 ms |

Most timings were slower in the second run. Host memory headroom also changed from 70% to 30%. The later implementation checks volume ownership, image identity and recovery integrity. This pair cannot distinguish the cost of those checks from host contention or cache state. Both runs recovered the saved file and removed all temporary containers and volumes.

### Concurrent legacy desktops after the change

The original runner started each cohort together. Each guest ran a lightweight editor and a continuous input and capture loop. Startup is elapsed time through the last provider-ready response. CPU and memory are sums across the cohort. P95 spans the pooled frames for each row.

| Desktops | Limit per guest, vCPU / MiB |    Start | Idle MiB | Active MiB | Active CPU | Frames per second per guest | P95 input to frame | Frames |
| -------: | --------------------------- | -------: | -------: | ---------: | ---------: | --------------------------: | -----------------: | -----: |
|        1 | 1 / 1,024                   |   687 ms |      122 |        147 |        82% |                        59.0 |              23 ms |    236 |
|        1 | 2 / 2,048                   |   517 ms |      122 |        152 |        84% |                        84.7 |              13 ms |    339 |
|        1 | 2 / 4,096                   |   678 ms |      122 |        145 |        82% |                        80.0 |              16 ms |    320 |
|        3 | 1 / 1,024                   | 1,161 ms |      368 |        448 |       243% |                        57.7 |              29 ms |    694 |
|        5 | 1 / 1,024                   | 1,680 ms |      619 |        744 |       252% |                        31.6 |              52 ms |    633 |
|       10 | 0.5 / 512                   | 3,226 ms |    1,235 |      1,448 |       403% |                        21.3 |              80 ms |    858 |

The 8,192 MiB configuration exceeded the engine's capacity and was skipped. The ten-guest run reduced each allocation to fit. Ten lightweight editor sessions do not establish capacity for ten simultaneous browsers, builds or agents. Fifty homes took 1.32 seconds to provision and 100 took 2.17 seconds cumulatively. Both checks saw zero running guests.

## New workstation method

The [offline runner](../scripts/workstation-benchmark.mjs) creates fresh, randomly named Docker volumes using the actual `DockerComputer` provider. Before each cohort it inspects the native unprivileged image and records aggregate external container CPU and memory. It checks available disk, a host memory headroom floor of 20%, one spare engine CPU and 1 GiB of spare engine memory after accounting for existing usage. The pair also requires background CPU below one quarter of the engine. No host directories, accounts, organization records, public websites or model services are used.

- **Start** measures elapsed time from provider start to a successful readiness response. All images are cached locally. **First frame** and **interactive** share the same start time. A graphical guest must return an 800-pixel-wide JPEG, then move its pointer and show it at the requested coordinates in a full-size frame. Idle samples begin after a two-second wait.
- **Office** opens a new document in Writer and a 128-row data table plus header in Calc. The runner checks each active window, sends keyboard input, saves the result and reads its OpenDocument XML. On restart it checks both files and reads the edited cell back through Calc. The second application can reuse the first LibreOffice process.
- **Browser** starts Firefox on a local HTML route list. A keypress must change the active window title. The runner sends further keys while capturing frames and verifies the final count. **Development** compiles three separate TypeScript projects and checks each emitted JavaScript file. The single-worker trial also opens a build in Firefox and verifies the calculated total in the window title. **Automation** groups and sums 20,000 CSV records and verifies both totals after restart.
- **Stop** measures the provider's graceful-stop path and checks container removal. The provider may force removal after its grace period. A restart is a new process using the saved home. No process memory or unsaved browser state is restored.

CPU percentages represent one logical core per 100%. Memory is a Docker usage sample during each workload, not an allocation or a measured peak. The cursor loop measures provider input through a returned frame. It excludes Electron rendering, physical display latency and remote transport. Input was automated and does not measure the time a human takes to intervene. The separate [image measurements](workstation-images.md#local-build-measurements) cover image size and build timing. No clean initial download was timed.

## New workstation results

The [31-row measurement log](implementation/workstation-benchmark.jsonl) preserves all three invocations, including both interrupted attempts. Each start record lists the exact image digest, bytes and installed app versions. Five unrelated containers were running in the background. Their sampled aggregate usage was about 335 MiB and 0.1–1.31% CPU before the cohorts. The host had about 35.7 GiB free on the volume containing its temporary directory. No other containers were modified.

### New private homes

Each row uses the fully completed trial for that configuration. Each graphical guest had 1 vCPU and 1,536 MiB. Alpine used 0.5 vCPU and 512 MiB. This fixed allocation supports a comparison of environments. It differs from the preset recommendations. There was one completed fresh-home trial per row, so these startup values are individual observations.

| Workstation                       | Provision |  Start | First frame | Interactive | Idle MiB | Idle CPU |
| --------------------------------- | --------: | -----: | ----------: | ----------: | -------: | -------: |
| RunOrgs OS for office work        |     73 ms | 919 ms |    1,285 ms |    1,470 ms |    115.3 |    0.36% |
| Ubuntu for browsing               |    125 ms | 747 ms |    1,055 ms |    1,165 ms |    126.8 |    0.07% |
| RunOrgs OS with development tools |     69 ms | 622 ms |      794 ms |      894 ms |    122.3 |    0.24% |
| Alpine                            |     67 ms | 389 ms |  No display |  No display |     16.2 |    0.13% |

Only one of the three completed graphical starts reached verified interaction in less than one second. The original Debian 12 runner timed provider readiness and the next frame separately, with a different allocation and workload. This is insufficient to attribute differences to the Linux release.

### Tasks and observation

| Workload                    | Verified result                                    |       Sampled MiB |       Sampled CPU |
| --------------------------- | -------------------------------------------------- | ----------------: | ----------------: |
| RunOrgs OS, watched desktop | 221 cursor checks in 2.1 seconds                   |             117.7 |             77.9% |
| Writer                      | Focused in 1,008 ms, typed and saved               |             315.3 |             35.9% |
| Calc                        | Focused in 814 ms, replaced and verified cell A1   |             374.9 |             24.0% |
| Firefox on Ubuntu           | First page confirmed keyboard handling in 1,990 ms |             486.7 |             53.6% |
| Development                 | Three builds in 950, 712 and 786 ms, median 786 ms |             263.6 |             99.7% |
| Alpine                      | 20,000 records grouped in 37 ms                    | No in-task sample | No in-task sample |

The automated cursor checks had 7.62 ms median and 8.75 ms p95 input-to-frame time at 1,280 × 800 pixels, JPEG quality 85. The uncapped loop processed 105 frames per second, about 9,693 KiB/s of JPEG data before transport encoding. This is not the normal application refresh rate. The developer preview verified the computed result in Firefox 1,277 ms after opening the built page. Three small projects provide too few samples for a useful build p95.

### Restart and persistence

Each stopped guest retained its private home. The provider removed the container after every completed stop. This establishes container-level release, without measuring the Docker VM's subsequent physical memory use. Home sizes are apparent file bytes reported after restart and verification. They exclude the shared image.

| Guest       | First stop | Restart through readiness | Restart through saved work check | Home bytes |
| ----------- | ---------: | ------------------------: | -------------------------------: | ---------: |
| Office      |   2,066 ms |                  1,037 ms |                         3,094 ms |    508,408 |
| Ubuntu      |   1,315 ms |                    622 ms |                         1,169 ms | 39,716,234 |
| Development |   1,756 ms |                    817 ms |                         1,455 ms | 20,023,706 |
| Alpine      |     335 ms |                    318 ms |                           399 ms |    182,817 |

The office check reopened Calc. The other three read back the saved HTML, compiled JavaScript or generated CSV. The final run found zero remaining benchmark containers and volumes for its unique prefix.

### Two employees under load

The completed pair started Ubuntu and a development desktop simultaneously. Verified input took 1,283 and 1,298 ms. Both browsers handled the local page. The first selections were confirmed in 2,190 and 2,210 ms. Their simultaneous usage samples totaled **969.9 MiB** and **111.5% CPU**.

In the mixed trial, the Ubuntu browser kept handling keys and returning frames. The developer left Firefox open and built three additional TypeScript projects in 980, 717 and 813 ms. The two samples totaled **1,030.6 MiB** and **129.7% CPU**. Total usage may exceed 100% across cores. One pair is the largest mixed workload measured. Neither the three-build sample nor the one paired trial estimates a production concurrency limit.

### Interrupted attempts

- The first Ubuntu trial reached verified desktop input at 886 ms. Firefox displayed its initial title, but the test could not confirm the first keypress. The runner now uses a repeatable route selection and waits for the page to confirm it. Reported browser timings include a 300 ms verification wait. The successful launches confirmed selection on their first attempt with this method.
- In the first paired trial, both browsers worked and used 965.3 MiB in total. The runner then failed to confirm that the second browser closed. The completed mixed trial deliberately kept the developer's preview open. It does not establish successful browser shutdown by keyboard shortcut.

The archive adds a run index and two interruption records from the command errors. Timings for the interrupted stages remain absent.

## Reproduction

Use a local Linux Docker engine or Docker Desktop with the [workstation images](workstation-images.md) already built and project dependencies installed. The runner never pulls an image. It creates temporary private volumes and removes only its own guests and volumes.

```sh
node scripts/workstation-benchmark.mjs
node scripts/workstation-benchmark.mjs office
node scripts/workstation-benchmark.mjs ubuntu development alpine pair
```

Run the first command once for the full suite. The last two illustrate subsets. The original Debian 12 comparison used `node scripts/computer-benchmark.mjs` before the changes and `node scripts/computer-benchmark.mjs --all` afterward. To compare builds, retain the raw lines from standard output, including skips, and record any errors separately. The runner sends progress to standard error.
