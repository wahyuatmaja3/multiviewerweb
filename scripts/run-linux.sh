#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(dirname "$SCRIPT_DIR")"
cd "$APP_DIR"

if [ ! -d "node_modules" ]; then
  echo "[GeoPulse] Installing npm dependencies..."
  npm install
fi

echo "[GeoPulse] Building renderer & Electron main..."
npm run build

# On some Linux kernels/containers with restricted unprivileged user namespaces,
# Electron requires --no-sandbox unless chrome-sandbox has setuid root.
EXTRA_FLAGS=()
if [ "${ELECTRON_NO_SANDBOX:-0}" = "1" ] || [ ! -u "node_modules/electron/dist/chrome-sandbox" ]; then
  export ELECTRON_NO_SANDBOX=1
  EXTRA_FLAGS+=("--no-sandbox")
fi

echo "[GeoPulse] Launching GeoPulse Multiviewer..."
exec npx electron . "${EXTRA_FLAGS[@]}"
