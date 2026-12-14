#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(dirname "$SCRIPT_DIR")"
cd "$APP_DIR"

# Load nvm / fnm / volta / common user Node paths if npm is not in default PATH
if ! command -v npm >/dev/null 2>&1; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [ -s "$NVM_DIR/nvm.sh" ]; then
    # shellcheck source=/dev/null
    . "$NVM_DIR/nvm.sh"
  fi
  for p in "$HOME/.volta/bin" "$HOME/.fnm" "$HOME/.local/share/fnm" "/usr/local/bin"; do
    if [ -d "$p" ]; then
      export PATH="$p:$PATH"
    fi
  done
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "[GeoPulse] ERROR: Node.js dan npm belum terpasang atau tidak ditemukan di PATH."
  echo ""
  echo "Install Node.js 22 LTS terlebih dahulu di Linux:"
  echo "  Ubuntu / Debian:"
  echo "    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -"
  echo "    sudo apt install -y nodejs"
  echo ""
  echo "  Fedora / RHEL:"
  echo "    sudo dnf install -y nodejs npm"
  echo ""
  echo "  Arch Linux:"
  echo "    sudo pacman -S nodejs npm"
  exit 1
fi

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
if [ -z "${DISPLAY:-}" ] && [ -z "${WAYLAND_DISPLAY:-}" ]; then
  if command -v xvfb-run >/dev/null 2>&1; then
    echo "[GeoPulse] No DISPLAY detected; running under xvfb-run..."
    exec xvfb-run -a npx electron . "${EXTRA_FLAGS[@]}"
  fi
  echo "[GeoPulse] WARNING: DISPLAY/WAYLAND_DISPLAY tidak terdeteksi."
  echo "  Jika menjalankan di VPS/SSH tanpa GUI, gunakan X11 forwarding, VNC/RDP, atau install xvfb:"
  echo "    sudo apt install -y xvfb"
fi

exec npx electron . "${EXTRA_FLAGS[@]}"
