"use client";

import { useState, useEffect, useCallback } from "react";
import { Megaphone, Plus, Trash2, CheckCircle, AlertCircle, FileText, Upload, X, Play, Pause, Loader2, Pencil, Send } from "lucide-react";
import { apiFetch, apiBase } from "@/lib/api";
import { TableSkeleton } from "@/components/ui/Skeleton";

interface Campaign {
  id: string;
  name: string;
  description: string | null;
  custom_prompt: string | null;
  status: string;
  daily_limit: number;
  followup_enabled: boolean;
  followup_delay_days: number;
  max_followups: number;
  attached_asset_ids: string[];
  target_roles: string[];
  target_job_types: string[];
  engagement_type: string | null;
  created_at: string;
}

interface Asset {
  id: string;
  name: string;
  type: string;
  description: string | null;
  original_filename: string | null;
  mime_type: string | null;
  file_size: number | null;
  tags: string[];
  active: boolean;
  created_at: string;
}

interface Props {
  accountId: string;
  onCampaignProcessed?: () => void;
}

const renderSafeValue = (val: unknown): string => {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    if (Array.isArray(val)) return val.map(renderSafeValue).join(", ");
    const obj = val as Record<string, unknown>;
    return (obj.name as string) || (obj.title as string) || (obj.email as string) || JSON.stringify(val);
  }
  return String(val);
};

const JOB_TYPES = ["Full-time", "Contract", "Part-time", "Remote", "Internship", "Freelance"];

const renderMessageWithLinks = (message: string) => {
  const urlRegex = /(https?:\/\/[^\s,]+)/g;
  const parts = message.split(urlRegex);
  return parts.map((part, i) => {
    if (urlRegex.test(part)) {
      urlRegex.lastIndex = 0;
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-red-200 transition"
        >
          {part}
        </a>
      );
    }
    return <span key={i}>{part}</span>;
  });
};

const ROLE_SUGGESTIONS = [
  "Full-Stack Engineer", "Backend Engineer", "Frontend Engineer",
  "AI/ML Engineer", "Data Engineer", "DevOps Engineer",
  "Software Engineer", "Product Manager", "Engineering Manager",
  "CTO", "VP Engineering", "Tech Lead",
];

