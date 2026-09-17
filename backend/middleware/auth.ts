import { Request, Response, NextFunction } from "express";
import { jwtVerify } from "jose";

if (!process.env.JWT_SECRET) {
  throw new Error("Missing JWT_SECRET environment variable");
}
const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET);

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
