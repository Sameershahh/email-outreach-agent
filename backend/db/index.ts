import { getSupabaseAdmin } from "./supabase-admin";
import type {
  User, EmailAccount, AiAccount, AccountAiConfig,
  Campaign, Lead, Template, Asset, Rule, CampaignLead,
  EmailQueueItem, Email, EmailEvent, Reply, Followup,
  OutreachJob, ActivityLogEntry, Setting,
  UUID, LeadStatus, CampaignStatus, QueueStatus,
  WhatsAppSettings, WhatsAppConversation, WhatsAppMessage, WhatsAppPrompt,
} from "../../shared/types/database";

const DB = () => getSupabaseAdmin();

// Fetch ALL leads matching a query, handling Supabase's 1000-row default limit via pagination
export async function fetchAllLeads(
  query: any,
  pageSize: number = 1000
): Promise<any[]> {
  const allRows: any[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await query.range(offset, offset + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    allRows.push(...data);
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return allRows;
}

// =============================================================================
// Users
// =============================================================================
export async function getOrCreateOwner(): Promise<User> {
  const sb = DB();
  const { data, error } = await sb.from("users").select("*").limit(1).single();
  if (error || !data) {
    const { data: created, error: createErr } = await sb
      .from("users")
      .insert({ email: "admin@dashboard.local" })
      .select()
      .single();
    if (createErr) throw createErr;
    return created as User;
  }
  return data as User;
}

// =============================================================================
// Email Accounts
// =============================================================================
export async function getEmailAccounts(userId: UUID): Promise<EmailAccount[]> {
  const { data, error } = await DB()
    .from("email_accounts")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []) as EmailAccount[];
}

export async function getEmailAccountById(id: UUID): Promise<EmailAccount | null> {
  const { data, error } = await DB()
    .from("email_accounts")
    .select("*")
    .eq("id", id)
    .single();
  if (error) return null;
  return data as EmailAccount;
}

export async function createEmailAccount(
  userId: UUID,
  account: Partial<EmailAccount>
): Promise<EmailAccount> {
  const { data, error } = await DB()
    .from("email_accounts")
    .insert({ ...account, user_id: userId })
    .select()
    .single();
  if (error) throw error;
  return data as EmailAccount;
}

export async function updateEmailAccount(
  id: UUID,
  updates: Partial<EmailAccount>
): Promise<EmailAccount> {
  const { data, error } = await DB()
    .from("email_accounts")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as EmailAccount;
}

export async function deleteEmailAccount(id: UUID): Promise<void> {
  const sb = DB();
  // Explicitly delete related records (FK cascades may not be enforced by Supabase)
  // 1. Delete campaign_leads for this account's campaigns
  const { data: campaigns } = await sb.from("campaigns").select("id").eq("email_account_id", id);
  const campaignIds = (campaigns || []).map((c: any) => c.id);
  if (campaignIds.length > 0) {
    await sb.from("campaign_leads").delete().in("campaign_id", campaignIds);
    await sb.from("email_queue").delete().eq("email_account_id", id);
  }
  // 2. Delete emails sent from this account
  await sb.from("emails").delete().eq("email_account_id", id);
  // 3. Delete campaigns for this account
  await sb.from("campaigns").delete().eq("email_account_id", id);
  // 4. Delete assets for this account
  await sb.from("assets").delete().eq("email_account_id", id);
  // 5. Unlink leads from this account (leads are global, don't delete them)
  await sb.from("leads").update({ email_account_id: null }).eq("email_account_id", id);
  // 6. Delete the account itself
  const { error } = await sb.from("email_accounts").delete().eq("id", id);
  if (error) throw error;
}

export async function incrementSentToday(id: UUID): Promise<void> {
  const { error } = await DB().rpc("increment_sent_today", { account_id: id });
  if (error) {
    // Fallback: manual increment
    const account = await getEmailAccountById(id);
    if (account) {
      await updateEmailAccount(id, {
        sent_today: account.sent_today + 1,
        last_sent_at: new Date().toISOString(),
      });
    }
  }
}

export async function resetDailyCounts(): Promise<void> {
  const { error } = await DB()
    .from("email_accounts")
    .update({ sent_today: 0, updated_at: new Date().toISOString() })
    .gt("sent_today", 0);
  if (error) throw error;
}

// =============================================================================
// AI Accounts
// =============================================================================
export async function getAiAccounts(userId: UUID): Promise<AiAccount[]> {
  const { data, error } = await DB()
    .from("ai_accounts")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []) as AiAccount[];
}

export async function getAiAccountById(id: UUID): Promise<AiAccount | null> {
  const { data, error } = await DB()
    .from("ai_accounts")
    .select("*")
    .eq("id", id)
    .single();
  if (error) return null;
  return data as AiAccount;
}

