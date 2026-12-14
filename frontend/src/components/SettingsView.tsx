"use client";

import React, { useState } from "react";
import {
  Award,
  Clock,
  Download,
  Flame,
  Plus,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { ENV_TRACKS, FOCUS_TRACKS, MUSIC_TRACKS } from "@/lib/ambientAudio";
import { getApiBase, setCustomApiBase } from "@/lib/api";
import {
  CustomSoundscape,
  EnvTrackId,
  FocusFreqId,
  FontChoice,
  ListeningAnalytics,
  MusicTrackId,
  PronunciationRule,
  ReaderSettings,
  SleepTimerMode,
  SurfaceTheme,
} from "@/types/reader";

interface SettingsViewProps {
  settings: ReaderSettings;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  rules: PronunciationRule[];
  onUpdateRules: (rules: PronunciationRule[]) => void;
  onImportPhoneticsFile: (file: File) => Promise<number>;
  customSoundscapes: CustomSoundscape[];
  onUploadSoundscape: (name: string, file: File) => Promise<void>;
  onDeleteSoundscape: (id: string) => void;
  onOpenVoiceSelector: () => void;
  selectedVoiceName: string;
  onExportAudio: (format: "mp3" | "m4b") => void;
  isExporting: boolean;
  userEmail: string | null;
  onOpenAuth: () => void;
  analytics: ListeningAnalytics;
  offlineDocCount: number;
}

const SURFACES: { id: SurfaceTheme; label: string; bg: string; fg: string }[] = [
  { id: "warm-paper", label: "Warm Paper", bg: "#FAF8F5", fg: "#1E1E24" },
  { id: "pastel-blue", label: "Pastel Blue", bg: "#EEF4F8", fg: "#1A242F" },
  { id: "high-contrast-dark", label: "Dark Mode", bg: "#121214", fg: "#F4F4F6" },
  { id: "oled-black", label: "OLED Black", bg: "#000000", fg: "#EAEAEA" },
  { id: "sepia", label: "Sepia", bg: "#F4ECD8", fg: "#3B2E1E" },
  { id: "irlen-green", label: "Irlen Green", bg: "#E6F0E6", fg: "#1C2B1C" },
];

const FONTS: { id: FontChoice; label: string; isNew?: boolean }[] = [
  { id: "lexend", label: "Lexend" },
  { id: "dyslexic", label: "OpenDyslexic", isNew: true },
  { id: "sans", label: "Sans" },
  { id: "serif", label: "Serif" },
];

export function SettingsView({
  settings,
  onUpdateSettings,
  rules,
  onUpdateRules,
  onImportPhoneticsFile,
  customSoundscapes,
  onUploadSoundscape,
  onDeleteSoundscape,
  onOpenVoiceSelector,
  selectedVoiceName,
  onExportAudio,
  isExporting,
  userEmail,
  onOpenAuth,
  analytics,
  offlineDocCount,
}: SettingsViewProps) {
  const [newPattern, setNewPattern] = useState("");
  const [newReplacement, setNewReplacement] = useState("");
  const [phoneticStatus, setPhoneticStatus] = useState("");
  const [customSoundName, setCustomSoundName] = useState("");
  const [backendUrl, setBackendUrl] = useState(() => getApiBase());

  const addRule = () => {
    if (!newPattern.trim() || !newReplacement.trim()) return;
    onUpdateRules([
      {
        id: `rule-${Date.now()}`,
        pattern: newPattern.trim(),
        replacement: newReplacement.trim(),
        is_regex: false,
        case_sensitive: false,
      },
      ...rules,
    ]);
    setNewPattern("");
    setNewReplacement("");
  };

  const handlePhoneticUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const count = await onImportPhoneticsFile(file);
      setPhoneticStatus(`Synthesized & added ${count} rules from ${file.name}.`);
    } catch (err) {
      setPhoneticStatus(err instanceof Error ? err.message : "Failed to import phonetic file.");
    } finally {
      e.target.value = "";
    }
  };

  const handleSoundUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      alert("Custom soundscape must be 25 MB or smaller.");
      return;
    }
    const name = customSoundName.trim() || file.name.replace(/\.[^.]+$/, "");
    await onUploadSoundscape(name, file);
    setCustomSoundName("");
    e.target.value = "";
  };

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-8 pt-6 pb-40 space-y-6">
      <h1 className="text-xl sm:text-2xl font-bold">Settings &amp; Accessibility</h1>

      {/* Listening Analytics Card */}
      <section
        className="rounded-3xl border p-4 grid grid-cols-3 gap-3 text-center"
        style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
      >
        <div>
          <p className="text-lg sm:text-2xl font-bold text-[#FF5A36] flex items-center justify-center gap-1">
            <Flame className="w-5 h-5" /> {analytics.streakDays}d
          </p>
          <p className="text-[11px] opacity-70">Daily Streak</p>
        </div>
        <div>
          <p className="text-lg sm:text-2xl font-bold">{analytics.wordsRead.toLocaleString()}</p>
          <p className="text-[11px] opacity-70">Words Read</p>
        </div>
        <div>
          <p className="text-lg sm:text-2xl font-bold flex items-center justify-center gap-1">
            <Award className="w-4 h-4 text-[#FF5A36]" /> {(analytics.minutesSaved / 60).toFixed(1)}h
          </p>
          <p className="text-[11px] opacity-70">Time Saved</p>
        </div>
      </section>

      {/* ACCESSIBILITY & TYPOGRAPHY */}
      <section className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-60">
          Accessibility &amp; Typography
        </h2>
        <div
          className="rounded-3xl border p-4 sm:p-5 space-y-5"
          style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
        >
          <div>
            <p className="text-xs font-semibold mb-2">Font Selector</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {FONTS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onUpdateSettings({ font: f.id })}
                  className={`relative min-h-[44px] rounded-xl border text-xs font-semibold ${
                    settings.font === f.id ? "border-[#FF5A36] bg-[#FF5A36]/10 text-[#FF5A36]" : ""
                  }`}
                  style={{ borderColor: settings.font === f.id ? "#FF5A36" : "var(--surface-border)" }}
                >
                  {f.label}
                  {f.isNew && (
                    <span className="ml-1 px-1.5 py-0.5 rounded-full text-[9px] bg-[#FF5A36] text-white">
                      New
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <label className="block text-xs">
            <span className="flex justify-between font-semibold mb-1">
              <span>Font Size</span>
              <span>{settings.fontSize}px</span>
            </span>
            <input
              type="range"
              min={15}
              max={28}
              value={settings.fontSize}
              onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
              className="w-full accent-[#FF5A36]"
            />
          </label>

          <div>
            <p className="text-xs font-semibold mb-2">Line Spacing</p>
            <div className="grid grid-cols-3 gap-2">
              {[1.4, 1.8, 2.2].map((lh) => (
                <button
                  key={lh}
                  type="button"
                  onClick={() => onUpdateSettings({ lineHeight: lh })}
                  className={`min-h-[40px] rounded-xl border text-xs font-semibold ${
                    Math.abs(settings.lineHeight - lh) < 0.1
                      ? "border-[#FF5A36] bg-[#FF5A36]/10 text-[#FF5A36]"
                      : ""
                  }`}
                  style={{ borderColor: "var(--surface-border)" }}
                >
                  {lh}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold">Reading Ruler / Focus Mask (1–3 lines)</p>
              <p className="text-[11px] opacity-65">Dims surrounding paragraphs outside active window</p>
            </div>
            <div className="flex items-center gap-1.5">
              {([1, 2, 3] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => onUpdateSettings({ rulerLines: l })}
                  className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold ${
                    settings.rulerLines === l ? "border-[#FF5A36] text-[#FF5A36]" : ""
                  }`}
                  style={{ borderColor: "var(--surface-border)" }}
                >
                  {l}L
                </button>
              ))}
              <button
                type="button"
                onClick={() => onUpdateSettings({ readingRuler: !settings.readingRuler })}
                className={`min-h-[36px] px-4 rounded-full text-xs font-bold ${
                  settings.readingRuler ? "bg-[#FF5A36] text-white" : "border"
                }`}
                style={{ borderColor: "var(--surface-border)" }}
              >
                {settings.readingRuler ? "On" : "Off"}
              </button>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold mb-2">Calibrated High-Contrast Surfaces (6)</p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {SURFACES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: s.id })}
                  className={`min-h-[44px] rounded-xl border-2 px-2 text-[11px] font-semibold ${
                    settings.theme === s.id ? "border-[#FF5A36] ring-2 ring-[#FF5A36]/30" : "border-transparent"
                  }`}
                  style={{ backgroundColor: s.bg, color: s.fg }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* VOICE & 3-CHANNEL SOUNDSCAPE MIXER */}
      <section className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-60">
          Voice &amp; 3-Channel Soundscape Mixer
        </h2>
        <div
          className="rounded-3xl border p-4 sm:p-5 space-y-4"
          style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold">Default Voice</p>
              <p className="text-[11px] opacity-65">{selectedVoiceName}</p>
            </div>
            <button
              type="button"
              onClick={onOpenVoiceSelector}
              className="text-xs font-bold text-[#FF5A36]"
            >
              Change
            </button>
          </div>

          <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
            <span>Child &amp; Youth Voice Mode (safe prosody routing)</span>
            <input
              type="checkbox"
              checked={settings.childYouthMode}
              onChange={(e) => onUpdateSettings({ childYouthMode: e.target.checked })}
              className="accent-[#FF5A36] w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
            <span>Keep ambient playing when paused</span>
            <input
              type="checkbox"
              checked={settings.playAmbientWhilePaused}
              onChange={(e) => onUpdateSettings({ playAmbientWhilePaused: e.target.checked })}
              className="accent-[#FF5A36] w-4 h-4"
            />
          </label>

          {/* 3-Channel Mixer */}
          <div className="space-y-3 pt-2 border-t" style={{ borderColor: "var(--surface-border)" }}>
            <p className="text-xs font-bold flex items-center gap-1.5">
              <Volume2 className="w-4 h-4 text-[#FF5A36]" /> 3-Channel Mixer (Auto-Ducks 42% on Speech)
            </p>

            {/* Channel 1: Music */}
            <div className="grid sm:grid-cols-2 gap-2 items-center">
              <select
                aria-label="Music layer"
                value={settings.mixer.musicTrack}
                onChange={(e) =>
                  onUpdateSettings({
                    mixer: { ...settings.mixer, musicTrack: e.target.value as MusicTrackId },
                  })
                }
                className="min-h-[40px] rounded-xl border px-3 text-xs bg-transparent"
                style={{ borderColor: "var(--surface-border)" }}
              >
                {MUSIC_TRACKS.map((m) => (
                  <option key={m.id} value={m.id} className="text-black">
                    Music: {m.label}
                  </option>
                ))}
              </select>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.mixer.musicVolume}
                onChange={(e) =>
                  onUpdateSettings({
                    mixer: { ...settings.mixer, musicVolume: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#FF5A36]"
              />
            </div>

            {/* Channel 2: Environment */}
            <div className="grid sm:grid-cols-2 gap-2 items-center">
              <select
                aria-label="Environment layer"
                value={settings.mixer.envTrack}
                onChange={(e) =>
                  onUpdateSettings({
                    mixer: { ...settings.mixer, envTrack: e.target.value as EnvTrackId },
                  })
                }
                className="min-h-[40px] rounded-xl border px-3 text-xs bg-transparent"
                style={{ borderColor: "var(--surface-border)" }}
              >
                {ENV_TRACKS.map((ev) => (
                  <option key={ev.id} value={ev.id} className="text-black">
                    Environment: {ev.label}
                  </option>
                ))}
                {customSoundscapes.map((cs) => (
                  <option key={cs.id} value={`custom:${cs.id}`} className="text-black">
                    Custom: {cs.name}
                  </option>
                ))}
              </select>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.mixer.envVolume}
                onChange={(e) =>
                  onUpdateSettings({
                    mixer: { ...settings.mixer, envVolume: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#FF5A36]"
              />
            </div>

            {/* Channel 3: Focus Frequencies */}
            <div className="grid sm:grid-cols-2 gap-2 items-center">
              <select
                aria-label="Focus frequency layer"
                value={settings.mixer.focusTrack}
                onChange={(e) =>
                  onUpdateSettings({
                    mixer: { ...settings.mixer, focusTrack: e.target.value as FocusFreqId },
                  })
                }
                className="min-h-[40px] rounded-xl border px-3 text-xs bg-transparent"
                style={{ borderColor: "var(--surface-border)" }}
              >
                {FOCUS_TRACKS.map((f) => (
                  <option key={f.id} value={f.id} className="text-black">
                    Focus: {f.label}
                  </option>
                ))}
              </select>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.mixer.focusVolume}
                onChange={(e) =>
                  onUpdateSettings({
                    mixer: { ...settings.mixer, focusVolume: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#FF5A36]"
              />
            </div>

            {/* + Add Custom Soundscape */}
            <div className="flex flex-wrap gap-2 pt-1">
              <input
                type="text"
                placeholder="Custom soundscape name..."
                value={customSoundName}
                onChange={(e) => setCustomSoundName(e.target.value)}
                className="min-h-[40px] flex-1 rounded-xl border px-3 text-xs bg-transparent"
                style={{ borderColor: "var(--surface-border)" }}
              />
              <label className="min-h-[40px] px-3 rounded-xl bg-[#FF5A36]/12 text-[#FF5A36] text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Add Custom Soundscape
                <input type="file" accept=".mp3,.wav,.ogg,audio/*" onChange={handleSoundUpload} className="sr-only" />
              </label>
            </div>
            {customSoundscapes.map((cs) => (
              <div key={cs.id} className="flex items-center justify-between text-xs px-2">
                <span>{cs.name}</span>
                <button type="button" onClick={() => onDeleteSoundscape(cs.id)} className="text-red-500">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Sleep Timer */}
          <div className="pt-2 border-t space-y-2" style={{ borderColor: "var(--surface-border)" }}>
            <p className="text-xs font-bold flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#FF5A36]" /> Audio Sleep Timer (30s fade-out)
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  { id: "off", label: "Off" },
                  { id: "15m", label: "15m" },
                  { id: "30m", label: "30m" },
                  { id: "45m", label: "45m" },
                  { id: "end_of_chapter", label: "Chapter" },
                ] as { id: SleepTimerMode; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onUpdateSettings({ sleepTimer: t.id })}
                  className={`min-h-[38px] rounded-xl border text-xs font-semibold ${
                    settings.sleepTimer === t.id ? "bg-[#FF5A36] text-white border-[#FF5A36]" : ""
                  }`}
                  style={{ borderColor: "var(--surface-border)" }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SMART SKIP RULES */}
      <section className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-60">Smart Skip Rules</h2>
        <div
          className="rounded-3xl border p-4 sm:p-5 space-y-3"
          style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
        >
          {[
            { key: "skipCitations", label: "Skip citations [1], [2]" },
            { key: "skipHeadersFooters", label: "Skip headers & footers" },
            { key: "skipTables", label: "Skip tables & code blocks" },
            { key: "skipUrls", label: "Skip URLs & links" },
            { key: "skipParentheticals", label: "Skip parenthetical asides" },
            { key: "skipMath", label: "Skip math formulas" },
          ].map(({ key, label }) => {
            const active = settings.smartSkip[key as keyof typeof settings.smartSkip];
            return (
              <label key={key} className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() =>
                    onUpdateSettings({ smartSkip: { ...settings.smartSkip, [key]: !active } })
                  }
                  className="accent-[#FF5A36] w-4 h-4"
                />
              </label>
            );
          })}
        </div>
      </section>

      {/* PRONUNCIATION DICTIONARY */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-60">
            Pronunciation Dictionary ({rules.length})
          </h2>
          <label className="text-xs font-bold text-[#FF5A36] inline-flex items-center gap-1 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Import Phonetics File
            <input type="file" accept=".pdf,.docx,.csv,.json,.txt,.md" onChange={handlePhoneticUpload} className="sr-only" />
          </label>
        </div>
        <div
          className="rounded-3xl border p-4 space-y-3"
          style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
        >
          {phoneticStatus && <p className="text-xs text-[#FF5A36] font-semibold">{phoneticStatus}</p>}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Word / Regex"
              value={newPattern}
              onChange={(e) => setNewPattern(e.target.value)}
              className="min-h-[42px] flex-1 rounded-xl border px-3 text-xs bg-transparent"
              style={{ borderColor: "var(--surface-border)" }}
            />
            <input
              type="text"
              placeholder="Spoken as"
              value={newReplacement}
              onChange={(e) => setNewReplacement(e.target.value)}
              className="min-h-[42px] flex-1 rounded-xl border px-3 text-xs bg-transparent"
              style={{ borderColor: "var(--surface-border)" }}
            />
            <button
              type="button"
              onClick={addRule}
              className="min-h-[42px] px-4 rounded-xl bg-[#FF5A36] text-white text-xs font-semibold"
            >
              Add
            </button>
          </div>
          <ul className="space-y-1.5 max-h-48 overflow-y-auto">
            {rules.map((r) => (
              <li key={r.id} className="flex items-center justify-between text-xs px-2 py-1 rounded-lg border" style={{ borderColor: "var(--surface-border)" }}>
                <span>
                  <strong>{r.pattern}</strong> → {r.replacement}
                </span>
                <button type="button" onClick={() => onUpdateRules(rules.filter((x) => x.id !== r.id))} className="text-red-500">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ACCOUNT, EXPORT & SYNC */}
      <section className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider opacity-60">Account, Export &amp; Sync</h2>
        <div
          className="rounded-3xl border p-4 space-y-3"
          style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold">{userEmail || "Guest (Offline Mode)"}</p>
              <p className="text-[11px] opacity-65">Offline Sync ({offlineDocCount} docs cached)</p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[38px] px-3.5 rounded-full bg-[#FF5A36] text-white text-xs font-semibold"
            >
              {userEmail ? "Manage" : "Sign In"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t" style={{ borderColor: "var(--surface-border)" }}>
            <button
              type="button"
              disabled={isExporting}
              onClick={() => onExportAudio("mp3")}
              className="min-h-[42px] px-4 rounded-xl bg-[#FF5A36] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> {isExporting ? "Exporting..." : "Export .MP3"}
            </button>
            <button
              type="button"
              disabled={isExporting}
              onClick={() => onExportAudio("m4b")}
              className="min-h-[42px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              style={{ borderColor: "var(--surface-border)" }}
            >
              <Download className="w-3.5 h-3.5" /> Export .M4B (Chapters)
            </button>
          </div>

          <div className="flex gap-2 pt-2 border-t" style={{ borderColor: "var(--surface-border)" }}>
            <input
              type="url"
              value={backendUrl}
              onChange={(e) => setBackendUrl(e.target.value)}
              className="min-h-[40px] flex-1 rounded-xl border px-3 text-xs bg-transparent"
              style={{ borderColor: "var(--surface-border)" }}
            />
            <button
              type="button"
              onClick={() => setCustomApiBase(backendUrl)}
              className="min-h-[40px] px-3 rounded-xl border text-xs font-semibold"
              style={{ borderColor: "var(--surface-border)" }}
            >
              Save API
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
