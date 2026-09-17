import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { handleDbError, stripSensitive } from "./_helpers";
import { getOAuth2Client } from "../gmail";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getValidUserId(userId?: string): string {
  if (userId && uuidRegex.test(userId)) {
    return userId;
  }
  return "00000000-0000-0000-0000-000000000000";
}

const router = Router();

router.get("/accounts", requireAuth, async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  try {
    const { getEmailAccounts } = await import("../db");
    const userId = getValidUserId((req as any).userId);
    const accounts = await getEmailAccounts(userId);
    return res.json({ success: true, accounts: (accounts || []).map(stripSensitive), data: (accounts || []).map(stripSensitive) });
  } catch (error) {
    handleDbError(error, res, "Get gmail accounts");
  }
});

router.post("/accounts", requireAuth, async (req: Request, res: Response) => {
  try {
    const { updateEmailAccount } = await import("../db");
    const { id, ...updates } = req.body;
    if (!id) {
      res.status(400).json({ error: "Account ID required" });
      return;
    }
    const account = await updateEmailAccount(id, updates);
    res.json({ success: true, account: stripSensitive(account) });
  } catch (error) {
    handleDbError(error, res, "Update gmail account");
  }
});

router.delete("/accounts", requireAuth, async (req: Request, res: Response) => {
  try {
    const { deleteEmailAccount, getEmailAccounts } = await import("../db");
    const { decryptData } = await import("../crypto/encryption");
    const id = req.query.id as string;
    if (!id) {
      res.status(400).json({ error: "Account ID required" });
      return;
    }

    // Revoke Google-side token before DB delete
    try {
      const userId = getValidUserId((req as any).userId);
      const accounts = await getEmailAccounts(userId);
      const account = accounts?.find((a: any) => a.id === id);
      if (account?.oauth_credentials_encrypted) {
        const creds = JSON.parse(decryptData(account.oauth_credentials_encrypted));
        if (creds.refresh_token) {
          const oauth2Client = getOAuth2Client();
          await oauth2Client.revokeToken(creds.refresh_token).catch(() => {});
        }
      }
    } catch { /* best-effort revocation */ }

    await deleteEmailAccount(id);
    res.json({ success: true });
  } catch (error) {
    handleDbError(error, res, "Delete gmail account");
  }
});

router.get("/accounts/:id/check", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getEmailAccounts } = await import("../db");
    const { ensureValidToken, testGmailConnection } = await import("../gmail");
    const userId = getValidUserId((req as any).userId);
    const accounts = await getEmailAccounts(userId);
    const account = accounts?.find((a: any) => a.id === req.params.id);

    if (!account) return res.status(404).json({ error: "Account not found" });
    if (!account.oauth_credentials_encrypted) return res.status(400).json({ error: "Account not connected" });

    const accessToken = await ensureValidToken(account.oauth_credentials_encrypted, account.id);
    const healthy = await testGmailConnection(accessToken);

    if (healthy && account.status !== "connected") {
      const { getSupabaseAdmin } = await import("../db/supabase-admin");
      const sb = getSupabaseAdmin();
      await sb.from("email_accounts")
        .update({ status: "connected", updated_at: new Date().toISOString() })
        .eq("id", account.id);
    }

    return res.json({ success: true, healthy });
  } catch (err: any) {
    return res.json({ success: true, healthy: false, error: err.message });
  }
});

router.get("/connect", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getAuthUrl } = await import("../gmail");

    // Validation guard: ensure OAuth credentials are present
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      return res.status(400).json({
        success: false,
        error: "Google OAuth credentials missing in environment variables. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.",
      });
    }

    const url = getAuthUrl();
    // Return JSON with auth URL instead of redirect,
    // since browser cannot send Authorization headers with res.redirect()
    return res.json({ success: true, url });
  } catch (error: any) {
    if (error?.message?.includes("SUPABASE_NOT_CONFIGURED")) {
      const frontendUrl = process.env.NEXT_PUBLIC_APP_URL;
      if (frontendUrl) {
        res.redirect(`${frontendUrl}/email-agent?error=supabase_not_configured`);
      } else {
        res.status(500).json({ success: false, error: "Supabase not configured" });
      }
      return;
    }
    console.error("Gmail connect error:", error);
    res.status(500).json({ success: false, error: "Failed to initiate Gmail connection" });
  }
});

