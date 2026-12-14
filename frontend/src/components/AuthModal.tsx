"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, BookOpen, Eye, EyeOff, Lock, Mail, User, X } from "lucide-react";
import { migrateGuestDocumentsToSupabase, supabase } from "@/lib/storage";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  userEmail: string | null;
  onAuthChanged: (email: string | null) => void;
  onEnableAccessibilityPreset?: () => void;
}

export function AuthModal({
  open,
  onClose,
  userEmail,
  onAuthChanged,
  onEnableAccessibilityPreset,
}: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup" | "magic">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [enableA11y, setEnableA11y] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  const pwStrength = useMemo(() => {
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    if (password.length >= 12) score++;
    return score; // 0..5
  }, [password]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "signup" && password !== confirmPassword) {
      setStatus("Passwords do not match.");
      return;
    }
    if (mode === "signup" && enableA11y) {
      onEnableAccessibilityPreset?.();
    }
    if (!supabase) {
      setStatus("Running in Offline Guest Mode (Supabase keys not configured). Your local library is preserved.");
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
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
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
      aria-label="AuraRead Account"
    >
      <div
        className="w-full max-w-md rounded-3xl border p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
        style={{
          backgroundColor: "var(--surface-bg)",
          borderColor: "var(--surface-border)",
          color: "var(--surface-text)",
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#FF5A36]/15 text-[#FF5A36] flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
            <span className="font-bold text-base">AuraRead</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Account modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-[#FF5A36]/10"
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
            <div className="text-center space-y-1">
              <h2 className="text-2xl font-bold">
                {mode === "signup" ? "Create Account" : mode === "magic" ? "Magic Link" : "Welcome back"}
              </h2>
              <p className="text-xs opacity-70">
                {mode === "signup"
                  ? "Start listening to books, classes, and stories."
                  : "Sign in to access your library and TTS preferences."}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === "signup" && (
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                  <input
                    type="text"
                    required
                    placeholder="Full Name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border pl-10 pr-3 text-sm bg-transparent"
                    style={{ borderColor: "var(--surface-border)" }}
                  />
                </div>
              )}

              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                <input
                  type="email"
                  required
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border pl-10 pr-3 text-sm bg-transparent"
                  style={{ borderColor: "var(--surface-border)" }}
                />
              </div>

              {mode !== "magic" && (
                <div className="space-y-1.5">
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                    <input
                      type={showPw ? "text" : "password"}
                      required
                      placeholder={mode === "signup" ? "At least 8 characters" : "Password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="min-h-[48px] w-full rounded-xl border pl-10 pr-10 text-sm bg-transparent"
                      style={{ borderColor: "var(--surface-border)" }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-3 opacity-60"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {mode === "signup" && password.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <div className="flex-1 grid grid-cols-5 gap-1">
                        {[1, 2, 3, 4, 5].map((lvl) => (
                          <div
                            key={lvl}
                            className={`h-1.5 rounded-full ${
                              pwStrength >= lvl
                                ? pwStrength >= 4
                                  ? "bg-emerald-500"
                                  : "bg-amber-500"
                                : "bg-black/10 dark:bg-white/10"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-semibold">
                        {pwStrength >= 4 ? "Strong" : pwStrength >= 2 ? "Fair" : "Weak"}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {mode === "signup" && (
                <>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                    <input
                      type="password"
                      required
                      placeholder="Confirm password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="min-h-[48px] w-full rounded-xl border pl-10 pr-3 text-sm bg-transparent"
                      style={{ borderColor: "var(--surface-border)" }}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agreeTerms}
                      onChange={(e) => setAgreeTerms(e.target.checked)}
                      className="accent-[#FF5A36] w-4 h-4"
                      required
                    />
                    <span>I agree to the Terms of Service &amp; Privacy Policy</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableA11y}
                      onChange={(e) => setEnableA11y(e.target.checked)}
                      className="accent-[#FF5A36] w-4 h-4"
                    />
                    <span>Enable accessibility accommodations (Dyslexia font, high contrast)</span>
                  </label>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="min-h-[48px] w-full rounded-xl bg-[#FF5A36] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md"
              >
                {mode === "magic" ? "Send Magic Link" : mode === "signup" ? "Create Account" : "Sign In"}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] w-full rounded-xl border text-xs font-semibold hover:bg-[#FF5A36]/5"
              style={{ borderColor: "var(--surface-border)" }}
            >
              Continue as Guest (Offline Mode)
            </button>

            <button
              type="button"
              onClick={handleGoogle}
              className="min-h-[46px] w-full rounded-xl border text-xs font-semibold flex items-center justify-center gap-2"
              style={{ borderColor: "var(--surface-border)" }}
            >
              <span className="font-bold text-[#4285F4]">G</span> Sign {mode === "signup" ? "up" : "in"} with Google
            </button>

            <div className="flex items-center justify-center gap-3 text-xs pt-1">
              {mode === "signin" ? (
                <>
                  <button type="button" onClick={() => setMode("signup")} className="text-[#FF5A36] font-semibold">
                    Sign up
                  </button>
                  <span>•</span>
                  <button type="button" onClick={() => setMode("magic")} className="opacity-75 hover:opacity-100">
                    Use Magic Link
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setMode("signin")} className="text-[#FF5A36] font-semibold">
                  Already have an account? Log In
                </button>
              )}
            </div>
          </>
        )}

        {status && (
          <p className="rounded-xl bg-[#FF5A36]/10 border border-[#FF5A36]/30 p-3 text-xs">
            {status}
          </p>
        )}
      </div>
    </div>
  );
}
