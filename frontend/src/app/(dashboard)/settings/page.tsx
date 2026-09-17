"use client";

import { useState, useEffect } from "react";
import { Mail, Trash2, CheckCircle, AlertCircle, X } from "lucide-react";
import { apiFetch } from "@/lib/api";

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
    } catch {
      alert("Failed to delete account");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Profile</h1>
        <p className="text-slate-400 mt-1">Manage connected Gmail accounts</p>
      </div>

      <div className="bg-[#111827] border border-slate-800 rounded-xl p-6">
        <h2 className="text-sm font-semibold text-white mb-4">Connected Gmail Accounts</h2>

        {loading ? (
          <div className="text-center py-8 text-slate-400 text-sm">Loading...</div>
        ) : accounts.length === 0 ? (
          <div className="text-center py-8">
            <Mail className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-slate-400 text-sm">No Gmail accounts connected.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {accounts.map((account) => (
              <div
                key={account.id}
                className="flex items-center justify-between p-4 bg-slate-800/50 border border-slate-700 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  {account.status === "connected" ? (
                    <CheckCircle className="w-4 h-4 text-green-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-yellow-400" />
                  )}
                  <div>
                    <p className="text-sm text-white font-medium">{account.email}</p>
                    <p className="text-xs text-slate-500 capitalize">{account.status}</p>
                  </div>
                </div>
                <button
                  onClick={() => setDeleteTarget(account)}
                  className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-700 rounded-lg transition"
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
            className="bg-[#111827] border border-slate-700 rounded-xl w-full max-w-md p-6 shadow-2xl"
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
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 text-sm text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-4 py-2 text-sm text-white bg-red-600 hover:bg-red-700 rounded-lg transition disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "OK, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
