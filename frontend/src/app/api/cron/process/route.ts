/**
 * Vercel Cron endpoint for follow-up processing.
 * Runs every 5 minutes via Vercel Cron Jobs.
 */
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    console.error("[CRON] CRON_SECRET env var not set. Cron endpoint disabled.");
    return NextResponse.json({ error: "Cron endpoint not configured" }, { status: 503 });
  }

  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { processQueue } = await import("@/lib/backend/queue/processor");
    const { processFollowups } = await import("@/lib/backend/followups/index");
    const { checkForReplies } = await import("@/lib/backend/replies/processor");

    const [queueResult, followupResult, replyResult] = await Promise.all([
      processQueue(),
      processFollowups(),
      checkForReplies(),
    ]);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      queue: queueResult,
      followups: followupResult,
      replies: replyResult,
    });
  } catch (error: any) {
    console.error("[CRON] Error:", error.message);
    return NextResponse.json(
      { success: false, error: "Internal processing error" },
      { status: 500 }
    );
  }
}
