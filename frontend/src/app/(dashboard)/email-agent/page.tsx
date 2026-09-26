"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Mail, Plus, CheckCircle, Pause, Play, AlertCircle, RefreshCw } from "lucide-react";
import { apiFetch, apiBase } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { CardSkeleton } from "@/components/ui/Skeleton";

interface GmailAccount {
  id: string;
  email: string;
  status: string;
  sent_today: number;
  daily_limit: number;
  last_sent_at: string | null;
}

function getTimeUntilReset(): string {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diff = midnight.getTime() - now.getTime();
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return `${hours}h ${minutes}m`;
}

export default function EmailAgentPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<GmailAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [dailyCounts, setDailyCounts] = useState<Record<string, number>>({});
  const [resetCountdown, setResetCountdown] = useState(getTimeUntilReset());

  const fetchDailyCounts = useCallback(async (accountIds: string[]) => {
    if (accountIds.length === 0) return;
    try {
      const results = await Promise.all(
        accountIds.map((id) =>
          apiFetch(`/api/emails/daily-count?email_account_id=${id}`)
            .then((r) => r.json())
            .then((d) => ({ id, count: d.success ? d.count : 0 }))
            .catch(() => ({ id, count: 0 }))
        )
      );
      const counts: Record<string, number> = {};
      for (const r of results) counts[r.id] = r.count;
      setDailyCounts(counts);
    } catch {}
  }, []);

  useEffect(() => {
    apiFetch("/api/gmail/accounts")
      .then((r) => r.json())
      .then((data) => {
        const accountsList: GmailAccount[] = Array.isArray(data.accounts)
          ? data.accounts
          : Array.isArray(data.data)
            ? data.data
            : [];
        setAccounts(accountsList);
        fetchDailyCounts(accountsList.map((a) => a.id));
      })
      .catch(() => setAccounts([]))
      .finally(() => setLoading(false));
  }, [fetchDailyCounts]);

  // Auto-refresh counts every 15 seconds
  useEffect(() => {
    const ids = accounts.map((a) => a.id);
    if (ids.length === 0) return;
    const interval = setInterval(() => fetchDailyCounts(ids), 15000);
    return () => clearInterval(interval);
  }, [accounts, fetchDailyCounts]);

  // Refresh on window focus
  useEffect(() => {
    const handleFocus = () => {
      const ids = accounts.map((a) => a.id);
      if (ids.length > 0) fetchDailyCounts(ids);
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [accounts, fetchDailyCounts]);

  // Update countdown every minute
  useEffect(() => {
    const interval = setInterval(() => setResetCountdown(getTimeUntilReset()), 60000);
    return () => clearInterval(interval);
  }, []);

  async function handleConnect(e?: React.MouseEvent) {
    if (e) e.preventDefault();
    try {
      let token = localStorage.getItem("token") || localStorage.getItem("session-token");
      if (!token) {
        const match = document.cookie.match(/(?:^|; )session-token=([^;]+)/);
        if (match) token = match[1];
      }

      if (!token) {
        toast.error("Session expired", { description: "Please log out and log back in." });
        return;
      }

      const res = await fetch(`${apiBase}/api/gmail/connect`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });
      const data = await res.json();

      if (data.url) {
        toast.loading("Redirecting to Gmail...");
        window.location.href = data.url;
      } else {
        toast.error("OAuth error", { description: data.error || "Failed to get auth URL" });
      }
    } catch (err: any) {
      console.error("Connect Gmail failed:", err);
      toast.error("Connection error", { description: err?.message || "Something went wrong" });
    }
  }

  async function handleToggleStatus(id: string, currentStatus: string, e: React.MouseEvent) {
    e.stopPropagation();
    const newStatus = currentStatus === "connected" ? "paused" : "connected";
    await apiFetch("/api/gmail/accounts", {
      method: "POST",
      body: JSON.stringify({ id, status: newStatus }),
    });
    setAccounts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a))
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Email Agent"
        subtitle="Connect Gmail accounts, manage campaigns and sending"
        icon={Mail}
        actions={
          <Button onClick={handleConnect}>
            <Plus className="w-4 h-4" /> Connect Gmail
          </Button>
        }
      />

      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-white">Gmail Accounts</h2>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <RefreshCw className="w-3 h-3" />
            <span>Resets in {resetCountdown}</span>
          </div>
        </div>
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        ) : accounts.length === 0 ? (
          <EmptyState
            icon={Mail}
            title="No Gmail accounts connected"
            description="Connect a Gmail account to start AI-powered outreach."
            action={
              <Button onClick={handleConnect}>
                <Plus className="w-4 h-4" /> Connect Gmail
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {accounts.map((account) => {
              const sentToday = dailyCounts[account.id] ?? 0;
              const pct = Math.min((sentToday / account.daily_limit) * 100, 100);
              const atLimit = sentToday >= account.daily_limit;
              return (
                <div
                  key={account.id}
                  onClick={() => router.push(`/email-agent/${account.id}`)}
                  className="glass rounded-2xl p-5 space-y-3 cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:border-blue-400/30 hover:shadow-xl hover:shadow-blue-600/5"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600/25 to-violet-600/25 border border-white/10 flex items-center justify-center shrink-0">
                        <Mail className="w-5 h-5 text-blue-300" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-white font-medium truncate">{account.email}</p>
                        <div className="flex items-center gap-1.5 mt-1">
                          {account.status === "connected" ? (
                            <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                          ) : account.status === "paused" ? (
                            <Pause className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                          )}
                          <span className="text-xs text-slate-400 capitalize">{account.status}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={(e) => handleToggleStatus(account.id, account.status, e)}
                        className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/5 transition"
                      >
                        {account.status === "connected" ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm text-slate-400">
                      Sent today: <span className={`font-medium ${atLimit ? "text-rose-400" : "text-white"}`}>{sentToday}</span> / {account.daily_limit}
                    </span>
                    {atLimit && (
                      <span className="text-[10px] text-rose-400 font-medium">Limit reached</span>
                    )}
                  </div>
                  <div className="w-full bg-white/[0.06] rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-1.5 rounded-full transition-all duration-500 ${atLimit ? "bg-gradient-to-r from-rose-500 to-red-500" : "bg-gradient-to-r from-blue-500 to-violet-500"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
