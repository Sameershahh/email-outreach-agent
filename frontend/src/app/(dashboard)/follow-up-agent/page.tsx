"use client";

import { useState, useEffect } from "react";
import { Clock, Play, Pause, CheckCircle, XCircle, AlertCircle, Loader2, Mail, User, Building2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { TableSkeleton } from "@/components/ui/Skeleton";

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
  scheduled: "text-amber-300",
  processing: "text-blue-300",
  sent: "text-emerald-300",
  skipped_replied: "text-slate-400",
  cancelled: "text-slate-400",
  failed: "text-rose-300",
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
      <PageHeader
        title="Email Follow-up Agent"
        subtitle="Manage follow-up sequences and reply detection"
        icon={Clock}
      />

      <div className="glass rounded-2xl p-6 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-violet-600/10 via-transparent to-blue-600/10 pointer-events-none" />
        <h2 className="text-lg font-semibold text-white mb-4 relative">Follow-up Rules</h2>
        <div className="space-y-0 relative">
          {[
            { day: "Day 0", label: "Initial Email", accent: "from-blue-500 to-indigo-500" },
            { day: "Day 4", label: "Follow-up #1", accent: "from-violet-500 to-purple-500" },
            { day: "Day 9", label: "Follow-up #2", accent: "from-fuchsia-500 to-pink-500" },
          ].map((rule, i) => (
            <div key={rule.label} className="flex items-center gap-4 relative pb-4 last:pb-0">
              {i < 2 && (
                <div className="absolute left-[7px] top-5 bottom-0 w-px bg-gradient-to-b from-white/15 to-white/5" />
              )}
              <div className={`w-4 h-4 rounded-full bg-gradient-to-br ${rule.accent} ring-4 ring-white/5 shrink-0 relative z-10`} />
              <div className="flex items-baseline gap-3">
                <span className="text-xs font-medium text-slate-500 w-14">{rule.day}</span>
                <span className="text-sm text-slate-200">{rule.label}</span>
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-500 mt-4 pt-4 border-t border-white/5">
          Follow-ups automatically stop when a lead replies.
        </p>
      </div>

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/25 rounded-xl p-4 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-rose-300" />
          <p className="text-rose-300 text-sm">{error}</p>
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold text-white mb-4">Follow-up Queue</h2>
        {loading ? (
          <TableSkeleton rows={5} cols={4} />
        ) : followups.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="No follow-ups scheduled yet"
            description="Follow-ups are created automatically when campaigns send to leads."
          />
        ) : (
          <div className="glass rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-white/[0.04] text-left">
                  <th scope="col" className="px-4 py-3 text-slate-400 font-medium">Lead</th>
                  <th scope="col" className="px-4 py-3 text-slate-400 font-medium">Campaign</th>
                  <th scope="col" className="px-4 py-3 text-slate-400 font-medium">Gmail Account</th>
                  <th scope="col" className="px-4 py-3 text-slate-400 font-medium">Rule</th>
                  <th scope="col" className="px-4 py-3 text-slate-400 font-medium">Scheduled</th>
                  <th scope="col" className="px-4 py-3 text-slate-400 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 text-slate-400 font-medium">Sent At</th>
                  <th scope="col" className="px-4 py-3 text-slate-400 font-medium">Failure Reason</th>
                </tr>
              </thead>
              <tbody>
                {followups.map((f) => {
                  const Icon = STATUS_ICONS[f.status] || Clock;
                  return (
                    <tr key={f.id} className="border-t border-white/5 hover:bg-white/[0.03]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center shrink-0">
                            <User className="w-3.5 h-3.5 text-slate-400" />
                          </div>
                          <div>
                            <p className="text-white">{f.lead?.name || f.lead?.first_name || "Unknown"}</p>
                            <p className="text-slate-500 text-xs">{f.lead?.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-300">{f.campaign?.name || "N/A"}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Mail className="w-4 h-4 text-slate-500" />
                          <span className="text-slate-300 text-xs">{f.email_account?.email || "N/A"}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs font-medium text-white px-2 py-1 rounded-lg bg-white/[0.05] border border-white/10">
                          Follow-up #{f.sequence}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-300">{new Date(f.scheduled_at).toLocaleDateString()}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 text-xs ${STATUS_COLORS[f.status] || "text-slate-400"}`}>
                          <Icon className={`w-3.5 h-3.5 ${f.status === "processing" ? "animate-spin" : ""}`} />
                          {STATUS_LABELS[f.status] || f.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 text-xs">
                        {f.sent_at ? new Date(f.sent_at).toLocaleString() : "-"}
                      </td>
                      <td className="px-4 py-3 text-rose-300 text-xs max-w-[200px] truncate">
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
