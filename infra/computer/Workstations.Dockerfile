# Select only the named stages in scripts/workstation-images.mjs.
ARG DISTRO=trixie
ARG FLAVOR=desktop
FROM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979 AS trixie
ENV RUNORGS_ENVIRONMENT=runorgs

FROM ubuntu:24.04@sha256:541f4bc68ba6724c7bbf055e3f8e9fd1be134f690a5521a22e7904249ed82f09 AS noble
ENV RUNORGS_ENVIRONMENT=ubuntu
# Ubuntu's default Firefox transitional package needs snapd. Use Mozilla's signed ESR deb instead.
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    ca-certificates curl gpg && mkdir -m 700 /root/.gnupg && mkdir -p /etc/apt/keyrings && \
    curl -fsSL https://packages.mozilla.org/apt/repo-signing-key.gpg -o /etc/apt/keyrings/packages.mozilla.org.asc && \
    test "$(gpg -n --show-keys --with-colons /etc/apt/keyrings/packages.mozilla.org.asc | awk -F: '$1=="fpr"{print $10;exit}')" = 35BAA0B33E9EB396F59CA838C0BA5CE6DC6315A3 && \
    echo 'deb [signed-by=/etc/apt/keyrings/packages.mozilla.org.asc] https://packages.mozilla.org/apt mozilla main' > /etc/apt/sources.list.d/mozilla.list && \
    rm -rf /var/lib/apt/lists/*

FROM ${DISTRO} AS desktop
ENV DEBIAN_FRONTEND=noninteractive DISPLAY=:99 RUNORGS_FLAVOR=desktop
RUN apt-get update && apt-get install -y --no-install-recommends \
    xvfb xdotool openbox xfce4-panel xfdesktop4 thunar dbus-x11 x11-utils xterm xclip \
    fonts-dejavu-core fonts-liberation adwaita-icon-theme mousepad python3-pil python3-xlib x11-xserver-utils tini \
    firefox-esr libreoffice-writer libreoffice-calc libreoffice-impress libreoffice-gtk3 python3-uno \
    evince xarchiver galculator xfce4-screenshooter ca-certificates \
    && rm -rf /var/lib/apt/lists/*
RUN if id -u ubuntu >/dev/null 2>&1; then userdel -r ubuntu; fi && \
    useradd --create-home --user-group -u 1000 employee && test "$(id -g employee)" = 1000
ENTRYPOINT ["/usr/bin/tini","--","dbus-run-session","--","python3","-s","/opt/runorgs/session.py"]

FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS node
RUN npm pack --ignore-scripts typescript@5.9.3 && \
    node -e "if(require('crypto').createHash('sha512').update(require('fs').readFileSync('typescript-5.9.3.tgz')).digest('base64') !== 'jl1vZzPDinLr9eUt3J/t7V6FgNEw9QjvBPdysz9KfQDD41fQrC2Y4vKQdiaUpFT4bXlb1RHhLpp8wtm6M5TgSw==') process.exit(1)" && \
    npm install --offline --ignore-scripts --no-audit --no-fund --global ./typescript-5.9.3.tgz

FROM desktop AS development
ENV RUNORGS_FLAVOR=development
RUN apt-get update && apt-get install -y --no-install-recommends \
    git build-essential python3-venv sqlite3 postgresql-client && rm -rf /var/lib/apt/lists/*
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules/ /usr/local/lib/node_modules/
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm && \
    ln -s ../lib/node_modules/typescript/bin/tsc /usr/local/bin/tsc && node -v && npm -v && tsc -v

FROM development AS data
ENV RUNORGS_FLAVOR=data
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3-pandas python3-numpy python3-matplotlib && rm -rf /var/lib/apt/lists/*

FROM desktop AS media
ENV RUNORGS_FLAVOR=media
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg inkscape && rm -rf /var/lib/apt/lists/*

FROM alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f AS headless
ENV RUNORGS_FLAVOR=headless RUNORGS_ENVIRONMENT=alpine
RUN apk add --no-cache python3 tini ca-certificates && addgroup -g 1000 employee && adduser -D -u 1000 -G employee employee
ENTRYPOINT ["/sbin/tini","--","python3","-s","/opt/runorgs/session.py"]

FROM ${FLAVOR} AS workstation
COPY apps.py command.py health.py manifest.py network.py office.py project.py session.py compiler.cjs /opt/runorgs/
COPY bundles/common.py bundles/image_tools.py bundles/structured_data.py bundles/text_diff.py /opt/runorgs/bundles/
COPY workstation-policies.json /etc/firefox/policies/policies.json
RUN --network=none python3 -I /opt/runorgs/manifest.py
ENV HOME=/home/employee LANG=C.UTF-8 XDG_RUNTIME_DIR=/tmp/runtime PYTHONNOUSERSITE=1 \
    HTTPS_PROXY=http://127.0.0.1:17717 https_proxy=http://127.0.0.1:17717 \
    NO_PROXY=localhost,127.0.0.1 no_proxy=localhost,127.0.0.1
USER 1000:1000
WORKDIR /home/employee