export async function createAiAccount(
  userId: UUID,
  account: Partial<AiAccount>
): Promise<AiAccount> {
  const { data, error } = await DB()
    .from("ai_accounts")
    .insert({ ...account, user_id: userId })
    .select()
    .single();
  if (error) throw error;
  return data as AiAccount;
}

export async function updateAiAccount(
  id: UUID,
  updates: Partial<AiAccount>
): Promise<AiAccount> {
  const { data, error } = await DB()
    .from("ai_accounts")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as AiAccount;
}

export async function deleteAiAccount(id: UUID): Promise<void> {
  const { error } = await DB().from("ai_accounts").delete().eq("id", id);
  if (error) throw error;
}

// =============================================================================
// Account-AI Config
// =============================================================================
export async function getAccountAiConfig(emailAccountId: UUID): Promise<AccountAiConfig | null> {
  const { data, error } = await DB()
    .from("account_ai_config")
    .select("*")
    .eq("email_account_id", emailAccountId)
    .eq("is_default", true)
    .single();
  if (error) return null;
  return data as AccountAiConfig;
}

export async function setAccountAiConfig(
  emailAccountId: UUID,
  aiAccountId: UUID,
  isDefault: boolean = true
): Promise<AccountAiConfig> {
  const { data, error } = await DB()
    .from("account_ai_config")
    .upsert(
      { email_account_id: emailAccountId, ai_account_id: aiAccountId, is_default: isDefault },
      { onConflict: "email_account_id,ai_account_id" }
    )
    .select()
    .single();
  if (error) throw error;
  return data as AccountAiConfig;
}

