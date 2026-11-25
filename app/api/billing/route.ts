import { NextResponse } from "next/server";
import { runBillingCycle } from "@/lib/billing";

export async function GET(req: Request) {
  const expectedSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");

  if (!expectedSecret || authHeader !== `Bearer ${expectedSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await runBillingCycle(false);
    return NextResponse.json({
      message: "Billing run complete",
      ...summary,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Billing run failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
