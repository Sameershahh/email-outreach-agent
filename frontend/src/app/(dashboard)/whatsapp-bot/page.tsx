"use client";

import { useState, useEffect, useCallback } from "react";
import { MessageCircle, RefreshCw, PlugZap, Bot, Cpu, MessagesSquare, FileText } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ConversationList, WhatsAppConversation } from "./ConversationList";
import { ConversationDetail } from "./ConversationDetail";
import { PromptTab } from "./PromptTab";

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

export default function WhatsAppBotPage() {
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">WhatsApp Bot</h1>
          <p className="text-slate-400 mt-1">AI-powered WhatsApp conversations with human handoff</p>
        </div>
        <button
          onClick={refresh}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {settings && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatusCard
            icon={<MessageCircle className="w-5 h-5" />}
            label="Connection"
            ok={settings.configured || settings.webhookConfigured || settings.sendConfigured}
            detail={settings.status}
          />
          <StatusCard
            icon={<PlugZap className="w-5 h-5" />}
            label="Meta Webhook"
            ok={settings.webhookConfigured && settings.sendConfigured}
            detail={
              settings.phoneNumberId ? `Phone ID ${settings.phoneNumberId}` : "Set env vars to connect"
            }
          />
          <StatusCard
            icon={<Bot className="w-5 h-5" />}
            label="Typebot AI"
            ok={settings.typebotConfigured}
            detail={settings.typebotConfigured ? "AI engine ready" : "Set Typebot env vars"}
          />
        </div>
      )}

      {settings?.callbackUrl && (
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 text-sm">
          <p className="text-xs text-slate-500 mb-1">
            Paste this in Meta → WhatsApp → Configuration (Callback URL):
          </p>
          <code className="text-blue-400 bg-slate-900 border border-slate-800 rounded px-2 py-1 inline-block break-all">
            {settings.callbackUrl}
          </code>
        </div>
      )}

      <div className="flex items-center gap-1 border-b border-slate-800">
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
        <div className="text-center py-12 text-slate-400">Loading...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <ConversationList
            conversations={conversations}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
          <div className="lg:col-span-2">
            {selectedId ? (
              <ConversationDetail
                conversationId={selectedId}
                onConversationUpdated={refresh}
                onDeleted={handleConversationDeleted}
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
      className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
        active
          ? "border-blue-500 text-white"
          : "border-transparent text-slate-400 hover:text-slate-200"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function StatusCard({
  icon,
  label,
  ok,
  detail,
}: {
  icon: React.ReactNode;
  label: string;
  ok: boolean;
  detail: string;
}) {
  return (
    <div className="bg-[#111827] border border-slate-800 rounded-xl p-4 flex items-center gap-4">
      <div
        className={`w-10 h-10 rounded-lg flex items-center justify-center ${
          ok ? "bg-green-500/10 text-green-400" : "bg-slate-800 text-slate-400"
        }`}
      >
        {icon}
      </div>
      <div>
        <p className="text-xs text-slate-500">{label}</p>
        <p className={`text-sm font-medium ${ok ? "text-white" : "text-slate-400"}`}>{detail}</p>
      </div>
    </div>
  );
}

function EmptyDetail() {
  return (
    <div className="bg-[#111827] border border-slate-800 rounded-xl p-12 text-center">
      <Cpu className="w-10 h-10 text-slate-600 mx-auto mb-3" />
      <p className="text-slate-400">No conversations yet.</p>
      <p className="text-slate-500 text-sm mt-1">
        When a customer messages your connected WhatsApp number, it will appear here.
      </p>
    </div>
  );
}