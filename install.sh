#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Blackflame Studio Dashboard - All-in-One Installer & Setup Wizard
# Repository: https://github.com/StringWire/Dashboard
# Supports Ubuntu 20.04/22.04/24.04 & Debian 11/12 (run as root or sudo)
# ==============================================================================

BLUE='\033[1;34m'
CYAN='\033[1;36m'
GREEN='\033[1;32m'
YELLOW='\033[1;33m'
RED='\033[1;31m'
NC='\033[0m'

REPO_URL="${REPO_URL:-https://github.com/StringWire/Dashboard.git}"
INSTALL_DIR="${INSTALL_DIR:-/root/host-dashboard}"
PM2_NAME="${PM2_NAME:-dashboard}"
BRANCH="${BRANCH:-main}"

log_info()  { echo -e "${CYAN}[INFO]${NC} $1"; }
log_ok()    { echo -e "${GREEN}[OK]${NC}   $1"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_err()   { echo -e "${RED}[ERR]${NC}  $1"; }

run_priv() {
  if [ "${EUID:-$(id -u)}" -eq 0 ]; then
    "$@"
  elif command -v sudo >/dev/null 2>&1; then
    sudo "$@"
  else
    log_err "This script must be run as root or with sudo installed."
    exit 1
  fi
}

npm_safe() {
  env npm_config_allow_remote=all npm "$@"
}

prompt_input() {
  local prompt_text="$1"
  local default_val="${2:-}"
  local var_name="$3"
  local input_val=""

  if [ -n "$default_val" ]; then
    printf "%s [%s]: " "$prompt_text" "$default_val" >/dev/tty
  else
    printf "%s: " "$prompt_text" >/dev/tty
  fi
  IFS= read -r input_val </dev/tty || true
  if [ -z "$input_val" ]; then
    input_val="$default_val"
  fi
  printf -v "$var_name" '%s' "$input_val"
}

prompt_confirm() {
  local prompt_text="$1"
  local default_yn="${2:-Y}"
  local reply=""
  local hint="[Y/n]"
  if [ "$default_yn" = "N" ] || [ "$default_yn" = "n" ]; then
    hint="[y/N]"
  fi
  printf "%s %s: " "$prompt_text" "$hint" >/dev/tty
  IFS= read -r reply </dev/tty || true
  reply="${reply:-$default_yn}"
  case "$reply" in
    [Yy]|[Yy][Ee][Ss]) return 0 ;;
    *) return 1 ;;
  esac
}

# Support --update shortcut
if [ "${1:-}" = "--update" ]; then
  if [ -f "$INSTALL_DIR/update.sh" ]; then
    exec bash "$INSTALL_DIR/update.sh" "${@:2}"
  else
    exec bash <(curl -fsSL "https://raw.githubusercontent.com/StringWire/Dashboard/${BRANCH}/update.sh") "${@:2}"
  fi
fi

echo -e "${BLUE}=================================================${NC}"
echo -e "${CYAN}   Blackflame Studio Dashboard - Auto Installer${NC}"
echo -e "${BLUE}=================================================${NC}"

# If already installed, offer in-place update cleanly
if [ -d "$INSTALL_DIR/.git" ] && [ -f "$INSTALL_DIR/package.json" ]; then
  log_warn "Existing installation detected at $INSTALL_DIR."
  if prompt_confirm "Run safe in-place updater (keeps your .env & database)?" "Y"; then
    if [ -f "$INSTALL_DIR/update.sh" ]; then
      exec bash "$INSTALL_DIR/update.sh" --dir "$INSTALL_DIR"
    else
      curl -fsSL "https://raw.githubusercontent.com/StringWire/Dashboard/${BRANCH}/update.sh" -o "$INSTALL_DIR/update.sh"
      chmod +x "$INSTALL_DIR/update.sh"
      exec bash "$INSTALL_DIR/update.sh" --dir "$INSTALL_DIR"
    fi
  fi
fi

# ------------------------------------------------------------------------------
# [1/7] System Prerequisites & Node.js 20 LTS
# ------------------------------------------------------------------------------
log_info "[1/7] Checking system packages & Node.js..."
export DEBIAN_FRONTEND=noninteractive
run_priv apt-get update -qq
run_priv apt-get install -y -qq curl git openssl ca-certificates gnupg

install_nodejs() {
  log_info "Installing Node.js 20 LTS..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | run_priv bash -
  run_priv apt-get install -y -qq nodejs
}

if command -v node >/dev/null 2>&1; then
  NODE_MAJOR=$(node -v | sed 's/^v//' | cut -d. -f1)
  if [ "$NODE_MAJOR" -lt 20 ]; then
    log_warn "Found Node.js $(node -v) (< v20). Upgrading to Node.js 20 LTS..."
    install_nodejs
  else
    log_ok "Node.js $(node -v) is already installed."
  fi
