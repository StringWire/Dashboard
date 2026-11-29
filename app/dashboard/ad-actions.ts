"use server";
import { getServerSession } from "next-auth";
import { authOptions } from "../../lib/auth";
import { prisma } from "@/lib/prisma";
import { getPlatformSettings } from "@/lib/settings";
import { revalidatePath } from "next/cache";

const REQUIRED_WATCH_SECONDS = 30;

export async function startAdWatch() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return { error: "Not logged in" };
  }

  const userId = (session.user as any).id;
  const now = new Date();

  await prisma.user.update({
    where: { id: userId },
    data: { lastAdWatchAt: now }
  });

  return { 
    success: true, 
    startTime: now.getTime(),
    requiredSeconds: REQUIRED_WATCH_SECONDS 
  };
}

export async function cancelAdWatch() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) return;

  const userId = (session.user as any).id;
  try {
    await prisma.user.update({
      where: { id: userId },
      data: { lastAdWatchAt: null }
    });
  } catch (e) {
    // Ignore error if user doesn't exist
  }
  return { success: true };
}

export async function verifyAndRewardAdWatch() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return { error: "Not logged in. Please sign in again." };
  }

  const userId = (session.user as any).id;
  const user = await prisma.user.findUnique({
    where: { id: userId }
  });

  if (!user || !user.lastAdWatchAt) {
    return { error: "No active ad watch session found. Please click 'Watch Ad' and keep the ad open!" };
  }

  const elapsedMs = Date.now() - new Date(user.lastAdWatchAt).getTime();
  const elapsedSec = Math.floor(elapsedMs / 1000);

  if (elapsedSec < REQUIRED_WATCH_SECONDS) {
    const remaining = REQUIRED_WATCH_SECONDS - elapsedSec;
    return { 
      error: `Verification failed! You must wait at least 30s on the ad. Please wait ${remaining} more second(s).` 
    };
  }

  if (elapsedSec > 900) {
    // 15 minutes max window
    await prisma.user.update({
      where: { id: userId },
      data: { lastAdWatchAt: null }
    });
    return { error: "Ad session expired. Please watch the ad again to earn coins." };
  }

  const settings = await getPlatformSettings();
  const rewardAmount = settings?.adCoins || 15;

  // Reward coins and reset session
  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: { 
      coins: { increment: rewardAmount },
      lastAdWatchAt: null
    }
  });

  revalidatePath("/dashboard");
  return { 
    success: true, 
    amount: rewardAmount,
    newBalance: updatedUser.coins 
  };
}
