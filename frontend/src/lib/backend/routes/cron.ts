import { Router, Request, Response } from "express";
import { jwtVerify } from "jose";
import { requireAuth } from "../middleware/auth";
import { handleDbError } from "./_helpers";

let _jwtSecret: Uint8Array | null = null;
function getJwtSecret(): Uint8Array {
  if (_jwtSecret) return _jwtSecret;
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET environment variable is required.");
  if (secret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters long.");
  _jwtSecret = new TextEncoder().encode(secret);
  return _jwtSecret;
}
const CRON_SECRET = process.env.CRON_SECRET;

const router = Router();

router.post("/process", async (req: Request, res: Response) => {
  let authorized = false;

  // Require CRON_SECRET — reject if not configured
  if (!CRON_SECRET) {
    console.error("[CRON] CRON_SECRET env var not set. Cron endpoint disabled.");
    res.status(503).json({ error: "Cron endpoint not configured" });
    return;
  }

  const authHeader = req.headers.authorization;
  if (authHeader === `Bearer ${CRON_SECRET}`) {
    authorized = true;
  }

  if (!authorized) {
    const token = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : null;
    if (token) {
      try {
        await jwtVerify(token, getJwtSecret());
        authorized = true;
      } catch { /* not valid */ }
    }
  }

  if (!authorized) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const { processQueue } = await import("../queue/processor");
    const { processFollowups } = await import("../followups");
    const { checkForReplies } = await import("../replies/processor");

    const [queueResult, followupResult, replyResult] = await Promise.all([
      processQueue(),
      processFollowups(),
      checkForReplies(),
    ]);

    res.json({
      success: true,
      queue: queueResult,
      followups: followupResult,
      replies: replyResult,
    });
  } catch (error) {
    handleDbError(error, res, "Cron processing");
  }
});

export default router;
