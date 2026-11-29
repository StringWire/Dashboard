import { prisma } from "./prisma";

export interface PlatformSettings {
  id: string | null;
  pteroUrl: string;
  pteroApiKey: string;
  mcRam: number;
  botRam: number;
  storage: number;
  adLink: string;
  adCoins: number;
  maxServers: number;
  suspendHours: number;
  deleteAfterHours: number;
}

function parseIntEnv(val: string | undefined, fallback: number): number {
  if (!val) return fallback;
  const parsed = Number.parseInt(val, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Loads platform settings from MongoDB, falling back to environment
 * variables so a fresh installation works immediately before /admin saves.
 */
export async function getPlatformSettings(): Promise<PlatformSettings> {
  const db = await prisma.settings.findFirst();

  return {
    id: db?.id ?? null,
    pteroUrl: (db?.pteroUrl || process.env.PTERODACTYL_URL || "").trim(),
    pteroApiKey: (db?.pteroApiKey || process.env.PTERODACTYL_API_KEY || "").trim(),
    mcRam: db?.mcRam ?? parseIntEnv(process.env.MC_RAM, 2048),
    botRam: db?.botRam ?? parseIntEnv(process.env.BOT_RAM, 512),
    storage: db?.storage ?? parseIntEnv(process.env.STORAGE, 5120),
    adLink: (db?.adLink || process.env.AD_LINK || "").trim(),
    adCoins: db?.adCoins ?? parseIntEnv(process.env.AD_COINS, 15),
    maxServers: db?.maxServers ?? parseIntEnv(process.env.MAX_SERVERS, 3),
    suspendHours: db?.suspendHours ?? parseIntEnv(process.env.SUSPEND_HOURS, 24),
    deleteAfterHours: db?.deleteAfterHours ?? parseIntEnv(process.env.DELETE_AFTER_HOURS, 48),
  };
}
