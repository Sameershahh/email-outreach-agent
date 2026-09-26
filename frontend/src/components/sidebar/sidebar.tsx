"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Mail,
  Clock,
  Settings,
  LogOut,
  User,
  MessageCircle,
  Menu,
  X,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/client/cn";
import { apiFetch } from "@/lib/api";

const navItems = [
  { id: "dashboard", name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { id: "email-agent", name: "Email Agent", href: "/email-agent", icon: Mail },
  { id: "follow-up-agent", name: "Email Follow-up Agent", href: "/follow-up-agent", icon: Clock },
  { id: "whatsapp-bot", name: "WhatsApp Agent", href: "/whatsapp-bot", icon: MessageCircle },
];

export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  function close() {
    setOpen(false);
  }

  async function handleLogout() {
    close();
    await apiFetch("/api/auth/logout", { method: "POST" });
    document.cookie = "session-token=; path=/; max-age=0";
    window.location.href = "/login";
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open navigation"
        className="lg:hidden fixed top-3 left-3 z-50 w-10 h-10 flex items-center justify-center rounded-xl bg-[#0d1225]/80 border border-white/10 backdrop-blur text-slate-200 active:scale-95 transition"
      >
        <Menu className="w-5 h-5" />
      </button>

      {open && <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-30 lg:hidden" onClick={close} />}

      <aside
        className={cn(
          "w-64 h-screen bg-[#0b0e1a]/95 border-r border-white/5 flex flex-col fixed left-0 top-0 z-40 backdrop-blur-xl",
          "transition-transform duration-300 ease-out lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="p-5 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-blue-600/30">
              <div className="absolute inset-0 rounded-xl bg-white/20 blur-sm opacity-40" />
              <Sparkles className="w-5 h-5 text-white relative" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">Agents</h1>
              <p className="text-[11px] text-slate-500">AI Agent Suite</p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close navigation"
            className="lg:hidden text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1.5 mt-2">
          <p className="px-3 pb-1.5 text-[10px] uppercase tracking-widest text-slate-600 font-medium">
            Agents
          </p>
          {navItems.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={close}
                className={cn(
                  "relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors",
                  isActive ? "text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-active-pill"
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-blue-600/25 via-indigo-500/20 to-violet-600/20 border border-white/10"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <item.icon
                  className={cn(
                    "w-4 h-4 relative z-10 transition-colors",
                    isActive ? "text-blue-300" : ""
                  )}
                />
                <span className="relative z-10">{item.name}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/5 space-y-1">
          <div className="px-3 py-2">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse-soft" />
              <span className="text-[11px] text-slate-400">All agents online</span>
            </div>
          </div>
          <Link
            href="/settings"
            onClick={close}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors",
              pathname === "/settings"
                ? "text-white bg-white/5"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            )}
          >
            <User className="w-4 h-4" />
            Profile
          </Link>
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors w-full"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>
    </>
  );
}