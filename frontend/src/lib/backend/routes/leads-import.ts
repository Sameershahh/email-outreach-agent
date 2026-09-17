import { Router, Request, Response } from "express";
import multer from "multer";
import { requireAuth } from "../middleware/auth";
import { handleDbError } from "./_helpers";

const upload = multer({ storage: multer.memoryStorage() });
const router = Router();

router.post("/", requireAuth, upload.single("file"), async (req: Request, res: Response) => {
  try {
    const { parseCsv, parseXlsx } = await import("../leads/import");
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "No file provided" });
      return;
    }

    const ext = file.originalname.split(".").pop()?.toLowerCase();
    if (ext !== "csv" && ext !== "xlsx") {
      res.status(400).json({ error: "Only .csv and .xlsx files are supported" });
      return;
    }

    let result;
    if (ext === "csv") {
      result = parseCsv(file.buffer.toString("utf-8"));
    } else {
      result = parseXlsx(file.buffer);
    }

    const confirm = req.query.confirm === "true" || req.body.confirm === true;

    if (confirm && result.valid.length > 0) {
      const { createLeads, addLeadsToCampaign } = await import("../db");
      const userId = (req as any).userId;
      const campaignId = req.body.campaign_id as string | undefined;

      const leadsToInsert = result.valid.map((row: any) => ({
        email: row.email,
        name: row.name,
        first_name: row.first_name,
        last_name: row.last_name,
        company: row.company,
        role: row.role,
        job_title: row.job_title || row.position || null,
        position: row.position || row.job_title || null,
        engagement_type: row.engagement_type || "job",
        domain: row.domain,
        linkedin_url: row.linkedin_url,
        company_url: row.company_url,
        job_url: row.job_url,
        location: row.location,
        source: row.source || "csv_import",
        metadata: row.metadata,
        email_account_id: req.body.email_account_id || null,
        status: "new" as const,
      }));

      const createdLeads = await createLeads(userId, leadsToInsert);

      if (campaignId && createdLeads.length > 0) {
        await addLeadsToCampaign(
          campaignId,
          createdLeads.map((l) => l.id)
        );
      }

      res.json({
        success: true,
        preview: result.valid,
        count: result.valid.length,
        imported: createdLeads.length,
        campaign_id: campaignId || null,
      });
      return;
    }

    res.json({ success: true, preview: result.valid, count: result.valid.length });
  } catch (error) {
    console.error("Import error:", error);
    handleDbError(error, res, "Import leads");
  }
});

export default router;
