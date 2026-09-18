import { Router, Request, Response } from "express";
import { SignJWT, jwtVerify } from "jose";
import { checkRateLimit } from "../security/rate-limit";

let _jwtSecret: Uint8Array | null = null;
function getJwtSecret(): Uint8Array {
  if (_jwtSecret) return _jwtSecret;
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET environment variable is required.");
  if (secret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters long.");
  _jwtSecret = new TextEncoder().encode(secret);
  return _jwtSecret;
}
const DEFAULT_USER_ID = "00000000-0000-0000-0000-000000000000";
const DASHBOARD_USERNAME = process.env.DASHBOARD_USERNAME || "admin";
const DASHBOARD_PASSWORD = process.env.DASHBOARD_PASSWORD;

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice(7);
  }
  const cookieHeader = req.headers.cookie || "";
  const match = cookieHeader.match(/session-token=([^;]+)/);
  return match?.[1] || null;
}

const router = Router();

router.post("/login", async (req: Request, res: Response) => {
  const rateLimitResult = checkRateLimit("login", 5, 60);
  if (!rateLimitResult.allowed) {
    res.status(429).json({
      success: false,
      message: `Too many attempts. Try again in ${rateLimitResult.resetSeconds}s.`,
    });
    return;
  }

  try {
    const { username, password } = req.body;

    if (!username || !password) {
      res.status(400).json({ success: false, message: "Username and password are required." });
      return;
    }

    if (!DASHBOARD_PASSWORD) {
      res.status(500).json({
        success: false,
        message: "Dashboard password not configured. Set DASHBOARD_PASSWORD in .env.",
      });
      return;
    }

    if (username !== DASHBOARD_USERNAME || password !== DASHBOARD_PASSWORD) {
      res.status(401).json({ success: false, message: "Invalid username or password." });
      return;
    }

    const token = await new SignJWT({ sub: DEFAULT_USER_ID })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("24h")
      .sign(getJwtSecret());

    res.cookie("session-token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    res.json({
      success: true,
      token,
      user: { id: DEFAULT_USER_ID, username: DASHBOARD_USERNAME, role: "admin" },
    });
  } catch {
    res.status(500).json({ success: false, message: "Internal server error." });
  }
});

router.post("/logout", (_req: Request, res: Response) => {
  res.cookie("session-token", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  res.json({ success: true });
});

router.get("/session", async (req: Request, res: Response) => {
  const token = extractToken(req);

  if (!token) {
    res.status(401).json({ authenticated: false });
    return;
  }

  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    res.json({
      authenticated: true,
      user: { id: payload.sub, username: "admin", role: "admin" },
    });
  } catch {
    res.status(401).json({ authenticated: false });
  }
});

export default router;