// =============================================================================
// Campaigns
// =============================================================================
export async function getCampaigns(userId: UUID, emailAccountId?: UUID): Promise<Campaign[]> {
  let query = DB()
    .from("campaigns")
    .select("*")
    .eq("user_id", userId);
  if (emailAccountId) {
    query = query.eq("email_account_id", emailAccountId);
  }
  query = query.order("created_at", { ascending: false });
  let { data, error } = await query;
  if (error && (error.code === "42703" || error.message?.includes("column") || error.message?.includes("does not exist"))) {
    const fallback = await DB()
      .from("campaigns")
      .select("id, user_id, email_account_id, name, description, status, daily_limit, default_template_id, default_asset_id, followup_enabled, followup_delay_days, max_followups, custom_prompt, target_keywords, attached_asset_ids, target_roles, target_job_types, engagement_type, timezone, created_at, updated_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    data = fallback.data;
    error = fallback.error;
  }
  if (error) throw error;
  return (data || []) as Campaign[];
}

export async function getCampaignById(id: UUID): Promise<Campaign | null> {
  const { data, error } = await DB()
    .from("campaigns")
    .select("*")
    .eq("id", id)
    .single();
  if (error) {
    // Fallback: if columns don't exist, select only known columns
    if (error.code === "42703" || error.message?.includes("does not exist")) {
      const { data: fallback, error: fbErr } = await DB()
        .from("campaigns")
        .select("id, user_id, email_account_id, name, description, status, daily_limit, default_template_id, default_asset_id, followup_enabled, followup_delay_days, max_followups, custom_prompt, target_keywords, attached_asset_ids, target_roles, target_job_types, engagement_type, timezone, created_at, updated_at")
        .eq("id", id)
        .single();
      if (fbErr) return null;
      return fallback as Campaign;
    }
    return null;
  }
  return data as Campaign;
}

export async function createCampaign(
  userId: UUID,
  campaign: Partial<Campaign>
): Promise<Campaign> {
  const { data, error } = await DB()
    .from("campaigns")
    .insert({ ...campaign, user_id: userId })
    .select()
    .single();
  if (error) throw error;
  return data as Campaign;
}

export async function updateCampaign(
  id: UUID,
  updates: Partial<Campaign>
): Promise<Campaign> {
  const { data, error } = await DB()
    .from("campaigns")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as Campaign;
}

export async function deleteCampaign(id: UUID): Promise<void> {
  const { error } = await DB().from("campaigns").delete().eq("id", id);
  if (error) throw error;
}

// =============================================================================
// Leads
// =============================================================================
export async function getLeads(userId: UUID, options?: {
  status?: LeadStatus;
  campaignId?: UUID;
  emailAccountId?: UUID;
  limit?: number;
  offset?: number;
}): Promise<Lead[]> {
  let query = DB().from("leads").select("*").eq("user_id", userId).neq("email", DELETED_LEADS_PLACEHOLDER_EMAIL);
  if (options?.status) query = query.eq("status", options.status);
  if (options?.emailAccountId) query = query.eq("email_account_id", options.emailAccountId);
  if (options?.campaignId) {
    query = query.in("id", await getLeadIdsForCampaign(options.campaignId));
  }
  query = query.order("created_at", { ascending: false });
  if (options?.limit) query = query.limit(options.limit);
  if (options?.offset) query = query.range(options.offset, options.offset + (options.limit || 50) - 1);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as Lead[];
}

export async function getLeadById(id: UUID): Promise<Lead | null> {
  const { data, error } = await DB()
    .from("leads")
    .select("*")
    .eq("id", id)
    .single();
  if (error) {
    // Fallback: if columns don't exist, select only known columns
    if (error.code === "42703" || error.message?.includes("does not exist")) {
      const { data: fallback, error: fbErr } = await DB()
        .from("leads")
        .select("id, user_id, email, name, first_name, last_name, company, role, domain, linkedin_url, company_url, job_url, location, source, opportunity_type, category, classification_confidence, metadata, status, created_at, updated_at")
        .eq("id", id)
        .single();
      if (fbErr) return null;
      return fallback as Lead;
    }
    return null;
  }
  return data as Lead;
}

export async function getLeadByEmail(userId: UUID, email: string): Promise<Lead | null> {
  const { data, error } = await DB()
    .from("leads")
    .select("*")
    .eq("user_id", userId)
    .ilike("email", email)
    .single();
  if (error) return null;
  return data as Lead;
}

export async function createLead(userId: UUID, lead: Partial<Lead>): Promise<Lead> {
  const { data, error } = await DB()
    .from("leads")
    .insert({ ...lead, user_id: userId })
    .select()
    .single();
  if (error) throw error;
  return data as Lead;
}

export async function createLeads(userId: UUID, leads: Partial<Lead>[]): Promise<Lead[]> {
  const { data, error } = await DB()
    .from("leads")
    .insert(leads.map((l) => ({ ...l, user_id: userId })))
    .select();
  if (error) throw error;
  return (data || []) as Lead[];
}

export async function updateLead(id: UUID, updates: Partial<Lead>): Promise<Lead> {
  const { data, error } = await DB()
    .from("leads")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as Lead;
}

const DELETED_LEADS_PLACEHOLDER_EMAIL = "__deleted_leads__@system.local";

async function getOrCreatePlaceholderLead(sb: any): Promise<string> {
  const { data: existing } = await sb
    .from("leads")
    .select("id")
    .eq("email", DELETED_LEADS_PLACEHOLDER_EMAIL)
    .limit(1)
    .single();
  if (existing) return existing.id;

  const { data: created, error } = await sb
    .from("leads")
    .insert({
      email: DELETED_LEADS_PLACEHOLDER_EMAIL,
      name: "[Deleted Leads]",
      status: "stopped",
      user_id: "00000000-0000-0000-0000-000000000000",
    })
    .select("id")
    .single();
  if (error) throw error;
  return created.id;
}

async function preserveEmailsBeforeLeadDelete(sb: any, leadIds: string[]): Promise<void> {
  console.log(`[PRESERVE EMAILS] Attempting to preserve emails for ${leadIds.length} leads`);

  // Check how many emails are linked to these leads
  const { count: emailCount } = await sb
    .from("emails")
    .select("id", { count: "exact", head: true })
    .in("lead_id", leadIds);
  console.log(`[PRESERVE EMAILS] Found ${emailCount || 0} emails linked to these leads`);

  if (!emailCount || emailCount === 0) {
    console.log(`[PRESERVE EMAILS] No emails to preserve, skipping`);
    return;
  }

  // Try setting lead_id = NULL first (requires migration 012)
  const { error: unlinkErr } = await sb.from("emails").update({ lead_id: null }).in("lead_id", leadIds);
  if (!unlinkErr) {
    console.log(`[PRESERVE EMAILS] Successfully unlinked ${emailCount} emails to NULL`);
    return;
  }

  // Fallback: reassign emails to a placeholder lead so cascade won't delete them
  console.log(`[PRESERVE EMAILS] NULL failed (${unlinkErr.message}), using placeholder lead fallback`);
  const placeholderId = await getOrCreatePlaceholderLead(sb);
  console.log(`[PRESERVE EMAILS] Placeholder lead ID: ${placeholderId}`);

  const { data: updated, error: reErr } = await sb
    .from("emails")
    .update({ lead_id: placeholderId })
    .in("lead_id", leadIds)
    .select("id");

  if (reErr) {
    console.error(`[PRESERVE EMAILS] CRITICAL: Failed to reassign emails: ${reErr.message}`);
    throw reErr;
  }

  console.log(`[PRESERVE EMAILS] Reassigned ${(updated || []).length} emails to placeholder`);
}

export async function deleteLead(id: UUID): Promise<void> {
  const sb = DB();
  // Prevent deleting the placeholder lead
  const { data: lead } = await sb.from("leads").select("email").eq("id", id).single();
  if (lead?.email === DELETED_LEADS_PLACEHOLDER_EMAIL) {
    throw new Error("Cannot delete the system placeholder lead");
  }
  await preserveEmailsBeforeLeadDelete(sb, [id]);
  await sb.from("campaign_leads").delete().eq("lead_id", id);
  await sb.from("email_queue").delete().eq("lead_id", id);
  await sb.from("followups").delete().eq("lead_id", id);
  await sb.from("replies").delete().eq("lead_id", id);
  const { error } = await sb.from("leads").delete().eq("id", id);
  if (error) throw error;
}

export async function getLeadIdsForCampaign(campaignId: UUID): Promise<UUID[]> {
  const { data, error } = await DB()
    .from("campaign_leads")
    .select("lead_id")
    .eq("campaign_id", campaignId);
  if (error) throw error;
  return (data || []).map((r: { lead_id: UUID }) => r.lead_id);
}

export async function getLeadsForCampaignTargeting(
  userId: UUID,
  filters: { target_roles?: string[]; target_job_types?: string[]; emailAccountId?: UUID }
): Promise<Lead[]> {
  let query = DB().from("leads").select("*").eq("user_id", userId).neq("email", DELETED_LEADS_PLACEHOLDER_EMAIL);

  if (filters.emailAccountId) {
    query = query.or(`email_account_id.is.null,email_account_id.eq.${filters.emailAccountId}`);
  }

  if (filters.target_roles && filters.target_roles.length > 0) {
    const roleConditions = filters.target_roles.map((role) => {
      const normalized = `%${role.trim().toLowerCase()}%`;
      return `role.ilike.${normalized}`;
    });
    query = query.or(roleConditions.join(","));
  }

  if (filters.target_job_types && filters.target_job_types.length > 0) {
    const jobTypeConditions = filters.target_job_types.map((jt) => {
      const normalized = `%${jt.trim().toLowerCase()}%`;
      return `role.ilike.${normalized},source.ilike.${normalized}`;
    });
    query = query.or(jobTypeConditions.join(","));
  }

  query = query.order("created_at", { ascending: false });
  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as Lead[];
}

// =============================================================================
// Batch Lead Operations
// =============================================================================
export async function deleteLeadsBatch(leadIds: UUID[]): Promise<number> {
  if (leadIds.length === 0) return 0;
  const sb = DB();

  // Filter out the placeholder lead
  const { data: leads } = await sb.from("leads").select("id, email").in("id", leadIds);
  const safeIds = (leads || [])
    .filter((l: any) => l.email !== DELETED_LEADS_PLACEHOLDER_EMAIL)
    .map((l: any) => l.id);
  if (safeIds.length === 0) return 0;

  await preserveEmailsBeforeLeadDelete(sb, safeIds);
  await sb.from("campaign_leads").delete().in("lead_id", safeIds);
  await sb.from("email_queue").delete().in("lead_id", safeIds);
  await sb.from("followups").delete().in("lead_id", safeIds);
  await sb.from("replies").delete().in("lead_id", safeIds);

  const { error, count } = await sb.from("leads").delete().in("id", safeIds);
  if (error) throw error;
  return count || safeIds.length;
}

// =============================================================================
// Templates
// =============================================================================
export async function getTemplates(userId: UUID): Promise<Template[]> {
  const { data, error } = await DB()
    .from("templates")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []) as Template[];
}

