#!/bin/sh
# node_modules lives in a Docker volume. If package-lock.json changed since that
# volume was populated (e.g. after adding a dependency), reinstall before starting.
set -e
cd /app
want="$(sha1sum package-lock.json)"
have="$(cat node_modules/.lock-hash 2>/dev/null || true)"
if [ "$want" != "$have" ]; then
  echo "[entrypoint] package-lock.json changed, installing dependencies..."
  npm install --no-audit --no-fund
  echo "$want" > node_modules/.lock-hash
fi
exec "$@"