router.get("/callback", requireAuth, async (req: Request, res: Response) => {
  const code = req.query.code as string;
  const error = req.query.error as string;
  const frontendUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!frontendUrl) {
    console.error("[GMAIL] NEXT_PUBLIC_APP_URL not set. Cannot redirect after OAuth.");
    res.status(500).json({ error: "App URL not configured" });
    return;
  }

  if (error) {
    res.redirect(`${frontendUrl}/email-agent?error=${error}`);
    return;
  }

  if (!code) {
    res.redirect(`${frontendUrl}/email-agent?error=no_code`);
    return;
  }

  try {
    const { getTokensFromCode, getUserInfo } = await import("../gmail");
    const { getSupabaseAdmin } = require("../db/supabase-admin");
    const { encryptData } = require("../crypto/encryption");

    const tokens = await getTokensFromCode(code);
    if (!tokens.access_token || !tokens.refresh_token) {
      res.redirect(`${frontendUrl}/email-agent?error=no_tokens`);
      return;
    }

    const userInfo = await getUserInfo(tokens.access_token);
    if (!userInfo.email) {
      res.redirect(`${frontendUrl}/email-agent?error=no_email`);
      return;
    }

    const sb = getSupabaseAdmin();

    // Always use the canonical user ID (matches JWT sub claim)
    const dbUserId = "00000000-0000-0000-0000-000000000000";

    // Ensure default user exists in users table (no full_name column in this schema)
    const { error: upsertError } = await sb
      .from("users")
      .upsert(
        { id: dbUserId, email: "admin@local.com" },
        { onConflict: "id" }
      );
    if (upsertError) {
      console.error("Supabase user upsert error:", upsertError);
    }

    const encryptedCredentials = encryptData(JSON.stringify({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expiry_date: tokens.expiry_date,
      scope: tokens.scope,
    }));

    // Upsert by email address so campaign foreign keys remain intact
    // If a row with this email already exists, update credentials; otherwise insert new
    const { data: existingAccount, error: lookupError } = await sb
      .from("email_accounts")
      .select("id")
      .eq("email", userInfo.email)
      .maybeSingle();

    if (lookupError) {
      console.error("Supabase account lookup error:", lookupError);
    }

    if (existingAccount) {
      // Update existing account — preserve the original id so FK references stay valid
      const { error: updateError } = await sb
        .from("email_accounts")
        .update({
          oauth_credentials_encrypted: encryptedCredentials,
          provider_account_id: userInfo.id || null,
          status: "connected",
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingAccount.id);
      if (updateError) {
        console.error("Supabase account update error:", updateError);
      }
    } else {
      // Insert new account only if no row with this email exists
      const { error: insertError } = await sb.from("email_accounts").insert({
        user_id: dbUserId,
        email: userInfo.email,
        provider: "gmail",
        provider_account_id: userInfo.id || null,
        oauth_credentials_encrypted: encryptedCredentials,
        status: "connected",
      });
      if (insertError) {
        console.error("Supabase account insert error:", insertError);
      }
    }

    res.redirect(`${frontendUrl}/email-agent?success=connected`);
  } catch (error: any) {
    if (error?.message?.includes("SUPABASE_NOT_CONFIGURED")) {
      res.redirect(`${frontendUrl}/email-agent?error=supabase_not_configured`);
      return;
    }
    console.error("Gmail callback error:", error);
    res.redirect(`${frontendUrl}/email-agent?error=callback_failed`);
  }
});

export default router;
