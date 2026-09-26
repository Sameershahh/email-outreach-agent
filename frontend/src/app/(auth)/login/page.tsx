"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Mail, Lock, AlertCircle, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") || "/dashboard";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });

      const text = await res.text();
      let data: any;
      try {
        data = JSON.parse(text);
      } catch {
        console.error("[Login] Response not JSON:", text.substring(0, 200));
        setError("Server returned an invalid response. Please try again.");
        return;
      }

      if (data.success && data.token) {
        const token = data.token || data.access_token;
        if (token) {
          localStorage.setItem("token", token);
          localStorage.setItem("session-token", token);
          document.cookie = `session-token=${token}; path=/; max-age=86400; SameSite=Lax`;
        }
        router.push(redirect);
        router.refresh();
      } else {
        setError(data.message || "Invalid credentials");
      }
    } catch (err: any) {
      console.error("[Login] Fetch error:", err?.message || err);
      setError("Connection error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.form
      onSubmit={handleSubmit}
      className="space-y-5"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: "easeOut", delay: 0.1 }}
    >
      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {error}
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-slate-300 mb-1.5">Username</label>
        <div className="relative group">
          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-blue-400 transition-colors" />
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full pl-10 pr-4 py-3 bg-white/[0.03] border border-white/10 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/40 transition-all"
            placeholder="Enter username"
            required
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-300 mb-1.5">Password</label>
        <div className="relative group">
          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-blue-400 transition-colors" />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full pl-10 pr-4 py-3 bg-white/[0.03] border border-white/10 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/40 transition-all"
            placeholder="Enter password"
            required
          />
        </div>
      </div>

      <Button type="submit" disabled={loading} loading={loading} className="w-full py-3 text-base">
        {loading ? "Signing in..." : "Sign In"}
      </Button>
    </motion.form>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#06080f] relative overflow-hidden">
      {/* Ambient background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 -left-32 w-[34rem] h-[34rem] rounded-full bg-blue-600/15 blur-[120px] animate-aurora" />
        <div className="absolute bottom-0 right-0 w-[30rem] h-[30rem] rounded-full bg-violet-600/15 blur-[120px] animate-aurora" style={{ animationDelay: "-6s" }} />
        <div className="absolute inset-0 bg-grid" />
      </div>

      {/* Centered credential card */}
      <div className="relative z-10 w-full max-w-md p-6">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="glass-strong rounded-3xl p-8 shadow-2xl shadow-black/40"
        >
          <div className="flex flex-col items-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600/25 to-violet-600/25 border border-white/10 flex items-center justify-center mb-4">
              <Sparkles className="w-7 h-7 text-blue-300" />
            </div>
            <h1 className="text-lg font-bold tracking-tight text-white">Agents</h1>
            <p className="text-xs text-slate-500">AI Agent Suite</p>
          </div>

          <Suspense
            fallback={
              <div className="space-y-4" aria-hidden="true">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            }
          >
            <LoginForm />
          </Suspense>
        </motion.div>
      </div>
    </div>
  );
}