else
  install_nodejs
fi

# ------------------------------------------------------------------------------
# [2/7] Auto-Install PM2 (or keep existing PM2)
# ------------------------------------------------------------------------------
log_info "[2/7] Checking PM2 process manager..."
if command -v pm2 >/dev/null 2>&1; then
  log_ok "PM2 $(pm2 -v) is already installed. Will add/update '${PM2_NAME}' in PM2."
else
  log_info "PM2 not found. Auto-installing PM2 globally..."
  run_priv env npm_config_allow_remote=all npm install -g pm2
  log_ok "PM2 $(pm2 -v) installed successfully."
fi

# ------------------------------------------------------------------------------
# [3/7] Clone or Sync Repository
# ------------------------------------------------------------------------------
log_info "[3/7] Fetching Blackflame Studio Dashboard from GitHub..."
if [ -d "$INSTALL_DIR/.git" ]; then
  cd "$INSTALL_DIR"
  git fetch origin "$BRANCH"
  git pull --ff-only origin "$BRANCH" || log_warn "Could not fast-forward; continuing with local tree."
else
  if [ -d "$INSTALL_DIR" ] && [ "$(ls -A "$INSTALL_DIR" 2>/dev/null || true)" != "" ]; then
    BACKUP_DIR="${INSTALL_DIR}.backup.$(date +%Y%m%d%H%M%S)"
    log_warn "$INSTALL_DIR already exists and is not a git repo. Moving it to $BACKUP_DIR..."
    mv "$INSTALL_DIR" "$BACKUP_DIR"
  fi
  git clone -b "$BRANCH" "$REPO_URL" "$INSTALL_DIR"
  cd "$INSTALL_DIR"
fi
chmod +x "$INSTALL_DIR/install.sh" "$INSTALL_DIR/update.sh" 2>/dev/null || true
log_ok "Repository ready at $INSTALL_DIR."

# ------------------------------------------------------------------------------
# [4/7] MongoDB Replica Set 'rs0' Setup
# ------------------------------------------------------------------------------
log_info "[4/7] Configuring MongoDB database (Replica Set 'rs0')..."
DEFAULT_MONGO_URL="mongodb://127.0.0.1:27017/dashboard?replicaSet=rs0&directConnection=true"
MONGO_URL=""

setup_docker_mongodb() {
  if ! command -v docker >/dev/null 2>&1; then
    log_info "Docker not found. Installing Docker..."
    curl -fsSL https://get.docker.com | run_priv sh
    run_priv systemctl enable --now docker >/dev/null 2>&1 || true
  fi

  run_priv mkdir -p /var/lib/mongodb_data

  if docker ps -a --format '{{.Names}}' | grep -qx "mongodb"; then
    log_info "Existing 'mongodb' container found. Ensuring it is running..."
    docker start mongodb >/dev/null 2>&1 || true
  else
    log_info "Creating MongoDB container with Replica Set 'rs0'..."
    docker run -d \
      --name mongodb \
      --restart always \
      -p 127.0.0.1:27017:27017 \
      -v /var/lib/mongodb_data:/data/db \
      mongo:7 --replSet rs0 >/dev/null
  fi

  log_info "Waiting for MongoDB to become ready..."
  for i in $(seq 1 30); do
    if docker exec mongodb mongosh --quiet --eval "db.runCommand({ ping: 1 }).ok" 2>/dev/null | grep -q "1"; then
      break
    fi
    sleep 1
  done

  # Initialize replica set rs0 if not yet initialized
  RS_OK=$(docker exec mongodb mongosh --quiet --eval "try { rs.status().ok } catch(e) { 0 }" 2>/dev/null || echo "0")
  if [ "$RS_OK" != "1" ]; then
    log_info "Initializing Replica Set 'rs0'..."
    docker exec mongodb mongosh --quiet --eval 'rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27017" }] })' >/dev/null
    for i in $(seq 1 20); do
      IS_PRIMARY=$(docker exec mongodb mongosh --quiet --eval "db.hello().isWritablePrimary" 2>/dev/null || echo "false")
      if [ "$IS_PRIMARY" = "true" ]; then
        break
      fi
      sleep 1
    done
  fi
  log_ok "MongoDB Replica Set 'rs0' is active on 127.0.0.1:27017."
}

if prompt_confirm "Auto-setup local MongoDB via Docker with Replica Set 'rs0'?" "Y"; then
  setup_docker_mongodb
  MONGO_URL="$DEFAULT_MONGO_URL"
