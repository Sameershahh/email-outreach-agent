import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { handleDbError } from "./_helpers";

const router = Router();

router.get("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getTemplates } = await import("../db");
    const templates = await getTemplates((req as any).userId);
    res.json({ success: true, templates });
  } catch (error) {
    handleDbError(error, res, "Get templates");
  }
});

router.post("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const { createTemplate } = await import("../db");
    const template = await createTemplate((req as any).userId, req.body);
    res.json({ success: true, template });
  } catch (error) {
    handleDbError(error, res, "Create template");
  }
});

export default router;
