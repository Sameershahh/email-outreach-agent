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

router.all("/", async (req: Request, res: Response) => {
  if (!CRON_SECRET) {
    res.status(503).json({ error: "CRON_SECRET not configured" });
    return;
  }

  let authorized = false;

  // Vercel Cron: x-vercel-cron-auth header
  const vercelCronAuth = req.headers["x-vercel-cron-auth"];
  if (vercelCronAuth === CRON_SECRET) {
    authorized = true;
  }

  // Bearer token auth
  const authHeader = req.headers.authorization;
  if (authHeader === `Bearer ${CRON_SECRET}`) {
    authorized = true;
  }

  // JWT auth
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

    console.log(
      `[CRON] queue: ${queueResult.processed} processed, ${queueResult.failed} failed; ` +
        `followups: ${followupResult.processed} processed; ` +
        `replies: ${replyResult.repliesFound} found (${replyResult.checked} checked)`
    );

    res.json({
      success: true,
      message: "Outreach job executed successfully",
    });
  } catch (error) {
    handleDbError(error, res, "Cron processing");
  }
});

export default router;
