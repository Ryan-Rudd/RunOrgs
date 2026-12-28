# Installing and checking RunOrgs

**Release status** · RunOrgs is a source preview. A tested public installer, automatic updater and hosted account service are not available. Local use requires no RunOrgs subscription. This guide covers the source build, including what remains for a consumer installer.

## Start with a local check

Use a trusted checkout on a machine with a graphical desktop. The repository uses Node.js 24 for development and CI. Install that line with npm through your regular software administrator or the [Node.js distribution](https://nodejs.org/en/download). The check runs even before installing this project's packages.

```sh
node scripts/doctor.mjs
```

- **Blocked** marks a prerequisite for launching the desktop from this checkout. A fresh checkout will normally report missing packages and Electron.
- **Check** marks an optional capability or a step you can complete later. A missing model or Docker installation does not block the simulated demo.
- **Found** reports local metadata only. No detected tool has been executed. Setup still has to verify the selected runtime, model and actual service health.

For machine-readable output, use `node scripts/doctor.mjs --json`. Exit code 0 means the required local checks passed, 1 means a prerequisite was blocked, and 2 means inspection could not finish. The check launches no subprocesses. It makes no HTTP requests, probes no ports and never calls an installer, model, Docker service or cloud API. It does not print raw exceptions, environment values, usernames, hostnames or paths.

The checker reads local package metadata, launch markers, build file metadata, known executable locations, the search path and the default Hermes virtual environment's Python version metadata. Numeric versions are shown where available. It does not enumerate models, read workspace records or credentials, verify package content or certify that binaries are trustworthy. A custom runtime, managed checkout or nonstandard npm location can require separate verification.

## Install from source

After reviewing the repository and accepting dependency downloads, run the following in the project directory.

```sh
npm ci
node scripts/doctor.mjs
npm run build
npm start
```

Installation can download packages and binaries and run installation scripts. Build creates the renderer and the desktop main process, preload and background service. For source development, `npm run dev` starts the renderer and desktop together.

| Target  | What has been checked                                                                                                                   | If launch fails                                                                                                                                                                                             |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS   | Apple silicon development and local unpacked arm64 packages.                                                                            | Check the Electron runtime and re-run the source build. Do not bypass Gatekeeper or disable platform security.                                                                                              |
| Windows | The build config declares an NSIS target. Windows signing, installer behavior and clean-machine launch are unverified.                  | Use a supported Node installation in a graphical session. Install dependencies on Windows itself. Keep the workspace separate from any Linux environment.                                                   |
| Linux   | The build declares AppImage. CI on Ubuntu covers compilation and browser testing. A Linux desktop installer has not been verified here. | Use a graphical session with X11 or Wayland for the desktop. Investigate missing system libraries with the OS package manager. Use the [self-hosted service guide](../self-hosting.md) for a headless host. |

The preflight recognizes x64 and arm64 on these platforms. It checks the locked toolchain's Node range, npm override support, direct dependency versions, Electron launch metadata and, on Linux, a display setting. Prefer Node 24 even when another line satisfies those checks. A display variable alone cannot establish that a display server works. System libraries, architecture of individual downloaded binaries, disk quotas and native package execution still require a real build and launch. A build-only CI job can intentionally skip the Electron download. For desktop use clear that skip setting before installing dependencies again.

## Choose the lightest setup that meets the need

1. **Explore the demonstration** from the welcome screen for simulated work without model access, Git, Python, a container engine or real employee actions.
2. **Choose a live team** through Get started. Use an existing trusted Hermes checkout or review and approve the managed installation. Source verification requires Git. The installer needs network access and downloads a private copy of uv when missing on supported platforms. On macOS, approve Apple’s tools prompt if Git is missing. It fetches pinned Hermes 0.17.0 at revision `9259d1e5`, provisions private Python 3.11.15 and checks the actual worker. Existing environments need Python 3.11–3.13. A system Python alone is insufficient. [Runtime setup](../hermes.md) describes checkout verification and recovery.
3. **Verify a model** in an employee’s chat bar or set a company default in AI provider settings. For local inference, install a supported model in Ollama separately and select its exact model name. Verify it on the intended host. Connecting a paid provider can consume quota. [Employee runtimes](RUNTIMES.md) covers provider limits and the opt-in local worker. The doctor never starts a model download or validates access.
4. **Add browser work if needed.** The runtime checks standard Chrome or Chromium locations. Browser tasks can run without a persistent Linux desktop.
5. **Enable an employee desktop only if needed.** The current Apple silicon setup uses Docker Desktop with Linux containers. Install it separately after reviewing [Docker Desktop licensing for your organization](https://docs.docker.com/subscription/desktop-license/). A dedicated Linux host with Docker Engine is another option. Follow the [computer setup and proof](../computers.md) before enabling access. Building the image pulls dependencies. The default containers share the host kernel. Reserve them for trusted workloads.

The local desktop and a [self-hosted execution host](../self-hosting.md) remain distinct from [proposed managed hosting](../cloud.md). The owner-operated service stores execution state on the host. Back up that state separately. Current single-owner access does not establish multi-user isolation. No cloud resources, billing, managed backups or disaster recovery are activated by the doctor or by this guide.

## Update, recover and uninstall

1. Check the trusted project source and release notes manually. The desktop has no configured automatic update feed. Review version and migration notes before replacing any files.
2. Pause work, finish or stop employee computers, export the workspace from **Settings → Storage**, then quit the app and stop any background or self-hosted service. Make a protected, restorable copy of the full profile, execution state and separate computer volumes. The readable workspace export omits stored credentials. See [desktop storage and migrations](../../electron/README.md#local-storage-and-migrations) and [computer backups](../computer-storage.md).
3. Test the upgrade against an isolated copy. Desktop migrations run in order under SQLite transactions. Check company records, permissions, provider access and a harmless task before resuming. If migration fails, preserve the original data and consult [recovery guidance](../troubleshooting.md). Restore the matching backup and compatible application together. Avoid opening a newer database with an older build.
4. To uninstall, stop the app and any service or startup entry you enabled, revoke external sessions and grants, and remove the application or disposable source checkout using normal OS controls. Keep the profile, execution root and computer volumes until you have verified backups and chosen a retention policy. Remove only resources dedicated to this install. Other applications may depend on the same Node, Git, Python, Docker or Ollama installation.

## Packaging evidence and remaining work

A read-only Apple silicon inspection found about 4.9 MiB of renderer output and 3.6 MiB of bundled Electron code on disk. Two pre-existing unpacked arm64 application directories used about 312 and 314 MiB including Electron. Their app archives predated those build outputs. Both passed local `codesign --verify --deep --strict` and reported ad hoc signatures. Neither establishes Developer ID signing, notarization, installer verification or the behavior of the latest source. No app bundle was opened or distributed in that inspection. These measurements exclude model weights, the optional employee desktop image and user data.

The package configuration targets a macOS ZIP, Windows NSIS and Linux AppImage. Before public distribution, rebuild each target from the reviewed revision, verify publisher signatures and platform requirements, test clean install, upgrade, recovery and removal on each OS, then publish release checksums and a verified update channel. A provider-independent owner installer, guided installation of all OS dependencies and a complete upgrade backup flow remain open.

Run the dependency-free tests with `node --test scripts/doctor-test.mjs`. They cover missing and mismatched dependencies, unsupported versions and targets, incomplete Electron downloads, optional capabilities and redaction.

### Current local package check

A subsequent isolated build of this business workspace used `electron-builder --dir --publish never` for Apple silicon, with automatic identity discovery disabled. Its app directory occupied approximately 315 MiB. Deep and strict local signature verification passed. The package used an ad hoc signature. The build log reported skipped notarization. Application interactions in [verification](VERIFICATION.md) used isolated development builds. Public distribution still requires platform signing, notarization where applicable and packaged installation tests.
