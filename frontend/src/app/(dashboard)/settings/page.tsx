"use client";

import { useState, useEffect } from "react";
import { Mail, Trash2, CheckCircle, AlertCircle, X, Settings } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";

interface GmailAccount {
  id: string;
  email: string;
  status: string;
  sent_today: number;
  daily_limit: number;
}

export default function SettingsPage() {
  const [accounts, setAccounts] = useState<GmailAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<GmailAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    apiFetch("/api/gmail/accounts")
      .then((r) => r.json())
      .then((data) => {
        const list: GmailAccount[] = Array.isArray(data.accounts)
          ? data.accounts
          : Array.isArray(data.data)
            ? data.data
            : [];
        setAccounts(list);
      })
      .catch(() => setAccounts([]))
      .finally(() => setLoading(false));
  }, []);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/gmail/accounts?id=${deleteTarget.id}`, { method: "DELETE" });
      setAccounts((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast.success("Account disconnected");
    } catch {
      toast.error("Failed to disconnect account");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile"
        subtitle="Manage connected Gmail accounts"
        icon={Settings}
      />

      <div className="glass rounded-2xl p-6">
        <h2 className="text-sm font-semibold text-white mb-4">Connected Gmail Accounts</h2>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : accounts.length === 0 ? (
          <EmptyState
            icon={Mail}
            title="No Gmail accounts connected"
            description="Connect an account from the Email Agent page to get started."
          />
        ) : (
          <div className="space-y-3">
            {accounts.map((account) => (
              <div
                key={account.id}
                className="flex items-center justify-between p-4 glass rounded-xl hover:border-white/20 transition-colors"
              >
                <div className="flex items-center gap-3">
                  {account.status === "connected" ? (
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-400/20 flex items-center justify-center">
                      <CheckCircle className="w-4 h-4 text-emerald-300" />
                    </div>
                  ) : (
                    <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-400/20 flex items-center justify-center">
                      <AlertCircle className="w-4 h-4 text-amber-300" />
                    </div>
                  )}
                  <div>
                    <p className="text-sm text-white font-medium">{account.email}</p>
                    <p className="text-xs text-slate-500 capitalize">{account.status}</p>
                  </div>
                </div>
                <button
                  onClick={() => setDeleteTarget(account)}
                  className="p-2 text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-lg transition"
                  title="Disconnect account"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Disconnect Gmail Account"
            className="glass-strong rounded-2xl w-full max-w-md p-6 shadow-2xl shadow-black/50 border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">Disconnect Gmail Account</h3>
              <button
                onClick={() => !deleting && setDeleteTarget(null)}
                className="p-1 text-slate-400 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-300 mb-2">
              Are you sure you want to disconnect <span className="font-medium text-white">{deleteTarget.email}</span>?
            </p>
            <p className="text-xs text-slate-500 mb-6">
              This will permanently delete all campaigns, assets, sent emails, and queue items for this account. Leads will be preserved.
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Cancel
              </Button>
              <Button variant="danger" onClick={handleConfirmDelete} loading={deleting}>
                OK, Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
