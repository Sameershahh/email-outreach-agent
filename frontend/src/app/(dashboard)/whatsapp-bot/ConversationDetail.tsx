"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Bot, Paperclip, Send, Shield, Sparkles, User, Loader2, Trash2, ArrowLeft } from "lucide-react";
import { apiBase, apiFetch, apiFetchHeaders } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/client/cn";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import type { WhatsAppConversation } from "./ConversationList";

export interface WhatsAppMessage {
  id: string;
  conversation_id: string;
  direction: "inbound" | "outbound";
  sender_type: "customer" | "ai" | "human" | "system";
  message_type: string;
  body: string | null;
  status: string;
  message_timestamp: string;
  created_at: string;
  metadata?: {
    media_id?: string | null;
    media_mime?: string | null;
    media_filename?: string | null;
    [key: string]: unknown;
  };
}

interface DetailResponse {
  success?: boolean;
  conversation?: WhatsAppConversation;
  messages?: WhatsAppMessage[];
}

const MEDIA_LABELS: Record<string, string> = {
  image: "Image",
  video: "Video",
  audio: "Audio",
  document: "Document",
  sticker: "Sticker",
  location: "Location",
  contacts: "Contact",
  reaction: "Reaction",
  button: "Button",
};

function mediaTypeLabel(type: string): string {
  return MEDIA_LABELS[type] || `Media (${type})`;
}

function useMediaSrc(mediaId?: string | null): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!mediaId) {
      setSrc(null);
      return;
    }
    let objectUrl: string | null = null;
    let cancelled = false;
    apiFetch(`/api/whatsapp/media/${encodeURIComponent(mediaId)}`)
      .then(async (r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (blob && !cancelled) {
          objectUrl = URL.createObjectURL(blob);
          setSrc(objectUrl);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaId]);
  return src;
}

function MediaContent({ message }: { message: WhatsAppMessage }) {
  const mediaId = message.metadata?.media_id ?? null;
  const src = useMediaSrc(mediaId);
  const type = message.message_type;
  const label = mediaTypeLabel(type);

  if (!mediaId) {
    return <span className="italic text-slate-500 text-xs">Media: {label}</span>;
  }
  if (!src) {
    return <span className="text-xs text-slate-500">Loading {label}...</span>;
  }
  if (type === "image" || type === "sticker") {
    return <ZoomableImage src={src} alt={label} />;
  }
  if (type === "video") {
    return <video src={src} controls className="rounded-lg max-h-72 w-full my-1" />;
  }
  if (type === "audio") {
    return <audio src={src} controls className="max-w-full my-1" />;
  }
  if (type === "document") {
    const fallback = `document.${(message.metadata?.media_mime || "application/octet-stream").split("/")[1] || "bin"}`;
    const name = message.metadata?.media_filename || fallback;
    return (
      <a href={src} download={name} className="block text-blue-400 underline text-sm my-1">
        Download {name}
      </a>
    );
  }
  return <span className="italic text-slate-500 text-xs">Media: {label}</span>;
}

