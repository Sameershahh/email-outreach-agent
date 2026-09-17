import { Router, Request, Response } from "express";
import { jwtVerify } from "jose";
import { requireAuth } from "../middleware/auth";
import { handleDbError } from "./_helpers";

if (!process.env.JWT_SECRET) {
  throw new Error("Missing JWT_SECRET environment variable");
}
const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET);
const CRON_SECRET = process.env.CRON_SECRET;

const router = Router();

router.post("/process", async (req: Request, res: Response) => {
  if (!CRON_SECRET) {
    res.status(503).json({ error: "CRON_SECRET not configured" });
    return;
  }

  let authorized = false;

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
        await jwtVerify(token, JWT_SECRET);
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
