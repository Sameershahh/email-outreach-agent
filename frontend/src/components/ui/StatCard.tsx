"use client";

import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

const tiles: Record<string, string> = {
  blue: "from-blue-600/25 to-blue-600/5 text-blue-300 border-blue-400/20",
  violet: "from-violet-600/25 to-violet-600/5 text-violet-300 border-violet-400/20",
  cyan: "from-cyan-500/25 to-cyan-500/5 text-cyan-300 border-cyan-400/20",
  emerald: "from-emerald-500/25 to-emerald-500/5 text-emerald-300 border-emerald-400/20",
  amber: "from-amber-500/25 to-amber-500/5 text-amber-300 border-amber-400/20",
  rose: "from-rose-500/25 to-rose-500/5 text-rose-300 border-rose-400/20",
};

export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "blue",
  delay = 0,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: LucideIcon;
  tone?: keyof typeof tiles;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut", delay }}
      className="glass rounded-2xl p-5 flex items-start justify-between gap-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-white/15"
    >
      <div className="min-w-0">
        <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">{label}</p>
        <p className="text-3xl font-bold mt-2 text-white tabular-nums">{value}</p>
        {sub && <div className="mt-1 text-xs text-slate-400">{sub}</div>}
      </div>
      {Icon && (
        <div
          className={`shrink-0 w-11 h-11 rounded-xl border bg-gradient-to-br flex items-center justify-center ${tiles[tone]}`}
        >
          <Icon className="w-5 h-5" />
        </div>
      )}
    </motion.div>
  );
}