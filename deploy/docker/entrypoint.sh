#!/usr/bin/env bash
set -euo pipefail
umask 077
mkdir -p /data/home /data/state /data/workspace
if [ ! -r /data/config/service.env ] || [ ! -w /data/home ] || [ ! -w /data/state ]; then
  echo "Run manage.sh init first; data must be writable by container uid 1000." >&2
  exit 1
fi
[ "${1:-}" = server ] || exec "$@"

# The service runs the program in the image unless a newer one was installed into the data directory from the
# client. One that failed to start three times in a row is left aside.
# How a version sorts: these two early releases of ours came before 0.3.33.1 (see packages/protocol/src/index.ts).
rank() { case "$1" in 0.3.34) echo 0.3.31.1 ;; 0.3.35) echo 0.3.31.2 ;; *) echo "$1" ;; esac; }
# Whether the first version is the second one or a newer one.
reaches() { [[ "$(printf '%s\n' "$(rank "$1")" "$(rank "$2")" | sort -V | tail -n 1)" = "$(rank "$1")" ]]; }
PROGRAM=/app
STORE=/data/program
IMAGE_VERSION="$(node -p "require('/app/apps/desktop/package.json').version")"
VERSION="$(head -n 1 "$STORE/current" 2>/dev/null || true)"
# A managed (enterprise) workspace never upgrades itself: the administrator ships the image. Anything under
# /data/program there was written from inside the container, so it is never started as the service.
if [[ -n "${PROXY_WORKSPACE_ID:-}" || -n "${PROXY_WORKSPACE_MODE:-}" ]]; then
  [ -z "$VERSION" ] || echo "Managed workspace: ignoring program $VERSION in $STORE; running $IMAGE_VERSION from the image." >&2
  VERSION=''
fi
if [[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+(\.[0-9]+)?$ && -f "$STORE/$VERSION/apps/server/src/main.ts" \
  && "$VERSION" != "$IMAGE_VERSION" ]] \
  && reaches "$VERSION" "$IMAGE_VERSION"; then
  ATTEMPTS="$(cat "$STORE/attempts" 2>/dev/null || echo 0)"
  if [[ "$ATTEMPTS" =~ ^[0-2]$ ]]; then
    echo "$((ATTEMPTS + 1))" > "$STORE/attempts"
    PROGRAM="$STORE/$VERSION"
  else
    echo "Program $VERSION did not start; running $IMAGE_VERSION from the image." >&2
  fi
fi
[ ! -x "$PROGRAM/cli/bin/claude" ] || PATH="$PROGRAM/cli/bin:$PATH"
echo "Starting program $(node -p "require('$PROGRAM/apps/desktop/package.json').version") from $PROGRAM"
export PROXY_PROGRAM_DIR="$STORE" PROXY_RUNTIME_DIR=/opt/runtime
# Node opens its inspector, which runs any code in it, when a process of the same user sends it SIGUSR1; Claude Code
# and the plugins are such processes, and Landlock does not keep them from signals.
exec node --disable-sigusr1 --env-file=/data/config/service.env "$PROGRAM/apps/server/src/main.ts"
