import { NextAuthOptions } from "next-auth";
import DiscordProvider from "next-auth/providers/discord";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    DiscordProvider({
      clientId: process.env.DISCORD_CLIENT_ID!,
      clientSecret: process.env.DISCORD_CLIENT_SECRET!,
      issuer: "https://discord.com",
    }),
  ],
  session: {
    strategy: "database",
    maxAge: 6 * 60 * 60, // 6 hours
  },
  pages: {
    signIn: "/",
    error: "/",
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      const discordUserId = account?.providerAccountId;
      if (!discordUserId) {
        return false;
      }

      // --- DISCORD SERVER MEMBERSHIP GATEKEEPER ---
      const guildId = process.env.DISCORD_GUILD_ID;
      const botToken = process.env.DISCORD_BOT_TOKEN;

      if (guildId && botToken) {
        try {
          const res = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${discordUserId}`, {
            headers: {
              Authorization: `Bot ${botToken}`,
              "User-Agent": "HostDashboard (1.0)",
            },
            cache: "no-store",
          });

          if (res.status === 404) {
            console.log(`[AUTH] Blocked login for ${user.email || discordUserId}: Not in Blackflame Studio Discord server.`);
            return "/?error=MustJoinDiscord";
          }

          if (!res.ok) {
            console.warn(`[AUTH] Discord API member check returned status: ${res.status}`);
          }
        } catch (err) {
          console.error("[AUTH] Error checking Discord guild membership:", err);
        }
      }

      // --- MASTER ADMIN AUTO-PROMOTION ---
      if (profile && account?.providerAccountId === process.env.ADMIN_DISCORD_ID) {
        try {
          await prisma.user.update({
            where: { email: user.email! },
            data: { role: 'ADMIN' } 
          });
          console.log(`⭐ Master Admin ${user.name} has entered the dashboard!`);
        } catch (error) {
          console.error("Failed to promote admin:", error);
        }
      }

      return true;
    },
    
    async session({ session, user }: any) {
      if (session.user) {
        session.user.id = user.id;
        session.user.role = user.role;
        session.user.coins = user.coins;
      }
      return session;
    }
  },
  secret: process.env.NEXTAUTH_SECRET,
};
