import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { handleDbError } from "./_helpers";

const router = Router();

router.get("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getLeads } = await import("../db");
    const userId = (req as any).userId;
    const status = req.query.status as string | undefined;
    const emailAccountId = req.query.email_account_id as string | undefined;
    const limit = parseInt(req.query.limit as string || "50");
    const offset = parseInt(req.query.offset as string || "0");

    const leads = await getLeads(userId, {
      status: status as never,
      emailAccountId: emailAccountId || undefined,
      limit,
      offset,
    });
    res.json({ success: true, leads });
  } catch (error) {
    handleDbError(error, res, "Get leads");
  }
});

router.post("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const { createLead, createLeads } = await import("../db");
    const userId = (req as any).userId;

    if (Array.isArray(req.body)) {
      const leads = await createLeads(userId, req.body);
      res.json({ success: true, leads });
      return;
    }

    const lead = await createLead(userId, req.body);
    res.json({ success: true, lead });
  } catch (error) {
    handleDbError(error, res, "Create lead");
  }
});

router.get("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getLeadById } = await import("../db");
    const lead = await getLeadById(req.params.id as string);
    if (!lead) {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    res.json({ success: true, lead });
  } catch (error) {
    handleDbError(error, res, "Get lead");
  }
});

router.patch("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { updateLead } = await import("../db");
    const lead = await updateLead(req.params.id as string, req.body);
    res.json({ success: true, lead });
  } catch (error) {
    handleDbError(error, res, "Update lead");
  }
});

router.delete("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { deleteLead } = await import("../db");
    await deleteLead(req.params.id as string);
    res.json({ success: true });
  } catch (error) {
    handleDbError(error, res, "Delete lead");
  }
});

router.post("/batch-delete", requireAuth, async (req: Request, res: Response) => {
  try {
    const { deleteLeadsBatch } = await import("../db");
    const { lead_ids } = req.body;
    if (!Array.isArray(lead_ids) || lead_ids.length === 0) {
      res.status(400).json({ error: "lead_ids array is required" });
      return;
    }
    const deleted = await deleteLeadsBatch(lead_ids);
    res.json({ success: true, deleted });
  } catch (error) {
    handleDbError(error, res, "Batch delete leads");
  }
});

export default router;
