#!/bin/sh
# Run as the non-login account before enabling the unit. Never uses provider credentials.
set -eu
umask 077
if [ "$(id -un)" != runorgs ] || [ "$HOME" != /var/lib/runorgs ]; then
    echo 'Run as the dedicated runorgs user with HOME=/var/lib/runorgs.' >&2
    exit 1
fi
revision=9259d1e5dacbaae8f6692d9e910c190e64f234a9
checkout="$HOME/hermes-agent"
export GIT_TERMINAL_PROMPT=0 GIT_LFS_SKIP_SMUDGE=1
if [ ! -e "$checkout" ]; then
    git init --quiet "$checkout"
    git -C "$checkout" fetch --depth=1 --no-tags https://github.com/NousResearch/hermes-agent.git "$revision"
    git -C "$checkout" checkout --quiet --detach "$revision"
fi
cd "$checkout"
if [ "$(git rev-parse HEAD)" != "$revision" ] || [ -e .env ] || [ -L .env ]; then
    echo 'Expected a clean, pinned checkout without a project .env. Inspect the existing checkout.' >&2
    exit 1
fi
git diff --quiet --no-ext-diff --no-textconv HEAD --
export UV_PROJECT_ENVIRONMENT="$checkout/venv" UV_PYTHON_INSTALL_DIR="$HOME/python"
export UV_PYTHON_BIN_DIR="$HOME/python/bin" UV_LINK_MODE=copy
uv sync --no-cache --no-config --frozen --no-dev --managed-python --python 3.11.15 \
    --extra acp --extra anthropic --extra cli --extra mcp
HERMES_HOME="$HOME/acp-check" HERMES_SKIP_NODE_BOOTSTRAP=1 \
    venv/bin/python -I -B -u -m hermes_cli.main acp --check
git diff --quiet --no-ext-diff --no-textconv HEAD --
