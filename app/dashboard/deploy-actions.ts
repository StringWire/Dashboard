"use server";
import { getServerSession } from "next-auth";
import { authOptions } from "../../lib/auth";
import { prisma } from "@/lib/prisma";
import { getPlatformSettings } from "@/lib/settings";
import { revalidatePath } from "next/cache";

export async function provisionServer(formData: FormData) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return { error: "Unauthorized" };

    let nodeId = formData.get("nodeId") as string;
    const eggId = formData.get("eggId") as string;

    const user = await prisma.user.findUnique({ where: { id: (session.user as any).id } });
    const egg = await prisma.egg.findUnique({ where: { id: eggId } });
    const settings = await getPlatformSettings();
    
    if (!user || !egg || !settings || !settings.pteroUrl || !settings.pteroApiKey) {
        return { error: "Missing configuration. Please check dashboard settings." };
    }

    const cleanPteroUrl = settings.pteroUrl.replace(/\/+$/, "");

    // 1. Check user personal limit
    const activeServersCount = await prisma.server.count({ where: { userId: user.id } });
    if (activeServersCount >= (settings.maxServers || 3)) {
        return { error: `Server limit reached. You can only have ${settings.maxServers} server(s).` };
    }

    // 2. Check user coins
    if ((user.coins ?? 0) < egg.price) {
        return { error: `Not enough coins! You have ${user.coins ?? 0} coins, but need at least ${egg.price} coins.` };
    }

    // 3. Node Capacity Enforcement & Fallback
    let targetNode = await prisma.node.findUnique({ where: { id: nodeId } });
    if (!targetNode) {
        targetNode = await prisma.node.findFirst();
    }
    if (!targetNode) {
        return { error: "No infrastructure node available." };
    }

    const targetNodeMax = targetNode.maxServers || 15;
    const targetNodeCount = await prisma.server.count({ where: { nodeId: targetNode.id } });

    if (targetNodeCount >= targetNodeMax) {
        // Selected node is full! Check if another node has available space
        const allNodes = await prisma.node.findMany();
        let alternativeNode = null;
        for (const alt of allNodes) {
            if (alt.id !== targetNode.id) {
                const altCount = await prisma.server.count({ where: { nodeId: alt.id } });
                if (altCount < (alt.maxServers || 15)) {
                    alternativeNode = alt;
                    break;
                }
            }
        }

        if (alternativeNode) {
            // Auto-fallback: deploy to available alternative node
            targetNode = alternativeNode;
            nodeId = alternativeNode.id;
        } else {
            // ALL nodes are at maximum capacity!
            return { error: "Please wait for an existing server to expire or check back soon!" };
        }
    }

    let panelPass = user.panelPassword;
    if (!panelPass) {
      panelPass = Math.random().toString(36).slice(-8) + "X9!";
      await prisma.user.update({ where: { id: user.id }, data: { panelPassword: panelPass } });
    }

    const pteroHeaders = {
        "Authorization": `Bearer ${settings.pteroApiKey}`,
        "Content-Type": "application/json",
        "Accept": "Application/vnd.pterodactyl.v1+json"
    };

    const userEmail = user.email || `user_${user.id.substring(0, 6)}@blackflamestudio.local`;
    const username = (user.name ? user.name.replace(/[^a-zA-Z0-9]/g, "") : "") || userEmail.split("@")[0].replace(/[^a-zA-Z0-9]/g, "") || `user${user.id.substring(0, 5)}`;
    
    // Find or create Pterodactyl user safely
    let pteroUserId: number | null = null;
    
    // First: Search by email
    try {
      const searchRes = await fetch(`${cleanPteroUrl}/api/application/users?filter[email]=${encodeURIComponent(userEmail)}`, {
        headers: pteroHeaders
      });
      if (searchRes.ok) {
        const searchData = await searchRes.json();
        if (searchData?.data && searchData.data.length > 0) {
          pteroUserId = searchData.data[0].attributes?.id;
        }
      }
    } catch (err) {
      console.error("Error searching Pterodactyl user:", err);
    }

    // Second: Create if not found
    if (!pteroUserId) {
      try {
        const createRes = await fetch(`${cleanPteroUrl}/api/application/users`, {
          method: "POST",
          headers: pteroHeaders,
          body: JSON.stringify({
            email: userEmail,
            username: username,
            first_name: user.name || "Customer",
            last_name: "User",
            password: panelPass
          })
        });
        const createData = await createRes.json();
        pteroUserId = createData?.attributes?.id;

        // If email was already taken in Pterodactyl, search again by email or username
        if (!pteroUserId) {
          const fallbackRes = await fetch(`${cleanPteroUrl}/api/application/users?filter[email]=${encodeURIComponent(userEmail)}`, {
            headers: pteroHeaders
          });
          const fallbackData = await fallbackRes.json();
          pteroUserId = fallbackData?.data?.[0]?.attributes?.id;
        }
      } catch (err) {
        console.error("Error creating Pterodactyl user:", err);
      }
    }

    if (!pteroUserId) {
      return { error: "Failed to connect to Pterodactyl user account." };
    }

    // Fetch Egg Details
    const eggDetailsRes = await fetch(`${cleanPteroUrl}/api/application/nests/${egg.pteroNestId}/eggs/${egg.pteroEggId}?include=variables`, {
        method: "GET", headers: pteroHeaders
    });
    if (!eggDetailsRes.ok) {
      return { error: "Could not fetch Egg details from Pterodactyl." };
    }
    const eggDetails = await eggDetailsRes.json();
    if (!eggDetails?.attributes) {
      return { error: "Invalid Egg configuration on Pterodactyl panel." };
    }

    const environmentVars: any = {};
    const variables = eggDetails.attributes.relationships?.variables?.data || [];
    for (const v of variables) {
      environmentVars[v.attributes.env_variable] = v.attributes.default_value;
    }

    // Create server in Pterodactyl
    const pteroServerRes = await fetch(`${cleanPteroUrl}/api/application/servers`, {
        method: "POST", headers: pteroHeaders,
        body: JSON.stringify({
            name: `${user.name || 'User'}'s ${egg.name}`,
            user: pteroUserId,
            egg: egg.pteroEggId,
            docker_image: eggDetails.attributes.docker_image,
            startup: eggDetails.attributes.startup,
            environment: environmentVars,
            limits: { 
                memory: egg.ram, swap: 0, disk: egg.disk, io: 500, cpu: egg.cpu, 
                threads: egg.cpuPinning === "" ? null : egg.cpuPinning 
            },
            feature_limits: { databases: egg.databases, backups: egg.backups, allocations: egg.allocations },
            deploy: { locations: [1], dedicated_ip: false, port_range: [] }
        })
    });

    const pteroServerData = await pteroServerRes.json().catch(() => ({}));
    if (pteroServerData?.errors && pteroServerData.errors.length > 0) {
      return { error: pteroServerData.errors[0]?.detail || "Pterodactyl panel rejected the server." };
    }
    if (!pteroServerData?.attributes?.id) {
      return { error: "Pterodactyl server creation failed. Please check node allocations." };
    }

    // Deduct coins and save in Database
    await prisma.user.update({
        where: { id: user.id },
        data: { coins: { decrement: egg.price } }
    });

    await prisma.server.create({
      data: {
          name: `${user.name || 'User'}'s ${egg.name}`,
          userId: user.id,
          nodeId: targetNode.id,
          eggId: eggId,
          status: "provisioning",
          pteroId: pteroServerData.attributes.id 
      }
    });

    revalidatePath("/dashboard");
    revalidatePath("/admin");
    return { success: true };
  } catch (err: any) {
    console.error("Critical error in provisionServer:", err);
    return { error: err?.message || "An unexpected error occurred during provisioning." };
  }
}
