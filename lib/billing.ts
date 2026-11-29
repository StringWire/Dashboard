import { prisma } from "./prisma";
import { getPlatformSettings } from "./settings";

export interface BillingCycleSummary {
  processed: number;
  suspended: number;
  deleted: number;
  graceSkipped: number;
}

/**
 * Runs a billing, suspension, and auto-deletion sweep across all servers.
 * @param skipGracePeriod Manual admin runs skip the 50-minute post-deploy grace period.
 */
export async function runBillingCycle(skipGracePeriod = false): Promise<BillingCycleSummary> {
  const settings = await getPlatformSettings();
  if (!settings || !settings.pteroUrl || !settings.pteroApiKey) {
    throw new Error("Panel settings missing or incomplete.");
  }

  const cleanUrl = settings.pteroUrl.replace(/\/+$/, "");
  const pteroHeaders = {
    Authorization: `Bearer ${settings.pteroApiKey}`,
    "Content-Type": "application/json",
    Accept: "Application/vnd.pterodactyl.v1+json",
  };

  const allServers = await prisma.server.findMany({
    include: { egg: true },
  });

  let processed = 0;
  let suspended = 0;
  let deleted = 0;
  let graceSkipped = 0;

  for (const server of allServers) {
    const hourlyCost = server.egg?.price ?? 10;

    if (!server.suspended) {
      if (!skipGracePeriod) {
        let createdAtMs: number | null = null;
        try {
          if (server.id && server.id.length === 24) {
            createdAtMs = parseInt(server.id.substring(0, 8), 16) * 1000;
          }
        } catch {
          // Ignore malformed ObjectId timestamps
        }

        const ageMinutes = createdAtMs ? (Date.now() - createdAtMs) / (1000 * 60) : 999;
        if (ageMinutes < 50) {
          graceSkipped++;
          continue;
        }
      }

      const freshUser = await prisma.user.findUnique({
        where: { id: server.userId },
        select: { id: true, coins: true },
      });
      const currentCoins = freshUser?.coins ?? 0;

      if (currentCoins >= hourlyCost) {
        await prisma.user.update({
          where: { id: server.userId },
          data: { coins: { decrement: hourlyCost } },
        });
        processed++;
      } else {
        if (server.pteroId) {
          try {
            await fetch(`${cleanUrl}/api/application/servers/${server.pteroId}/suspend`, {
              method: "POST",
              headers: pteroHeaders,
            });
          } catch (err) {
            console.error(`Failed to suspend server #${server.pteroId} in Pterodactyl:`, err);
          }
        }
        await prisma.server.update({
          where: { id: server.id },
          data: { suspended: true, status: "suspended", suspendedAt: new Date() },
        });
        suspended++;
      }
    } else if (server.suspended && server.suspendedAt) {
      const hoursSinceSuspension = (Date.now() - new Date(server.suspendedAt).getTime()) / (1000 * 60 * 60);
      const deletionLimit = settings.deleteAfterHours || 48;

      if (hoursSinceSuspension >= deletionLimit) {
        if (server.pteroId) {
          try {
            await fetch(`${cleanUrl}/api/application/servers/${server.pteroId}`, {
              method: "DELETE",
              headers: pteroHeaders,
            });
          } catch (err) {
            console.error(`Failed to delete server #${server.pteroId} in Pterodactyl:`, err);
          }
        }
        await prisma.server.delete({ where: { id: server.id } });
        deleted++;
      }
    }
  }

  return { processed, suspended, deleted, graceSkipped };
}
