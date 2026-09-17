"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Users,
  FileText,
  Megaphone,
  Clock,
  CheckCircle,
  Pause,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import LeadsTab from "../LeadsTab";
import AssetsTab from "../AssetsTab";
import CampaignsTab from "../CampaignsTab";
import LogsTab from "../LogsTab";

interface GmailAccount {
  id: string;
  email: string;
  status: string;
  sent_today: number;
  daily_limit: number;
  last_sent_at: string | null;
}

const TABS = [
  { id: "leads", label: "Leads & CSV", icon: Users },
  { id: "assets", label: "Knowledge & Assets", icon: FileText },
  { id: "campaigns", label: "Campaigns", icon: Megaphone },
  { id: "logs", label: "Sent Emails", icon: Clock },
] as const;

type TabId = (typeof TABS)[number]["id"];

function getTimeUntilReset(): string {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diff = midnight.getTime() - now.getTime();
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return `${hours}h ${minutes}m`;
}

export default function AccountWorkspacePage() {
  const params = useParams();
  const router = useRouter();
  const accountId = params.id as string;

  const [account, setAccount] = useState<GmailAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>("leads");
  const [dailySentCount, setDailySentCount] = useState<number | null>(null);
  const [resetCountdown, setResetCountdown] = useState(getTimeUntilReset());

  const fetchAccount = useCallback(async () => {
    try {
      const res = await apiFetch("/api/gmail/accounts");
      const data = await res.json();
      const accounts: GmailAccount[] = Array.isArray(data.accounts)
        ? data.accounts
        : Array.isArray(data.data)
          ? data.data
          : [];
      const found = accounts.find((a) => a.id === accountId);
      if (found) {
        setAccount(found);
      } else {
        router.replace("/email-agent");
      }
    } catch {
      router.replace("/email-agent");
    } finally {
      setLoading(false);
    }
  }, [accountId, router]);

  const fetchDailyCount = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/emails/daily-count?email_account_id=${accountId}`);
      const data = await res.json();
      if (data.success && typeof data.count === "number") {
        setDailySentCount(data.count);
        setAccount((prev) => (prev ? { ...prev, sent_today: data.count } : prev));
      }
    } catch { /* ignore */ }
  }, [accountId]);

  useEffect(() => {
    fetchAccount();
    fetchDailyCount();
  }, [fetchAccount, fetchDailyCount]);

  // Auto-refresh count every 15 seconds
  useEffect(() => {
    const interval = setInterval(fetchDailyCount, 15000);
    return () => clearInterval(interval);
  }, [fetchDailyCount]);

  // Refresh on window focus
  useEffect(() => {
    const handleFocus = () => fetchDailyCount();
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [fetchDailyCount]);

  // Update countdown every minute
  useEffect(() => {
    const interval = setInterval(() => setResetCountdown(getTimeUntilReset()), 60000);
    return () => clearInterval(interval);
  }, []);

  const refreshDailyCount = useCallback(async () => {
    await fetchDailyCount();
  }, [fetchDailyCount]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-400 text-sm">Loading account...</div>
      </div>
    );
  }

  if (!account) return null;

  const displaySentToday = dailySentCount ?? account.sent_today;
  const usagePercent = Math.min(
    (displaySentToday / account.daily_limit) * 100,
    100
  );

  return (
    <div className="space-y-6">
      <Link
        href="/email-agent"
        className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Email Accounts
      </Link>

      <div className="bg-[#111827] border border-slate-800 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">{account.email}</h1>
            <div className="flex items-center gap-2 mt-2">
              {account.status === "connected" ? (
                <CheckCircle className="w-4 h-4 text-green-400" />
              ) : account.status === "paused" ? (
                <Pause className="w-4 h-4 text-yellow-400" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-400" />
              )}
              <span className="text-sm text-slate-300 capitalize">
                {account.status}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <RefreshCw className="w-3 h-3" />
                <span>Resets in {resetCountdown}</span>
              </div>
              <div className="text-sm text-slate-400">
                <span className={`font-semibold ${displaySentToday >= account.daily_limit ? "text-red-400" : "text-white"}`}>
                  {displaySentToday}
                </span>{" "}
                / {account.daily_limit} sent today
              </div>
            </div>
            <div className="w-48 bg-slate-800 rounded-full h-2">
              <div
                className={`h-2 rounded-full transition-all ${
                  usagePercent >= 90
                    ? "bg-red-500"
                    : usagePercent >= 60
                      ? "bg-yellow-500"
                      : "bg-blue-500"
                }`}
                style={{ width: `${usagePercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="border-b border-slate-800">
        <div className="flex gap-1 overflow-x-auto">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition whitespace-nowrap ${
                  activeTab === tab.id
                    ? "border-blue-500 text-white"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-h-[400px]">
        {activeTab === "leads" && <LeadsTab accountId={accountId} />}
        {activeTab === "assets" && <AssetsTab accountId={accountId} />}
        {activeTab === "campaigns" && (
          <CampaignsTab
            accountId={accountId}
            onCampaignProcessed={refreshDailyCount}
          />
        )}
        {activeTab === "logs" && (
          <LogsTab accountId={accountId} onCountChange={setDailySentCount} />
        )}
      </div>
    </div>
  );
}
