# Blackflame Studio Dashboard 🔥

A high-performance, automated hosting dashboard built with **Next.js (App Router)**, **Prisma**, and **MongoDB**, fully integrated with **Pterodactyl Panel**.

---

## 🚀 Key Features & System Capabilities

### 🛡️ Discord Server Gatekeeper & Real-Time Departure Kickout
- **Membership Verification**: OAuth sign-in automatically verifies whether the user is an active member of your official Discord server via the Discord REST API. Non-members are blocked from signing in with a clear alert and invite prompt.
- **Active Session Revocation**: When users browse the dashboard, their membership status is periodically validated against Discord's API with an in-memory TTL cache. If a user leaves the Discord server, their active sessions in MongoDB are immediately deleted and they are redirected to login.

### ⏱️ Secure 30-Second Ad Verification Engine
- **Anti-Cheat Protection**: Prevents instant reward-claiming exploits. The server stamps the start timestamp (`lastAdWatchAt` in MongoDB) and rejects claims submitted before 30 seconds elapse.
- **Real-Time Tab Tracking**: Monitors the opened ad window state (`window.closed`). If the user closes the ad tab before 30 seconds are up, the reward session is instantly cancelled.
- **Live Progress UI**: Visual progress bar, live countdown, and explicit verification state.

### ⚡ Automated Hourly Billing & Server Suspension Engine (`worker.js`)
- **Hourly Cron Execution**: Dedicated background worker runs every hour via Linux crontab (`0 * * * *`).
- **Dynamic Pricing**: Deducts coins hourly based on active server resource tiers configured in each Egg.
- **50-Minute Grace Period**: Newly provisioned servers are exempt from hourly deductions for the first 50 minutes so users are never double-billed.
- **Automatic Suspension**: Calls Pterodactyl API (`POST /api/application/servers/{id}/suspend`) and marks status as `suspended` in MongoDB when a user's balance reaches 0.
- **Self-Service Reactivation**: Users can earn coins through ads and unsuspend their servers directly from the dashboard.
- **💀 Grim Reaper Deletion**: Automatically purges servers that have remained suspended longer than `deleteAfterHours` (default 48h) from both Pterodactyl and MongoDB.

### 🔑 Self-Service Pterodactyl Password Reset
- Embedded modal in the dashboard allows users to set a custom password or auto-generate a secure 12-character random strong password for their Pterodactyl account without requiring admin intervention.

### 🔞 Mandatory 18+ Third-Party Ads Checkmark & Advisory
- Pre-login advisory checkmark requires users to acknowledge that external third-party ad networks may show mature content before the "Login with Discord" button unlocks.
- Glassmorphic `AdNoticeModal` available on-demand inside the dashboard.

### 👑 Master Admin Portal (`/admin`)
- **Protected Admin Access**: `/admin` and all admin actions strictly require an authenticated user with `role = "ADMIN"` (`ADMIN_DISCORD_ID` in `.env` auto-promotes your Discord account on login).
- **Node & Egg Management**: Configure nodes, memory allocations, server limits, and hourly coin rates.
- **Manual Billing Cycles**: One-click action to manually trigger billing and suspension sweeps.
- **Live Node Utilization**: Dynamic server count and percentage allocation tracking per node.

---

## 🏗️ Architecture & Requirements

- **Framework**: Next.js 16+ (App Router)
- **Database**: MongoDB 7+ configured with Replica Set `rs0` (required for Prisma multi-document transactions)
- **ORM**: Prisma 5+
- **Process Manager**: PM2 (auto-installed if missing)
- **Panel Compatibility**: Pterodactyl Panel 1.x (Application API)

---

## ⚡ One-Click Automated Fresh VPS Installer

To deploy the entire dashboard stack from scratch on a fresh Ubuntu / Debian VPS (automatically sets up Node.js 20, PM2, Docker + MongoDB `rs0`, `.env`, Prisma, build, cron, and optional Nginx + SSL):

```bash
apt update && apt upgrade -y
bash <(curl -sSL https://raw.githubusercontent.com/StringWire/Dashboard/main/install.sh)
```

What `install.sh` handles automatically:
1. Installs Node.js 20 LTS, Git, OpenSSL, and **auto-installs PM2** (or keeps existing PM2 and registers the `dashboard` process).
2. Auto-provisions Docker + MongoDB with Replica Set `rs0` initialized (`127.0.0.1:27017`) — or lets you supply an external MongoDB URI.
3. Clones the repository to `/root/host-dashboard` (or detects existing installation to run `update.sh`).
4. Prompts for your Discord OAuth, Bot Token, Admin ID, and Pterodactyl credentials, while auto-generating `NEXTAUTH_SECRET` and `CRON_SECRET`.
5. Pushes Prisma schema, builds production Next.js assets, registers `dashboard` in PM2 (with `pm2 startup` persistence), installs the hourly billing cron, and optionally sets up Nginx + Let's Encrypt / SSL.

---

## 🔄 One-Command Easy Update

Whenever new updates are pushed to GitHub, update your running VPS in **one command** with zero `.env` or database loss:

```bash
cd /root/host-dashboard && bash update.sh
```

Or run remotely from anywhere:
```bash
bash <(curl -sSL https://raw.githubusercontent.com/StringWire/Dashboard/main/update.sh)
```

Options for `update.sh`:
- `--stash` — Stashes any local edits before pulling updates.
- `--force` — Resets tracked files cleanly to `origin/main` (always preserves `.env` and backs it up to `.env.bak`).
- `--dir /custom/path` — Specify a custom install directory.

---

## ⚙️ Environment Variables Reference

| Variable | Description |
| :--- | :--- |
| `DATABASE_URL` | MongoDB connection URI with Replica Set enabled (`replicaSet=rs0`) |
| `NEXTAUTH_SECRET` | Secure 32-character random string used for session encryption |
| `NEXTAUTH_URL` | Canonical public URL of your dashboard (e.g. `https://dashboard.example.com`) |
| `CRON_SECRET` | Bearer secret used to authorize `/api/billing` requests |
| `DISCORD_CLIENT_ID` | OAuth2 Client ID from Discord Developer Portal |
| `DISCORD_CLIENT_SECRET` | OAuth2 Client Secret from Discord Developer Portal |
| `DISCORD_GUILD_ID` | Discord Server ID required for the Gatekeeper check |
| `DISCORD_BOT_TOKEN` | Discord Bot Token with Server Members Intent enabled |
| `ADMIN_DISCORD_ID` | Master Admin's Discord User ID (automatically granted ADMIN role on login) |
| `NEXT_PUBLIC_DISCORD_INVITE_URL` | Public invite link for users directed to join your Discord server |
| `PTERODACTYL_URL` | Full URL to your Pterodactyl Panel (e.g. `https://panel.example.com`) |
| `PTERODACTYL_API_KEY` | Pterodactyl Application API Key (`ptla_...`) with full permissions |

---

## ⚡ Daily Management Cheat Sheet

### PM2 Application Commands
```bash
# View live application logs
pm2 logs dashboard

# Restart dashboard after environment variable edits
pm2 restart dashboard --update-env

# Check process status and memory usage
pm2 status
```

### MongoDB & Billing Worker Commands
```bash
# Check if MongoDB container is healthy
docker ps | grep mongodb

# Open interactive MongoDB terminal
docker exec -it mongodb mongosh dashboard

# Manually run a billing sweep
cd /root/host-dashboard && npm run billing

# Check billing worker logs
tail -n 50 /var/log/dashboard-billing.log
```

### Health Endpoint
```bash
curl -s http://127.0.0.1:3000/api/health
```
