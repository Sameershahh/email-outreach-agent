import "dotenv/config";

import express from "express";
import cors from "cors";

import authRoutes from "./routes/auth";
import gmailRoutes from "./routes/gmail";
import campaignRoutes from "./routes/campaigns";
import templateRoutes from "./routes/templates";
import assetRoutes from "./routes/assets";
import leadRoutes from "./routes/leads";
import leadImportRoutes from "./routes/leads-import";
import aiRoutes from "./routes/ai";
import analyticsRoutes from "./routes/analytics";
import approvalRoutes from "./routes/approvals";
import followupRoutes from "./routes/followups";
import cronRoutes from "./routes/cron";
import emailRoutes from "./routes/emails";
import whatsappRoutes from "./routes/whatsapp";

const app = express();
const PORT = process.env.BACKEND_PORT || 4000;
const FRONTEND_URLS = (process.env.NEXT_PUBLIC_APP_URL || "").split(",").map(s => s.trim()).filter(Boolean);
const FRONTEND_URL = FRONTEND_URLS[0] || "";

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || origin === "null") {
      callback(null, true);
    } else if (FRONTEND_URLS.includes(origin)) {
      callback(null, true);
    } else {
      console.error(`[CORS] Rejected origin: "${origin}" | Allowed: ${JSON.stringify(FRONTEND_URLS)}`);
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true,
}));

// Meta webhook needs the EXACT raw body for X-Hub-Signature-256 verification.
// This must be registered before the global express.json parser so the body
// is not consumed/re-parsed. Body is limited to 10mb like the rest of the app.
app.use("/api/whatsapp/webhook", express.raw({ type: "*/*", limit: "10mb" }));
app.use(express.json({ limit: "10mb" }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use((req, _res, next) => {
  const start = Date.now();
  console.log(`→ ${req.method} ${req.url}`);
  _res.on("finish", () => {
    const ms = Date.now() - start;
    console.log(`← ${req.method} ${req.url} ${_res.statusCode} (${ms}ms)`);
  });
  next();
});

app.use("/api/auth", authRoutes);
app.use("/api/gmail", gmailRoutes);
app.use("/api/campaigns", campaignRoutes);
app.use("/api/templates", templateRoutes);
app.use("/api/assets", assetRoutes);
app.use("/api/leads", leadRoutes);
app.use("/api/leads/import", leadImportRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/approvals", approvalRoutes);
app.use("/api/followups", followupRoutes);
app.use("/api/emails", emailRoutes);
app.use("/api/whatsapp", whatsappRoutes);
app.use("/api/v1/run-agent-77a2", cronRoutes);

app.get("/api/health", (_req, res) => {
  const hasSupabase = !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY && !process.env.NEXT_PUBLIC_SUPABASE_URL.includes("placeholder"));
  const hasGoogle = !!(process.env.GOOGLE_CLIENT_ID && !process.env.GOOGLE_CLIENT_ID.includes("placeholder"));
  const hasGemini = !!(process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.includes("placeholder"));
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    config: {
      supabase: hasSupabase ? "configured" : "placeholder",
      google: hasGoogle ? "configured" : "placeholder",
      gemini: hasGemini ? "configured" : "placeholder",
      auth: !!(process.env.DASHBOARD_PASSWORD && process.env.JWT_SECRET) ? "configured" : "missing",
    },
  });
});

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err?.message?.includes("SUPABASE_NOT_CONFIGURED")) {
    res.status(503).json({ success: false, error: "Storage not configured. Please set up Supabase credentials." });
    return;
  }
  if (err?.name === "MulterError") {
    if (err.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ success: false, error: "File is too large. Maximum size is 25MB." });
      return;
    }
    res.status(400).json({ success: false, error: `Upload error: ${err.message}` });
    return;
  }
  if (err?.message?.startsWith("File type")) {
    res.status(400).json({ success: false, error: err.message });
    return;
  }
  console.error("Unhandled error:", err);
  res.status(500).json({ success: false, error: "Internal server error." });
});

// Auto-seed default user on startup
import("dotenv/config").then(() => {
  // This will be executed at runtime when the module loads
}).catch(() => {});

// Auto-run schema migrations on startup
async function runMigrations() {
  try {
    const { getSupabaseAdmin } = await import("./db/supabase-admin");
    const sb = getSupabaseAdmin();

    const migrations = [
      `ALTER TABLE IF EXISTS campaigns ADD COLUMN IF NOT EXISTS email_account_id UUID REFERENCES email_accounts(id) ON DELETE CASCADE`,
      `ALTER TABLE IF EXISTS assets ADD COLUMN IF NOT EXISTS email_account_id UUID REFERENCES email_accounts(id) ON DELETE CASCADE`,
      `ALTER TABLE IF EXISTS leads ADD COLUMN IF NOT EXISTS email_account_id UUID REFERENCES email_accounts(id) ON DELETE CASCADE`,
      `ALTER TABLE IF EXISTS campaigns ADD COLUMN IF NOT EXISTS target_roles TEXT[] DEFAULT '{}'::text[]`,
      `ALTER TABLE IF EXISTS campaigns ADD COLUMN IF NOT EXISTS target_job_types TEXT[] DEFAULT '{}'::text[]`,
    ];

    // Try running migrations via RPC (requires exec_sql function in Supabase)
    // If RPC is not available, migrations must be run manually via SQL Editor
    try {
      const { error } = await sb.rpc("exec_sql", { query: migrations.join("; ") });
      if (error) {
        console.log("Migrations: RPC not available — run SQL migrations manually if columns are missing");
      } else {
        console.log("Migrations: applied via RPC");
      }
    } catch {
      console.log("Migrations: RPC not available — run SQL migrations manually if columns are missing");
    }

    // Backfill orphan records — set email_account_id to the first account
    const { data: firstAccount } = await sb
      .from("email_accounts")
      .select("id")
      .order("created_at", { ascending: true })
      .limit(1)
      .single();

    if (firstAccount) {
      const backfills = [
        { table: "campaigns", accountId: firstAccount.id },
        { table: "assets", accountId: firstAccount.id },
      ];
      for (const { table, accountId } of backfills) {
        // Use Supabase to update rows where email_account_id is NULL
        // This is a best-effort backfill; column may not exist yet
        const { error: updateErr } = await sb
          .from(table)
          .update({ email_account_id: accountId })
          .is("email_account_id", null);
        if (!updateErr) {
          console.log(`Migration: backfilled ${table} with default email_account`);
        }
      }
    }

    console.log("Migrations: completed");
  } catch (err) {
    console.warn("Migrations: skipped (Supabase not configured or tables missing)");
  }
}

