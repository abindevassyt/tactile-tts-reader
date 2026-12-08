"use client";

import React, { useState } from "react";
import { Mail, Sparkles, UserCheck, X } from "lucide-react";
import { migrateGuestDocumentsToSupabase, supabase } from "@/lib/storage";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  userEmail: string | null;
  onAuthChanged: (email: string | null) => void;
}

export function AuthModal({ open, onClose, userEmail, onAuthChanged }: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup" | "magic">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setStatus("Supabase keys are not configured in .env — running in offline/local Guest mode.");
      return;
    }
    setLoading(true);
    setStatus("");
    try {
      if (mode === "magic") {
        const { error } = await supabase.auth.signInWithOtp({ email });
        if (error) throw error;
        setStatus("Magic link sent! Check your inbox.");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.user) {
          const count = await migrateGuestDocumentsToSupabase(data.user.id);
          onAuthChanged(data.user.email || email);
          setStatus(`Account created! Migrated ${count} local documents.`);
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (data.user) {
          await migrateGuestDocumentsToSupabase(data.user.id);
          onAuthChanged(data.user.email || email);
          onClose();
        }
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    if (!supabase) {
      setStatus("Configure NEXT_PUBLIC_SUPABASE_URL & ANON_KEY to enable Google OAuth.");
      return;
    }
    await supabase.auth.signInWithOAuth({ provider: "google" });
  };

  const handleSignOut = async () => {
    if (supabase) await supabase.auth.signOut();
    onAuthChanged(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account and Cloud Sync"
    >
      <div
        className="w-full max-w-md rounded-3xl border p-6 shadow-2xl space-y-4"
        style={{
          backgroundColor: "var(--surface-bg)",
          borderColor: "var(--surface-border)",
          color: "var(--surface-text)",
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-amber-600" /> Cloud Sync &amp; Account
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Account modal"
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-amber-500/15"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {userEmail ? (
          <div className="space-y-4">
            <p className="text-sm">Signed in as <strong>{userEmail}</strong></p>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[48px] w-full rounded-xl border text-sm font-semibold"
              style={{ borderColor: "var(--surface-border)" }}
            >
              Sign Out
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: "signin", label: "Sign In" },
                { id: "signup", label: "Sign Up" },
                { id: "magic", label: "Magic Link" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMode(t.id as typeof mode)}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                    mode === t.id ? "bg-amber-600 text-white border-amber-600" : ""
                  }`}
                  style={{ borderColor: "var(--surface-border)" }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                type="email"
                required
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border px-3 text-sm bg-transparent"
                style={{ borderColor: "var(--surface-border)" }}
              />
              {mode !== "magic" && (
                <input
                  type="password"
                  required
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border px-3 text-sm bg-transparent"
                  style={{ borderColor: "var(--surface-border)" }}
                />
              )}
              <button
                type="submit"
                disabled={loading}
                className="min-h-[48px] w-full rounded-xl bg-amber-600 text-white font-semibold text-sm flex items-center justify-center gap-2"
              >
                <Mail className="w-4 h-4" />
                {mode === "magic" ? "Send Magic Link" : mode === "signup" ? "Create Account & Migrate" : "Sign In"}
              </button>
            </form>

            <button
              type="button"
              onClick={handleGoogle}
              className="min-h-[48px] w-full rounded-xl border text-sm font-semibold flex items-center justify-center gap-2"
              style={{ borderColor: "var(--surface-border)" }}
            >
              <Sparkles className="w-4 h-4 text-amber-600" /> Continue with Google
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] w-full text-xs font-medium opacity-75 hover:opacity-100"
            >
              Continue as Guest (Local IndexedDB Storage)
            </button>
          </>
        )}

        {status && (
          <p className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs">
            {status}
          </p>
        )}
      </div>
    </div>
  );
}