export default function CampaignsTab({ accountId, onCampaignProcessed }: Props) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [dailyLimit, setDailyLimit] = useState(50);
  const [followupEnabled, setFollowupEnabled] = useState(true);
  const [followupDelayDays, setFollowupDelayDays] = useState(3);
  const [maxFollowups, setMaxFollowups] = useState(2);
  const [customPrompt, setCustomPrompt] = useState("");
  const [selectedAssets, setSelectedAssets] = useState<string[]>([]);
  const [targetRoles, setTargetRoles] = useState<string[]>([]);
  const [targetJobTypes, setTargetJobTypes] = useState<string[]>([]);
  const [roleInput, setRoleInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string; type?: "success" | "warning" | "error" } | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [assetsLoading, setAssetsLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(null);
  const [processingCampaignId, setProcessingCampaignId] = useState<string | null>(null);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [engagementType, setEngagementType] = useState<"job" | "freelance" | null>(null);

  const fetchCampaigns = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/campaigns?email_account_id=${accountId}`);
      const data = await res.json();
      setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : Array.isArray(data) ? data : []);
    } catch {
      setCampaigns([]);
    } finally {
      setLoading(false);
    }
  }, [accountId]);

  const fetchAssets = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/assets`);
      const data = await res.json();
      setAssets(Array.isArray(data.assets) ? data.assets : Array.isArray(data) ? data : []);
    } catch {
      setAssets([]);
    } finally {
      setAssetsLoading(false);
    }
  }, []);

  useEffect(() => { fetchCampaigns(); }, [fetchCampaigns]);
  useEffect(() => { fetchAssets(); }, [fetchAssets]);

  const handleCreate = async () => {
    if (!name.trim()) return;
    if (!accountId) {
      setResult({ success: false, message: "Please select an email account before creating a campaign." });
      return;
    }
    setSaving(true);
    setResult(null);

    // Auto-add any unconfirmed role from input field
    let finalRoles = [...targetRoles];
    if (roleInput.trim() && !finalRoles.includes(roleInput.trim())) {
      finalRoles.push(roleInput.trim());
      setTargetRoles(finalRoles);
    }
    setRoleInput("");

    try {
      const res = await apiFetch("/api/campaigns", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          custom_prompt: customPrompt.trim() || null,
          daily_limit: dailyLimit,
          followup_enabled: followupEnabled,
          followup_delay_days: followupDelayDays,
          max_followups: maxFollowups,
          email_account_id: accountId,
          attached_asset_ids: selectedAssets.length > 0 ? selectedAssets : [],
          target_roles: finalRoles,
          target_job_types: targetJobTypes,
          engagement_type: engagementType,
          timezone: "UTC",
          status: "draft",
        }),
      });
      const data = await res.json();
      if (data.campaign) {
        setCampaigns((prev) => [data.campaign, ...prev]);
        resetForm();
        setResult({ success: true, message: "Campaign created" });
      } else {
        setResult({ success: false, message: data.error || "Failed to create campaign" });
      }
    } catch (err: any) {
      setResult({ success: false, message: err.message || "Failed" });
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setName("");
    setDescription("");
    setCustomPrompt("");
    setDailyLimit(50);
    setFollowupEnabled(true);
    setFollowupDelayDays(3);
    setMaxFollowups(2);
    setSelectedAssets([]);
    setTargetRoles([]);
    setTargetJobTypes([]);
    setRoleInput("");
    setShowForm(false);
    setShowUpload(false);
    setUploadFile(null);
    setEditingCampaign(null);
    setEngagementType(null);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this campaign?")) return;
    try {
      const res = await apiFetch(`/api/campaigns/${id}`, { method: "DELETE" });
      if (res.ok) {
        setCampaigns((prev) => prev.filter((c) => c.id !== id));
      } else {
        setResult({ success: false, message: "Failed to delete campaign" });
      }
    } catch {
      setResult({ success: false, message: "Failed to delete campaign" });
    }
  };

  const handleStartCampaign = async (id: string) => {
    setActiveCampaignId(id);
    setResult(null);
    try {
      const startRes = await apiFetch(`/api/campaigns/${id}/start`, { method: "POST" });
      const startData = await startRes.json();
      if (!startData.success) {
        setResult({ success: false, message: startData.error || "Failed to start campaign" });
        setActiveCampaignId(null);
        return;
      }
      setProcessingCampaignId(id);
      const processRes = await apiFetch(`/api/campaigns/${id}/process`, { method: "POST" });
      const processData = await processRes.json();
      if (processData.success) {
        if (processData.limitReached && processData.processed === 0) {
          setResult({ success: false, message: `Daily limit reached (${processData.sentToday}/${processData.dailyLimit}). Try again tomorrow.`, type: "warning" });
        } else if (processData.limitReached) {
          const base = `Campaign started. ${processData.processed || 0} emails sent. Daily limit reached (${processData.sentToday}/${processData.dailyLimit}).`;
          if (processData.errorDetails?.length > 0) {
            const uniqueErrors = new Map<string, { message: string; helpUrl?: string }>();
            for (const d of processData.errorDetails) {
              const key = d.code || d.message;
              if (!uniqueErrors.has(key)) uniqueErrors.set(key, { message: d.message, helpUrl: d.helpUrl });
            }
            const details = Array.from(uniqueErrors.values())
              .map((e) => e.helpUrl ? `${e.message} ${e.helpUrl}` : e.message)
              .join("; ");
            setResult({ success: false, message: `${base} Errors: ${details}`, type: "warning" });
          } else {
            setResult({ success: false, message: base, type: "warning" });
          }
        } else {
          const base = `Campaign started. ${processData.processed || 0} emails sent, ${processData.failed || 0} failed.`;
          if (processData.errorDetails?.length > 0) {
            const uniqueErrors = new Map<string, { message: string; helpUrl?: string }>();
            for (const d of processData.errorDetails) {
              const key = d.code || d.message;
              if (!uniqueErrors.has(key)) uniqueErrors.set(key, { message: d.message, helpUrl: d.helpUrl });
            }
            const details = Array.from(uniqueErrors.values())
              .map((e) => e.helpUrl ? `${e.message} ${e.helpUrl}` : e.message)
              .join("; ");
            setResult({ success: false, message: `${base} Errors: ${details}` });
          } else if (processData.failed > 0) {
            const errMsgs = processData.errors?.slice(0, 3).join("; ") || "Some emails failed to send";
            setResult({ success: false, message: `${base} ${errMsgs}` });
          } else {
            setResult({ success: true, message: base });
          }
        }
      } else {
        setResult({ success: false, message: processData.error || "Campaign started but processing failed" });
      }
      await fetchCampaigns();
      if (onCampaignProcessed) onCampaignProcessed();
    } catch (err: any) {
      setResult({ success: false, message: err.message || "Failed to start campaign" });
    } finally {
      setActiveCampaignId(null);
      setProcessingCampaignId(null);
    }
  };

  const handlePauseCampaign = async (id: string) => {
    setActiveCampaignId(id);
    setResult(null);
    try {
      const res = await apiFetch(`/api/campaigns/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "paused" }),
      });
      const data = await res.json();
      if (data.campaign) {
        setCampaigns((prev) => prev.map((c) => c.id === id ? data.campaign : c));
        setResult({ success: true, message: "Campaign paused" });
      } else {
        setResult({ success: false, message: data.error || "Failed to pause campaign" });
      }
    } catch (err: any) {
      setResult({ success: false, message: err.message || "Failed to pause campaign" });
    } finally {
      setActiveCampaignId(null);
    }
  };

  const handleProcessFollowups = async (id: string) => {
    setProcessingCampaignId(id);
    setResult(null);
    try {
      const res = await apiFetch(`/api/campaigns/${id}/process-followups`, { method: "POST" });
      const data = await res.json();
      if (data.success) {
        const msg = `Follow-ups processed: ${data.processed || 0} sent` + (data.errors?.length > 0 ? `, ${data.errors.length} errors` : "");
        setResult({ success: true, message: msg });
      } else {
        setResult({ success: false, message: data.error || "Failed to process follow-ups" });
      }
    } catch (err: any) {
      setResult({ success: false, message: err.message || "Failed to process follow-ups" });
    } finally {
      setProcessingCampaignId(null);
    }
  };

  const handleEditCampaign = (campaign: Campaign) => {
    setEditingCampaign(campaign);
    setName(campaign.name);
    setDescription(campaign.description || "");
    setCustomPrompt(campaign.custom_prompt || "");
    setDailyLimit(campaign.daily_limit);
    setFollowupEnabled(campaign.followup_enabled);
    setFollowupDelayDays(campaign.followup_delay_days || 3);
    setMaxFollowups(campaign.max_followups || 2);
    setSelectedAssets(campaign.attached_asset_ids || []);
    setTargetRoles(campaign.target_roles || []);
    setTargetJobTypes(campaign.target_job_types || []);
    setEngagementType(campaign.engagement_type as "job" | "freelance" | null);
    setShowForm(true);
  };

  const handleUpdateCampaign = async () => {
    if (!editingCampaign || !name.trim()) return;
    setSaving(true);
    setResult(null);

    // Auto-add any unconfirmed role from input field
    let finalRoles = [...targetRoles];
    if (roleInput.trim() && !finalRoles.includes(roleInput.trim())) {
      finalRoles.push(roleInput.trim());
      setTargetRoles(finalRoles);
    }
    setRoleInput("");

    try {
      const res = await apiFetch(`/api/campaigns/${editingCampaign.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          custom_prompt: customPrompt.trim() || null,
          daily_limit: dailyLimit,
          followup_enabled: followupEnabled,
          followup_delay_days: followupDelayDays,
          max_followups: maxFollowups,
          attached_asset_ids: selectedAssets,
          target_roles: finalRoles,
          target_job_types: targetJobTypes,
          engagement_type: engagementType,
        }),
      });
      const data = await res.json();
      if (data.campaign) {
        setCampaigns((prev) => prev.map((c) => c.id === editingCampaign.id ? data.campaign : c));
        resetForm();
        setEditingCampaign(null);
        setResult({ success: true, message: "Campaign updated" });
      } else {
        setResult({ success: false, message: data.error || "Failed to update campaign" });
      }
    } catch (err: any) {
      setResult({ success: false, message: err.message || "Failed to update campaign" });
    } finally {
      setSaving(false);
    }
  };

  const addRole = (role: string) => {
    const trimmed = role.trim();
    if (trimmed && !targetRoles.includes(trimmed)) {
      setTargetRoles((prev) => [...prev, trimmed]);
    }
    setRoleInput("");
  };

  const removeRole = (role: string) => {
    setTargetRoles((prev) => prev.filter((r) => r !== role));
  };

  const toggleJobType = (jt: string) => {
    setTargetJobTypes((prev) =>
      prev.includes(jt) ? prev.filter((j) => j !== jt) : [...prev, jt]
    );
  };

  const toggleAsset = (assetId: string) => {
    setSelectedAssets((prev) =>
      prev.includes(assetId) ? prev.filter((id) => id !== assetId) : [...prev, assetId]
    );
  };

  const handleInlineUpload = async () => {
    if (!uploadFile) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("name", uploadFile.name.replace(/\.[^.]+$/, ""));
      formData.append("type", "attachment");
      formData.append("description", `Campaign attachment: ${uploadFile.name}`);
      formData.append("email_account_id", accountId);
      formData.append("file", uploadFile);

      const token = localStorage.getItem("token") || localStorage.getItem("session-token");
      const res = await fetch(`${apiBase}/api/assets`, {
        method: "POST",
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: `Upload failed (${res.status})` }));
        setResult({ success: false, message: errData.error || `Upload failed (${res.status})` });
        return;
      }

      const data = await res.json();
      if (data.asset) {
        setSelectedAssets((prev) => [data.asset.id, ...prev]);
        setUploadFile(null);
        setShowUpload(false);
        fetchAssets();
      } else {
        setResult({ success: false, message: data.error || "Failed to upload asset" });
      }
    } catch (err: any) {
      setResult({ success: false, message: err.message || "Failed" });
    } finally {
      setUploading(false);
    }
  };

  const statusColor = (status: string) => {
    switch (status) {
      case "active": return "bg-green-500/10 text-green-400";
      case "paused": return "bg-yellow-500/10 text-yellow-500";
      case "completed": return "bg-blue-500/10 text-blue-500";
      default: return "bg-slate-700 text-slate-300";
    }
  };

  const formatFileSize = (bytes: number | null) => {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const filteredSuggestions = ROLE_SUGGESTIONS.filter(
    (r) => !targetRoles.includes(r) && r.toLowerCase().includes(roleInput.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium text-slate-300">Campaigns</h4>
        <button
          onClick={() => { if (showForm) { resetForm(); } else { setEditingCampaign(null); setShowForm(true); } }}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-xs font-medium transition"
        >
          <Plus className="w-3.5 h-3.5" />
          {showForm ? "Close" : "New Campaign"}
        </button>
      </div>

      {result && (
        <div className={`flex items-start gap-2 p-3 rounded-lg text-sm ${
          result.type === "warning" ? "bg-yellow-500/10 text-yellow-400"
          : result.success ? "bg-green-500/10 text-green-400"
          : "bg-red-500/10 text-red-400"
        }`}>
          {result.type === "warning" ? <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            : result.success ? <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            : <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />}
          <span className="break-words">{renderMessageWithLinks(result.message)}</span>
        </div>
      )}

      {showForm && (
        <div className="glass rounded-2xl p-4 space-y-4">
          <h4 className="text-sm font-medium text-slate-300">{editingCampaign ? "Edit Campaign" : "New Campaign"}</h4>

          {!editingCampaign && engagementType === null ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">What type of outreach is this campaign for?</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setEngagementType("job")}
                  className="flex flex-col items-center gap-2 p-4 bg-white/[0.03] border border-white/10 rounded-xl hover:border-blue-500/50 hover:bg-blue-500/5 transition group"
                >
                  <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center group-hover:bg-blue-500/20 transition">
                    <svg className="w-5 h-5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <span className="text-sm font-medium text-slate-300 group-hover:text-white transition">Job</span>
                  <span className="text-[10px] text-slate-500">Full-time, part-time, remote positions</span>
                </button>
                <button
                  onClick={() => setEngagementType("freelance")}
                  className="flex flex-col items-center gap-2 p-4 bg-white/[0.03] border border-white/10 rounded-xl hover:border-purple-500/50 hover:bg-purple-500/5 transition group"
                >
                  <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center group-hover:bg-purple-500/20 transition">
                    <svg className="w-5 h-5 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                  </div>
                  <span className="text-sm font-medium text-slate-300 group-hover:text-white transition">Freelance / Contract</span>
                  <span className="text-[10px] text-slate-500">Project-based, gig, contract work</span>
                </button>
              </div>
            </div>
          ) : (
          <>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Campaign name"
            className="w-full px-3 py-2 bg-white/[0.03] border border-white/10 rounded-xl text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            rows={2}
            className="w-full px-3 py-2 bg-white/[0.03] border border-white/10 rounded-xl text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40 resize-none"
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Daily Limit</label>
              <input
                type="number"
                value={dailyLimit}
                onChange={(e) => setDailyLimit(parseInt(e.target.value) || 50)}
                min={1}
                max={500}
                className="w-full px-3 py-2 bg-white/[0.03] border border-white/10 rounded-xl text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Follow-ups</label>
              <button
                onClick={() => setFollowupEnabled(!followupEnabled)}
                className={`w-full px-3 py-2 rounded-lg text-sm font-medium transition ${followupEnabled ? "bg-blue-600/20 text-blue-400 border border-blue-500/30" : "bg-white/[0.05] text-slate-400 border border-white/10"}`}
              >
                {followupEnabled ? "Enabled" : "Disabled"}
              </button>
            </div>
          </div>

          {followupEnabled && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Follow-up Delay (days)</label>
                <input
                  type="number"
                  value={followupDelayDays}
                  onChange={(e) => setFollowupDelayDays(parseInt(e.target.value) || 3)}
                  min={1}
                  max={30}
                  className="w-full px-3 py-2 bg-white/[0.03] border border-white/10 rounded-xl text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Max Follow-ups</label>
                <input
                  type="number"
                  value={maxFollowups}
                  onChange={(e) => setMaxFollowups(parseInt(e.target.value) || 2)}
                  min={0}
                  max={10}
                  className="w-full px-3 py-2 bg-white/[0.03] border border-white/10 rounded-xl text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-400 mb-1">Custom AI Instructions (optional)</label>
            <textarea
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="E.g., Be concise, mention specific tech stack, use casual tone..."
              rows={3}
              className="w-full px-3 py-2 bg-white/[0.03] border border-white/10 rounded-xl text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40 resize-none"
            />
          </div>

          {/* Targeting Criteria */}
          <div className="p-3 bg-slate-700/50 rounded-lg space-y-3">
            <h5 className="text-xs font-medium text-slate-300">Targeting Criteria</h5>
            <p className="text-xs text-slate-500">Filter which leads receive this campaign</p>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Target Roles</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {targetRoles.map((role) => (
                  <span key={role} className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-purple-500/10 text-purple-300">
                    {role}
                    <button onClick={() => removeRole(role)} className="hover:text-purple-100 transition">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="relative">
                <input
                  type="text"
                  value={roleInput}
                  onChange={(e) => setRoleInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") { e.preventDefault(); addRole(roleInput); }
                    if (e.key === "," ) { e.preventDefault(); addRole(roleInput); }
                  }}
                  placeholder="Type a role and press Enter..."
                  className="w-full px-3 py-2 bg-white/[0.03] border border-white/10 rounded-xl text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40"
                />
                {roleInput && filteredSuggestions.length > 0 && (
                  <div className="absolute z-10 w-full mt-1 bg-[#0f1220] border border-white/10 rounded-xl shadow-xl shadow-black/40 max-h-32 overflow-y-auto">
                    {filteredSuggestions.slice(0, 6).map((s) => (
                      <button
                        key={s}
                        onClick={() => addRole(s)}
                        className="w-full px-3 py-1.5 text-left text-xs text-slate-300 hover:bg-slate-700 transition"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Job Types</label>
              <div className="flex flex-wrap gap-1.5">
                {JOB_TYPES.map((jt) => (
                  <button
                    key={jt}
                    onClick={() => toggleJobType(jt)}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition ${targetJobTypes.includes(jt) ? "bg-blue-500/20 text-blue-300 border border-blue-500/30" : "bg-white/[0.05] text-slate-400 border border-white/10 hover:border-white/25"}`}
                  >
                    {jt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Unified Asset Selector */}
          <div className="p-3 bg-slate-700/50 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <h5 className="text-xs font-medium text-slate-300">Attachments</h5>
              <button
                onClick={() => setShowUpload(!showUpload)}
                className="text-xs text-blue-400 hover:text-blue-300 transition flex items-center gap-1"
              >
                <Upload className="w-3 h-3" />
                Upload New
              </button>
            </div>

            {showUpload && (
              <div className="mb-3 p-2 glass rounded-lg flex items-center gap-2">
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="flex-1 text-xs text-slate-400 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:font-medium file:bg-blue-600 file:text-white hover:file:bg-blue-700"
                />
                {uploadFile && (
                  <>
                    <span className="text-xs text-slate-500 truncate max-w-[120px]">{uploadFile.name}</span>
                    <button
                      onClick={handleInlineUpload}
                      disabled={uploading}
                      className="px-2 py-1 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 text-white text-xs rounded transition"
                    >
                      {uploading ? "..." : "Upload"}
                    </button>
                  </>
                )}
              </div>
            )}

            {assetsLoading ? (
              <p className="text-xs text-slate-500">Loading assets...</p>
            ) : assets.length === 0 ? (
              <p className="text-xs text-slate-500">No assets in library. Upload a file to get started.</p>
            ) : (
              <div className="grid grid-cols-1 gap-1.5 max-h-40 overflow-y-auto">
                {assets.map((asset) => {
                  const isSelected = selectedAssets.includes(asset.id);
                  return (
                    <button
                      key={asset.id}
                      onClick={() => toggleAsset(asset.id)}
                      className={`flex items-center gap-2 p-2 rounded-lg text-left transition border ${isSelected ? "bg-blue-500/10 border-blue-500/30" : "bg-white/[0.03] border-white/10 hover:border-white/25"}`}
                    >
                      <div className={`w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center ${isSelected ? "bg-blue-500 border-blue-500" : "border-slate-600"}`}>
                        {isSelected && <CheckCircle className="w-3 h-3 text-white" />}
                      </div>
                      <FileText className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-white font-medium truncate">{renderSafeValue(asset.name)}</p>
                        <p className="text-[10px] text-slate-500 truncate">
                          {asset.original_filename || asset.type}
                          {asset.file_size ? ` · ${formatFileSize(asset.file_size)}` : ""}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {editingCampaign && (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>Type:</span>
              <span className={`px-2 py-0.5 rounded font-medium ${editingCampaign.engagement_type === "freelance" ? "bg-purple-500/10 text-purple-300" : "bg-blue-500/10 text-blue-300"}`}>
                {editingCampaign.engagement_type === "freelance" ? "Freelance / Contract" : "Job"}
              </span>
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={editingCampaign ? handleUpdateCampaign : handleCreate}
              disabled={saving || !name.trim()}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 text-white rounded-lg text-sm font-medium transition"
            >
              {saving ? (editingCampaign ? "Updating..." : "Creating...") : (editingCampaign ? "Update Campaign" : "Create Campaign")}
            </button>
            <button
              onClick={resetForm}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-sm font-medium transition"
            >
              Cancel
            </button>
          </div>
          </>
          )}
        </div>
      )}

{loading ? (
          <TableSkeleton rows={3} cols={3} />
        ) : campaigns.length === 0 ? (
        <div className="text-center py-8 text-slate-500 text-sm">
          <Megaphone className="w-8 h-8 mx-auto mb-2 opacity-50" />
          No campaigns yet. Create one to start outreach.
        </div>
      ) : (
        <div className="space-y-2">
          {campaigns.map((campaign) => {
            const isStarting = activeCampaignId === campaign.id;
            const isProcessing = processingCampaignId === campaign.id;
            const canStart = !isStarting && !isProcessing && campaign.status !== "active";
            const canPause = campaign.status === "active" && !isStarting && !isProcessing;
            return (
              <div
                key={campaign.id}
                className="flex items-center justify-between p-3 glass rounded-xl"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm text-white font-medium truncate">{renderSafeValue(campaign.name)}</p>
                    {campaign.engagement_type && (
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${campaign.engagement_type === "freelance" ? "bg-purple-500/10 text-purple-300" : "bg-blue-500/10 text-blue-300"}`}>
                        {campaign.engagement_type === "freelance" ? "Freelance" : "Job"}
                      </span>
                    )}
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${statusColor(campaign.status)}`}>
                      {campaign.status === "active" && isProcessing ? "Running" : renderSafeValue(campaign.status)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {campaign.daily_limit}/day
                    {campaign.followup_enabled ? ` · Follow-ups: every ${campaign.followup_delay_days || 3}d (max ${campaign.max_followups || 2})` : ""}
                    {campaign.description ? ` · ${renderSafeValue(campaign.description)}` : ""}
                  </p>
                  {(campaign.target_roles?.length > 0 || campaign.target_job_types?.length > 0 || campaign.attached_asset_ids?.length > 0) && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {campaign.target_roles?.map((r) => (
                        <span key={r} className="px-1.5 py-0.5 rounded text-[10px] bg-purple-500/10 text-purple-300">{r}</span>
                      ))}
                      {campaign.target_job_types?.map((jt) => (
                        <span key={jt} className="px-1.5 py-0.5 rounded text-[10px] bg-blue-500/10 text-blue-300">{jt}</span>
                      ))}
                      {campaign.attached_asset_ids?.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-600 text-slate-300">
                          {campaign.attached_asset_ids.length} file{campaign.attached_asset_ids.length > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
                  {canStart && (
                    <button
                      onClick={() => handleStartCampaign(campaign.id)}
                      disabled={isStarting || isProcessing}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-green-600/20 hover:bg-green-600/30 text-green-400 rounded-lg text-xs font-medium transition disabled:opacity-50"
                    >
                      {isStarting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                      {isStarting ? "Starting..." : "Start"}
                    </button>
                  )}
                  {canPause && (
                    <button
                      onClick={() => handlePauseCampaign(campaign.id)}
                      disabled={isStarting || isProcessing}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-400 rounded-lg text-xs font-medium transition disabled:opacity-50"
                    >
                      {isStarting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Pause className="w-3 h-3" />}
                      Pause
                    </button>
                  )}
                  {campaign.followup_enabled && !isStarting && !isProcessing && (
                    <button
                      onClick={() => handleProcessFollowups(campaign.id)}
                      disabled={processingCampaignId === campaign.id}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-400 rounded-lg text-xs font-medium transition disabled:opacity-50"
                    >
                      {processingCampaignId === campaign.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                      Follow-ups
                    </button>
                  )}
                  <button
                    onClick={() => handleEditCampaign(campaign)}
                    disabled={isStarting || isProcessing}
                    className="p-1.5 text-slate-500 hover:text-blue-400 transition disabled:opacity-50"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(campaign.id)}
                    className="p-1.5 text-slate-500 hover:text-red-400 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
