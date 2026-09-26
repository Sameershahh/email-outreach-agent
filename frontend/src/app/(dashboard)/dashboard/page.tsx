"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Users, Mail, Clock, CheckCircle, TrendingUp, LayoutDashboard, Sparkles, ArrowRight, MessageSquareReply, ThumbsUp, Target, MessagesSquare, ChevronRight } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { StatCardSkeleton, CardSkeleton } from "@/components/ui/Skeleton";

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

const FUNNEL_COLORS = ["#7dd3fc", "#60a5fa", "#a78bfa", "#34d399"];

const AGENTS = [
  { name: "Email Agent", href: "/email-agent", icon: Mail, tone: "from-blue-600/30 to-blue-600/10 border-blue-400/30 text-blue-300" },
  { name: "Follow-up Agent", href: "/follow-up-agent", icon: Clock, tone: "from-amber-500/30 to-amber-500/10 border-amber-400/30 text-amber-300" },
  { name: "WhatsApp Agent", href: "/whatsapp-bot", icon: MessagesSquare, tone: "from-emerald-500/30 to-emerald-500/10 border-emerald-400/30 text-emerald-300" },
];

const ORBIT_TONES = [
  "from-blue-500 via-indigo-500 to-violet-600 shadow-blue-600/40",
  "from-amber-500 via-orange-500 to-rose-500 shadow-amber-600/40",
  "from-emerald-500 via-teal-500 to-cyan-500 shadow-emerald-600/40",
];

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-strong rounded-xl px-3.5 py-2.5 border border-white/10 shadow-xl shadow-black/40">
      <p className="text-xs font-semibold text-white mb-1">{label}</p>
      {payload.map((entry: any) => (
        <div key={entry.dataKey} className="flex items-center gap-2 text-xs text-slate-300">
          <span className="w-2 h-2 rounded-full" style={{ background: entry.color || entry.payload?.color }} />
          {entry.name}: <span className="font-semibold text-white tabular-nums">{entry.value}</span>
        </div>
      ))}
    </div>
  );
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
    { name: "Total Leads", value: analytics?.totalLeads ?? "-", icon: Users, tone: "blue" as const },
    { name: "Emails Sent", value: analytics?.totalSent ?? "-", icon: Mail, tone: "emerald" as const },
    { name: "Replies", value: analytics?.totalReplies ?? "-", icon: CheckCircle, tone: "violet" as const },
    { name: "Positive", value: analytics?.totalPositive ?? "-", icon: TrendingUp, tone: "cyan" as const },
    { name: "Pending Follow-ups", value: analytics?.pendingFollowups ?? "-", icon: Clock, tone: "amber" as const },
  ];

  const rates = [
    { name: "Reply Rate", value: analytics?.replyRate ?? "0.0", icon: MessageSquareReply, tone: "blue" as const },
    { name: "Positive Reply Rate", value: analytics?.positiveRate ?? "0.0", icon: ThumbsUp, tone: "emerald" as const },
    { name: "Conversion Rate", value: analytics?.conversionRate ?? "0.0", icon: Target, tone: "violet" as const },
  ];

  const funnel = analytics
    ? [
        { name: "Leads", value: analytics.totalLeads, color: FUNNEL_COLORS[0] },
        { name: "Sent", value: analytics.totalSent, color: FUNNEL_COLORS[1] },
        { name: "Replies", value: analytics.totalReplies, color: FUNNEL_COLORS[2] },
        { name: "Positive", value: analytics.totalPositive, color: FUNNEL_COLORS[3] },
      ]
    : [];

  const donut = analytics
    ? [
        { name: "Reply rate", value: parseFloat(analytics.replyRate) || 0, color: "#60a5fa" },
        { name: "Positive rate", value: parseFloat(analytics.positiveRate) || 0, color: "#a78bfa" },
        { name: "Conversion rate", value: parseFloat(analytics.conversionRate) || 0, color: "#34d399" },
      ]
    : [];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dashboard"
        subtitle="Overview of your agents and outreach performance"
        icon={LayoutDashboard}
      />

      {!analytics ? (
        <>
          <StatCardSkeleton count={5} />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
            <CardSkeleton className="lg:col-span-2" />
            <CardSkeleton />
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            {stats.map((stat, i) => (
              <StatCard
                key={stat.name}
                label={stat.name}
                value={stat.value}
                icon={stat.icon}
                tone={stat.tone}
                delay={0.05 * i}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {rates.map((r, i) => (
              <StatCard
                key={r.name}
                label={r.name}
                value={`${r.value}%`}
                icon={r.icon}
                tone={r.tone}
                delay={0.2 + 0.06 * i}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
            <Card className="p-6 lg:col-span-2">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-lg font-semibold text-white">Outreach flow</h2>
                  <p className="text-xs text-slate-400">Leads → sent → replies → positive</p>
                </div>
                <span className="text-xs text-slate-500">Lifetime</span>
              </div>
              {funnel.length > 0 ? (
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={funnel} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barSize={56}>
                    <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="4 4" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#64748b", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "#64748b", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                    <Bar dataKey="value" radius={[8, 8, 2, 2]} animationDuration={900}>
                      {funnel.map((entry, i) => (
                        <Cell key={i} fill={entry.color} fillOpacity={0.9} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-sm text-slate-500 py-16 text-center">No data yet.</p>
              )}
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-semibold text-white">Rate breakdown</h2>
              <p className="text-xs text-slate-400 mb-2">Reply, positive & conversion</p>
              {donut.length > 0 ? (
                <>
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie
                        data={donut}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={62}
                        outerRadius={86}
                        paddingAngle={4}
                        strokeWidth={0}
                        animationDuration={900}
                      >
                        {donut.map((entry, i) => (
                          <Cell key={i} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="space-y-2.5 mt-2">
                    {donut.map((d) => (
                      <div key={d.name} className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 text-slate-400">
                          <span className="w-2 h-2 rounded-full" style={{ background: d.color }} />
                          {d.name}
                        </span>
                        <span className="font-semibold text-white tabular-nums">{d.value}%</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-500 py-16 text-center">No rate data yet.</p>
              )}
            </Card>
          </div>
        </>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
        <Card className="p-6 lg:col-span-2">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600/25 to-violet-600/25 border border-white/10 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-blue-300" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">Your agents</h2>
              <p className="text-xs text-slate-400">All running and monitoring in real time</p>
            </div>
          </div>

          <div className="relative flex items-center justify-center h-56 overflow-hidden">
            <div className="absolute w-[208px] h-[208px] rounded-full border border-white/5" />
            <div className="absolute w-[150px] h-[150px] rounded-full border border-white/[0.04]" />
            <div className="absolute w-44 h-44 rounded-full bg-blue-600/10 blur-3xl" />
            <div className="absolute w-full h-24 bg-gradient-to-t from-[#0b0e1a]/80 to-transparent bottom-0 pointer-events-none" />

            <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-600 flex items-center justify-center shadow-xl shadow-blue-600/40 animate-pulse-soft">
              <Sparkles className="w-7 h-7 text-white" />
            </div>

            {AGENTS.map((a, i) => {
              const Icon = a.icon;
              return (
                <div
                  key={a.name}
                  className="orbit-node absolute left-1/2 top-1/2 -ml-6 -mt-6"
                  style={{ animationDelay: `${-(i * (26 / 3))}s` }}
                >
                  <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${ORBIT_TONES[i]} border border-white/10 flex items-center justify-center shadow-lg shadow-black/30`}>
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                  <span className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 whitespace-nowrap text-[10px] tracking-wide text-slate-400">
                    {a.name}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
            {AGENTS.map((a) => {
              const Icon = a.icon;
              return (
                <Link
                  key={a.href}
                  href={a.href}
                  className="group glass rounded-xl p-3.5 flex items-center gap-3 transition-all duration-300 hover:border-white/20 hover:-translate-y-0.5"
                >
                  <div className={`shrink-0 w-9 h-9 rounded-lg border bg-gradient-to-br flex items-center justify-center ${a.tone}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white">{a.name}</p>
                    <p className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse-soft" />
                      Active
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 group-hover:translate-x-0.5 transition-all shrink-0" />
                </Link>
              );
            })}
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="p-6 bg-gradient-to-br from-blue-600/15 via-indigo-600/10 to-violet-600/15 border-blue-400/20">
            <h2 className="text-lg font-semibold text-white">Launch agents</h2>
            <p className="text-sm text-slate-300 mt-2">
              Go live with your AI agents — email outreach or a 24/7 WhatsApp assistant.
            </p>
            <Link href="/whatsapp-bot" className="block mt-5">
              <Button className="w-full">Open WhatsApp Agent</Button>
            </Link>
            <Link href="/email-agent" className="block mt-3">
              <Button variant="outline" className="w-full">
                Configure Email Agent <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}