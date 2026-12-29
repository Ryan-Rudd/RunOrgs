FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8 \
    DISPLAY=:99 \
    HOME=/home/employee \
    XDG_RUNTIME_DIR=/tmp/employee-runtime \
    DBUS_SESSION_BUS_ADDRESS=unix:path=/tmp/employee-runtime/bus \
    MOZ_ENABLE_WAYLAND=0 \
    MOZ_CRASHREPORTER_DISABLE=1 \
    PYTHONDONTWRITEBYTECODE=1

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates dbus-x11 firefox-esr fonts-dejavu-core fonts-liberation \
      galculator mousepad openbox python3 python3-pil python3-xlib \
      wmctrl x11-utils x11-xserver-utils xdotool xvfb \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 1000 employee \
    && useradd --create-home --uid 1000 --gid 1000 --shell /bin/sh employee \
    && install -d -o employee -g employee -m 0700 /home/employee/Documents \
    && install -d /opt/runorgs

RUN install -d /etc/firefox/policies && printf '%s\n' \
    '{"policies":{"PasswordManagerEnabled":false,"OfferToSaveLogins":false,"DisableFirefoxStudies":true,"DisableTelemetry":true,"DontCheckDefaultBrowser":true,"OverrideFirstRunPage":"","OverridePostUpdatePage":""}}' \
    > /etc/firefox/policies/policies.json
COPY . /opt/runorgs/
USER 1000:1000
WORKDIR /home/employee
ENTRYPOINT ["/bin/sh","/opt/runorgs/start.sh"]