export async function getTemplateById(id: UUID): Promise<Template | null> {
  const { data, error } = await DB()
    .from("templates")
    .select("*")
    .eq("id", id)
    .single();
  if (error) return null;
  return data as Template;
}

export async function createTemplate(
  userId: UUID,
  template: Partial<Template>
): Promise<Template> {
  const { data, error } = await DB()
    .from("templates")
    .insert({ ...template, user_id: userId })
    .select()
    .single();
  if (error) throw error;
  return data as Template;
}

export async function updateTemplate(
  id: UUID,
  updates: Partial<Template>
): Promise<Template> {
  const { data, error } = await DB()
    .from("templates")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as Template;
}

export async function deleteTemplate(id: UUID): Promise<void> {
  const { error } = await DB().from("templates").delete().eq("id", id);
  if (error) throw error;
}

// =============================================================================
// Assets
// =============================================================================
export async function getAssets(userId: UUID, emailAccountId?: UUID): Promise<Asset[]> {
  let query = DB()
    .from("assets")
    .select("*")
    .eq("user_id", userId);
  if (emailAccountId) {
    query = query.eq("email_account_id", emailAccountId);
  }
  query = query.order("created_at", { ascending: false });
  let { data, error } = await query;
  // Fallback: if column doesn't exist yet, retry without filter
  if (error && (error.code === "42703" || error.message?.includes("column") || error.message?.includes("does not exist"))) {
    const fallback = await DB()
      .from("assets")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    data = fallback.data;
    error = fallback.error;
  }
  if (error) throw error;
  return (data || []) as Asset[];
}

