"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getPlatformSettings } from "@/lib/settings";
import { requireAdminAction } from "@/lib/admin-auth";
import { runBillingCycle } from "@/lib/billing";

// --- MASTER SETTINGS ---
export async function saveSettings(formData: FormData) {
  await requireAdminAction();

  const existing = await prisma.settings.findFirst();
  const submittedKey = (formData.get("pteroApiKey") as string | null)?.trim() || "";

  const data = {
    pteroUrl: ((formData.get("pteroUrl") as string) || "").trim(),
    pteroApiKey: submittedKey || existing?.pteroApiKey || process.env.PTERODACTYL_API_KEY || "",
    adLink: ((formData.get("adLink") as string) || "").trim(),
    adCoins: Number(formData.get("adCoins")) || 10,
    maxServers: Number(formData.get("maxServers")) || 3,
    deleteAfterHours: Number(formData.get("deleteAfterHours")) || 48,
  };

  if (existing) {
    await prisma.settings.update({ where: { id: existing.id }, data });
  } else {
    await prisma.settings.create({ data });
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

// --- COIN MANAGEMENT ---
export async function addCoinsToUser(formData: FormData) {
  await requireAdminAction();

  const userId = formData.get("userId") as string;
  const amount = Math.abs(parseInt(formData.get("amount") as string) || 0);
  if (!userId || amount <= 0) return;

  await prisma.user.update({
    where: { id: userId },
    data: { coins: { increment: amount } },
  });

  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

export async function removeCoinsFromUser(formData: FormData) {
  await requireAdminAction();

  const userId = formData.get("userId") as string;
  const amount = Math.abs(parseInt(formData.get("amount") as string) || 0);
  if (!userId || amount <= 0) return;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (user) {
    const newBalance = Math.max(0, (user.coins ?? 0) - amount);
    await prisma.user.update({
      where: { id: userId },
      data: { coins: newBalance },
    });
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

export async function setCoinsForUser(formData: FormData) {
  await requireAdminAction();

  const userId = formData.get("userId") as string;
  const amount = Math.max(0, parseInt(formData.get("amount") as string) || 0);
  if (!userId) return;

  await prisma.user.update({
    where: { id: userId },
    data: { coins: amount },
  });

  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

// --- SERVER MANAGEMENT (CREATE & DELETE & SUSPEND) ---
export async function adminDeleteServer(formData: FormData) {
  await requireAdminAction();

  const serverId = formData.get("serverId") as string;
  if (!serverId) return;

  const server = await prisma.server.findUnique({ where: { id: serverId } });
  const settings = await getPlatformSettings();

  if (server?.pteroId && settings?.pteroUrl && settings?.pteroApiKey) {
    const cleanUrl = settings.pteroUrl.replace(/\/+$/, "");
    try {
      await fetch(`${cleanUrl}/api/application/servers/${server.pteroId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${settings.pteroApiKey}`,
          Accept: "Application/vnd.pterodactyl.v1+json",
        },
      });
    } catch (err) {
      console.error("Error deleting server from Pterodactyl:", err);
    }
  }

  await prisma.server.delete({ where: { id: serverId } });

  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

export async function adminToggleSuspendServer(formData: FormData) {
  await requireAdminAction();

  const serverId = formData.get("serverId") as string;
  if (!serverId) return;

  const server = await prisma.server.findUnique({ where: { id: serverId } });
  const settings = await getPlatformSettings();
  if (!server || !settings.pteroUrl || !settings.pteroApiKey) return;

  const cleanUrl = settings.pteroUrl.replace(/\/+$/, "");
  const pteroHeaders = {
    Authorization: `Bearer ${settings.pteroApiKey}`,
    "Content-Type": "application/json",
    Accept: "Application/vnd.pterodactyl.v1+json",
  };

  if (server.suspended) {
    if (server.pteroId) {
      try {
        await fetch(`${cleanUrl}/api/application/servers/${server.pteroId}/unsuspend`, {
          method: "POST",
          headers: pteroHeaders,
        });
      } catch (err) {
        console.error("Error unsuspending server in Pterodactyl:", err);
      }
    }
    await prisma.server.update({
      where: { id: serverId },
      data: { suspended: false, status: "running", suspendedAt: null },
    });
  } else {
    if (server.pteroId) {
      try {
        await fetch(`${cleanUrl}/api/application/servers/${server.pteroId}/suspend`, {
          method: "POST",
          headers: pteroHeaders,
        });
      } catch (err) {
        console.error("Error suspending server in Pterodactyl:", err);
      }
    }
    await prisma.server.update({
      where: { id: serverId },
      data: { suspended: true, status: "suspended", suspendedAt: new Date() },
    });
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

export async function adminCreateServer(formData: FormData) {
  await requireAdminAction();

  const userId = formData.get("userId") as string;
  const eggId = formData.get("eggId") as string;
  const nodeId = formData.get("nodeId") as string;
  const serverName = (formData.get("name") as string)?.trim() || "Admin Provisioned Server";

  const user = await prisma.user.findUnique({ where: { id: userId } });
  const egg = await prisma.egg.findUnique({ where: { id: eggId } });
  const node = await prisma.node.findUnique({ where: { id: nodeId } });
  const settings = await getPlatformSettings();

  if (!user || !egg || !node || !settings.pteroUrl || !settings.pteroApiKey) return;

  const cleanUrl = settings.pteroUrl.replace(/\/+$/, "");
  const pteroHeaders = {
    Authorization: `Bearer ${settings.pteroApiKey}`,
    "Content-Type": "application/json",
    Accept: "Application/vnd.pterodactyl.v1+json",
  };

  const userEmail = user.email || `user_${user.id.substring(0, 6)}@blackflamestudio.local`;
  const username =
    (user.name ? user.name.replace(/[^a-zA-Z0-9]/g, "") : "") ||
    userEmail.split("@")[0].replace(/[^a-zA-Z0-9]/g, "") ||
    `user${user.id.substring(0, 5)}`;

  let pteroUserId: number | null = null;
  const searchRes = await fetch(
    `${cleanUrl}/api/application/users?filter[email]=${encodeURIComponent(userEmail)}`,
    { headers: pteroHeaders }
  );
  if (searchRes.ok) {
    const sData = await searchRes.json();
    pteroUserId = sData?.data?.[0]?.attributes?.id;
  }

  if (!pteroUserId) {
    const panelPass = user.panelPassword || "AdminPass123!X9";
    const cRes = await fetch(`${cleanUrl}/api/application/users`, {
      method: "POST",
      headers: pteroHeaders,
      body: JSON.stringify({
        email: userEmail,
        username,
        first_name: user.name || "Customer",
        last_name: "User",
        password: panelPass,
      }),
    });
    const cData = await cRes.json();
    pteroUserId = cData?.attributes?.id;
  }
  if (!pteroUserId) return;

  const eggDetailsRes = await fetch(
    `${cleanUrl}/api/application/nests/${egg.pteroNestId}/eggs/${egg.pteroEggId}?include=variables`,
    { headers: pteroHeaders }
  );
  const eggDetails = await eggDetailsRes.json();
  if (!eggDetails?.attributes) return;

  const envVars: Record<string, string> = {};
  for (const v of eggDetails.attributes.relationships?.variables?.data || []) {
    envVars[v.attributes.env_variable] = v.attributes.default_value;
  }

  const pteroServerRes = await fetch(`${cleanUrl}/api/application/servers`, {
    method: "POST",
    headers: pteroHeaders,
    body: JSON.stringify({
      name: serverName,
      user: pteroUserId,
      egg: egg.pteroEggId,
      docker_image: eggDetails.attributes.docker_image,
      startup: eggDetails.attributes.startup,
      environment: envVars,
      limits: {
        memory: egg.ram,
        swap: 0,
        disk: egg.disk,
        io: 500,
        cpu: egg.cpu,
        threads: egg.cpuPinning === "" ? null : egg.cpuPinning,
      },
      feature_limits: { databases: egg.databases, backups: egg.backups, allocations: egg.allocations },
      deploy: { locations: [1], dedicated_ip: false, port_range: [] },
    }),
  });

  const pteroServerData = await pteroServerRes.json().catch(() => ({}));
  if (pteroServerData?.attributes?.id) {
    await prisma.server.create({
      data: {
        name: serverName,
        userId: user.id,
        nodeId: node.id,
        eggId: egg.id,
        status: "provisioning",
        pteroId: pteroServerData.attributes.id,
      },
    });
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

// --- CUSTOMER ACCOUNT DELETION ---
export async function adminDeleteUser(formData: FormData) {
  await requireAdminAction();

  const userId = formData.get("userId") as string;
  if (!userId) return;

  const userServers = await prisma.server.findMany({ where: { userId } });
  const settings = await getPlatformSettings();

  if (settings.pteroUrl && settings.pteroApiKey) {
    const cleanUrl = settings.pteroUrl.replace(/\/+$/, "");
    for (const s of userServers) {
      if (s.pteroId) {
        try {
          await fetch(`${cleanUrl}/api/application/servers/${s.pteroId}`, {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${settings.pteroApiKey}`,
              Accept: "Application/vnd.pterodactyl.v1+json",
            },
          });
        } catch (err) {
          console.error("Error deleting user server from Pterodactyl:", err);
        }
      }
    }
  }

  await prisma.server.deleteMany({ where: { userId } });
  await prisma.session.deleteMany({ where: { userId } });
  await prisma.account.deleteMany({ where: { userId } });
  await prisma.user.delete({ where: { id: userId } });

  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

// --- NODES & EGGS ---
export async function addNode(formData: FormData) {
  await requireAdminAction();

  await prisma.node.create({
    data: {
      name: formData.get("name") as string,
      location: formData.get("location") as string,
      ram: Number(formData.get("ram")),
      maxServers: Number(formData.get("maxServers")) || 15,
      ramUsed: 0,
    },
  });
  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

export async function deleteNode(formData: FormData) {
  await requireAdminAction();

  await prisma.node.delete({ where: { id: formData.get("id") as string } });
  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

export async function addEgg(formData: FormData) {
  await requireAdminAction();

  await prisma.egg.create({
    data: {
      name: formData.get("name") as string,
      pteroNestId: Number(formData.get("pteroNestId")),
      pteroEggId: Number(formData.get("pteroEggId")),
      price: Number(formData.get("price")),
      ram: Number(formData.get("ram")),
      cpu: Number(formData.get("cpu")),
      disk: Number(formData.get("disk")),
      backups: Number(formData.get("backups")) || 1,
      databases: Number(formData.get("databases")) || 1,
      allocations: Number(formData.get("allocations")) || 1,
      cpuPinning: (formData.get("cpuPinning") as string) || "",
    },
  });
  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

export async function deleteEgg(formData: FormData) {
  await requireAdminAction();

  await prisma.egg.delete({ where: { id: formData.get("id") as string } });
  revalidatePath("/admin");
  revalidatePath("/dashboard");
}

export async function adminRunBillingCycle(): Promise<void> {
  await requireAdminAction();

  try {
    await runBillingCycle(true);
  } catch (err) {
    console.error("Manual billing cycle error:", err);
  }

  revalidatePath("/admin");
  revalidatePath("/dashboard");
}
