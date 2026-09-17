import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";

const router = Router();

router.get("/overview", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const sb = getSupabaseAdmin();

    const { data: user } = await sb.from("users").select("id").limit(1).single();
    if (!user) {
      res.json({
        success: true,
        overview: {
          totalLeads: 0, totalSent: 0, totalReplies: 0, totalPositive: 0,
          pendingFollowups: 0, replyRate: "0.0", positiveRate: "0.0", conversionRate: "0.0",
        },
      });
      return;
    }

    const { data: leadRows } = await sb.from("leads").select("id").eq("user_id", user.id).neq("email", "__deleted_leads__@system.local");
    const leadIds = (leadRows || []).map((l: { id: string }) => l.id);

    if (leadIds.length === 0) {
      res.json({
        success: true,
        overview: {
          totalLeads: 0, totalSent: 0, totalReplies: 0, totalPositive: 0,
          pendingFollowups: 0, replyRate: "0.0", positiveRate: "0.0", conversionRate: "0.0",
        },
      });
      return;
    }

    const [sentRes, repliesRes, positiveRes, followupRes] = await Promise.all([
      sb.from("emails").select("id", { count: "exact", head: true }).or(`lead_id.in.(${leadIds.join(",")}),lead_id.is.null`),
      sb.from("replies").select("id", { count: "exact", head: true }).in("lead_id", leadIds),
      sb.from("replies").select("id", { count: "exact", head: true }).eq("classification", "positive").in("lead_id", leadIds),
      sb.from("followups").select("id", { count: "exact", head: true }).eq("status", "scheduled").in("lead_id", leadIds),
    ]);

    const totalSent = sentRes.count || 0;
    const totalReplies = repliesRes.count || 0;
    const totalPositive = positiveRes.count || 0;

    res.json({
      success: true,
      overview: {
        totalLeads: leadIds.length,
        totalSent,
        totalReplies,
        totalPositive,
        pendingFollowups: followupRes.count || 0,
        replyRate: totalSent > 0 ? ((totalReplies / totalSent) * 100).toFixed(1) : "0.0",
        positiveRate: totalSent > 0 ? ((totalPositive / totalSent) * 100).toFixed(1) : "0.0",
        conversionRate: totalReplies > 0 ? ((totalPositive / totalReplies) * 100).toFixed(1) : "0.0",
      },
    });
  } catch (error: any) {
    if (error?.message?.includes("SUPABASE_NOT_CONFIGURED")) {
      res.json({
        success: true,
        overview: {
          totalLeads: 0, totalSent: 0, totalReplies: 0, totalPositive: 0,
          pendingFollowups: 0, replyRate: "0.0", positiveRate: "0.0", conversionRate: "0.0",
        },
        note: "Supabase not configured",
      });
      return;
    }
    console.error("Analytics error:", error);
    res.status(500).json({ success: false, message: "Analytics query failed." });
  }
});

export default router;