export async function getAssetById(id: UUID): Promise<Asset | null> {
  const { data, error } = await DB()
    .from("assets")
    .select("*")
    .eq("id", id)
    .single();
  if (error) return null;
  return data as Asset;
}

export async function createAsset(
  userId: UUID,
  asset: Partial<Asset>
): Promise<Asset> {
  const { data, error } = await DB()
    .from("assets")
    .insert({ ...asset, user_id: userId })
    .select()
    .single();
  if (error) throw error;
  return data as Asset;
}

export async function updateAsset(
  id: UUID,
  updates: Partial<Asset>
): Promise<Asset> {
  const { data, error } = await DB()
    .from("assets")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as Asset;
}

export async function deleteAsset(id: UUID): Promise<void> {
  const { error } = await DB().from("assets").delete().eq("id", id);
  if (error) throw error;
}

// =============================================================================
// Rules
// =============================================================================
export async function getRulesForCampaign(campaignId: UUID): Promise<Rule[]> {
  const { data, error } = await DB()
    .from("rules")
    .select("*")
    .eq("campaign_id", campaignId)
    .eq("active", true)
    .order("priority", { ascending: false });
  if (error) throw error;
  return (data || []) as Rule[];
}

export async function createRule(rule: Partial<Rule>): Promise<Rule> {
  const { data, error } = await DB()
    .from("rules")
    .insert(rule)
    .select()
    .single();
  if (error) throw error;
  return data as Rule;
}

export async function updateRule(id: UUID, updates: Partial<Rule>): Promise<Rule> {
  const { data, error } = await DB()
    .from("rules")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as Rule;
}

export async function deleteRule(id: UUID): Promise<void> {
  const { error } = await DB().from("rules").delete().eq("id", id);
  if (error) throw error;
}

// =============================================================================
// Campaign Leads
// =============================================================================
export async function addLeadsToCampaign(
  campaignId: UUID,
  leadIds: UUID[]
): Promise<CampaignLead[]> {
  const { data, error } = await DB()
    .from("campaign_leads")
    .insert(leadIds.map((lead_id) => ({ campaign_id: campaignId, lead_id })))
    .select();
  if (error) throw error;
  return (data || []) as CampaignLead[];
}

export async function getCampaignLeads(campaignId: UUID): Promise<CampaignLead[]> {
  const { data, error } = await DB()
    .from("campaign_leads")
    .select("*")
    .eq("campaign_id", campaignId);
  if (error) throw error;
  return (data || []) as CampaignLead[];
}

export async function updateCampaignLeadStatus(
  campaignId: UUID,
  leadId: UUID,
  status: string
): Promise<void> {
  const { error } = await DB()
    .from("campaign_leads")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("campaign_id", campaignId)
    .eq("lead_id", leadId);
  if (error) throw error;
}

// =============================================================================
// Email Queue
// =============================================================================
export async function addToQueue(item: Partial<EmailQueueItem>): Promise<EmailQueueItem> {
  const { data, error } = await DB()
    .from("email_queue")
    .insert(item)
    .select()
    .single();
  if (error) throw error;
  return data as EmailQueueItem;
}

export async function getQueueItems(
  campaignId?: UUID,
  status?: QueueStatus
): Promise<EmailQueueItem[]> {
  let query = DB().from("email_queue").select("*");
  if (campaignId) query = query.eq("campaign_id", campaignId);
  if (status) query = query.eq("status", status);
  query = query.order("scheduled_at", { ascending: true });
  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as EmailQueueItem[];
}

export async function getDueQueueItems(): Promise<EmailQueueItem[]> {
  const { data, error } = await DB()
    .from("email_queue")
    .select("*")
    .in("status", ["approved", "scheduled"])
    .lte("scheduled_at", new Date().toISOString())
    .order("scheduled_at", { ascending: true });
  if (error) throw error;
  return (data || []) as EmailQueueItem[];
}

export async function claimQueueItem(id: UUID): Promise<EmailQueueItem | null> {
  const { data, error } = await DB()
    .from("email_queue")
    .update({ status: "processing", updated_at: new Date().toISOString() })
    .eq("id", id)
    .in("status", ["approved", "scheduled"])
    .select()
    .single();
  if (error) return null;
  return data as EmailQueueItem;
}

