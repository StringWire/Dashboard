#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Seeds or updates MongoDB Platform Settings, Nodes, and Eggs from .env / CLI.
 * Safe by default: never overwrites existing DB settings unless SEED_OVERWRITE=true
 * or run with --interactive.
 */

try { require("dotenv").config({ quiet: true }); } catch {}
const readline = require("readline");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

function parsePositiveInt(val, fallback) {
  const num = Number.parseInt(String(val ?? ""), 10);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function parseNonNegativeInt(val, fallback) {
  const num = Number.parseInt(String(val ?? ""), 10);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function buildSettingsFromEnv(existing) {
  const pteroUrl = (process.env.PTERODACTYL_URL || existing?.pteroUrl || "").trim();
  const pteroApiKey = (process.env.PTERODACTYL_API_KEY || existing?.pteroApiKey || "").trim();
  const adLink = (process.env.AD_LINK ?? existing?.adLink ?? "").trim();

  return {
    pteroUrl,
    pteroApiKey,
    mcRam: parsePositiveInt(process.env.MC_RAM, existing?.mcRam ?? 2048),
    botRam: parsePositiveInt(process.env.BOT_RAM, existing?.botRam ?? 512),
    storage: parsePositiveInt(process.env.STORAGE, existing?.storage ?? 5120),
    adLink,
    adCoins: parsePositiveInt(process.env.AD_COINS, existing?.adCoins ?? 15),
    maxServers: parsePositiveInt(process.env.MAX_SERVERS, existing?.maxServers ?? 3),
    suspendHours: parsePositiveInt(process.env.SUSPEND_HOURS, existing?.suspendHours ?? 24),
    deleteAfterHours: parsePositiveInt(process.env.DELETE_AFTER_HOURS, existing?.deleteAfterHours ?? 48),
  };
}

async function seedFromEnv() {
  const overwrite = process.env.SEED_OVERWRITE === "true";
  const existing = await prisma.settings.findFirst();

  if (!existing) {
    const data = buildSettingsFromEnv(null);
    await prisma.settings.create({ data });
    console.log("[SEED] Created initial MongoDB Settings document.");
  } else if (overwrite) {
    const data = buildSettingsFromEnv(existing);
    await prisma.settings.update({ where: { id: existing.id }, data });
    console.log("[SEED] Updated existing MongoDB Settings document.");
  } else {
    console.log("[SEED] MongoDB Settings already present; keeping existing configuration.");
  }

  const nodeName = (process.env.INIT_NODE_NAME || "").trim();
  if (nodeName) {
    const existingNode = await prisma.node.findFirst({ where: { name: nodeName } });
    if (!existingNode) {
      await prisma.node.create({
        data: {
          name: nodeName,
          location: (process.env.INIT_NODE_LOCATION || nodeName).trim(),
          ram: parsePositiveInt(process.env.INIT_NODE_RAM, 6144),
          ramUsed: 0,
          maxServers: parsePositiveInt(process.env.INIT_NODE_MAX_SERVERS, 15),
        },
      });
      console.log(`[SEED] Added Infrastructure Node: ${nodeName}`);
    } else {
      console.log(`[SEED] Node "${nodeName}" already exists; skipped.`);
    }
  }

  const eggsRaw = (process.env.INIT_EGGS_JSON || "").trim();
  if (eggsRaw) {
    let eggs = [];
    try {
      eggs = JSON.parse(eggsRaw);
    } catch (err) {
      console.error("[SEED] Invalid INIT_EGGS_JSON payload:", err.message);
    }
    if (Array.isArray(eggs)) {
      for (const item of eggs) {
        const name = String(item?.name || "").trim();
        const pteroNestId = parsePositiveInt(item?.pteroNestId, 0);
        const pteroEggId = parsePositiveInt(item?.pteroEggId, 0);
        if (!name || pteroNestId <= 0 || pteroEggId <= 0) continue;

        const duplicate = await prisma.egg.findFirst({
          where: { pteroNestId, pteroEggId },
        });
        if (!duplicate) {
          await prisma.egg.create({
            data: {
              name,
              pteroNestId,
              pteroEggId,
              ram: parsePositiveInt(item?.ram, 1024),
              cpu: parsePositiveInt(item?.cpu, 100),
              disk: parsePositiveInt(item?.disk, 5120),
              price: parseNonNegativeInt(item?.price, 25),
              backups: parseNonNegativeInt(item?.backups, 1),
              databases: parseNonNegativeInt(item?.databases, 1),
              allocations: parsePositiveInt(item?.allocations, 1),
              cpuPinning: String(item?.cpuPinning || "").trim(),
            },
          });
          console.log(`[SEED] Added Egg: ${name} (Nest ${pteroNestId}, Egg ${pteroEggId})`);
        } else {
          console.log(`[SEED] Egg (Nest ${pteroNestId}, Egg ${pteroEggId}) already exists; skipped.`);
        }
      }
    }
  }
}

async function runInteractive() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q, defVal = "") =>
    new Promise((resolve) => {
      const suffix = defVal !== "" ? ` [${defVal}]` : "";
      rl.question(`${q}${suffix}: `, (ans) => {
        const trimmed = ans.trim();
        resolve(trimmed === "" ? String(defVal) : trimmed);
      });
    });

  try {
    console.log("\n=== Blackflame Studio - Platform Settings Setup ===");
    const existing = await prisma.settings.findFirst();
    const defaults = buildSettingsFromEnv(existing);

    const pteroUrl = await ask("Pterodactyl Panel URL", defaults.pteroUrl);
    const keyHint = defaults.pteroApiKey ? "<keep current>" : "";
    const keyInput = await ask("Pterodactyl Application API Key (ptla_...)", keyHint);
    const pteroApiKey = keyInput === "<keep current>" ? defaults.pteroApiKey : keyInput;
    const adLink = await ask("Adsterra / Ad Direct Link (optional)", defaults.adLink);
    const adCoins = parsePositiveInt(await ask("Coins Per Ad Watch", defaults.adCoins), defaults.adCoins);
    const maxServers = parsePositiveInt(await ask("Max Servers Per User", defaults.maxServers), defaults.maxServers);
    const deleteAfterHours = parsePositiveInt(
      await ask("Grim Reaper Delete After Hours", defaults.deleteAfterHours),
      defaults.deleteAfterHours
    );
    const suspendHours = parsePositiveInt(
      await ask("Default Suspend Hours", defaults.suspendHours),
      defaults.suspendHours
    );

    const data = {
      pteroUrl,
      pteroApiKey,
      adLink,
      adCoins,
      maxServers,
      deleteAfterHours,
      suspendHours,
      mcRam: defaults.mcRam,
      botRam: defaults.botRam,
      storage: defaults.storage,
    };

    if (existing) {
      await prisma.settings.update({ where: { id: existing.id }, data });
    } else {
      await prisma.settings.create({ data });
    }
    console.log("[OK] Saved Master Platform Settings to MongoDB.");

    const addNodeAns = (await ask("Add an Infrastructure Node now? (y/N)", "N")).toLowerCase();
    if (addNodeAns === "y" || addNodeAns === "yes") {
      const name = await ask("Node Name (e.g. DE)", "DE");
      const location = await ask("Node Location (e.g. DE)", name);
      const ram = parsePositiveInt(await ask("Total RAM (MB)", "6144"), 6144);
      const nodeMax = parsePositiveInt(await ask("Max Server Capacity", "15"), 15);
      await prisma.node.create({ data: { name, location, ram, ramUsed: 0, maxServers: nodeMax } });
      console.log(`[OK] Added Node "${name}".`);
    }

    let addEggAns = (await ask("Add a Pterodactyl Egg now? (y/N)", "N")).toLowerCase();
    while (addEggAns === "y" || addEggAns === "yes") {
      const name = await ask("Egg Name (e.g. Paper MC)", "Paper MC");
      const pteroNestId = parsePositiveInt(await ask("Pterodactyl Nest ID", "1"), 1);
      const pteroEggId = parsePositiveInt(await ask("Pterodactyl Egg ID", "1"), 1);
      const ram = parsePositiveInt(await ask("RAM (MB)", "1024"), 1024);
      const cpu = parsePositiveInt(await ask("CPU (%)", "100"), 100);
      const disk = parsePositiveInt(await ask("Disk (MB)", "5120"), 5120);
      const price = parseNonNegativeInt(await ask("Hourly Price (Coins/hr)", "25"), 25);
      const backups = parseNonNegativeInt(await ask("Backups Limit", "1"), 1);
      const databases = parseNonNegativeInt(await ask("Databases Limit", "1"), 1);
      const allocations = parsePositiveInt(await ask("Port Allocations", "1"), 1);
      const cpuPinning = await ask("CPU Pinning (optional)", "");

      await prisma.egg.create({
        data: { name, pteroNestId, pteroEggId, ram, cpu, disk, price, backups, databases, allocations, cpuPinning },
      });
      console.log(`[OK] Added Egg "${name}".`);
      addEggAns = (await ask("Add another Pterodactyl Egg? (y/N)", "N")).toLowerCase();
    }
  } finally {
    rl.close();
  }
}

async function main() {
  if (process.argv.includes("--interactive")) {
    await runInteractive();
  } else {
    await seedFromEnv();
  }
}

main()
  .catch((err) => {
    console.error("[SEED] Error:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
