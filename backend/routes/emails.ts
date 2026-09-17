import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { handleDbError } from "./_helpers";

const router = Router();

interface LeadRow {
  id: string;
  email: string;
  name: string | null;
  first_name: string | null;
  last_name: string | null;
}

interface EmailRow {
  id: string;
  campaign_id: string | null;
  lead_id: string;
  email_account_id: string;
  sequence_number: number;
  provider_message_id: string | null;
  thread_id: string | null;
  subject: string;
  body: string;
  sent_at: string;
  status: string;
  created_at: string;
  recipient_email: string | null;
  recipient_name: string | null;
  leads?: LeadRow | LeadRow[] | null;
}

function resolveRecipient(row: EmailRow): { recipient_email: string; recipient_name: string | null } {
  const lead = Array.isArray(row.leads) ? row.leads[0] : row.leads;

  const recipientEmail = row.recipient_email || lead?.email || "";
  let recipientName = row.recipient_name || null;

  if (!recipientName && lead) {
    const parts = [lead.first_name, lead.last_name].filter(Boolean);
    recipientName = parts.length > 0 ? parts.join(" ") : lead.name || null;
  }

  return { recipient_email: recipientEmail, recipient_name: recipientName };
}

router.get("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const userId = (req as any).userId;
    const limit = parseInt(req.query.limit as string || "50");
    const offset = parseInt(req.query.offset as string || "0");
    const status = req.query.status as string | undefined;
    const emailAccountId = req.query.email_account_id as string | undefined;

    if (!emailAccountId) {
      res.json({ success: true, emails: [], queue: [] });
      return;
    }

    const sb = getSupabaseAdmin();

    // Query emails for this account — email_account_id provides isolation
    // (includes emails reassigned to placeholder lead after lead deletion)
    let emailQuery = sb
      .from("emails")
      .select("*, leads!left(id, email, name, first_name, last_name)")
      .eq("email_account_id", emailAccountId)
      .order("sent_at", { ascending: false })
      .range(offset, offset + limit - 1);

    let queueQuery = sb
      .from("email_queue")
      .select("*")
      .eq("email_account_id", emailAccountId)
      .order("scheduled_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (status) {
      emailQuery = emailQuery.eq("status", status);
      queueQuery = queueQuery.eq("status", status);
    }

    const emailResult = await emailQuery;
    const queueResult = await queueQuery;

    const emails = (emailResult.data || []).map((raw: EmailRow) => {
      const { recipient_email, recipient_name } = resolveRecipient(raw);
      const { leads: _leads, ...rest } = raw;
      return { ...rest, recipient_email, recipient_name };
    });

    res.json({
      success: true,
      emails,
      queue: queueResult.data || [],
    });
  } catch (error) {
    handleDbError(error, res, "Get emails");
  }
});

router.get("/daily-count", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const userId = (req as any).userId;
    const emailAccountId = req.query.email_account_id as string | undefined;

    if (!emailAccountId) {
      res.json({ success: true, count: 0 });
      return;
    }

    const sb = getSupabaseAdmin();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const { count, error } = await sb
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("email_account_id", emailAccountId)
      .gte("created_at", todayStart.toISOString())
      .eq("status", "sent");

    if (error) throw error;

    res.json({ success: true, count: count || 0 });
  } catch (error) {
    handleDbError(error, res, "Get daily email count");
  }
});

router.get("/queue", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const userId = (req as any).userId;
    const limit = parseInt(req.query.limit as string || "50");
    const offset = parseInt(req.query.offset as string || "0");
    const status = req.query.status as string | undefined;

    const sb = getSupabaseAdmin();

    const { data: leadRows } = await sb
      .from("leads")
      .select("id")
      .eq("user_id", userId);

    const leadIds = (leadRows || []).map((l: { id: string }) => l.id);

    if (leadIds.length === 0) {
      res.json({ success: true, queue: [] });
      return;
    }

    let query = sb
      .from("email_queue")
      .select("*")
      .in("lead_id", leadIds)
      .order("scheduled_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (status) {
      query = query.eq("status", status);
    }

    const { data, error } = await query;
    if (error) throw error;

    res.json({ success: true, queue: data || [] });
  } catch (error) {
    handleDbError(error, res, "Get email queue");
  }
});

// Delete a single sent email by ID
router.delete("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const userId = (req as any).userId;
    const emailId = req.params.id as string;

    const sb = getSupabaseAdmin();

    // Verify the email belongs to this user (via lead ownership)
    const { data: email, error: fetchErr } = await sb
      .from("emails")
      .select("id, lead_id, leads!left(user_id)")
      .eq("id", emailId)
      .single();

    if (fetchErr || !email) {
      res.status(404).json({ error: "Email not found" });
      return;
    }

    const lead = Array.isArray((email as any).leads) ? (email as any).leads[0] : (email as any).leads;
    if (lead?.user_id !== userId) {
      res.status(403).json({ error: "Not authorized" });
      return;
    }

    const { error: delErr } = await sb.from("emails").delete().eq("id", emailId);
    if (delErr) throw delErr;

    res.json({ success: true });
  } catch (error) {
    handleDbError(error, res, "Delete email");
  }
});

// Delete multiple sent emails by IDs
router.delete("/batch", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const userId = (req as any).userId;
    const { ids } = req.body as { ids: string[] };

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ error: "IDs array required" });
      return;
    }

    const sb = getSupabaseAdmin();

    const { error: delErr } = await sb.from("emails").delete().in("id", ids);
    if (delErr) throw delErr;

    res.json({ success: true, deleted: ids.length });
  } catch (error) {
    handleDbError(error, res, "Delete emails");
  }
});

// Debug: check email/lead state for an account
router.get("/debug/:accountId", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const sb = getSupabaseAdmin();
    const accountId = req.params.accountId as string;

    const { data: emails } = await sb
      .from("emails")
      .select("id, lead_id, subject, recipient_email, sent_at, status")
      .eq("email_account_id", accountId)
      .order("sent_at", { ascending: false })
      .limit(20);

    const { count: totalEmails } = await sb
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("email_account_id", accountId);

    // Check for orphaned emails (lead_id points to non-existent lead)
    const leadIds = [...new Set((emails || []).map((e) => e.lead_id).filter(Boolean))];
    let orphanedCount = 0;
    if (leadIds.length > 0) {
      const { data: existingLeads } = await sb.from("leads").select("id").in("id", leadIds);
      const existingIds = new Set((existingLeads || []).map((l) => l.id));
      orphanedCount = (emails || []).filter((e) => e.lead_id && !existingIds.has(e.lead_id)).length;
    }

    res.json({
      success: true,
      totalEmails: totalEmails || 0,
      sampleEmails: emails || [],
      orphanedEmails: orphanedCount,
      placeholderLeadIds: leadIds.filter((id) => {
        // Placeholder leads have specific email
        return true; // we'll check in the response
      }),
    });
  } catch (error) {
    handleDbError(error, res, "Debug emails");
  }
});

export default router;
