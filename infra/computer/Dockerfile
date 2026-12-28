FROM debian:bookworm-slim AS desktop
ENV DEBIAN_FRONTEND=noninteractive DISPLAY=:99 HOME=/home/employee LANG=C.UTF-8 XDG_RUNTIME_DIR=/tmp/runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
    xvfb xdotool openbox xfce4-panel xfdesktop4 thunar dbus-x11 x11-utils \
    fonts-dejavu-core fonts-liberation adwaita-icon-theme mousepad python3-pil python3-xlib x11-xserver-utils tini \
    && rm -rf /var/lib/apt/lists/*
RUN useradd --create-home -u 1000 employee && mkdir /opt/runorgs
USER 1000:1000
WORKDIR /home/employee

FROM desktop AS office
USER root
RUN apt-get update && apt-get install -y --no-install-recommends \
    firefox-esr libreoffice-writer libreoffice-calc libreoffice-impress libreoffice-gtk3 python3-uno \
    evince xarchiver galculator xfce4-screenshooter ca-certificates \
    && rm -rf /var/lib/apt/lists/*
USER 1000:1000
COPY policies.json /etc/firefox/policies/policies.json
COPY bundles/common.py bundles/image_tools.py bundles/text_diff.py /opt/runorgs/bundles/
COPY apps.py command.py office.py session.py /opt/runorgs/
ENTRYPOINT ["/usr/bin/tini","--","dbus-run-session","--","python3","/opt/runorgs/session.py"]
