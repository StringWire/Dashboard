import { PrismaClient } from "@prisma/client";
import { redirect } from "next/navigation";

const prisma = new PrismaClient();

// Cache to prevent hitting Discord API rate limits on every rapid refresh (30s TTL)
const guildMemberCache = new Map<string, { inGuild: boolean; checkedAt: number }>();

export async function checkAndEnforceGuildMembership(userId: string) {
  const guildId = process.env.DISCORD_GUILD_ID;
  const botToken = process.env.DISCORD_BOT_TOKEN;

  if (!guildId || !botToken) return true;

  // Check in-memory cache
  const cached = guildMemberCache.get(userId);
  if (cached && Date.now() - cached.checkedAt < 30000) {
    if (!cached.inGuild) {
      await forceLogoutUser(userId);
      redirect("/?error=MustJoinDiscord");
    }
    return true;
  }

  // Look up user's linked Discord account ID
  const account = await prisma.account.findFirst({
    where: { userId: userId, provider: "discord" }
  });

  const discordUserId = account?.providerAccountId;
  if (!discordUserId) return true;

  let shouldRedirect = false;

  try {
    const res = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${discordUserId}`, {
      headers: {
        Authorization: `Bot ${botToken}`,
        "User-Agent": "HostDashboard (1.0)",
      },
      cache: "no-store",
    });

    if (res.status === 404) {
      console.log(`[AUTH] User ${userId} (${discordUserId}) left the Discord server. Revoking session and logging out.`);
      guildMemberCache.set(userId, { inGuild: false, checkedAt: Date.now() });
      await forceLogoutUser(userId);
      shouldRedirect = true;
    } else if (res.ok) {
      guildMemberCache.set(userId, { inGuild: true, checkedAt: Date.now() });
      return true;
    }
  } catch (err: any) {
    if (err?.digest?.startsWith("NEXT_REDIRECT")) {
      throw err;
    }
    console.error("[AUTH] Error checking Discord guild membership during session:", err);
  }

  if (shouldRedirect) {
    redirect("/?error=MustJoinDiscord");
  }

  return true;
}

async function forceLogoutUser(userId: string) {
  try {
    // Delete all NextAuth sessions for this user in the database
    await prisma.session.deleteMany({
      where: { userId: userId }
    });
  } catch (err) {
    console.error("Failed to delete user sessions:", err);
  }
}
