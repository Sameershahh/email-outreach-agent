"use client";

import { useState, useEffect, useCallback } from "react";
import { Clock, Mail, CheckCircle, XCircle, RotateCcw, Eye, X, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { TableSkeleton } from "@/components/ui/Skeleton";

interface EmailLog {
  id: string;
  recipient_email: string;
  recipient_name: string | null;
  subject: string;
  body: string;
  status: string;
  sent_at: string | null;
  lead_id: string;
  email_account_id: string;
  lead?: {
    email?: string;
    name?: string;
    first_name?: string;
    last_name?: string;
  } | null;
}

interface Props {
  accountId: string;
  onCountChange?: (count: number) => void;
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

export default function LogsTab({ accountId, onCountChange }: Props) {
  const [emails, setEmails] = useState<EmailLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewEmail, setPreviewEmail] = useState<EmailLog | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const handleDelete = async (emailId: string) => {
    if (!confirm("Delete this sent email?")) return;
    try {
      await apiFetch(`/api/emails/${emailId}`, { method: "DELETE" });
      setEmails((prev) => prev.filter((e) => e.id !== emailId));
    } catch {
      alert("Failed to delete email");
    }
  };

  const fetchLogs = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/emails?limit=100&email_account_id=${accountId}`);
      const data = await res.json();
      setEmails(Array.isArray(data.emails) ? data.emails : Array.isArray(data) ? data : []);

      if (onCountChange) {
        const countRes = await apiFetch(`/api/emails/daily-count?email_account_id=${accountId}`);
        const countData = await countRes.json();
        if (countData.success) {
          onCountChange(countData.count);
        }
      }
    } catch {
      setEmails([]);
    } finally {
      setLoading(false);
    }
  }, [accountId, onCountChange]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const filteredEmails = emails.filter((email) => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return true;
    const name = (email.recipient_name || "").toLowerCase();
    const emailAddr = (email.recipient_email || email.lead?.email || "").toLowerCase();
    const subject = (email.subject || "").toLowerCase();
    return name.includes(query) || emailAddr.includes(query) || subject.includes(query);
  });

  const statusBadge = (status: string) => {
    switch (status) {
      case "sent":
      case "delivered":
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-green-500/10 text-green-400">
            <CheckCircle className="w-3 h-3" />
            Sent
          </span>
        );
      case "failed":
      case "bounced":
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-red-500/10 text-red-400">
            <XCircle className="w-3 h-3" />
            Failed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-yellow-500/10 text-yellow-400">
            <Clock className="w-3 h-3" />
            {renderSafeValue(status)}
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h4 className="text-sm font-medium text-slate-300 whitespace-nowrap">Sent Emails</h4>
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, email, or subject..."
              className="w-full pl-8 pr-3 py-1.5 bg-white/[0.03] border border-white/10 rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500/50 transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-500 hover:text-slate-300 transition"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <button
            onClick={() => {
              setLoading(true);
              fetchLogs();
            }}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

{loading ? (
          <TableSkeleton rows={4} cols={4} />
        ) : emails.length === 0 ? (
        <div className="text-center py-8 text-slate-500 text-sm">
          <Mail className="w-8 h-8 mx-auto mb-2 opacity-50" />
          No emails sent yet.
        </div>
      ) : filteredEmails.length === 0 && searchQuery ? (
        <div className="text-center py-8 text-slate-500 text-sm">
          <Search className="w-8 h-8 mx-auto mb-2 opacity-50" />
          No sent emails matching &apos;{searchQuery}&apos;
          <div className="mt-3">
            <button
              onClick={() => setSearchQuery("")}
              className="px-3 py-1.5 text-xs text-slate-300 bg-white/[0.05] hover:bg-white/10 border border-white/10 rounded-lg transition"
            >
              Clear Search
            </button>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto border border-white/10 rounded-xl">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-white/[0.04]">
                <th scope="col" className="px-3 py-2 text-left text-slate-400 font-medium">Recipient Name</th>
                <th scope="col" className="px-3 py-2 text-left text-slate-400 font-medium">Email</th>
                <th scope="col" className="px-3 py-2 text-left text-slate-400 font-medium">Subject</th>
                <th scope="col" className="px-3 py-2 text-left text-slate-400 font-medium">Status</th>
                <th scope="col" className="px-3 py-2 text-left text-slate-400 font-medium">Sent At</th>
                <th scope="col" className="px-3 py-2 text-right text-slate-400 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredEmails.map((email) => (
                <tr key={email.id} className="border-t border-white/5 hover:bg-white/[0.04]">
                  <td className="px-3 py-2 text-white font-medium max-w-[180px] truncate">
                    {renderSafeValue(email.recipient_name) || "—"}
                  </td>
                  <td className="px-3 py-2 text-slate-400 font-mono text-sm max-w-[200px] truncate">
                    {renderSafeValue(email.recipient_email || email.lead?.email) || "—"}
                  </td>
                  <td className="px-3 py-2 text-slate-300 max-w-[200px] truncate">
                    {renderSafeValue(email.subject)}
                  </td>
                  <td className="px-3 py-2">
                    {statusBadge(email.status)}
                  </td>
                  <td className="px-3 py-2 text-slate-400">
                    {email.sent_at
                      ? new Date(email.sent_at).toLocaleString()
                      : "—"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setPreviewEmail(email)}
                        className="p-1 text-slate-500 hover:text-blue-400 transition"
                        title="View email"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(email.id)}
                        className="p-1 text-slate-500 hover:text-red-400 transition"
                        title="Delete email"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {previewEmail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setPreviewEmail(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Email preview"
            className="glass-strong border border-white/10 rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden shadow-2xl shadow-black/50"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
              <h3 className="text-sm font-semibold text-white">Email Preview</h3>
              <button
                onClick={() => setPreviewEmail(null)}
                className="p-1 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-6 py-4 space-y-4 overflow-y-auto max-h-[calc(85vh-120px)]">
              <div className="grid grid-cols-[80px_1fr] gap-y-3 text-sm">
                <span className="text-slate-500">To:</span>
                <span className="text-white">
                  {previewEmail.recipient_name && previewEmail.recipient_email
                    ? `${previewEmail.recipient_name} (${previewEmail.recipient_email})`
                    : previewEmail.recipient_email || (previewEmail.lead as any)?.email || "Unknown Recipient"}
                </span>

                <span className="text-slate-500">Subject:</span>
                <span className="text-white font-medium">{renderSafeValue(previewEmail.subject)}</span>

                <span className="text-slate-500">Status:</span>
                <span>{statusBadge(previewEmail.status)}</span>

                <span className="text-slate-500">Sent At:</span>
                <span className="text-slate-300">
                  {previewEmail.sent_at
                    ? new Date(previewEmail.sent_at).toLocaleString()
                    : "—"}
                </span>
              </div>

              <div className="border-t border-slate-700 pt-4">
                <span className="text-xs text-slate-500 block mb-2">Body:</span>
                <div className="glass rounded-xl p-4 text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {renderSafeValue(previewEmail.body)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
