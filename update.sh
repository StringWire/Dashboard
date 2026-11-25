#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Blackflame Studio Dashboard - One-Click Zero-Data-Loss Updater
# Usage:
#   bash update.sh [--dir /root/host-dashboard] [--stash] [--force] [--skip-pull]
#   bash <(curl -sSL https://raw.githubusercontent.com/StringWire/Dashboard/main/update.sh)
# ==============================================================================

BLUE='\033[1;34m'
CYAN='\033[1;36m'
GREEN='\033[1;32m'
YELLOW='\033[1;33m'
RED='\033[1;31m'
NC='\033[0m'

PM2_NAME="${PM2_NAME:-dashboard}"
BRANCH="${BRANCH:-main}"
INSTALL_DIR="${DASHBOARD_DIR:-}"
MODE="default"
SKIP_PULL=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dir)
      INSTALL_DIR="${2:-}"
      shift 2
      ;;
    --stash)
      MODE="stash"
      shift
      ;;
    --force)
      MODE="force"
      shift
      ;;
    --skip-pull)
      SKIP_PULL=true
      shift
      ;;
    -h|--help)
      echo "Usage: bash update.sh [--dir /path/to/host-dashboard] [--stash] [--force] [--skip-pull]"
      exit 0
      ;;
    *)
      echo -e "${RED}[ERR] Unknown option: $1${NC}"
      exit 1
      ;;
  esac
done

