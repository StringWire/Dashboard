import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer CRON_SECRET_CODESPACE`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await prisma.settings.findFirst();
  if (!settings || !settings.pteroUrl || !settings.pteroApiKey) {
    return NextResponse.json({ error: "Panel not configured" }, { status: 500 });
  }

  const cleanUrl = settings.pteroUrl.replace(/\/+$/, "");
  const pteroHeaders = {
    "Authorization": `Bearer ${settings.pteroApiKey}`,
    "Content-Type": "application/json",
    "Accept": "Application/vnd.pterodactyl.v1+json"
  };

  const allServers = await prisma.server.findMany({
    include: { egg: true, user: true }
  });

  let processed = 0;
  let suspended = 0;
  let deleted = 0;

  for (const server of allServers) {
    const hourlyCost = server.egg?.price ?? 10;

    if (!server.suspended) {
      let createdAtMs = null;
      try {
        if (server.id && server.id.length === 24) {
          createdAtMs = parseInt(server.id.substring(0, 8), 16) * 1000;
        }
      } catch (e) {}

      const ageMinutes = createdAtMs ? (Date.now() - createdAtMs) / (1000 * 60) : 999;
      if (ageMinutes < 50) {
        continue;
      }

      const freshUser = await prisma.user.findUnique({
        where: { id: server.userId },
        select: { id: true, coins: true }
      });
      const currentCoins = freshUser?.coins ?? 0;

      if (currentCoins >= hourlyCost) {
        await prisma.user.update({
          where: { id: server.userId },
          data: { coins: { decrement: hourlyCost } }
        });
        processed++;
      } else {
        if (server.pteroId) {
          try {
            await fetch(`${cleanUrl}/api/application/servers/${server.pteroId}/suspend`, {
              method: "POST", headers: pteroHeaders
            });
          } catch (e) {}
        }
        await prisma.server.update({
          where: { id: server.id },
          data: { suspended: true, status: "suspended", suspendedAt: new Date() }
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
              method: "DELETE", headers: pteroHeaders
            });
          } catch (e) {}
        }
        await prisma.server.delete({ where: { id: server.id } });
        deleted++;
      }
    }
  }

  return NextResponse.json({
    message: "Billing run complete",
    processed,
    suspended,
    deleted
  });
}
