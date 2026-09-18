import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || "";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const backendRes = await fetch(`${BACKEND_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await backendRes.json();
    const res = NextResponse.json(data, { status: backendRes.status });

    // Forward Set-Cookie from backend
    const setCookie = backendRes.headers.get("set-cookie");
    if (setCookie) {
      res.headers.set("set-cookie", setCookie);
    }

    // Also set cookie on frontend domain for same-site access
    if (data.token) {
      res.cookies.set("session-token", data.token, {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24,
      });
    }

    return res;
  } catch (error: any) {
    console.error("[API/auth/login] Proxy error:", error.message);
    return NextResponse.json(
      { success: false, message: "Backend unavailable" },
      { status: 502 }
    );
  }
}