log_info() { echo -e "${CYAN}[INFO]${NC} $1"; }
log_ok()   { echo -e "${GREEN}[OK]${NC}   $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_err()  { echo -e "${RED}[ERR]${NC}  $1"; }

run_priv() {
  if [ "${EUID:-$(id -u)}" -eq 0 ]; then
    "$@"
  elif command -v sudo >/dev/null 2>&1; then
    sudo "$@"
  else
    "$@"
  fi
}

npm_safe() {
  env npm_config_allow_remote=all npm "$@"
}

# Locate installation directory automatically
if [ -z "$INSTALL_DIR" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" 2>/dev/null && pwd || pwd)"
  if [ -f "$SCRIPT_DIR/package.json" ] && [ -d "$SCRIPT_DIR/.git" ]; then
    INSTALL_DIR="$SCRIPT_DIR"
  elif [ -d "/root/host-dashboard/.git" ]; then
    INSTALL_DIR="/root/host-dashboard"
  elif [ -f "./package.json" ] && [ -d "./.git" ]; then
    INSTALL_DIR="$(pwd)"
  else
    log_err "Could not find host-dashboard git repository. Pass --dir /path/to/host-dashboard or run install.sh first."
    exit 1
  fi
fi

cd "$INSTALL_DIR"

echo -e "${BLUE}=================================================${NC}"
echo -e "${CYAN}   Blackflame Studio Dashboard - Auto Updater${NC}"
echo -e "${BLUE}=================================================${NC}"
log_info "Target directory: $INSTALL_DIR"

# ------------------------------------------------------------------------------
# [1/7] Backup .env & Verify Environment
# ------------------------------------------------------------------------------
log_info "[1/7] Backing up environment & checking secrets..."
if [ -f ".env" ]; then
  cp .env .env.bak
  chmod 600 .env .env.bak
  log_ok "Backed up .env to .env.bak (your secrets will NOT be overwritten)."
  if ! grep -q '^CRON_SECRET=' .env; then
    echo "CRON_SECRET=\"$(openssl rand -hex 24)\"" >> .env
    log_ok "Added CRON_SECRET to .env."
  fi
else
  log_warn "No .env found! Please create .env from .env.example or run install.sh."
fi

# ------------------------------------------------------------------------------
# [2/7] Check Node.js & Auto-Install PM2 if missing
# ------------------------------------------------------------------------------
log_info "[2/7] Checking Node.js & PM2..."
if ! command -v node >/dev/null 2>&1; then
  log_info "Node.js not found. Installing Node.js 20 LTS..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | run_priv bash -
  run_priv apt-get install -y -qq nodejs
fi
log_ok "Node.js $(node -v) ready."

if command -v pm2 >/dev/null 2>&1; then
  log_ok "PM2 $(pm2 -v) is already installed. Will keep/add '${PM2_NAME}' in PM2."
else
  log_info "PM2 not found. Auto-installing PM2 globally..."
  run_priv env npm_config_allow_remote=all npm install -g pm2
  log_ok "PM2 $(pm2 -v) installed."
fi

# ------------------------------------------------------------------------------
# [3/7] Ensure MongoDB Container / Service is Running
# ------------------------------------------------------------------------------
log_info "[3/7] Ensuring MongoDB is active..."
if command -v docker >/dev/null 2>&1 && docker ps -a --format '{{.Names}}' | grep -qx "mongodb"; then
  if ! docker ps --format '{{.Names}}' | grep -qx "mongodb"; then
    log_warn "MongoDB container was stopped. Starting..."
    docker start mongodb >/dev/null
    sleep 2
  fi
  log_ok "Docker MongoDB container is running."
elif systemctl list-unit-files 2>/dev/null | grep -q '^mongod\.service'; then
  run_priv systemctl start mongod >/dev/null 2>&1 || true
  log_ok "System mongod service checked."
fi

# ------------------------------------------------------------------------------
# [4/7] Pull Latest Updates from GitHub
# ------------------------------------------------------------------------------
if [ "$SKIP_PULL" = false ]; then
  log_info "[4/7] Pulling latest code from origin/${BRANCH}..."
  git fetch origin "$BRANCH"

  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    if [ "$MODE" = "stash" ]; then
      log_warn "Stashing local modifications before pulling..."
      git stash push -m "pre-update-$(date +%Y%m%d%H%M%S)"
    elif [ "$MODE" = "force" ]; then
      log_warn "Resetting local tracked modifications to origin/${BRANCH}..."
      git reset --hard "origin/${BRANCH}"
    else
      log_err "Uncommitted local edits detected in tracked files! Run with --stash or --force to proceed safely."
      git status --short
      exit 1
    fi
  fi

  git pull --ff-only origin "$BRANCH"
  chmod +x install.sh update.sh 2>/dev/null || true
  log_ok "Updated to commit $(git rev-parse --short HEAD) ($(git log -1 --pretty=%s))."
else
  log_info "[4/7] Skipping git pull (--skip-pull set)."
fi

# ------------------------------------------------------------------------------
# [5/7] Install Dependencies, Prisma & Build Production App (Minimal Downtime)
# ------------------------------------------------------------------------------
log_info "[5/7] Installing packages & building production bundle..."
if [ -f "package-lock.json" ]; then
  npm_safe ci --no-audit --no-fund || npm_safe install --no-audit --no-fund
else
  npm_safe install --no-audit --no-fund
fi
npx prisma generate
npx prisma db push
npm run build
log_ok "Build & schema sync completed."

# ------------------------------------------------------------------------------
# [6/7] Restart / Add PM2 Process & Verify Hourly Billing Cron
# ------------------------------------------------------------------------------
log_info "[6/7] Updating PM2 process & crontab..."
if pm2 describe "$PM2_NAME" >/dev/null 2>&1; then
  pm2 restart "$PM2_NAME" --update-env
else
  pm2 start npm --name "$PM2_NAME" --cwd "$INSTALL_DIR" -- start
fi
pm2 save >/dev/null

# Ensure startup script is configured if not yet registered
if [ -d /etc/systemd/system ] && ! ls /etc/systemd/system/pm2-*.service >/dev/null 2>&1; then
  STARTUP_CMD=$(pm2 startup systemd -u "${SUDO_USER:-$USER}" --hp "${HOME}" 2>/dev/null | grep -E 'sudo|env PATH' | tail -n1 || true)
  if [ -n "$STARTUP_CMD" ]; then
    eval "$STARTUP_CMD" >/dev/null 2>&1 || true
  fi
fi

# Ensure deduplicated hourly billing cron is present
NODE_BIN=$(command -v node)
CRON_LINE="0 * * * * cd ${INSTALL_DIR} && ${NODE_BIN} worker.js >> /var/log/dashboard-billing.log 2>&1"
(crontab -l 2>/dev/null | grep -Fv "worker.js" || true; echo "$CRON_LINE") | crontab -
log_ok "PM2 and hourly billing cron verified."

# ------------------------------------------------------------------------------
# [7/7] Health Check
# ------------------------------------------------------------------------------
log_info "[7/7] Checking live application health..."
HEALTH_OK=false
for i in $(seq 1 15); do
  CODE=$(curl -sS -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/health 2>/dev/null || echo "000")
  if [ "$CODE" = "200" ]; then
    HEALTH_OK=true
    break
  fi
  sleep 1
done

if [ "$HEALTH_OK" = true ]; then
  log_ok "Dashboard is online & database connected (HTTP 200)!"
else
  log_warn "Health endpoint did not return 200 within 15s. Recent PM2 logs:"
  pm2 logs "$PM2_NAME" --lines 20 --nostream || true
fi

echo -e "${BLUE}=================================================${NC}"
echo -e "${GREEN}✅ UPDATE COMPLETE!${NC}"
echo -e "${CYAN}Commit: $(git rev-parse --short HEAD) | PM2: ${PM2_NAME}${NC}"
echo -e "${BLUE}=================================================${NC}"
