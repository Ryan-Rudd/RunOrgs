# Workstation images and software

**Build the variants that match the work.** The desktop is a containerized Linux workspace, with the distribution named in [the environment registry](../src/workstations/environments.ts). The employee keeps a private home volume when compute stops. Operating system packages belong to the selected image.

## Build and check a local installation

Use a native Linux Docker engine or Docker Desktop with Linux containers, BuildKit, a local Unix socket and the repository's Node dependencies installed. The build needs access to the base image registry, distribution mirrors and, depending on the variant, Mozilla APT and npm. Ordinary work on a provisioned computer can run offline.

```sh
# Typical office desktop, developer workstation and headless worker
node scripts/workstation-images.mjs runorgs runorgs-development alpine
node scripts/workstation-verify.mjs runorgs runorgs-development alpine

# Alternatively, build and check all nine v2 variants
node scripts/workstation-images.mjs all
node scripts/workstation-verify.mjs all
node scripts/workstation-verify.mjs --launchers runorgs-media ubuntu-media
```

Each build prints its local image ID, architecture, byte count and elapsed milliseconds. Each check uses disposable homes and records only synthetic examples in `qa/workstation-images`. Checks create real containers and can take several minutes. They run one at a time and remove only their own test computers. The original `npm run computer:build` recipe still targets Debian 12, `runorgs-computer:1`. Building v2 does not replace that tag. Keep the maintenance image available for [recovery](workstation-recovery.md).

