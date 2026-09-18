import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || "";

export async function POST(req: NextRequest) {
  const cookieHeader = req.headers.get("cookie") || "";
  const authHeader = req.headers.get("authorization") || "";

  const headers: Record<string, string> = {};
  if (cookieHeader) headers["cookie"] = cookieHeader;
  if (authHeader) headers["authorization"] = authHeader;

  const contentType = req.headers.get("content-type");
  if (contentType) headers["content-type"] = contentType;

  try {
    const body = await req.arrayBuffer();

    const backendRes = await fetch(`${BACKEND_URL}/api/leads/import`, {
      method: "POST",
      headers,
      body,
    });

    const data = await backendRes.json();
    return NextResponse.json(data, { status: backendRes.status });
  } catch (error: any) {
    console.error("[API/leads/import] Proxy error:", error.message);
    return NextResponse.json(
      { error: "Backend unavailable" },
      { status: 502 }
    );
  }
}
