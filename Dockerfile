# syntax=docker/dockerfile:1
# The default target builds the coordinator only. Select --target hermes for local workers.
FROM node:24-bookworm-slim AS build
WORKDIR /build
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --include=dev --ignore-scripts --no-audit --no-fund
COPY scripts/desktop.mjs scripts/
COPY electron/ electron/
COPY src/ src/
RUN npm run desktop && node --check dist-electron/runorgsd.cjs

FROM node:24-bookworm-slim AS runtime
WORKDIR /opt/runorgs
RUN install -d -m 0700 -o node -g node /var/lib/runorgs
COPY --from=build /build/dist-electron/runorgsd.cjs ./
COPY LICENSE THIRD_PARTY_NOTICES.txt ./
ENV NODE_ENV=production RUNORGS_HOME=/var/lib/runorgs
USER node
HEALTHCHECK --interval=30s --timeout=8s --start-period=15s --retries=3 CMD ["node", "runorgsd.cjs", "--health"]
CMD ["node", "runorgsd.cjs"]

# Match the tested revision, Python version and dependency groups in electron/runtime/discovery.ts.
FROM runtime AS hermes
USER root
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -m 0755 -o node -g node /opt/hermes-agent /opt/python
COPY --from=ghcr.io/astral-sh/uv:0.13.14 /uv /usr/local/bin/uv
USER node
ENV RUNORGS_HERMES_CHECKOUT=/opt/hermes-agent
RUN set -eu; \
    cd "$RUNORGS_HERMES_CHECKOUT"; \
    revision=9259d1e5dacbaae8f6692d9e910c190e64f234a9; \
    git init --quiet; \
    git fetch --depth=1 --no-tags https://github.com/NousResearch/hermes-agent.git "$revision"; \
    git checkout --quiet --detach "$revision"; \
    test "$(git rev-parse HEAD)" = "$revision"; \
    test ! -e .env; \
    UV_PROJECT_ENVIRONMENT=/opt/hermes-agent/venv UV_PYTHON_INSTALL_DIR=/opt/python \
        UV_PYTHON_BIN_DIR=/opt/python/bin UV_LINK_MODE=copy uv sync \
        --no-cache --no-config --frozen --no-dev --managed-python --python 3.11.15 \
        --extra acp --extra anthropic --extra cli --extra mcp; \
    HOME=/tmp HERMES_HOME=/tmp/agent-check HERMES_SKIP_NODE_BOOTSTRAP=1 \
        venv/bin/python -I -B -u -m hermes_cli.main acp --check; \
    git diff --quiet --no-ext-diff --no-textconv HEAD --

FROM runtime AS core
