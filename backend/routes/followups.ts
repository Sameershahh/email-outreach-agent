import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.get("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const sb = getSupabaseAdmin();

    const { data: user } = await sb.from("users").select("id").limit(1).single();
    if (!user) {
      res.json({ success: true, followups: [] });
      return;
    }

    const { data: leads } = await sb.from("leads").select("id").eq("user_id", user.id).neq("email", "__deleted_leads__@system.local");
    if (!leads || leads.length === 0) {
      res.json({ success: true, followups: [] });
      return;
    }

    const leadIds = leads.map((l: { id: string }) => l.id);

    const { data: followups } = await sb
      .from("followups")
      .select(`
        *,
        campaign:campaigns(id, name, status),
        lead:leads(id, email, name, first_name, company, role, status),
        email_account:email_accounts(id, email)
      `)
      .in("lead_id", leadIds)
      .order("scheduled_at", { ascending: true });

    res.json({ success: true, followups: followups || [] });
  } catch (error: any) {
    if (error?.message?.includes("SUPABASE_NOT_CONFIGURED")) {
      res.json({ success: true, followups: [], note: "Supabase not configured" });
      return;
    }
    console.error("Get followups error:", error);
    res.status(500).json({ error: "Failed to fetch followups" });
  }
});

export default router;
