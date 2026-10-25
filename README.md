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
- **Persistent Admin Access**: Set `ADMIN_DISCORD_ID` in `.env` to automatically promote and maintain Master Admin privileges on every login.
- **Node & Egg Management**: Configure nodes, memory allocations, server limits, and hourly coin rates.
- **Manual Billing Cycles**: One-click action to manually trigger billing and suspension sweeps.
- **Live Node Utilization**: Dynamic server count and percentage allocation tracking per node.

---

## 🏗️ Architecture & Requirements

- **Framework**: Next.js 15+ (App Router)
- **Database**: MongoDB 6.0+ configured with Replica Set `rs0` (required for Prisma multi-document transactions)
- **ORM**: Prisma 5+
- **Process Manager**: PM2
- **Panel Compatibility**: Pterodactyl Panel 1.x (Application API)

---

## ⚡ One-Click Automated VPS Installer (Recommended)

To deploy the dashboard on a fresh Ubuntu VPS:

```bash
apt update && apt upgrade -y
bash <(curl -s https://raw.githubusercontent.com/StringWire/Dashboard/main/install.sh)
```

The installer will automatically:
1. Install Node.js 20 LTS, Git, and PM2.
2. Clone the repository to `/root/host-dashboard`.
3. Prompt for your MongoDB, Discord OAuth, and Pterodactyl credentials.
4. Auto-generate a secure 32-byte `NEXTAUTH_SECRET`.
5. Run Prisma database migrations and build the production bundle.
6. Configure PM2 for automatic process management on boot.
7. Install the hourly billing worker into the system crontab.

---

## 💻 Manual Installation & Development Setup

### 1. Clone the Repository
```bash
git clone https://github.com/StringWire/Dashboard.git
cd Dashboard
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Edit `.env` and fill in your details:
```env
# Database (MongoDB Replica Set 'rs0' required)
DATABASE_URL="mongodb://127.0.0.1:27017/dashboard?replicaSet=rs0&directConnection=true"

# NextAuth Authentication
NEXTAUTH_SECRET="your-random-32-char-secret"
NEXTAUTH_URL="https://dashboard.yourdomain.com"

# Discord OAuth & Server Gatekeeper
DISCORD_CLIENT_ID="your_discord_client_id"
DISCORD_CLIENT_SECRET="your_discord_client_secret"
DISCORD_GUILD_ID="your_discord_guild_id"
DISCORD_BOT_TOKEN="your_discord_bot_token"
ADMIN_DISCORD_ID="your_admin_discord_user_id"
NEXT_PUBLIC_DISCORD_INVITE_URL="https://discord.gg/your-invite"

# Pterodactyl Application API Integration
PTERODACTYL_URL="https://panel.yourdomain.com"
PTERODACTYL_API_KEY="ptlc_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
```

### 4. Push Prisma Database Schema
```bash
npx prisma generate
npx prisma db push
```

### 5. Build & Start the Application
```bash
# Production Build
npm run build

# Start with PM2
pm2 start npm --name "dashboard" -- start
pm2 save
pm2 startup
```

### 6. Configure Background Billing Engine Crontab
Add the billing worker to your root crontab:
```bash
crontab -e
```
Add the following line:
```cron
0 * * * * cd /root/host-dashboard && /usr/bin/node worker.js >> /var/log/dashboard-billing.log 2>&1
```

---

## ⚙️ Environment Variables Reference

| Variable | Description |
| :--- | :--- |
| `DATABASE_URL` | MongoDB connection URI with Replica Set enabled (`replicaSet=rs0`) |
| `NEXTAUTH_SECRET` | Secure 32-character random string used for session encryption |
| `NEXTAUTH_URL` | Canonical public URL of your dashboard (e.g. `https://dashboard.example.com`) |
| `DISCORD_CLIENT_ID` | OAuth2 Client ID from Discord Developer Portal |
| `DISCORD_CLIENT_SECRET` | OAuth2 Client Secret from Discord Developer Portal |
| `DISCORD_GUILD_ID` | Discord Server ID required for the Gatekeeper check |
| `DISCORD_BOT_TOKEN` | Discord Bot Token with Server Members Intent enabled |
| `ADMIN_DISCORD_ID` | Master Admin's Discord User ID (automatically granted ADMIN role on login) |
| `NEXT_PUBLIC_DISCORD_INVITE_URL` | Public invite link for users directed to join your Discord server |
| `PTERODACTYL_URL` | Full URL to your Pterodactyl Panel (e.g. `https://panel.example.com`) |
| `PTERODACTYL_API_KEY` | Pterodactyl Application API Key (`ptlc_...`) with full permissions |

---

## ⚡ Daily Management Cheat Sheet

### PM2 Application Commands
```bash
# View live application logs
pm2 logs dashboard

# Restart dashboard after code or environment variable changes
pm2 restart dashboard --update-env

# Check process status and memory usage
pm2 status
```

### MongoDB Database Commands
```bash
# Check if MongoDB container is healthy
docker ps | grep mongodb

# Open interactive MongoDB terminal
docker exec -it mongodb mongosh dashboard

# Check billing worker logs
tail -n 50 /var/log/dashboard-billing.log
```

---

## 🔒 Security Best Practices

- **Never commit `.env` or sensitive credentials** to version control.
- Ensure MongoDB is bound exclusively to `127.0.0.1` and not exposed to the public internet.
- Restrict Pterodactyl Application API key permissions to only the necessary resources.
- Use a reverse proxy (e.g., Nginx, Caddy, or Cloudflare) with valid SSL/TLS certificates.
