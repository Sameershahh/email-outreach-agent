"use client";

import { MessageCircle, User, Bot, Shield } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/client/cn";
import { EmptyState } from "@/components/ui/EmptyState";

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
    <div className="glass rounded-2xl overflow-hidden flex flex-col min-h-[320px]">
      <div className="px-4 py-3.5 border-b border-white/5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-blue-500/10 border border-blue-400/20 flex items-center justify-center">
            <MessageCircle className="w-4 h-4 text-blue-300" />
          </div>
          <h2 className="text-sm font-semibold text-white">Conversations</h2>
        </div>
        <span className="text-[11px] text-slate-500">
          {conversations.length} total ·{" "}
          <span className="text-yellow-400/80">
            {conversations.filter((c) => c.human_handoff).length} on handoff
          </span>
        </span>
      </div>

      <div className="max-h-[70vh] overflow-y-auto flex-1">
        {conversations.length === 0 ? (
          <EmptyState
            icon={MessageCircle}
            title="No conversations"
            description="Messages sent to your connected WhatsApp number will show up here."
            className="border-0 rounded-none min-h-[300px]"
          />
        ) : (
          conversations.map((conv, i) => {
            const active = conv.id === selectedId;
            return (
              <motion.button
                key={conv.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.28, delay: Math.min(i * 0.04, 0.4), ease: "easeOut" }}
                onClick={() => onSelect(conv.id)}
                className={cn(
                  "w-full text-left px-4 py-3 border-b border-white/5 transition-colors flex items-start gap-3 relative",
                  active ? "bg-gradient-to-r from-blue-600/20 to-violet-600/10" : "hover:bg-white/[0.04]"
                )}
              >
                {active && (
                  <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-gradient-to-b from-blue-500 to-violet-500" />
                )}
                <div
                  className={cn(
                    "relative w-10 h-10 rounded-full flex items-center justify-center shrink-0 border",
                    conv.human_handoff
                      ? "bg-amber-500/10 text-amber-400 border-amber-400/20"
                      : "bg-blue-600/15 text-blue-400 border-blue-400/20"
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
                      <span className="shrink-0 bg-gradient-to-r from-blue-500 to-violet-500 text-white text-[10px] font-semibold rounded-full px-2 py-0.5 shadow-lg shadow-blue-600/30">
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
                      <span className="text-[10px] text-amber-400 flex items-center gap-1">
                        <Bot className="w-3 h-3" /> Human
                      </span>
                    )}
                  </div>
                </div>
              </motion.button>
            );
          })
        )}
      </div>
    </div>
  );
}