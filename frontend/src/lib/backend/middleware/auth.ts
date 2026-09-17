import { Request, Response, NextFunction } from "express";
import { jwtVerify } from "jose";

const JWT_SECRET = new TextEncoder().encode(
  (() => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      console.error("[FATAL] JWT_SECRET environment variable is not set. Authentication will fail.");
      throw new Error("JWT_SECRET environment variable is required. Set it in your .env file.");
    }
    if (secret.length < 32) {
      throw new Error("JWT_SECRET must be at least 32 characters long.");
    }
    return secret;
  })()
);

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice(7);
  }
  const cookieHeader = req.headers.cookie || "";
  const match = cookieHeader.match(/session-token=([^;]+)/);
  return match?.[1] || null;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = extractToken(req);

  if (!token) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    (req as any).userId = payload.sub;
    next();
  } catch {
    return res.status(401).json({ error: "Unauthorized" });
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);

  if (token) {
    try {
      const { payload } = await jwtVerify(token, JWT_SECRET);
      (req as any).userId = payload.sub;
    } catch {
      // not valid, proceed without user
    }
  }
  next();
}
