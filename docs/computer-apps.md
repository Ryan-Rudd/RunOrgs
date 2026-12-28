# Offline desktop applications

Start the employee computer, open its focused view and **take control**. Under **Settings → Applications**, choose **Install** for an optional app, then **Open**. Save your work and close the window before choosing **Remove**. Removal prevents future launches from the catalog and leaves saved files alone. A window already running can continue until closed.

The base image supplies Firefox ESR, LibreOffice Writer, Calc and Impress, Thunar, Mousepad, Galculator, Evince, Xarchiver and the Xfce screenshot tool. The inventory reads their Debian package versions, maintainers and installed-size estimates. These packages stay with the image. An operator updates them by rebuilding the trusted image and restarting the computer. The guest does not check external package repositories for newer releases.

## Optional apps

| RunOrgs app     | Use                                                                                                                                 | Output                                                        |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Image Tools** | Select a PNG or JPEG. Rotate, mirror, convert to grayscale or reduce the dimensions by half. Reset returns to the image you opened. | A fresh PNG in Pictures, without the original metadata.       |
| **Text Diff**   | Select an original file and a revised file. Review additions and deletions, swap the inputs or export the changes.                  | A unified diff in Documents. The app never applies the patch. |

Both apps use the employee's display and files. The picker lists up to 1,000 matching regular files directly inside Documents, Pictures, Downloads, Shared, Projects, Work and Desktop. Nested folders, hidden files, links and other users' files are excluded. Click a row or use the arrow keys and Enter. Press F5 to refresh after adding files, or Escape to close.

- **Image Tools** accepts up to 4 MiB and 8 million pixels. Press R to rotate clockwise, M to mirror, G for grayscale, H for half size, U to reset and S to save. If the output exceeds 4 MiB, use Half size before saving.
- **Text Diff** accepts UTF-8 text with common document, data and source extensions. Each input can contain up to 256 KiB, 3,000 lines and 4,096 characters per line. Press A or B to choose the target, X to swap and C to clear. Page Up and Page Down scroll, the left and right arrows pan, and S saves a diff when the inputs differ.

Files open into memory. Reselect a source after an external edit. An unsaved change disappears when its window closes or the desktop shuts down.

## What the catalog controls

The [image recipe](../infra/computer/Dockerfile) includes the [first-party application sources](../infra/computer/bundles/) and a shared display and file picker library. The [guest manager](../infra/computer/apps.py) accepts two fixed identifiers, `image-tools` and `text-diff`. It accepts no package names, paths, shell commands, download URLs or installer scripts from the caller. The desktop service requires an active owner lease for app installation, launch and removal.

Install copies the approved source into `/home/employee/.runorgs-apps` on that computer's persistent volume. The copy is replaced atomically. Launch compares the bytes to the read-only image and runs only an exact match with isolated Python. A missing, altered or linked script cannot launch. A differing copy requires an update through the catalog. An update replaces the managed file with the image copy. If a link blocks access to the catalog, inspect the offline home before restoring it from a known-good backup.

The displayed optional version and size describe the bundled app script. Its size is the per-home payload in bytes. Shared libraries, desktop image layers, saved outputs and filesystem allocation are excluded. Update status compares the local copy with the bundle in the current image. It cannot indicate whether a newer image exists upstream.

The installer needs neither a network connection nor elevated privileges. A clean build of the base desktop still uses Debian repositories. The shared image and execution host must be trusted. Both apps run as the employee and share that employee's X11 display. File picker rules and the catalog constrain the managed workflow. They do not isolate applications from other processes running under the same guest account. Only open files appropriate for that employee. Use a stronger isolation boundary for untrusted code or sensitive data.

## Verify with disposable desktops

Use Node 24 and a local Docker Unix socket. After building the trusted image, run the test on the execution host.

```sh
npm run computer:build
node scripts/computer-apps.mjs
```

The [test](../scripts/computer-apps.mjs) selects the existing local image, disables guest networking and uses one temporary Docker volume across three separate containers. It creates synthetic files, launches real X11 windows through the command bridge and sends keyboard input. It checks the rotated PNG's dimensions and pixels, the exported diff, both launches after restart, rejection of modified code, repair, persistent removal, retained files and link rejection. The test removes its containers and volume on exit. It covers the guest bridge independently of the Electron UI, owner authorization and employee approval workflow.

## Distribution

Image Tools, Text Diff and the shared window code are original RunOrgs sources under the [project license](../LICENSE). The desktop uses separately packaged Debian software including Python, Pillow, Python Xlib, Xvfb and DejaVu fonts. Keep the exact image's package notices and review each component's redistribution terms before shipping an image. The desktop's JavaScript inventory excludes operating system packages. Inspect the image's `/usr/share/doc/<package>/copyright` files and the [distribution guidance](licensing.md).
