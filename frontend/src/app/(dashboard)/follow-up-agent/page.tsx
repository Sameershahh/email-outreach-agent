"use client";

import { useState, useEffect } from "react";
import { Clock, Play, Pause, CheckCircle, XCircle, AlertCircle, Loader2, Mail, User, Building2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface Followup {
  id: string;
  campaign_id: string;
  lead_id: string;
  email_account_id: string;
  sequence: number;
  scheduled_at: string;
  status: string;
  sent_at: string | null;
  failure_reason: string | null;
  subject: string | null;
  body: string | null;
  campaign?: { id: string; name: string; status: string };
  lead?: { id: string; email: string; name: string; first_name: string; company: string; role: string; status: string };
  email_account?: { id: string; email: string };
}

const STATUS_ICONS: Record<string, typeof Clock> = {
  scheduled: Clock,
  processing: Loader2,
  sent: CheckCircle,
  skipped_replied: CheckCircle,
  cancelled: XCircle,
  failed: XCircle,
};

const STATUS_COLORS: Record<string, string> = {
  scheduled: "text-yellow-400",
  processing: "text-blue-400",
  sent: "text-green-400",
  skipped_replied: "text-slate-400",
  cancelled: "text-slate-400",
  failed: "text-red-400",
};

const STATUS_LABELS: Record<string, string> = {
  scheduled: "Scheduled",
  processing: "Processing",
  sent: "Sent",
  skipped_replied: "Skipped (Replied)",
  cancelled: "Cancelled",
  failed: "Failed",
};

export default function FollowUpAgentPage() {
  const [followups, setFollowups] = useState<Followup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch("/api/followups")
      .then((r) => r.json())
      .then((d) => { 
        if (d.success) {
          setFollowups(d.followups);
          setError(null);
        } else {
          setError("Failed to load follow-ups");
        }
      })
      .catch((e) => setError("Network error"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Email Follow-up Agent</h1>
        <p className="text-slate-400 mt-1">Manage follow-up sequences and reply detection</p>
      </div>

      <div className="bg-[#111827] border border-slate-800 rounded-xl p-6">
        <h2 className="text-lg font-semibold text-white mb-4">Follow-up Rules</h2>
        <div className="space-y-3 text-sm text-slate-400">
          <div className="flex items-center gap-3">
            <Clock className="w-4 h-4 text-yellow-400" />
            <span>Day 0: Initial Email</span>
          </div>
          <div className="flex items-center gap-3">
            <Clock className="w-4 h-4 text-yellow-400" />
            <span>Day 4: Follow-up #1</span>
          </div>
          <div className="flex items-center gap-3">
            <Clock className="w-4 h-4 text-yellow-400" />
            <span>Day 9: Follow-up #2</span>
          </div>
        </div>
        <p className="text-xs text-slate-500 mt-4">Follow-ups automatically stop when a lead replies.</p>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/50 rounded-lg p-4 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-red-400" />
          <p className="text-red-400 text-sm">{error}</p>
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold text-white mb-4">Follow-up Queue</h2>
        {loading ? (
          <div className="text-center py-12 text-slate-400">Loading...</div>
        ) : followups.length === 0 ? (
          <div className="text-center py-12 bg-[#111827] border border-slate-800 rounded-xl">
            <Clock className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            <p className="text-slate-400">No follow-ups scheduled yet.</p>
          </div>
        ) : (
          <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left">
                  <th className="px-4 py-3 text-slate-400 font-medium">Lead</th>
                  <th className="px-4 py-3 text-slate-400 font-medium">Campaign</th>
                  <th className="px-4 py-3 text-slate-400 font-medium">Gmail Account</th>
                  <th className="px-4 py-3 text-slate-400 font-medium">Rule</th>
                  <th className="px-4 py-3 text-slate-400 font-medium">Scheduled</th>
                  <th className="px-4 py-3 text-slate-400 font-medium">Status</th>
                  <th className="px-4 py-3 text-slate-400 font-medium">Sent At</th>
                  <th className="px-4 py-3 text-slate-400 font-medium">Failure Reason</th>
                </tr>
              </thead>
              <tbody>
                {followups.map((f) => {
                  const Icon = STATUS_ICONS[f.status] || Clock;
                  return (
                    <tr key={f.id} className="border-b border-slate-800/50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4 text-slate-400" />
                          <div>
                            <p className="text-white">{f.lead?.name || f.lead?.first_name || "Unknown"}</p>
                            <p className="text-slate-400 text-xs">{f.lead?.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-300">{f.campaign?.name || "N/A"}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Mail className="w-4 h-4 text-slate-400" />
                          <span className="text-slate-300 text-xs">{f.email_account?.email || "N/A"}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-white">Follow-up #{f.sequence}</td>
                      <td className="px-4 py-3 text-slate-300">{new Date(f.scheduled_at).toLocaleDateString()}</td>
                      <td className="px-4 py-3">
                        <span className={`flex items-center gap-1.5 ${STATUS_COLORS[f.status] || "text-slate-400"}`}>
                          <Icon className={`w-3.5 h-3.5 ${f.status === "processing" ? "animate-spin" : ""}`} /> 
                          {STATUS_LABELS[f.status] || f.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-400 text-xs">
                        {f.sent_at ? new Date(f.sent_at).toLocaleString() : "-"}
                      </td>
                      <td className="px-4 py-3 text-red-400 text-xs max-w-[200px] truncate">
                        {f.failure_reason || "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
