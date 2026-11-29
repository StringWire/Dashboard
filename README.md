# Blackflame Studio Dashboard

Automated hosting panel dashboard built with Next.js (App Router), Prisma, MongoDB, and Pterodactyl Panel integration.

## Features

- **Discord OAuth & Guild Gatekeeper**: Verifies Discord server membership during sign-in and revokes active sessions in MongoDB if a user leaves the Discord server.
- **Ad Coin Reward System**: Server-stamped 30-second ad watch timer with window-close validation (`lastAdWatchAt`) to prevent instant-claim bypasses.
- **Automated Hourly Billing (`worker.js`)**: Runs hourly via crontab, skips servers inside the 50-minute post-deploy grace period, deducts per-egg coin rates, suspends servers in Pterodactyl when coins run out, and deletes servers suspended longer than `deleteAfterHours` (default `48`).
- **Self-Service Panel Controls**: Users can deploy servers, unsuspend servers after topping up coins, delete servers, and reset their Pterodactyl account password directly from the dashboard.
- **Admin Panel (`/admin`)**: Restricted to `ADMIN` users (auto-promoted via `ADMIN_DISCORD_ID`). Supports managing users, coins, servers, nodes, eggs, manual billing runs, and platform settings.

## Requirements

- Ubuntu 20.04 / 22.04 / 24.04 or Debian 11 / 12
- Node.js 20+
- MongoDB 7+ with Replica Set `rs0` enabled
- PM2 process manager
- Pterodactyl Panel 1.x with an Application API key (`ptla_...`)

## Fresh VPS Installation

Run the interactive setup script on a fresh VPS:

```bash
apt update && apt upgrade -y
bash <(curl -sSL https://raw.githubusercontent.com/StringWire/Dashboard/main/install.sh)
```

The installer sets up Node.js 20, PM2, Docker + MongoDB (`rs0`), `.env`, Prisma schema push, production build, hourly billing cron (`worker.js`), and optional Nginx + SSL. During setup it prompts for:

- Branding and Dashboard URL (`NEXTAUTH_URL`)
- Discord OAuth credentials, Guild ID, Bot Token, Admin Discord ID, and Invite URL
- Pterodactyl Panel URL and Application API Key
- Master Platform Settings (`AD_LINK`, `AD_COINS`, `MAX_SERVERS`, `SUSPEND_HOURS`, `DELETE_AFTER_HOURS`)
- Optional initial Infrastructure Node and Pterodactyl Egg(s)

To re-run the interactive MongoDB settings, node, or egg wizard anytime:

```bash
cd /root/host-dashboard && npm run setup:settings
```

## Updating an Existing Install

Pull the latest changes and rebuild without overwriting `.env` or MongoDB data:

```bash
cd /root/host-dashboard && bash update.sh
```

Or run remotely:

```bash
bash <(curl -sSL https://raw.githubusercontent.com/StringWire/Dashboard/main/update.sh)
```

Flags:
- `--stash`: Stash local tracked edits before pulling.
- `--force`: Reset tracked files to `origin/main` (`.env` is preserved and backed up to `.env.bak`).
- `--dir /custom/path`: Specify a custom installation directory.

## Environment Variables

| Variable | Description |
| :--- | :--- |
| `NEXT_PUBLIC_SITE_NAME` | Platform display name (default: `Blackflame Studio`) |
| `NEXT_PUBLIC_MANAGED_BY` | Footer owner label on login screen (default: `String Wire Gamer`) |
| `DATABASE_URL` | MongoDB connection URI with `replicaSet=rs0` |
| `NEXTAUTH_SECRET` | Random 32-char secret for NextAuth session encryption |
| `NEXTAUTH_URL` | Public URL of the dashboard (e.g. `https://dashboard.example.com`) |
| `CRON_SECRET` | Bearer token for `/api/billing` |
| `DISCORD_CLIENT_ID` | Discord OAuth2 Client ID |
| `DISCORD_CLIENT_SECRET` | Discord OAuth2 Client Secret |
| `DISCORD_GUILD_ID` | Discord Server ID checked by the gatekeeper |
| `DISCORD_BOT_TOKEN` | Discord Bot Token (Server Members Intent enabled) |
| `ADMIN_DISCORD_ID` | Discord User ID automatically promoted to `ADMIN` on login |
| `NEXT_PUBLIC_DISCORD_INVITE_URL` | Invite URL shown to non-members |
| `PTERODACTYL_URL` | Pterodactyl Panel base URL |
| `PTERODACTYL_API_KEY` | Pterodactyl Application API Key (`ptla_...`) |
| `AD_LINK` | Direct ad link seeded into settings |
| `AD_COINS` | Coins awarded per completed ad watch (default: `15`) |
| `MAX_SERVERS` | Max servers per user (default: `3`) |
| `SUSPEND_HOURS` | Default suspend window hours (default: `24`) |
| `DELETE_AFTER_HOURS` | Hours after suspension before auto-deletion (default: `48`) |

## Useful Commands

```bash
# PM2
pm2 status
pm2 logs dashboard
pm2 restart dashboard --update-env

# Billing worker & settings
cd /root/host-dashboard && npm run billing
cd /root/host-dashboard && npm run setup:settings
tail -n 50 /var/log/dashboard-billing.log

# Health check
curl -s http://127.0.0.1:3000/api/health
```