// Backfill recipient_email/recipient_name on emails that are missing them
async function backfillRecipientData() {
  try {
    const { getSupabaseAdmin } = await import("./db/supabase-admin");
    const sb = getSupabaseAdmin();

    // Fetch emails where recipient_email is NULL, along with their lead data
    const { data: emailsNeedingBackfill, error: fetchError } = await sb
      .from("emails")
      .select("id, lead_id, leads!left(email, name, first_name, last_name)")
      .is("recipient_email", null)
      .limit(500);

    if (fetchError) {
      // Column may not exist yet (migration not run) - skip silently
      console.log("Backfill: skipping (columns may not exist yet)");
      return;
    }

    if (!emailsNeedingBackfill || emailsNeedingBackfill.length === 0) {
      return;
    }

    console.log(`Backfill: found ${emailsNeedingBackfill.length} emails missing recipient data`);

    const updates: Promise<unknown>[] = [];
    for (const row of emailsNeedingBackfill) {
      const lead = Array.isArray((row as any).leads)
        ? (row as any).leads[0]
        : (row as any).leads;

      if (!lead) continue;

      const recipientEmail = lead.email || "";
      const nameParts = [lead.first_name, lead.last_name].filter(Boolean);
      const recipientName = nameParts.length > 0
        ? nameParts.join(" ")
        : lead.name || null;

      if (!recipientEmail && !recipientName) continue;

      updates.push(
        (async () => {
          const { error } = await sb
            .from("emails")
            .update({
              recipient_email: recipientEmail,
              recipient_name: recipientName,
            })
            .eq("id", row.id);
          if (error) throw error;
        })()
      );
    }

    await Promise.all(updates);
    console.log(`Backfill: updated ${updates.length} emails with recipient data`);
  } catch (err) {
    console.warn("Backfill: skipped (Supabase not configured or tables missing)");
  }
}

// For local development only - on Vercel this file is imported by api/index.ts
if (process.env.VERCEL !== "1") {
  app.listen(PORT, () => {
    console.log(`\n=== Backend Server ===`);
    console.log(`URL:        http://localhost:${PORT}`);
    console.log(`Frontend:   ${FRONTEND_URLS.join(", ") || "(not set)"}`);
    console.log(`Auth:       ${process.env.DASHBOARD_PASSWORD ? "configured" : "MISSING DASHBOARD_PASSWORD"}`);
    console.log(`JWT:        ${process.env.JWT_SECRET ? "configured" : "MISSING JWT_SECRET"}`);
    console.log(`Supabase:   ${process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("placeholder") ? "PLACEHOLDER (add real keys)" : "configured"}`);
    console.log(`Google:     ${process.env.GOOGLE_CLIENT_ID?.includes("placeholder") ? "PLACEHOLDER (add real keys)" : "configured"}`);
    console.log(`Gemini:     ${process.env.GEMINI_API_KEY?.includes("placeholder") ? "PLACEHOLDER (add real key)" : "configured"}`);
    console.log(`WhatsApp:   ${!process.env.WHATSAPP_APP_SECRET || process.env.WHATSAPP_APP_SECRET.includes("placeholder") ? "PLACEHOLDER (add real keys)" : "configured"}`);
    
    // Validate Gemini API key format
    const geminiKey = process.env.GEMINI_API_KEY || "";
    if (geminiKey && !geminiKey.includes("placeholder")) {
      if (!geminiKey.startsWith("AIza")) {
        console.warn(`\n[GEMINI WARNING] API key does not start with "AIza" — this may not be a valid Gemini API key.`);
        console.warn(`  Current key starts with: "${geminiKey.substring(0, 6)}..."`);
        console.warn(`  Get a valid key from: https://aistudio.google.com/apikey\n`);
      }
    }
    console.log(`========================\n`);

    // Run migrations and backfill in background on startup
    runMigrations().catch(() => {});
    backfillRecipientData().catch(() => {});

    // ===========================================================================
    // Automated Follow-Up Scheduler (local dev only)
    // On Vercel, use Vercel Cron Jobs instead
    // ===========================================================================
    const FOLLOWUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

    setInterval(async () => {
      try {
        const { processFollowups } = await import("./followups");
        const result = await processFollowups();
        if (result.processed > 0) {
          console.log(`[SCHEDULER] Follow-ups processed: ${result.processed}, errors: ${result.errors.length}`);
        }
        if (result.errors.length > 0) {
          for (const err of result.errors) {
            console.error(`[SCHEDULER] Follow-up error: ${err}`);
          }
        }
      } catch (err: any) {
        console.error(`[SCHEDULER] Follow-up processing failed:`, err.message);
      }
    }, FOLLOWUP_INTERVAL_MS);

    console.log(`[SCHEDULER] Follow-up scheduler started (runs every ${FOLLOWUP_INTERVAL_MS / 1000}s)`);
  });
}

export default app;