export async function markQueueItemSent(
  id: UUID,
  providerMessageId: string,
  threadId?: string
): Promise<void> {
  const { error } = await DB()
    .from("email_queue")
    .update({
      status: "sent",
      sent_at: new Date().toISOString(),
      provider_message_id: providerMessageId,
      thread_id: threadId || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
}

export async function markQueueItemFailed(
  id: UUID,
  error_message: string
): Promise<void> {
  const { data: existing } = await DB()
    .from("email_queue")
    .select("attempt_count")
    .eq("id", id)
    .single();
  const attemptCount = (existing as { attempt_count: number } | null)?.attempt_count || 0;
  const { error } = await DB()
    .from("email_queue")
    .update({
      status: attemptCount >= 2 ? "failed" : "scheduled",
      last_error: error_message,
      attempt_count: attemptCount + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
}

export async function hasDuplicateQueueEntry(
  campaignId: UUID,
  leadId: UUID,
  sequenceNumber: number
): Promise<boolean> {
  const { data, error } = await DB()
    .from("email_queue")
    .select("id")
    .eq("campaign_id", campaignId)
    .eq("lead_id", leadId)
    .eq("sequence_number", sequenceNumber)
    .limit(1);
  if (error) return false;
  return (data || []).length > 0;
}

// =============================================================================
// Emails
// =============================================================================
export async function createEmail(email: Partial<Email>): Promise<Email> {
  const emailPayload: Record<string, any> = {};
  if (email.campaign_id) emailPayload.campaign_id = email.campaign_id;
  if (email.email_account_id) emailPayload.email_account_id = email.email_account_id;
  if (email.subject) emailPayload.subject = email.subject;
  if (email.body) emailPayload.body = email.body;
  if (email.status) emailPayload.status = email.status;
  if (email.recipient_email) emailPayload.recipient_email = email.recipient_email;
  if (email.recipient_name) emailPayload.recipient_name = email.recipient_name;
  if (email.lead_id) emailPayload.lead_id = email.lead_id;
  if (email.sequence_number) emailPayload.sequence_number = email.sequence_number;
  if (email.provider_message_id) emailPayload.provider_message_id = email.provider_message_id;
  if (email.thread_id) emailPayload.thread_id = email.thread_id;
  emailPayload.sent_at = email.sent_at || new Date().toISOString();

  try {
    const { data, error } = await DB()
      .from("emails")
      .insert(emailPayload)
      .select()
      .single();
    if (error) throw error;
    return data as Email;
  } catch (err: any) {
    console.warn("[EMAIL DB LOG SKIPPED]:", err.message || err);
    return { id: "skipped", ...emailPayload } as Email;
  }
}

export async function getEmailsForLead(leadId: UUID): Promise<Email[]> {
  const { data, error } = await DB()
    .from("emails")
    .select("*")
    .eq("lead_id", leadId)
    .order("sent_at", { ascending: false });
  if (error) throw error;
  return (data || []) as Email[];
}

// =============================================================================
// Email Events
// =============================================================================
export async function createEmailEvent(event: Partial<EmailEvent>): Promise<EmailEvent> {
  const { data, error } = await DB()
    .from("email_events")
    .insert(event)
    .select()
    .single();
  if (error) throw error;
  return data as EmailEvent;
}

// =============================================================================
// Replies
// =============================================================================
export async function createReply(reply: Partial<Reply>): Promise<Reply> {
  const { data, error } = await DB()
    .from("replies")
    .insert(reply)
    .select()
    .single();
  if (error) throw error;
  return data as Reply;
}

export async function getRepliesForLead(leadId: UUID): Promise<Reply[]> {
  const { data, error } = await DB()
    .from("replies")
    .select("*")
    .eq("lead_id", leadId)
    .order("received_at", { ascending: false });
  if (error) throw error;
  return (data || []) as Reply[];
}

export async function hasReplyForThread(threadId: string): Promise<boolean> {
  const { data, error } = await DB()
    .from("replies")
    .select("id")
    .eq("thread_id", threadId)
    .limit(1);
  if (error) return false;
  return (data || []).length > 0;
}

// =============================================================================
// Followups
// =============================================================================
export async function createFollowup(followup: Partial<Followup>): Promise<Followup> {
  const { data, error } = await DB()
    .from("followups")
    .insert(followup)
    .select()
    .single();
  if (error) throw error;
  return data as Followup;
}

export async function getFollowupsForLead(leadId: UUID): Promise<Followup[]> {
  const { data, error } = await DB()
    .from("followups")
    .select("*")
    .eq("lead_id", leadId)
    .order("sequence", { ascending: true });
  if (error) throw error;
  return (data || []) as Followup[];
}

export async function getDueFollowups(): Promise<Followup[]> {
  const { data, error } = await DB()
    .from("followups")
    .select("*")
    .eq("status", "scheduled")
    .lte("scheduled_at", new Date().toISOString())
    .order("scheduled_at", { ascending: true });
  if (error) throw error;
  return (data || []) as Followup[];
}

export async function stopFollowupsForLead(leadId: UUID): Promise<void> {
  const { error } = await DB()
    .from("followups")
    .update({ status: "stopped", updated_at: new Date().toISOString() })
    .eq("lead_id", leadId)
    .eq("status", "scheduled");
  if (error) throw error;
}

// =============================================================================
// Outreach Jobs
// =============================================================================
export async function createOutreachJob(job: Partial<OutreachJob>): Promise<OutreachJob> {
  const { data, error } = await DB()
    .from("outreach_jobs")
    .insert(job)
    .select()
    .single();
  if (error) throw error;
  return data as OutreachJob;
}

export async function updateOutreachJob(
  id: UUID,
  updates: Partial<OutreachJob>
): Promise<OutreachJob> {
  const { data, error } = await DB()
    .from("outreach_jobs")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as OutreachJob;
}

export async function getOutreachJobs(userId: UUID): Promise<OutreachJob[]> {
  const { data, error } = await DB()
    .from("outreach_jobs")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []) as OutreachJob[];
}

// =============================================================================
// Activity Log
// =============================================================================
export async function logActivity(entry: Partial<ActivityLogEntry>): Promise<void> {
  const { error } = await DB().from("activity_log").insert(entry);
  if (error) throw error;
}

export async function getActivityLog(
  userId: UUID,
  options?: { limit?: number; offset?: number }
): Promise<ActivityLogEntry[]> {
  let query = DB()
    .from("activity_log")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (options?.limit) query = query.limit(options.limit);
  if (options?.offset) query = query.range(options.offset, options.offset + (options.limit || 50) - 1);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as ActivityLogEntry[];
}

// =============================================================================
// Analytics
// =============================================================================
export async function getAnalyticsOverview(userId: UUID) {
  const sb = DB();
  const zero = {
    totalLeads: 0,
    totalSent: 0,
    totalReplies: 0,
    totalPositive: 0,
    pendingFollowups: 0,
    replyRate: "0.0",
    positiveRate: "0.0",
    conversionRate: "0.0",
  };

  try {
    const { data: leadRows } = await sb
      .from("leads")
      .select("id")
      .eq("user_id", userId);
    const leadIds = (leadRows || []).map((l: { id: string }) => l.id);
    zero.totalLeads = leadIds.length;
    if (leadIds.length === 0) return zero;

    const [sentRes, repliesRes, positiveRes, followupRes] = await Promise.all([
      sb.from("emails").select("id", { count: "exact", head: true }).or(`lead_id.in.(${leadIds.join(",")}),lead_id.is.null`),
      sb.from("replies").select("id", { count: "exact", head: true }).in("lead_id", leadIds),
      sb.from("replies").select("id", { count: "exact", head: true }).eq("classification", "positive").in("lead_id", leadIds),
      sb.from("followups").select("id", { count: "exact", head: true }).eq("status", "scheduled").in("lead_id", leadIds),
    ]);

    const totalSent = sentRes.count || 0;
    const totalReplies = repliesRes.count || 0;
    const totalPositive = positiveRes.count || 0;
    const pendingFollowups = followupRes.count || 0;

    return {
      totalLeads: zero.totalLeads,
      totalSent,
      totalReplies,
      totalPositive,
      pendingFollowups,
      replyRate: totalSent > 0 ? ((totalReplies / totalSent) * 100).toFixed(1) : "0.0",
      positiveRate: totalSent > 0 ? ((totalPositive / totalSent) * 100).toFixed(1) : "0.0",
      conversionRate: totalReplies > 0 ? ((totalPositive / totalReplies) * 100).toFixed(1) : "0.0",
    };
  } catch {
    return zero;
  }
}

// =============================================================================
// WhatsApp Bot (Phase 1)
// Isolated from email outreach. Tables created in migration 015.
// =============================================================================

export async function getWhatsAppSettings(userId: UUID): Promise<WhatsAppSettings | null> {
  const { data, error } = await DB()
    .from("whatsapp_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return null;
  return data as WhatsAppSettings | null;
}

export async function upsertWhatsAppSettings(
  userId: UUID,
  fields: Partial<Pick<WhatsAppSettings, "phone_number_id" | "business_account_id" | "status">>
): Promise<WhatsAppSettings> {
  const { data, error } = await DB()
    .from("whatsapp_settings")
    .upsert(
      { user_id: userId, ...fields, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    )
    .select()
    .single();
  if (error) throw error;
  return data as WhatsAppSettings;
}

export async function getWhatsAppConversationById(userId: UUID, id: UUID): Promise<WhatsAppConversation | null> {
  const { data, error } = await DB()
    .from("whatsapp_conversations")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return null;
  return data as WhatsAppConversation | null;
}

export async function getWhatsAppConversationByWaId(userId: UUID, waId: string): Promise<WhatsAppConversation | null> {
  const { data, error } = await DB()
    .from("whatsapp_conversations")
    .select("*")
    .eq("user_id", userId)
    .eq("wa_id", waId)
    .maybeSingle();
  if (error) return null;
  return data as WhatsAppConversation | null;
}

export async function createWhatsAppConversation(
  fields: Partial<WhatsAppConversation>
): Promise<WhatsAppConversation> {
  const { data, error } = await DB()
    .from("whatsapp_conversations")
    .insert(fields)
    .select()
    .single();
  if (error) throw error;
  return data as WhatsAppConversation;
}

export async function updateWhatsAppConversation(
  id: UUID,
  updates: Partial<WhatsAppConversation>
): Promise<WhatsAppConversation | null> {
  const { data, error } = await DB()
    .from("whatsapp_conversations")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) return null;
  return data as WhatsAppConversation | null;
}

export async function incrementWhatsAppUnread(id: UUID): Promise<void> {
  try {
    const { data, error } = await DB()
      .from("whatsapp_conversations")
      .select("unread_count")
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return;
    const next = Number(data.unread_count || 0) + 1;
    await DB()
      .from("whatsapp_conversations")
      .update({ unread_count: next })
      .eq("id", id);
  } catch {
    // Best-effort counter increment - never crash the webhook handler.
  }
}

export async function getWhatsAppConversations(userId: UUID): Promise<WhatsAppConversation[]> {
  const { data, error } = await DB()
    .from("whatsapp_conversations")
    .select("*")
    .eq("user_id", userId)
    .order("last_message_at", { ascending: false });
  if (error) throw error;
  return (data || []) as WhatsAppConversation[];
}

export async function getWhatsAppMessageByProviderId(userId: UUID, providerMessageId: string): Promise<WhatsAppMessage | null> {
  const { data, error } = await DB()
    .from("whatsapp_messages")
    .select("*")
    .eq("user_id", userId)
    .eq("provider_message_id", providerMessageId)
    .maybeSingle();
  if (error) return null;
  return data as WhatsAppMessage | null;
}

export async function createWhatsAppMessage(
  message: Partial<WhatsAppMessage>
): Promise<WhatsAppMessage> {
  const { data, error } = await DB()
    .from("whatsapp_messages")
    .insert(message)
    .select()
    .single();
  if (error) throw error;
  return data as WhatsAppMessage;
}

/**
 * Best-effort status sync for messages already persisted at send time.
 * Used when Meta echoes one of our own API sends (message_echoes) back to us:
 * we never re-insert (provider_message_id is unique) - we only reflect "sent".
 */
export async function updateWhatsAppMessageStatus(id: UUID, status: string): Promise<void> {
  try {
    await DB()
      .from("whatsapp_messages")
      .update({ status })
      .eq("id", id);
  } catch {
    // Best-effort - never crash the webhook handler on a status sync failure.
  }
}

export async function getWhatsAppMessagesForConversation(
  userId: UUID,
  conversationId: UUID,
  limit: number = 100
): Promise<WhatsAppMessage[]> {
  const { data, error } = await DB()
    .from("whatsapp_messages")
    .select("*")
    .eq("user_id", userId)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return (data || []) as WhatsAppMessage[];
}

export async function getWhatsAppPrompt(userId: UUID): Promise<WhatsAppPrompt | null> {
  const { data, error } = await DB()
    .from("whatsapp_prompts")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return null;
  return data as WhatsAppPrompt | null;
}

export async function upsertWhatsAppPrompt(userId: UUID, prompt: string): Promise<WhatsAppPrompt> {
  const { data, error } = await DB()
    .from("whatsapp_prompts")
    .upsert(
      { user_id: userId, prompt, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    )
    .select()
    .single();
  if (error) throw error;
  return data as WhatsAppPrompt;
}

export async function resetWhatsAppSessions(userId: UUID): Promise<boolean> {
  const { error } = await DB()
    .from("whatsapp_conversations")
    .update({ typebot_session_id: null, updated_at: new Date().toISOString() })
    .eq("user_id", userId);
  if (error) return false;
  return true;
}

export async function deleteWhatsAppConversation(userId: UUID, conversationId: UUID): Promise<boolean> {
  const { data, error } = await DB()
    .from("whatsapp_conversations")
    .delete()
    .eq("id", conversationId)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle();
  if (error) return false;
  return Boolean(data);
}
