"use client";

import { useState, useEffect, useCallback } from "react";
import { MessageCircle, RefreshCw, PlugZap, Bot, MessagesSquare, FileText, Copy } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/client/cn";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { StatCard } from "@/components/ui/StatCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { ConversationList, WhatsAppConversation } from "./ConversationList";
import { ConversationDetail } from "./ConversationDetail";
import { PromptTab } from "./PromptTab";
import { TableSkeleton, Skeleton } from "@/components/ui/Skeleton";

export interface WhatsAppSettingsStatus {
  configured: boolean;
  webhookConfigured: boolean;
  sendConfigured: boolean;
  typebotConfigured: boolean;
  phoneNumberId: string | null;
  businessAccountId: string | null;
  callbackUrl: string;
  status: string;
  conversations: number;
  messages: number;
}

interface SettingsResponse {
  success?: boolean;
  configured?: boolean;
  webhookConfigured?: boolean;
  sendConfigured?: boolean;
  typebotConfigured?: boolean;
  phoneNumberId?: string | null;
  businessAccountId?: string | null;
  callbackUrl?: string;
  status?: string;
  conversations?: number;
  messages?: number;
}

export default function WhatsAppAgentPage() {
  const [settings, setSettings] = useState<WhatsAppSettingsStatus | null>(null);
  const [conversations, setConversations] = useState<WhatsAppConversation[]>([]);
  // Deep-link support: /whatsapp-bot?conversation=<id> opens a specific chat
  // (used by the media notification email link).
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("conversation") || null;
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"conversations" | "prompt">("conversations");

  const fetchSettings = useCallback(async () => {
    try {
      const res = await apiFetch("/api/whatsapp/settings");
      const data: SettingsResponse = await res.json();
      setSettings({
        configured: !!data.configured,
        webhookConfigured: !!data.webhookConfigured,
        sendConfigured: !!data.sendConfigured,
        typebotConfigured: !!data.typebotConfigured,
        phoneNumberId: data.phoneNumberId ?? null,
        businessAccountId: data.businessAccountId ?? null,
        callbackUrl: data.callbackUrl || "",
        status: data.status || "disconnected",
        conversations: data.conversations || 0,
        messages: data.messages || 0,
      });
    } catch {
      setSettings(null);
    }
  }, []);

  const fetchConversations = useCallback(async () => {
    try {
      const res = await apiFetch("/api/whatsapp/conversations");
      const data = await res.json();
      const list: WhatsAppConversation[] = Array.isArray(data.conversations)
        ? data.conversations
        : Array.isArray(data.data)
          ? data.data
          : [];
      setConversations(list);
      setSelectedId((current) => current || list[0]?.id || null);
    } catch {
      setConversations([]);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await Promise.all([fetchSettings(), fetchConversations()]);
      setLoading(false);
    })();
  }, [fetchSettings, fetchConversations]);

  useEffect(() => {
    const id = setInterval(() => {
      fetchSettings();
      fetchConversations();
    }, 15000);
    return () => clearInterval(id);
  }, [fetchSettings, fetchConversations]);

  const refresh = useCallback(() => {
    fetchSettings();
    fetchConversations();
  }, [fetchSettings, fetchConversations]);

  const handleConversationDeleted = useCallback(
    (id: string) => {
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== id);
        setSelectedId((current) => (current === id ? next[0]?.id || null : current));
        return next;
      });
      refresh();
    },
    [refresh]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="WhatsApp Agent"
        subtitle="AI-powered WhatsApp conversations with human handoff"
        icon={MessageCircle}
        actions={
          <Button onClick={refresh} variant="secondary">
            <RefreshCw className="w-4 h-4" /> Refresh
          </Button>
        }
      />

      {settings && (
        <div className={cn("grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4", selectedId ? "hidden lg:grid" : "")}>
          <StatCard
            label="Connection"
            value={settings.configured ? "Connected" : "Disconnected"}
            sub={settings.status}
            icon={MessageCircle}
            tone={settings.configured ? "emerald" : "amber"}
            delay={0}
          />
          <StatCard
            label="Meta Webhook"
            value={settings.webhookConfigured && settings.sendConfigured ? "Active" : "Setup"}
            sub={settings.phoneNumberId ? `Phone ID ${settings.phoneNumberId}` : "Set env vars to connect"}
            icon={PlugZap}
            tone={settings.webhookConfigured && settings.sendConfigured ? "blue" : "slate"}
            delay={0.05}
          />
          <StatCard
            label="Typebot AI"
            value={settings.typebotConfigured ? "Ready" : "Not set"}
            sub={settings.typebotConfigured ? "AI engine ready" : "Set Typebot env vars"}
            icon={Bot}
            tone={settings.typebotConfigured ? "violet" : "slate"}
            delay={0.1}
          />
        </div>
      )}

      {settings?.callbackUrl && (
        <div
          className={cn(
            "glass rounded-2xl p-5 relative overflow-hidden",
            selectedId ? "hidden lg:block" : ""
          )}
        >
          <span className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-blue-500 via-violet-500 to-cyan-400" />
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-xs text-slate-400 mb-1.5">
              Paste this in Meta → WhatsApp → Configuration (Callback URL):
            </p>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(settings.callbackUrl);
                toast.success("Callback URL copied");
              }}
              className="shrink-0 flex items-center gap-1.5 text-xs text-slate-400 hover:text-white hover:bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 transition-colors"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>
          <code className="text-blue-300 bg-white/[0.03] border border-white/10 rounded-lg px-2.5 py-1.5 inline-block break-all font-mono text-sm mt-1.5">
            {settings.callbackUrl}
          </code>
        </div>
      )}

      <div className="flex items-center gap-1 w-fit glass rounded-xl p-1">
        <TabButton
          active={activeTab === "conversations"}
          onClick={() => setActiveTab("conversations")}
          icon={<MessagesSquare className="w-4 h-4" />}
          label="Conversations"
        />
        <TabButton
          active={activeTab === "prompt"}
          onClick={() => setActiveTab("prompt")}
          icon={<FileText className="w-4 h-4" />}
          label="Prompt"
        />
      </div>

      {activeTab === "prompt" ? (
        <PromptTab />
      ) : loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
          <div className="lg:col-span-1">
            <TableSkeleton rows={4} cols={1} />
          </div>
          <div className="lg:col-span-2">
            <div className="glass rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <Skeleton className="w-10 h-10 rounded-full" />
                <div className="flex-1">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-24 mt-2" />
                </div>
              </div>
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-14 w-3/4 ml-auto" />
              <Skeleton className="h-14 w-1/2" />
              <Skeleton className="h-12 w-full" />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
          <div className={cn("lg:col-span-1", selectedId ? "hidden lg:block" : "block")}>
            <ConversationList
              conversations={conversations}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          </div>
          <div className={cn("lg:col-span-2", selectedId ? "block" : "hidden lg:block")}>
            {selectedId ? (
              <ConversationDetail
                conversationId={selectedId}
                onConversationUpdated={refresh}
                onDeleted={handleConversationDeleted}
                onBack={() => setSelectedId(null)}
                key={selectedId}
              />
            ) : (
              <EmptyDetail />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all",
        active
          ? "bg-gradient-to-r from-blue-600/30 to-violet-600/25 text-white border border-white/10 shadow-lg shadow-blue-600/10"
          : "text-slate-400 hover:text-white hover:bg-white/5"
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function EmptyDetail() {
  return (
    <EmptyState
      icon={MessagesSquare}
      title="No conversations yet"
      description="When a customer messages your connected WhatsApp number, it will appear here."
    />
  );
}