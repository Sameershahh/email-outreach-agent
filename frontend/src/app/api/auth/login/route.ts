import { NextRequest, NextResponse } from "next/server";
import { SignJWT } from "jose";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET not set");
  if (secret.length < 32) throw new Error("JWT_SECRET must be >= 32 chars");
  return new TextEncoder().encode(secret);
}

const DEFAULT_USER_ID = "00000000-0000-0000-0000-000000000000";

export async function POST(req: NextRequest) {
  try {
    const { username, password } = await req.json();

    if (!username || !password) {
      return NextResponse.json({ success: false, message: "Username and password are required." }, { status: 400 });
    }

    const dashboardPassword = process.env.DASHBOARD_PASSWORD;
    const dashboardUsername = process.env.DASHBOARD_USERNAME || "admin";

    if (!dashboardPassword) {
      return NextResponse.json({ success: false, message: "Dashboard password not configured." }, { status: 500 });
    }

    if (username !== dashboardUsername || password !== dashboardPassword) {
      return NextResponse.json({ success: false, message: "Invalid username or password." }, { status: 401 });
    }

    const token = await new SignJWT({ sub: DEFAULT_USER_ID })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("24h")
      .sign(getJwtSecret());

    const res = NextResponse.json({
      success: true,
      token,
      user: { id: DEFAULT_USER_ID, username: dashboardUsername, role: "admin" },
    });

    res.cookies.set("session-token", token, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    return res;
  } catch (error: any) {
    console.error("[API/auth/login]", error.message);
    return NextResponse.json({ success: false, message: "Internal server error." }, { status: 500 });
  }
}
