import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET not set");
  return new TextEncoder().encode(secret);
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get("session-token")?.value
    || req.headers.get("authorization")?.replace("Bearer ", "");

  if (!token) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    return NextResponse.json({
      authenticated: true,
      user: { id: payload.sub, username: "admin", role: "admin" },
    });
  } catch {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
}
