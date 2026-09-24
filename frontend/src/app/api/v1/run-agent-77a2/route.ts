import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || "";

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return NextResponse.json({ error: "Cron endpoint not configured" }, { status: 503 });
  }

  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const backendRes = await fetch(`${BACKEND_URL}/api/v1/run-agent-77a2`, {
      method: "GET",
      headers: { Authorization: `Bearer ${cronSecret}` },
    });

    await backendRes.arrayBuffer();

    if (!backendRes.ok) {
      return NextResponse.json(
        { success: false, message: "Outreach job failed" },
        { status: backendRes.status }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Outreach job executed successfully",
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Backend unavailable" },
      { status: 502 }
    );
  }
}