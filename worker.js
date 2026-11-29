#!/usr/bin/env node
/**
 * Blackflame Studio - Background Billing & Suspension Engine
 * Executed hourly via crontab:
 * 0 * * * * cd /root/host-dashboard && /usr/bin/node worker.js >> /var/log/dashboard-billing.log 2>&1
 */

try { require('dotenv').config({ quiet: true }); } catch (_) {}
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function runBilling() {
  const startedAt = new Date();
  const timeStr = startedAt.toISOString();
  console.log(`\n========================================================`);
  console.log(`[${timeStr}] ⚡ BLACKFLAME BILLING & SUSPENSION ENGINE START`);
  console.log(`========================================================`);

  const dbSettings = await prisma.settings.findFirst();
  const settings = {
    pteroUrl: (dbSettings?.pteroUrl || process.env.PTERODACTYL_URL || '').trim(),
    pteroApiKey: (dbSettings?.pteroApiKey || process.env.PTERODACTYL_API_KEY || '').trim(),
    deleteAfterHours: dbSettings?.deleteAfterHours || Number.parseInt(process.env.DELETE_AFTER_HOURS || '48', 10) || 48,
  };
  if (!settings.pteroUrl || !settings.pteroApiKey) {
    console.error(`[${timeStr}] ❌ Panel settings missing or incomplete. Aborting billing run.`);
    return { error: "Panel not configured" };
  }

  const cleanUrl = settings.pteroUrl.replace(/\/+$/, '');
  const pteroHeaders = {
    'Authorization': `Bearer ${settings.pteroApiKey}`,
    'Content-Type': 'application/json',
    'Accept': 'Application/vnd.pterodactyl.v1+json'
  };

  const allServers = await prisma.server.findMany({
    include: {
      egg: true,
      user: {
        select: {
          id: true,
          email: true,
          coins: true
        }
      }
    }
  });

  console.log(`[${timeStr}] Found ${allServers.length} total server(s) in system.`);

  let activeCount = 0;
  let billedCount = 0;
  let suspendedCount = 0;
  let deletedCount = 0;
  let graceCount = 0;

  for (const server of allServers) {
    const hourlyCost = server.egg?.price ?? 10;

    // --- CASE 1: SERVER IS ACTIVE ---
    if (!server.suspended) {
      activeCount++;

      // Check server creation timestamp (from ObjectId)
      let createdAtMs = null;
      try {
        if (server.id && server.id.length === 24) {
          createdAtMs = parseInt(server.id.substring(0, 8), 16) * 1000;
        }
      } catch (e) {}

      // If created less than 50 minutes ago, skip (first hour was paid during provisioning)
      const ageMinutes = createdAtMs ? (Date.now() - createdAtMs) / (1000 * 60) : 999;
      if (ageMinutes < 50) {
        console.log(`[${timeStr}] ⏳ Server "${server.name}" (#${server.pteroId || 'N/A'}) was created ${Math.round(ageMinutes)}m ago (Grace period). Skipping deduction.`);
        graceCount++;
        continue;
      }

      // Fetch fresh coin balance for the user
      const freshUser = await prisma.user.findUnique({
        where: { id: server.userId },
        select: { id: true, email: true, coins: true }
      });

      const currentCoins = freshUser?.coins ?? 0;

      if (currentCoins >= hourlyCost) {
        // User has enough coins -> Deduct hourly rate
        await prisma.user.update({
          where: { id: server.userId },
          data: { coins: { decrement: hourlyCost } }
        });
        billedCount++;
        console.log(`[${timeStr}] 💰 Deducted ${hourlyCost} coins from "${freshUser?.email}". New balance: ${currentCoins - hourlyCost} coins for "${server.name}"`);
      } else {
        // INSUFFICIENT COINS -> SUSPEND SERVER IMMEDIATELY!
        console.log(`[${timeStr}] ⚠️ OUT OF COINS! User "${freshUser?.email}" has ${currentCoins} coins (Needs: ${hourlyCost}). Suspending server "${server.name}" (#${server.pteroId})...`);

        if (server.pteroId) {
          try {
            const pteroRes = await fetch(`${cleanUrl}/api/application/servers/${server.pteroId}/suspend`, {
              method: 'POST',
              headers: pteroHeaders
            });
            console.log(`[${timeStr}] 🔒 Pterodactyl Suspend response: ${pteroRes.status}`);
          } catch (pteroErr) {
            console.error(`[${timeStr}] ❌ Error calling Pterodactyl suspend for server #${server.pteroId}:`, pteroErr.message);
          }
        }

        await prisma.server.update({
          where: { id: server.id },
          data: {
            suspended: true,
            status: 'suspended',
            suspendedAt: new Date()
          }
        });

        suspendedCount++;
        console.log(`[${timeStr}] 🚫 Server "${server.name}" (#${server.pteroId}) successfully suspended in DB & Panel.`);
      }
    }
    // --- CASE 2: SERVER IS SUSPENDED -> CHECK AUTO-DELETION (GRIM REAPER) ---
    else if (server.suspended && server.suspendedAt) {
      const hoursSinceSuspension = (Date.now() - new Date(server.suspendedAt).getTime()) / (1000 * 60 * 60);
      const deleteLimit = settings.deleteAfterHours || 48;

      if (hoursSinceSuspension >= deleteLimit) {
        console.log(`[${timeStr}] 💀 GRIM REAPER: Server "${server.name}" suspended for ${hoursSinceSuspension.toFixed(1)}h >= ${deleteLimit}h limit. Permanently deleting...`);

        if (server.pteroId) {
          try {
            const pteroDel = await fetch(`${cleanUrl}/api/application/servers/${server.pteroId}`, {
              method: 'DELETE',
              headers: pteroHeaders
            });
            console.log(`[${timeStr}] 🗑️ Pterodactyl Delete response: ${pteroDel.status}`);
          } catch (pteroErr) {
            console.error(`[${timeStr}] ❌ Error calling Pterodactyl delete:`, pteroErr.message);
          }
        }

        await prisma.server.delete({ where: { id: server.id } });
        deletedCount++;
        console.log(`[${timeStr}] 🗑️ Server "${server.name}" removed from database.`);
      }
    }
  }

  const durationSec = ((Date.now() - startedAt.getTime()) / 1000).toFixed(2);
  console.log(`========================================================`);
  console.log(`[${new Date().toISOString()}] ✅ BILLING COMPLETE (${durationSec}s):`);
  console.log(`   Total Servers Checked: ${allServers.length}`);
  console.log(`   Active Servers:        ${activeCount}`);
  console.log(`   Successfully Billed:   ${billedCount}`);
  console.log(`   Grace Period Skipped:  ${graceCount}`);
  console.log(`   Servers Suspended:     ${suspendedCount}`);
  console.log(`   Servers Auto-Deleted:  ${deletedCount}`);
  console.log(`========================================================\n`);

  return {
    success: true,
    activeCount,
    billedCount,
    graceCount,
    suspendedCount,
    deletedCount
  };
}

if (require.main === module) {
  runBilling()
    .catch((err) => {
      console.error("Fatal error in billing worker:", err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}

module.exports = { runBilling };
