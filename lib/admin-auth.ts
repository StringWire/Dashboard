import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "./auth";
import { checkAndEnforceGuildMembership } from "./discord-gate";
import { prisma } from "./prisma";

/**
 * Guards server-rendered admin pages: requires an authenticated Discord
 * member session with ADMIN role, redirecting unauthorized callers away.
 */
export async function requireAdminPage() {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) {
    redirect("/");
  }

  await checkAndEnforceGuildMembership(userId);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, name: true, email: true },
  });

  if (!user || user.role !== "ADMIN") {
    redirect("/dashboard");
  }

  return user;
}

/**
 * Guards admin Server Actions: throws if the caller is not an authenticated ADMIN.
 */
export async function requireAdminAction() {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) {
    throw new Error("Unauthorized: Authentication required.");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });

  if (!user || user.role !== "ADMIN") {
    throw new Error("Forbidden: Admin privileges required.");
  }

  return user;
}
