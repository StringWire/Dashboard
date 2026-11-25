import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.$runCommandRaw({ ping: 1 });
    return NextResponse.json({ ok: true, db: "connected", timestamp: new Date().toISOString() });
  } catch (err) {
    console.error("Health check database ping failed:", err);
    return NextResponse.json({ ok: false, db: "disconnected" }, { status: 503 });
  }
}
