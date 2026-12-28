# Employee computer technology choices

[Image recipe](../infra/computer/Dockerfile) · [Hermes compatibility](compatibility.md) · [AWS integration](aws.md) · [Licensing](licensing.md)

**Use the Docker provider for trusted workloads within a single administrative boundary.** [Docker Desktop on Apple silicon](https://docs.docker.com/desktop/features/vmm/) runs Linux containers in a shared VM. On a Linux server, [Docker Engine](https://docs.docker.com/engine/security/) relies on the host kernel. Each employee needs a separate home and display. Everyone on the same engine still trusts the kernel and daemon administrator. Keep daemon access out of the desktop image.

One image recipe serves both hosts. Build for the host architecture. Keep the employee home outside the container's [writable layer](https://docs.docker.com/engine/storage/volumes/). Stopping releases employee processes while the host runtime can remain resident. Saved files and profiles can survive restart. Unsaved edits, running applications and expired website sessions cannot be assumed to survive.

## When stronger isolation is required

For untrusted code, sensitive accounts or mutually untrusted tenants, require an independently managed VM boundary per employee. Block the workload if that boundary is unavailable. The options below are design comparisons, with no performance or deployment claims.

| Candidate | Fit and cost |
| --- | --- |
| [Apple Virtualization.framework](https://developer.apple.com/documentation/virtualization/running-gui-linux-in-a-virtual-machine-on-a-mac) | Preferred native Mac option for a separate ARM64 Linux guest. Requires an [entitled process](https://developer.apple.com/documentation/virtualization/adding-the-virtualization-entitlement-to-your-project), guest boot image, disk lifecycle and a guest control channel. |
| [Linux KVM](https://docs.kernel.org/virt/kvm/api.html) with [QEMU](https://www.qemu.org/docs/master/system/introduction.html) | Preferred Linux VM starting point for broad device support. Requires access to `/dev/kvm`, restricted device configuration and guest patching. Review [QEMU's GPLv2 and component licenses](https://www.qemu.org/docs/master/about/license.html) before shipping binaries. |
| [Firecracker](https://github.com/firecracker-microvm/firecracker) and [Cloud Hypervisor](https://github.com/cloud-hypervisor/cloud-hypervisor) | Firecracker's minimal device model suits an in-guest virtual display. Cloud Hypervisor offers virtio and hotplug. Both KVM paths require host hardening, guest provisioning and a streaming agent. Measure full desktop startup including browser launch before choosing by VM boot time. |
| [Podman](https://docs.podman.io/en/latest/markdown/podman-machine.1.html) | Rootless operation is attractive. macOS still uses a Linux VM. Validate volume ownership, limits and lifecycle semantics independently before claiming Docker compatibility. |

A managed provider could pair on-demand [EC2 instances](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-lifecycle.html) with separately retained, encrypted [EBS volumes](https://docs.aws.amazon.com/ebs/latest/userguide/ebs-volumes.html) for employee homes. Stopped instances still incur storage costs. Use [S3](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html) for encrypted backup objects with restore tests. AgentCore Browser offers [interactive live viewing](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/browser-resource-session-management.html) and [reusable profiles](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/browser-profiles.html). These features cover browser workflows only. LibreOffice requires a desktop provider.

## Desktop and applications

The Debian `desktop` target pairs [Openbox](https://packages.debian.org/bookworm/openbox) with selected [Xfce](https://xfce.org/about/) components, Thunar and Mousepad. This retains a panel, desktop icons and file management without starting every session service. [LXQt](https://lxqt-project.org/about/) is a lightweight alternative that would introduce a second toolkit alongside the GTK applications. No comparative memory measurements are implied.

The `office` target adds [Firefox ESR](https://packages.debian.org/bookworm/firefox-esr), [LibreOffice](https://packages.debian.org/bookworm/libreoffice) Writer, Calc and Impress, Evince, Xarchiver, Galculator and Xfce Screenshooter. Debian also offers [Chromium](https://packages.debian.org/bookworm/chromium) on ARM64 and AMD64. Keeping one browser simplifies profile recovery and patching. The [guest policy](../infra/computer/policies.json) suppresses Firefox’s [first-run page](https://firefox-admin-docs.mozilla.org/reference/policies/overridefirstrunpage/) and disables its password manager. Treat department tools as reviewed image changes. An installed browser grants no account, network or automation permission.

## Viewing and control

[Xvfb](https://manpages.debian.org/bookworm/xvfb/Xvfb.1.en.html) provides an X11 display without a physical GPU. Sending JPEG frames through authenticated coordinator requests keeps local viewing and input on the existing control path. Full frames cost bandwidth and introduce compression artifacts. Use this approach for interactive inspection and document tasks. Measure frame age, interaction latency and bytes per second before expanding to high-motion workloads.

- [VNC](https://www.rfc-editor.org/rfc/rfc6143.html) with [noVNC](https://github.com/novnc/noVNC) can send changed regions to a web client. It needs a protected WebSocket endpoint and separation of viewing from input. Review noVNC's MPL and bundled notices.
- [RDP with xrdp](https://github.com/neutrinolabs/xrdp) adds session management. Confirm that takeover attaches to the employee's existing display. [Apache Guacamole](https://guacamole.apache.org/doc/gug/guacamole-architecture.html) can unify RDP and VNC behind a browser gateway at the cost of another privileged service.
- For remote video, evaluate [WebRTC](https://webrtc.org/getting-started/peer-connections) with [GStreamer](https://gstreamer.freedesktop.org/documentation/webrtc/) and [X11 capture](https://gstreamer.freedesktop.org/documentation/ximagesrc/index.html). Budget for signaling and TURN relays. [PipeWire](https://docs.pipewire.org/page_overview.html) can supply media on compatible guests. [Hardware encoding](https://gstreamer.freedesktop.org/documentation/va/vah264enc.html) needs compatible device access, drivers and a codec licensing review.

The [pinned Hermes computer-use tool](https://github.com/NousResearch/hermes-agent/blob/9259d1e5dacbaae8f6692d9e910c190e64f234a9/website/docs/user-guide/features/computer-use.md) uses a separately installed Cua driver and Linux AT-SPI/XTest. Enabling it on the coordinator could target the owner's desktop. Keep the [restricted worker](../electron/runtime/acpLauncher.ts) and validate [employee proposals](../electron/runtime/actions.ts) before executing them against the assigned computer. Owner control must suspend automated input.

## Before distributing a built image

1. Keep the host runtime separate. [Docker Desktop subscription terms](https://docs.docker.com/subscription-billing/desktop-license/) apply independently of RunOrgs' Apache 2.0 license.
2. Record the base digest and exact package versions per architecture. Rebuild for security fixes. [Debian 12 LTS](https://www.debian.org/releases/bookworm/) covers ARM64 and AMD64 through June 2028 with [package exceptions](https://wiki.debian.org/LTS/Using). Check `check-support-status` in a review build with `debian-security-support` installed.
3. Preserve [Debian package copyright files](https://www.debian.org/doc/debian-policy/ch-docs.html#copyright-information) and applicable common licenses. Archive matching source and build changes for [GPL obligations](https://www.debian.org/CD/vendors/legal). Follow [MPL source availability rules](https://www.mozilla.org/en-US/MPL/2.0/), [Mozilla's distribution policy](https://www.mozilla.org/en-US/foundation/trademarks/distribution-policy/) and [LibreOffice's license information](https://www.libreoffice.org/licenses/). Review fonts, codecs and transitive dependencies separately. The JavaScript notice inventory excludes the guest OS.