else
  prompt_input "Enter your MongoDB URL (must include replicaSet=rs0)" "$DEFAULT_MONGO_URL" MONGO_URL
fi

# ------------------------------------------------------------------------------
# [5/7] Environment Configuration (.env)
# ------------------------------------------------------------------------------
log_info "[5/7] Configuring environment variables..."
CONFIGURE_ENV=true
if [ -f "$INSTALL_DIR/.env" ]; then
  cp "$INSTALL_DIR/.env" "$INSTALL_DIR/.env.bak"
  if ! prompt_confirm "Existing .env found (backed up to .env.bak). Reconfigure .env values?" "N"; then
    CONFIGURE_ENV=false
    # Load NEXTAUTH_URL for Nginx step if present
    AUTH_URL=$(grep -E '^NEXTAUTH_URL=' "$INSTALL_DIR/.env" | head -n1 | cut -d'=' -f2- | tr -d "\"'\r" || true)
  fi
fi

if [ "$CONFIGURE_ENV" = true ]; then
  prompt_input "Dashboard Domain or URL (e.g. https://dashboard.yourdomain.com)" "" AUTH_URL
  # Normalize URL if user entered bare domain
  if [ -n "$AUTH_URL" ] && [[ ! "$AUTH_URL" =~ ^https?:// ]]; then
    AUTH_URL="https://${AUTH_URL}"
  fi
  AUTH_URL="${AUTH_URL%/}"

  prompt_input "Discord OAuth Client ID" "" DISCORD_ID
  prompt_input "Discord OAuth Client Secret" "" DISCORD_SECRET
  prompt_input "Discord Guild (Server) ID" "" GUILD_ID
  prompt_input "Discord Bot Token (for guild gatekeeper)" "" BOT_TOKEN
  prompt_input "Master Admin Discord User ID" "" ADMIN_DISCORD_ID
  prompt_input "Public Discord Server Invite URL" "https://discord.gg/" DISCORD_INVITE
  prompt_input "Pterodactyl Panel URL (e.g. https://panel.yourdomain.com)" "" PTERO_URL
  prompt_input "Pterodactyl Application API Key (ptla_...)" "" PTERO_KEY

  AUTH_SECRET=$(openssl rand -base64 32)
  CRON_SECRET=$(openssl rand -hex 24)

  cat <<EOF > "$INSTALL_DIR/.env"
DATABASE_URL="$MONGO_URL"

NEXTAUTH_SECRET="$AUTH_SECRET"
NEXTAUTH_URL="$AUTH_URL"
CRON_SECRET="$CRON_SECRET"

DISCORD_CLIENT_ID="$DISCORD_ID"
DISCORD_CLIENT_SECRET="$DISCORD_SECRET"

DISCORD_GUILD_ID="$GUILD_ID"
DISCORD_BOT_TOKEN="$BOT_TOKEN"
ADMIN_DISCORD_ID="$ADMIN_DISCORD_ID"
NEXT_PUBLIC_DISCORD_INVITE_URL="$DISCORD_INVITE"

PTERODACTYL_URL="$PTERO_URL"
PTERODACTYL_API_KEY="$PTERO_KEY"
EOF
  chmod 600 "$INSTALL_DIR/.env"
  log_ok "Saved .env configuration."
fi

# ------------------------------------------------------------------------------
# [6/7] Install Dependencies, Push Prisma Schema, & Build Production Bundle
# ------------------------------------------------------------------------------
log_info "[6/7] Installing dependencies & building Next.js production app..."
cd "$INSTALL_DIR"
npm_safe install --no-audit --no-fund
npx prisma generate
npx prisma db push
npm run build
log_ok "Production build completed."

# ------------------------------------------------------------------------------
# [7/7] Register in PM2, Setup Hourly Billing Cron, & Optional Nginx Proxy
# ------------------------------------------------------------------------------
log_info "[7/7] Registering dashboard in PM2 & configuring hourly cron..."
if pm2 describe "$PM2_NAME" >/dev/null 2>&1; then
  pm2 restart "$PM2_NAME" --update-env
else
  pm2 start npm --name "$PM2_NAME" --cwd "$INSTALL_DIR" -- start
fi
pm2 save

# Configure PM2 systemd boot persistence non-interactively
STARTUP_CMD=$(pm2 startup systemd -u "${SUDO_USER:-$USER}" --hp "${HOME}" 2>/dev/null | grep -E 'sudo|env PATH' | tail -n1 || true)
if [ -n "$STARTUP_CMD" ]; then
  eval "$STARTUP_CMD" >/dev/null 2>&1 || true
fi
log_ok "PM2 service '${PM2_NAME}' running and saved."

# Deduplicated hourly billing cron
NODE_BIN=$(command -v node)
CRON_LINE="0 * * * * cd ${INSTALL_DIR} && ${NODE_BIN} worker.js >> /var/log/dashboard-billing.log 2>&1"
(crontab -l 2>/dev/null | grep -Fv "worker.js" || true; echo "$CRON_LINE") | crontab -
log_ok "Hourly billing cron registered in crontab."

# Optional Nginx reverse proxy + SSL setup
DOMAIN_HOST=$(echo "${AUTH_URL:-}" | sed -E 's#^https?://([^/:]+).*#\1#')
if [ -n "$DOMAIN_HOST" ] && prompt_confirm "Configure Nginx reverse proxy for ${DOMAIN_HOST}?" "Y"; then
  run_priv apt-get install -y -qq nginx

  if [ -d /etc/nginx/sites-available ] && [ -d /etc/nginx/sites-enabled ]; then
    NGINX_CONF="/etc/nginx/sites-available/dashboard.conf"
    NGINX_LINK="/etc/nginx/sites-enabled/dashboard.conf"
  else
    NGINX_CONF="/etc/nginx/conf.d/dashboard.conf"
    NGINX_LINK=""
  fi
  [ -f "$NGINX_CONF" ] && run_priv cp "$NGINX_CONF" "${NGINX_CONF}.bak"

  echo ""
  echo "Select SSL mode for Nginx:"
  echo "  1) Let's Encrypt Certbot SSL (auto-issues free trusted HTTPS cert)"
  echo "  2) Self-Signed / Cloudflare Origin SSL placeholder (/etc/ssl/dashboard.crt & .key)"
  echo "  3) HTTP only (port 80 — use behind Cloudflare Flexible or external proxy)"
  prompt_input "Choose SSL option (1/2/3)" "1" SSL_CHOICE

  cat <<EOF | run_priv tee "$NGINX_CONF" >/dev/null
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN_HOST};

    location /.well-known/acme-challenge/ {
        root /var/www/html;
        try_files \$uri =404;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
    }
}
EOF

  if [ -n "$NGINX_LINK" ]; then
    run_priv ln -sf "$NGINX_CONF" "$NGINX_LINK"
  fi

  if [ "$SSL_CHOICE" = "2" ]; then
    run_priv mkdir -p /etc/ssl
    if [ ! -f /etc/ssl/dashboard.crt ] || [ ! -f /etc/ssl/dashboard.key ]; then
      run_priv openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
        -keyout /etc/ssl/dashboard.key \
        -out /etc/ssl/dashboard.crt \
        -subj "/CN=${DOMAIN_HOST}" >/dev/null 2>&1
    fi
    cat <<EOF | run_priv tee -a "$NGINX_CONF" >/dev/null

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name ${DOMAIN_HOST};

    ssl_certificate /etc/ssl/dashboard.crt;
    ssl_certificate_key /etc/ssl/dashboard.key;
    ssl_protocols TLSv1.2 TLSv1.3;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_cache_bypass \$http_upgrade;
    }
}
EOF
  fi

  run_priv nginx -t && run_priv systemctl enable --now nginx && run_priv systemctl reload nginx

  if [ "$SSL_CHOICE" = "1" ]; then
    run_priv apt-get install -y -qq certbot python3-certbot-nginx
    run_priv certbot --nginx -d "$DOMAIN_HOST" --non-interactive --agree-tos --register-unsafely-without-email --redirect || log_warn "Certbot could not auto-issue SSL right now (verify DNS A record points to this VPS, then run: certbot --nginx -d ${DOMAIN_HOST})."
  fi
  log_ok "Nginx configured for ${DOMAIN_HOST}."
fi

# Live health check
log_info "Verifying local dashboard health..."
for i in $(seq 1 15); do
  CODE=$(curl -sS -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/health 2>/dev/null || echo "000")
  if [ "$CODE" = "200" ]; then
    log_ok "Dashboard is live and healthy (HTTP 200)!"
    break
  fi
  sleep 1
done

echo -e "${BLUE}=================================================${NC}"
echo -e "${GREEN}✅ INSTALLATION COMPLETE!${NC}"
echo -e "${CYAN}Dashboard URL : ${AUTH_URL:-http://127.0.0.1:3000}${NC}"
echo -e "${CYAN}Install Dir   : ${INSTALL_DIR}${NC}"
echo -e "${CYAN}PM2 Process   : ${PM2_NAME}${NC}"
echo -e "${YELLOW}Future updates: cd ${INSTALL_DIR} && bash update.sh${NC}"
echo -e "${BLUE}=================================================${NC}"
