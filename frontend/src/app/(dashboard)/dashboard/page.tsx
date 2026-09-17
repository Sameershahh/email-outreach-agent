"use client";

import { useState, useEffect } from "react";
import { Users, Mail, Clock, CheckCircle, TrendingUp } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface Analytics {
  totalLeads: number;
  totalSent: number;
  totalReplies: number;
  totalPositive: number;
  pendingFollowups: number;
  replyRate: string;
  positiveRate: string;
  conversionRate: string;
}

export default function DashboardPage() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);

  useEffect(() => {
    apiFetch("/api/analytics/overview")
      .then((r) => r.json())
      .then((d) => { if (d.success) setAnalytics(d.overview); })
      .catch(() => {});
  }, []);

  const stats = [
    { name: "Total Leads", value: analytics?.totalLeads ?? "-", icon: Users, color: "text-blue-400" },
    { name: "Emails Sent", value: analytics?.totalSent ?? "-", icon: Mail, color: "text-green-400" },
    { name: "Replies", value: analytics?.totalReplies ?? "-", icon: CheckCircle, color: "text-purple-400" },
    { name: "Positive", value: analytics?.totalPositive ?? "-", icon: TrendingUp, color: "text-cyan-400" },
    { name: "Pending Follow-ups", value: analytics?.pendingFollowups ?? "-", icon: Clock, color: "text-yellow-400" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-slate-400 mt-1">Overview of your outreach performance</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {stats.map((stat) => (
          <div key={stat.name} className="bg-[#111827] border border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">{stat.name}</span>
              <stat.icon className={`w-5 h-5 ${stat.color}`} />
            </div>
            <p className="text-2xl font-bold text-white mt-2">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <p className="text-sm text-slate-400">Reply Rate</p>
          <p className="text-2xl font-bold text-white mt-1">{analytics?.replyRate ?? "0.0"}%</p>
        </div>
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <p className="text-sm text-slate-400">Positive Reply Rate</p>
          <p className="text-2xl font-bold text-white mt-1">{analytics?.positiveRate ?? "0.0"}%</p>
        </div>
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-5">
          <p className="text-sm text-slate-400">Conversion Rate</p>
          <p className="text-2xl font-bold text-white mt-1">{analytics?.conversionRate ?? "0.0"}%</p>
        </div>
      </div>

      <div className="bg-[#111827] border border-slate-800 rounded-xl p-6">
        <h2 className="text-lg font-semibold text-white mb-4">Getting Started</h2>
        <div className="space-y-3 text-slate-400 text-sm">
          <p>1. Connect a Gmail account from the Email Agent section</p>
          <p>2. Upload your leads via CSV or XLSX</p>
          <p>3. Create a campaign and select your leads</p>
          <p>4. Generate personalized emails with AI</p>
          <p>5. Review and approve before sending</p>
        </div>
      </div>
    </div>
  );
}
