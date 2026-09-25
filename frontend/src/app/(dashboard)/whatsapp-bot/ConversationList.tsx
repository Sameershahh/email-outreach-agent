"use client";

import { MessageCircle, User, Bot, Shield } from "lucide-react";
import { cn } from "@/lib/client/cn";

export interface WhatsAppConversation {
  id: string;
  wa_id: string;
  contact_name: string | null;
  human_handoff: boolean;
  status: string;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
  created_at: string;
  updated_at: string;
}

function formatTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function ConversationList({
  conversations,
  selectedId,
  onSelect,
}: {
  conversations: WhatsAppConversation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Conversations</h2>
        <span className="text-xs text-slate-500">
          {conversations.length} total · {conversations.filter((c) => c.human_handoff).length} on handoff
        </span>
      </div>

      <div className="max-h-[70vh] overflow-y-auto">
        {conversations.length === 0 ? (
          <div className="py-10 text-center text-slate-500 text-sm px-6">
            <MessageCircle className="w-8 h-8 text-slate-700 mx-auto mb-2" />
            No conversations
          </div>
        ) : (
          conversations.map((conv) => {
            const active = conv.id === selectedId;
            return (
              <button
                key={conv.id}
                onClick={() => onSelect(conv.id)}
                className={cn(
                  "w-full text-left px-4 py-3 border-b border-slate-800/60 transition-colors flex items-start gap-3",
                  active ? "bg-blue-600/10" : "hover:bg-slate-800/30"
                )}
              >
                <div
                  className={cn(
                    "w-10 h-10 rounded-full flex items-center justify-center shrink-0",
                    conv.human_handoff ? "bg-yellow-500/10 text-yellow-400" : "bg-blue-600/15 text-blue-400"
                  )}
                >
                  {conv.human_handoff ? <Shield className="w-5 h-5" /> : <User className="w-5 h-5" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-white truncate">
                      {conv.contact_name || conv.wa_id}
                    </p>
                    {conv.unread_count > 0 && (
                      <span className="shrink-0 bg-blue-500 text-white text-[10px] font-semibold rounded-full px-1.5 py-0.5">
                        {conv.unread_count}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    {conv.last_message || "No messages yet"}
                  </p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[10px] text-slate-500">{formatTime(conv.last_message_at)}</span>
                    {conv.human_handoff && (
                      <span className="text-[10px] text-yellow-400 flex items-center gap-1">
                        <Bot className="w-3 h-3" /> Human
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}