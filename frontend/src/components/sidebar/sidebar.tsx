"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Mail, Clock, Settings, LogOut, User, MessageCircle } from "lucide-react";
import { cn } from "@/lib/client/cn";
import { apiFetch } from "@/lib/api";

const navItems = [
  { id: "dashboard", name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { id: "email-agent", name: "Email Agent", href: "/email-agent", icon: Mail },
  { id: "follow-up-agent", name: "Email Follow-up Agent", href: "/follow-up-agent", icon: Clock },
  { id: "whatsapp-bot", name: "WhatsApp Bot", href: "/whatsapp-bot", icon: MessageCircle },
];

export function Sidebar() {
  const pathname = usePathname();

  async function handleLogout() {
    await apiFetch("/api/auth/logout", { method: "POST" });
    document.cookie = "session-token=; path=/; max-age=0";
    window.location.href = "/login";
  }

  return (
    <aside className="w-64 h-screen bg-[#111827] border-r border-slate-800 flex flex-col fixed left-0 top-0">
      <div className="p-6 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center">
            <Mail className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-white">Email Outreach</h1>
            <p className="text-xs text-slate-500">AI Agent</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.id}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                isActive
                  ? "bg-blue-600/10 text-blue-400"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/50"
              )}
            >
              <item.icon className="w-4 h-4" />
              {item.name}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-800 space-y-1">
        <Link
          href="/settings"
          className={cn(
            "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
            pathname === "/settings"
              ? "bg-blue-600/10 text-blue-400"
              : "text-slate-400 hover:text-white hover:bg-slate-800/50"
          )}
        >
          <User className="w-4 h-4" />
          Profile
        </Link>
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-red-400 hover:bg-slate-800/50 transition-colors w-full"
        >
          <LogOut className="w-4 h-4" />
          Logout
        </button>
      </div>
    </aside>
  );
}