function ZoomableImage({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Click to view full size"
        className="block my-1 p-0 border-0 bg-transparent cursor-zoom-in"
      >
        <img src={src} alt={alt} className="rounded-lg max-h-64 w-auto" />
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div className="relative max-h-[92vh] max-w-[94vw]">
            <img
              src={src}
              alt={alt}
              className="max-h-[92vh] max-w-[94vw] object-contain rounded"
            />
            <div className="absolute -top-9 right-0 flex items-center gap-2">
              <a
                href={src}
                download
                onClick={(e) => e.stopPropagation()}
                className="text-xs text-slate-300 hover:text-white underline"
              >
                Download
              </a>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-sm text-slate-300 hover:text-white ml-2"
              >
                Close (Esc)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function ConversationDetail({
  conversationId,
  onConversationUpdated,
  onDeleted,
  onBack,
}: {
  conversationId: string;
  onConversationUpdated: () => void;
  onDeleted: (id: string) => void;
  onBack?: () => void;
}) {
  const [conversation, setConversation] = useState<WhatsAppConversation | null>(null);
  const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendingMedia, setSendingMedia] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchDetail = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/whatsapp/conversations/${conversationId}/messages`);
      const data: DetailResponse = await res.json();
      if (!res.ok) throw new Error("Failed to load conversation");
      setConversation(data.conversation || null);
      setMessages(Array.isArray(data.messages) ? data.messages : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load conversation");
      setConversation(null);
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    fetchDetail();
    const id = setInterval(fetchDetail, 10000);
    return () => clearInterval(id);
  }, [fetchDetail]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function handleToggleHandoff() {
    if (!conversation) return;
    try {
      await apiFetch(`/api/whatsapp/conversations/${conversationId}/handoff`, {
        method: "PATCH",
        body: JSON.stringify({ human_handoff: !conversation.human_handoff }),
      });
      await fetchDetail();
      onConversationUpdated();
      toast.success(!conversation.human_handoff ? "Human takeover enabled" : "AI is handling this chat");
    } catch {
      setError("Failed to update handoff");
    }
  }

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!draft.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await apiFetch("/api/whatsapp/send", {
        method: "POST",
        body: JSON.stringify({ conversation_id: conversationId, body: draft.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send");
      setDraft("");
      await fetchDetail();
      onConversationUpdated();
      toast.success("Message sent");
    } catch (err: any) {
      setError(err?.message || "Failed to send");
      toast.error("Send failed", { description: err?.message || "Could not send the message" });
    } finally {
      setSending(false);
    }
  }

  async function handleMediaSend(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const input = fileInputRef.current;
    const file = input?.files?.[0];
    if (!file || sendingMedia) return;
    if (file.size > 16 * 1024 * 1024) {
      setError("File is larger than 16 MB");
      if (input) input.value = "";
      return;
    }
    setSendingMedia(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("conversation_id", conversationId);
      form.append("file", file);
      const res = await fetch(`${apiBase}/api/whatsapp/send-media`, {
        method: "POST",
        credentials: "include",
        headers: { Authorization: apiFetchHeaders().Authorization || "" },
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send media");
      setDraft("");
      await fetchDetail();
      onConversationUpdated();
      toast.success("Media sent");
    } catch (err: any) {
      setError(err?.message || "Failed to send media");
      toast.error("Upload failed", { description: err?.message || "Could not send the media" });
    } finally {
      setSendingMedia(false);
      if (input) input.value = "";
    }
  }

  async function handleDelete() {
    if (!conversation || deleting) return;
    const name = conversation.contact_name || conversation.wa_id;
    if (!window.confirm(`Delete the conversation with ${name}? This removes it and its messages from the database.`)) {
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/whatsapp/conversations/${conversationId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete conversation");
      onDeleted(conversationId);
      toast.success("Conversation deleted");
    } catch (err: any) {
      setError(err?.message || "Failed to delete conversation");
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="glass rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <Skeleton className="w-10 h-10 rounded-full" />
          <div className="flex-1">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-28 mt-2" />
          </div>
        </div>
        <div className="h-[45vh] space-y-3 flex flex-col justify-end">
          <Skeleton className="h-14 w-2/3" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-14 w-3/4 ml-auto" />
          <Skeleton className="h-14 w-1/2 ml-auto" />
        </div>
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (error && !conversation) {
    return (
      <div className="glass rounded-2xl p-12 text-center text-rose-300">{error}</div>
    );
  }

  return (
    <div className="glass rounded-2xl flex flex-col h-[calc(100dvh-12rem)] lg:h-[70vh] overflow-hidden">
      {onBack && (
        <div className="lg:hidden px-4 pt-3">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1 text-sm font-medium text-slate-300 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" /> Conversations
          </button>
        </div>
      )}
      {conversation && (
        <div className="px-4 py-3 border-b border-white/5 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "relative w-9 h-9 rounded-full flex items-center justify-center border",
                conversation.human_handoff
                  ? "bg-amber-500/10 text-amber-400 border-amber-400/20"
                  : "bg-blue-600/15 text-blue-400 border-blue-400/20"
              )}
            >
              <User className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-medium text-white">
                {conversation.contact_name || conversation.wa_id}
              </p>
              <p className="text-[10px] text-slate-500">{conversation.wa_id}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleToggleHandoff}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors border",
                conversation.human_handoff
                  ? "bg-yellow-500/10 text-yellow-400 border-yellow-500/30 hover:bg-yellow-500/20"
                  : "bg-blue-600/10 text-blue-400 border-blue-500/30 hover:bg-blue-600/20"
              )}
            >
              {conversation.human_handoff ? (
                <>
                  <Shield className="w-3.5 h-3.5" /> AI off · Human replying
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" /> AI active
                </>
              )}
            </button>
            <button
              onClick={handleDelete}
              disabled={deleting}
              title="Delete conversation from the database"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-400 border border-red-500/30 hover:bg-red-500/10 disabled:opacity-50 transition-colors"
            >
              {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              Delete chat
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="px-4 py-2 bg-red-500/10 border-b border-red-500/20 text-xs text-red-400">
          {error}
        </div>
      )}

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-sm">
            No messages in this conversation yet. Send one to get started.
          </div>
        ) : (
          messages.map((msg) => <MessageBubble key={msg.id} message={msg} />)
        )}
      </div>

      <form onSubmit={handleSend} className="p-3 px-4 border-t border-white/5 flex items-center gap-2 glass bg-transparent">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip"
          className="hidden"
          onChange={handleMediaSend}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={sending || sendingMedia}
          title="Send image, video, audio or document"
          className="shrink-0 w-10 h-10 flex items-center justify-center rounded-xl border border-white/10 text-slate-400 hover:text-white hover:border-white/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {sendingMedia ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
        </button>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={conversation?.human_handoff ? "Reply as human..." : "Send a manual message..."}
          className="flex-1 bg-white/[0.03] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/40 transition-all"
        />
        <Button
          type="submit"
          disabled={sending || sendingMedia || !draft.trim()}
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Send
        </Button>
      </form>
    </div>
  );
}

function MessageBubble({ message }: { message: WhatsAppMessage }) {
  const isInbound = message.direction === "inbound";

  const bubbleClass = cn(
    "max-w-[78%] px-3.5 py-2.5 rounded-2xl text-sm break-words border",
    isInbound
      ? "bg-white/[0.07] text-slate-200 border-white/5 rounded-bl-sm"
      : message.sender_type === "human"
        ? "bg-emerald-600/30 text-emerald-50 border-emerald-400/20 rounded-br-sm"
        : "bg-gradient-to-br from-blue-600/50 to-violet-600/40 text-white border-blue-400/20 rounded-br-sm"
  );

  const authorIcon =
    message.sender_type === "ai" || message.sender_type === "system" ? (
      <Bot className="w-3.5 h-3.5 text-blue-400" />
    ) : message.sender_type === "human" ? (
      <Shield className="w-3.5 h-3.5 text-green-400" />
    ) : (
      <User className="w-3.5 h-3.5 text-slate-400" />
    );

  return (
    <div className={cn("flex", isInbound ? "justify-start" : "justify-end")}>
      <div className={cn("flex items-end gap-2", isInbound ? "flex-row" : "flex-row-reverse")}>
        {authorIcon}
        <div className={bubbleClass}>
          <div className="text-sm break-words">
            {message.message_type === "text" ? (
              message.body
            ) : (
              <>
                <MediaContent message={message} />
                {message.body ? <div className="mt-1 text-xs text-slate-300">{message.body}</div> : null}
              </>
            )}
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[10px] opacity-60">
              {formatTime(message.message_timestamp)}
            </span>
            {message.sender_type === "ai" && (
              <span className="text-[10px] flex items-center gap-1 opacity-60">
                <Bot className="w-2.5 h-2.5" /> AI
              </span>
            )}
            {message.sender_type === "human" && (
              <span className="text-[10px] flex items-center gap-1 opacity-60">Human</span>
            )}
            {message.status === "failed" && (
              <span className="text-[10px] text-red-400">failed</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}