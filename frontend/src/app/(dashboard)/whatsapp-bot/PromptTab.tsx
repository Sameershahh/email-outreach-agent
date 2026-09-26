"use client";

import { useState, useEffect, useCallback } from "react";
import { FileText, Plus, Loader2, CheckCircle2, Replace, RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";

interface PromptResponse {
  success?: boolean;
  data?: { system_prompt?: string };
  system_prompt?: string;
}

function readPrompt(data: PromptResponse): string {
  return data?.data?.system_prompt ?? data?.system_prompt ?? "";
}

export function PromptTab() {
  const [current, setCurrent] = useState("");
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const fetchPrompt = useCallback(async () => {
    try {
      const res = await apiFetch("/api/whatsapp/prompt");
      const data: PromptResponse = await res.json();
      if (!res.ok) throw new Error("Failed to load prompt");
      setCurrent(readPrompt(data));
    } catch (err: any) {
      setMessage({ type: "error", text: err?.message || "Failed to load prompt" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPrompt();
  }, [fetchPrompt]);

  async function save(mode: "append" | "replace") {
    if (!draft.trim() || saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await apiFetch("/api/whatsapp/prompt", {
        method: "POST",
        body: JSON.stringify({ prompt: draft.trim(), mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save prompt");
      setCurrent(readPrompt(data as PromptResponse));
      setDraft("");
      setMessage({
        type: "ok",
        text: mode === "replace" ? "Prompt replaced." : "Prompt saved (appended to the existing prompt).",
      });
    } catch (err: any) {
      setMessage({ type: "error", text: err?.message || "Failed to save prompt" });
    } finally {
      setSaving(false);
    }
  }

  async function resetSessions() {
    if (resetting) return;
    setResetting(true);
    setMessage(null);
    try {
      const res = await apiFetch("/api/whatsapp/sessions/reset", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reset sessions");
      setMessage({
        type: "ok",
        text: "Sessions reset. Every chat will run the latest Typebot flow on its next message.",
      });
    } catch (err: any) {
      setMessage({ type: "error", text: err?.message || "Failed to reset sessions" });
    } finally {
      setResetting(false);
    }
  }

  const lines = current ? current.split("\n").length : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="glass rounded-2xl p-5 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-violet-500/10 border border-violet-400/20 flex items-center justify-center">
              <FileText className="w-4 h-4 text-violet-300" />
            </div>
            <h2 className="text-sm font-semibold text-white">Current prompt</h2>
          </div>
          <span className="text-xs text-slate-500">
            {lines} line{lines === 1 ? "" : "s"}
          </span>
        </div>
        {loading ? (
          <div className="space-y-3" aria-hidden="true">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-4/6" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : current ? (
          <pre className="flex-1 max-h-[50vh] overflow-y-auto bg-white/[0.03] border border-white/10 rounded-xl p-4 text-xs text-slate-300 whitespace-pre-wrap break-words font-mono">
            {current}
          </pre>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center py-10 text-slate-500 text-sm gap-2">
            <FileText className="w-8 h-8 text-slate-700" />
            <p>No prompt saved yet.</p>
            <p className="text-xs">Add one below and it becomes the bot&apos;s instructions.</p>
          </div>
        )}
      </div>

      <div className="glass rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-white mb-1">Add to the prompt</h2>
          <p className="text-xs text-slate-500 mb-3">
            Saving appends this text to the existing prompt. The single prompt is saved in the database and used by
            Typebot for every reply.
          </p>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type the instructions/rules to add for the bot..."
            rows={8}
            className="w-full bg-white/[0.03] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/40 resize-y transition-all"
          />
        </div>

        {message && (
          <div
            className={`px-3 py-2 rounded-xl text-xs border flex items-center gap-2 ${
              message.type === "ok"
                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300"
                : "bg-rose-500/10 border-rose-500/20 text-rose-300"
            }`}
          >
            {message.type === "ok" ? <CheckCircle2 className="w-3.5 h-3.5" /> : null}
            {message.text}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            onClick={() => save("append")}
            disabled={saving || !draft.trim()}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Append & Save
          </Button>
          <Button
            variant="outline"
            onClick={() => save("replace")}
            disabled={saving || !draft.trim()}
          >
            <Replace className="w-4 h-4" />
            Replace whole prompt
          </Button>
          <Button variant="ghost" size="sm" onClick={fetchPrompt} disabled={saving}>
            Reload
          </Button>
        </div>

        <div className="border-t border-white/5 pt-4 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs text-slate-500 leading-relaxed flex-1">
            After you edit the flow in Typebot, press this so existing chats start using it on their next message.
            Chats also refresh automatically after ~30 minutes idle.
          </p>
          <Button variant="secondary" onClick={resetSessions} disabled={resetting}>
            {resetting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Apply latest Typebot flow
          </Button>
        </div>
      </div>
    </div>
  );
}