| Build selector                              | Distribution and included software                                                                                                                                                                                           |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `runorgs`                                   | RunOrgs OS, a customized Debian 13 Slim desktop. Openbox, XFCE panel, Thunar, XTerm, clipboard, Firefox ESR, LibreOffice Writer, Calc and Impress, Mousepad, PDF viewer, archives, calculator, screenshots and Python.       |
| `ubuntu`                                    | Ubuntu 24.04 LTS desktop with the same application categories. Firefox ESR comes from [Mozilla's signed APT repository](https://support.mozilla.org/en-US/kb/manually-install-firefox-linux). No Snap or systemd dependency. |
| `runorgs-development`, `ubuntu-development` | Desktop plus Git, Node.js, npm, TypeScript, Python virtual environments, C/C++ build tools, Make, SQLite and the PostgreSQL client.                                                                                          |
| `runorgs-data`, `ubuntu-data`               | Development image plus pandas, NumPy and Matplotlib.                                                                                                                                                                         |
| `runorgs-media`, `ubuntu-media`             | Desktop plus Inkscape and FFmpeg. Media and development currently require different images.                                                                                                                                  |
| `alpine`                                    | Alpine 3.22 with Python and the built-in Structured Data worker. Offline, musl-based, no X server, browser or graphical takeover. Use a desktop image for glibc-dependent tools.                                             |

The selector `runorgs-development` maps to `runorgs-computer:runorgs-development-v2`. All nine follow that convention. Image selection checks host architecture, available digests, application requirements and conflicts. The data image can satisfy a developer request when policy allows the additional packages. See [planning and compatibility](workstation-planning.md).

## Software lifecycle

The [application catalog](../src/workstations/catalog.ts) describes capabilities and dependencies. Bundle names include General business, Software development, Data analysis, Marketing, Sales, Finance, Research, Design and Automation. A bundle selects local tools. Account access, paid licenses, website permissions and external connections still require separate setup. Browser automation packages, notebooks and proprietary desktop software are outside these images.

- **Base and role packages** are installed by the [reviewed build recipe](../infra/computer/Workstations.Dockerfile) as immutable image layers. The base images use digest pins. TypeScript uses a fixed tarball version and an integrity check. APT and APK resolve packages when their layers are built, so a fresh build can produce a different digest. Preserve the approved image for exact restoration. Tag names alone cannot pin package versions.
- **Verification** runs [offline probes](../infra/computer/manifest.py) during the build, including program discovery, library resolution, version checks and imports. The resulting application records live in `/opt/runorgs/manifest.json`. At startup, desktop images test real input and frame capture before acknowledging readiness. The [guest health check](../infra/computer/health.py) checks executables, add-on integrity and session activity. Readiness cannot attest to an external login or every feature of a GUI application.
- **Local add-ons** are Image Tools, Text Diff and Structured Data. The legacy image has only the first two. The trusted installer writes verified bundle contents under the employee's home without root privileges. Reinstallation replaces a stale copy. Changed copies cannot launch. Uninstalling leaves output files intact. Alpine includes Structured Data in the base image. See [approval and continuation](workstation-requests.md).
- **Upgrades and removal** of system packages require another approved image. Back up the computer first, keep the old image and home recovery point, review the changed plan and test the replacement. Rebuilding an in-use tag changes its digest and can block a subsequent start until reviewed. A home backup by itself cannot restore a missing system image.
- **Idle shutdown** is conservative. Ordinary application windows and unknown background processes veto automatic stop. Unsaved-title markers are hints. A title cannot establish that changes were persisted. Save work before stopping or changing the computer. The guest reports recognized application IDs instead of window titles.

All v2 guests use UID 1000, a read-only root filesystem, a private employee home and disposable temporary storage. A guest has no Docker socket or direct external interface. See [network configuration](workstation-network.md) for the HTTPS relay and [Mozilla AutoConfig](https://support.mozilla.org/en-US/kb/customizing-firefox-using-autoconfig) for the browser policy mechanism. A workstation container shares the execution host's Linux kernel. Do not treat it as a separate physical machine.

## Boundaries for employee requests

A software request can use only the operations authorized by the [broker](../electron/runtime/software.ts). No raw installation command, script URL, shell option or host path can be supplied to these operations.

**TypeScript** creates a new private project with Git metadata, source, a package manifest, a compiler configuration and `dist/index.html` plus compiled JavaScript. The [compiler bridge](../infra/computer/compiler.cjs) accepts one source file and the image's standard TypeScript declarations. It cannot resolve user packages or project plugins. It runs offline without executing the supplied source, HTML or npm lifecycle scripts. Inspect any generated content before opening it. The project is a local artifact. No repository is pushed and no website is deployed.

**Structured Data** groups a UTF-8 CSV by one column and totals another with decimal arithmetic. Files must be directly under Documents, no more than 4 MiB, with unique headers, at most 128 columns and at most 50,000 data rows. Group names must be printable text. Formula-style prefixes are rejected. Amounts accept a leading minus, up to 14 whole digits and up to eight fractional digits. The output must be a new file. The action returns a file path and group count, excluding raw data rows.

## Local build measurements

The December 28, 2026 build used an arm64 Apple M3 host, Docker Engine 27.4.0, 8 virtual CPUs and 7,837 MiB available to Docker. Distribution images were already local before the package-layer measurements. Initial registry download time was not recorded. Times below are individual BuildKit step durations including package downloads and installation, one sample each. Some stages ran concurrently, so summing the rows would be misleading. See [runtime benchmarks](workstation-benchmarks.md) for startup and interactive performance.

| Package step                                |            Debian 13 | Ubuntu 24.04 |
| ------------------------------------------- | -------------------: | -----------: |
| Mozilla archive setup                       | Distribution package |        8.8 s |
| Desktop packages                            |               46.2 s |       41.8 s |
| Development packages                        |               15.3 s |       24.8 s |
| Data packages, incremental over development |               23.3 s |       26.9 s |
| Media packages, incremental over desktop    |               17.5 s |       16.9 s |

The shared TypeScript preparation took 3.1 seconds. Alpine package setup took 1.9 seconds. The following separate rebuild reused those layers and updated the guest code. The timings include local image inspection. The image sizes reported by Docker share layers and do not represent incremental disk usage or compressed transfer sizes.

| Variant             | Local image ID prefix |         Bytes | Rebuild with package layers cached |
| ------------------- | --------------------- | ------------: | ---------------------------------: |
| RunOrgs OS          | `49d7ed826bbc`        | 1,364,943,865 |                            1.203 s |
| RunOrgs development | `74bb89148363`        | 1,830,942,497 |                            1.483 s |
| RunOrgs data        | `79f6bcef66dc`        | 2,258,254,254 |                            2.605 s |
| RunOrgs media       | `9796127a4a88`        | 1,594,015,522 |                            0.836 s |
| Ubuntu              | `d0e882b6a337`        | 1,351,714,054 |                            0.950 s |
| Ubuntu development  | `c11a36eb75f4`        | 1,826,627,675 |                            1.278 s |
| Ubuntu data         | `63acd43770dc`        | 2,202,260,491 |                            1.697 s |
| Ubuntu media        | `3bffb5a11fb0`        | 1,575,799,965 |                            0.753 s |
| Alpine              | `069c0d19aea0`        |    53,200,135 |                            0.721 s |

## What the real guest checks cover

The [image verification script](../scripts/workstation-verify.mjs) uses the production Docker adapter and tests each selected guest with synthetic files. It checks inventory against the catalog, UID, private volume, no direct network, recreation with the same home, a different container ID and stopped compute. Desktop checks use 1 vCPU and 1,536 MiB. Alpine uses 0.5 vCPU and 512 MiB. These are test limits. They are separate from the automatic hiring profiles.

All nine images in the table passed the final run. All eight desktop variants displayed a local Firefox page, created Writer and Calc files, read back the exact spreadsheet rows, and passed clipboard, input and frame checks. Both data variants plotted a pandas series with NumPy and Matplotlib. Both media variants exported PNGs using FFmpeg and Inkscape.

The separate `--launchers` check verified real application windows for Image Tools, Text Diff, Thunar, XTerm, Mousepad, Calculator, Xarchiver, Document Viewer, Screenshot, Impress and Inkscape on both media variants. The check confirms launch only. It does not exercise every format, codec or editor function.

Earlier trials exposed an npm configuration collision in the isolated compiler environment and a Docker process-list query missing the PID column. The corrected runs used separate npm configuration paths and requested PID and process name. The Firefox website test also required a managed preference to prevent a dummy extension from triggering the relay's encrypted-hello rejection.

| Scenario                   | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2. Build a TypeScript site | RunOrgs and Ubuntu development guests initialized Git repositories, compiled a typed source file, displayed a title set by that compiled JavaScript in Firefox, rejected invalid types and path references, created Python virtual environments and retained source, HTML and JavaScript across recreation. Both used Node.js 24.24.0, npm 11.21.3 and TypeScript 5.9.3. Git reported 2.47.3 on RunOrgs and 2.43.0 on Ubuntu. |
| 3. Process structured data | Alpine ran without X, XFCE, Firefox or a session bus. It rejected desktop and optional GUI operations, added 0.10 and 0.20 to produce 0.30, rejected a linked input, attempted overwrite and unsafe group field, retained the output across recreation and released compute.                                                                                                                                                  |
| 9. Install an approved app | The desktop verified Structured Data, opened its CSV Preview window, refused idle sleep with that window open, accepted Escape and computed group totals. On recreation it recognized the installed copy, rejected a deliberately changed copy, repaired from the trusted bundle and then uninstalled it. The data remained.                                                                                                  |

The separate [employee requests exercise](workstation-requests.md) covers the execution coordinator and owner decision path. The matrix uses hardcoded QA inputs, no model or real customer data. The browser fixture loads from the employee's local test project. External website access is tested [separately](workstation-network.md). Only arm64 was exercised here. The amd64 build targets require a native test on that architecture.
