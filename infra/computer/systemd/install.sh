#!/bin/sh
# Install a prebuilt bundle on a dedicated Linux machine. No network or service startup.
set -eu
umask 022
unit=runorgs-computers.service
here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
source_dir=$(CDPATH='' cd -- "$here/../../.." && pwd)
bundle="$source_dir/dist-electron/runorgsd.cjs"
fail() { echo "$*" >&2; exit 1; }
test -s "$bundle" || fail 'Build the coordinator with npm run desktop first.'
case ${1:-} in
    --stage)
        if [ "$#" -ne 2 ] || [ -z "$2" ] || [ -e "$2" ] || [ -L "$2" ]; then
            fail 'Supply a new staging directory.'
        fi
        mkdir -m 0755 "$2"
        root=$2
        ;;
    --install)
        if [ "$#" -ne 1 ] || [ "$(uname -s)" != Linux ] || [ "$(id -u)" -ne 0 ]; then
            fail 'Use --install as root on Linux with systemd.'
        fi
        export PATH=/usr/sbin:/usr/bin:/sbin:/bin:/usr/local/bin
        test -d /run/systemd/system || fail 'Host systemd is required.'
        case $(/usr/bin/node --version) in
            v24.*) ;;
            *) fail 'Install Node 24 at /usr/bin/node.' ;;
        esac
        /usr/bin/node --check "$bundle"
        if systemctl is-active --quiet "$unit"; then
            fail 'Pause assignments, shut down desktops and stop the service before updating.'
        fi
        getent group docker >/dev/null || fail 'Install Docker Engine first.'
        if ! getent passwd runorgs >/dev/null; then
            useradd --system --user-group --no-create-home --home-dir /var/lib/runorgs \
                --shell /usr/sbin/nologin runorgs
        fi
        if [ "$(getent passwd runorgs | cut -d: -f6-7)" != /var/lib/runorgs:/usr/sbin/nologin ] ||
            [ "$(id -gn runorgs)" != runorgs ] || [ "$(id -u runorgs)" = 0 ]; then
            fail 'The existing runorgs account has an unexpected home, shell, group or UID.'
        fi
        test ! -L /var/lib/runorgs || fail 'Refusing a linked service home.'
        install -d -m 0700 -o runorgs -g runorgs /var/lib/runorgs
        install -d -m 0700 /etc/runorgs/tls
        root=''
        ;;
    *) fail 'Use --install on the server or --stage NEW_DIRECTORY to inspect the files.' ;;
esac

install -d -m 0755 "$root/opt/runorgs" "$root/etc/systemd/system"
install -m 0644 "$bundle" "$source_dir/LICENSE" "$source_dir/THIRD_PARTY_NOTICES.txt" "$root/opt/runorgs/"
install -m 0755 "$here/check-host.sh" "$here/prepare-hermes.sh" "$root/opt/runorgs/"
install -m 0644 "$here/$unit" "$root/etc/systemd/system/$unit"
if [ "$1" = --install ]; then
    systemd-analyze verify "/etc/systemd/system/$unit"
    systemctl daemon-reload
    echo 'Installed. Prepare Hermes, the guest image and TLS credentials before enabling the unit.'
fi
