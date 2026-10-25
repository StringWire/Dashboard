"use server";
import { getServerSession } from "next-auth";
import { authOptions } from "../../lib/auth";
import { PrismaClient } from "@prisma/client";
import { revalidatePath } from "next/cache";

const prisma = new PrismaClient();

export async function deleteUserServer(serverId: string) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) return { error: "Unauthorized" };

  const user = await prisma.user.findUnique({ where: { id: (session.user as any).id } });
  const server = await prisma.server.findUnique({ where: { id: serverId } });
  const settings = await prisma.settings.findFirst();

  if (!server || server.userId !== user?.id) {
      return { error: "Server not found or you don't own it." };
  }

  if (server.pteroId && settings?.pteroUrl && settings?.pteroApiKey) {
      const cleanUrl = settings.pteroUrl.replace(/\/+$/, "");
      const pteroRes = await fetch(`${cleanUrl}/api/application/servers/${server.pteroId}`, {
          method: "DELETE",
          headers: {
              "Authorization": `Bearer ${settings.pteroApiKey}`,
              "Accept": "Application/vnd.pterodactyl.v1+json"
          }
      });
      
      if (!pteroRes.ok && pteroRes.status !== 404) {
          return { error: "Pterodactyl failed to delete the server." };
      }
  }

  await prisma.server.delete({ where: { id: serverId } });

  revalidatePath("/dashboard");
  revalidatePath("/admin");
  return { success: true };
}

export async function unsuspendUserServer(serverId: string) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) return { error: "Unauthorized" };

  const userId = (session.user as any).id;
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const server = await prisma.server.findUnique({ 
    where: { id: serverId },
    include: { egg: true }
  });
  const settings = await prisma.settings.findFirst();

  if (!server || server.userId !== user?.id) {
    return { error: "Server not found or you don't own it." };
  }

  if (!server.suspended) {
    return { error: "Server is already active and running." };
  }

  const cost = server.egg?.price ?? 10;
  const userCoins = user?.coins ?? 0;
  if (userCoins < cost) {
    return { 
      error: `Insufficient coins! You need at least ${cost} coins to reactivate this server. You currently have ${userCoins} coins. Watch ads to earn more coins!` 
    };
  }

  if (!settings?.pteroUrl || !settings?.pteroApiKey) {
    return { error: "Pterodactyl panel is not configured." };
  }

  const cleanUrl = settings.pteroUrl.replace(/\/+$/, "");
  const pteroHeaders = {
    "Authorization": `Bearer ${settings.pteroApiKey}`,
    "Content-Type": "application/json",
    "Accept": "Application/vnd.pterodactyl.v1+json"
  };

  // 1. Unsuspend in Pterodactyl
  if (server.pteroId) {
    try {
      const pteroRes = await fetch(`${cleanUrl}/api/application/servers/${server.pteroId}/unsuspend`, {
        method: "POST",
        headers: pteroHeaders
      });
      if (!pteroRes.ok && pteroRes.status !== 204) {
        console.error("Pterodactyl unsuspend returned status:", pteroRes.status);
      }
    } catch (err: any) {
      console.error("Failed to call Pterodactyl unsuspend:", err);
      return { error: "Failed to communicate with Pterodactyl panel." };
    }
  }

  // 2. Deduct coins for the upcoming hour
  await prisma.user.update({
    where: { id: user.id },
    data: { coins: { decrement: cost } }
  });

  // 3. Mark active in database
  await prisma.server.update({
    where: { id: serverId },
    data: { suspended: false, status: "running", suspendedAt: null }
  });

  revalidatePath("/dashboard");
  revalidatePath("/admin");
  return { success: true };
}

export async function resetPanelPassword(customPassword?: string) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) return { error: "Unauthorized" };

  const userId = (session.user as any).id;
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const settings = await prisma.settings.findFirst();

  if (!user || !settings || !settings.pteroUrl || !settings.pteroApiKey) {
    return { error: "Configuration missing." };
  }

  const serverCount = await prisma.server.count({ where: { userId: user.id } });
  if (serverCount === 0) {
    return { error: "Panel password reset is only available after deploying your first server!" };
  }

  const cleanUrl = settings.pteroUrl.replace(/\/+$/, "");
  const pteroHeaders = {
    "Authorization": `Bearer ${settings.pteroApiKey}`,
    "Content-Type": "application/json",
    "Accept": "Application/vnd.pterodactyl.v1+json"
  };

  const userEmail = user.email || `user_${user.id.substring(0, 6)}@blackflamestudio.local`;

  let pteroUser: any = null;
  try {
    const searchRes = await fetch(`${cleanUrl}/api/application/users?filter[email]=${encodeURIComponent(userEmail)}`, {
      headers: pteroHeaders
    });
    if (searchRes.ok) {
      const searchData = await searchRes.json();
      if (searchData?.data && searchData.data.length > 0) {
        pteroUser = searchData.data[0];
      }
    }
  } catch (err) {
    console.error("Error searching user in Pterodactyl:", err);
  }

  if (!pteroUser) {
    return { error: "Could not find your Pterodactyl account. Please contact support." };
  }

  let newPass = customPassword?.trim();
  if (!newPass || newPass.length < 8) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*";
    newPass = "";
    for (let i = 0; i < 10; i++) {
      newPass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    newPass += "X9!";
  }

  try {
    const patchRes = await fetch(`${cleanUrl}/api/application/users/${pteroUser.attributes.id}`, {
      method: "PATCH",
      headers: pteroHeaders,
      body: JSON.stringify({
        email: pteroUser.attributes.email,
        username: pteroUser.attributes.username,
        first_name: pteroUser.attributes.first_name,
        last_name: pteroUser.attributes.last_name,
        password: newPass
      })
    });

    if (!patchRes.ok) {
      const errData = await patchRes.json().catch(() => ({}));
      return { error: errData?.errors?.[0]?.detail || "Pterodactyl panel rejected password update." };
    }
  } catch (err) {
    return { error: "Failed to connect to Pterodactyl panel." };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { panelPassword: newPass }
  });

  revalidatePath("/dashboard");
  return { success: true, newPassword: newPass };
}
