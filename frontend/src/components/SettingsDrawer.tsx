"use client";

import React, { useRef, useState } from "react";
import {
  X,
  Plus,
  Trash2,
  Download,
  Volume2,
  Eye,
  Type,
  Mic2,
  Clock,
  Upload,
  Sparkles,
} from "lucide-react";
import { BUILTIN_SOUNDSCAPES } from "@/lib/ambientAudio";
import { getApiBase, setCustomApiBase } from "@/lib/api";
import {
  CustomSoundscape,
  FontChoice,
  PersonaMode,
  PronunciationRule,
  ReaderSettings,
  SleepTimerMode,
  SubScenario,
  SurfaceTheme,
} from "@/types/reader";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: ReaderSettings;
  persona: PersonaMode;
  onChangePersona: (p: PersonaMode) => void;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  rules: PronunciationRule[];
  onUpdateRules: (rules: PronunciationRule[]) => void;
  onImportPhoneticsFile: (file: File) => Promise<number>;
  customSoundscapes: CustomSoundscape[];
  onUploadSoundscape: (name: string, file: File) => Promise<void>;
  onDeleteSoundscape: (id: string) => void;
  onOpenVoiceLibrary: () => void;
  selectedVoiceName: string;
  onExportAudio: (format: "mp3" | "m4b") => void;
  isExporting: boolean;
}

const THEMES: { id: SurfaceTheme; label: string; bg: string; fg: string }[] = [
  { id: "warm-paper", label: "Warm Paper", bg: "#FAF8F5", fg: "#1E1E24" },
  { id: "pastel-blue", label: "Pastel Blue", bg: "#EEF4F8", fg: "#1A242F" },
  { id: "high-contrast-dark", label: "High Dark", bg: "#121214", fg: "#F4F4F6" },
  { id: "oled-black", label: "OLED Black", bg: "#000000", fg: "#EAEAEA" },
];

const FONTS: { id: FontChoice; label: string }[] = [
  { id: "lexend", label: "Lexend" },
  { id: "dyslexic", label: "OpenDyslexic" },
  { id: "sans", label: "Sans" },
  { id: "serif", label: "Serif" },
];

const SCENARIOS_BY_PERSONA: Record<PersonaMode, { id: SubScenario; label: string; desc: string }[]> = {
  study: [
    { id: "classroom_lecture", label: "Classroom Lecture", desc: "Crisp pacing + 800ms heading pause" },
    { id: "two_host_debate", label: "Two-Host Debate", desc: "AI converts text into 2-voice dialogue" },
    { id: "short_bullets", label: "Short Bullets", desc: "AI condenses to key points before speaking" },
    { id: "exam_cram", label: "Exam Cram", desc: "High-retention brisk academic cadence" },
  ],
  friendly: [
    { id: "life_advice", label: "Life Advice", desc: "Warm, reflective mentor tone" },
    { id: "friend_to_friend", label: "Friend-to-Friend", desc: "Relaxed everyday conversation" },
    { id: "morning_briefing", label: "Morning Briefing", desc: "Crisp newsletter & news delivery" },
    { id: "casual_podcast", label: "Casual Podcast", desc: "Upbeat British host energy" },
  ],
  storytelling: [
    { id: "romance", label: "Romance", desc: "Expressive, emotional character casting" },
    { id: "psychological_thriller", label: "Psychological Thriller", desc: "Tense, dramatic pacing" },
    { id: "dark_mystery", label: "Dark Mystery", desc: "Deep, unhurried noir narration" },
    { id: "kids_bedtime", label: "Kids / Bedtime", desc: "Auto-casts Young Boy/Girl child voices" },
  ],
};

export function SettingsDrawer({
  open,
  onClose,
  settings,
  persona,
  onChangePersona,
  onUpdateSettings,
  rules,
  onUpdateRules,
  onImportPhoneticsFile,
  customSoundscapes,
  onUploadSoundscape,
  onDeleteSoundscape,
  onOpenVoiceLibrary,
  selectedVoiceName,
  onExportAudio,
  isExporting,
}: SettingsDrawerProps) {
  const [tab, setTab] = useState<"typography" | "scenarios" | "audio" | "lexicon">("typography");
  const [newPattern, setNewPattern] = useState("");
  const [newReplacement, setNewReplacement] = useState("");
  const [customSoundName, setCustomSoundName] = useState("");
  const [phoneticImportStatus, setPhoneticImportStatus] = useState("");
  const [importingPhonetics, setImportingPhonetics] = useState(false);
  const [backendUrl, setBackendUrl] = useState(() => getApiBase());
  const touchStartY = useRef<number | null>(null);

  if (!open) return null;

  const addRule = () => {
    if (!newPattern.trim() || !newReplacement.trim()) return;
    onUpdateRules([
      ...rules,
      {
        id: `rule-${Date.now()}`,
        pattern: newPattern.trim(),
        replacement: newReplacement.trim(),
        is_regex: false,
        case_sensitive: false,
      },
    ]);
    setNewPattern("");
    setNewReplacement("");
  };

  const handleSoundUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const name = customSoundName.trim() || file.name.replace(/\.[^.]+$/, "");
    await onUploadSoundscape(name, file);
    setCustomSoundName("");
    e.target.value = "";
  };

  const handlePhoneticFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingPhonetics(true);
    setPhoneticImportStatus("");
    try {
      const addedCount = await onImportPhoneticsFile(file);
      setPhoneticImportStatus(`Synthesized & added ${addedCount} phonetic rule${addedCount === 1 ? "" : "s"} from ${file.name}.`);
    } catch (err) {
      setPhoneticImportStatus(err instanceof Error ? err.message : "Failed to import phonetic file.");
    } finally {
      setImportingPhonetics(false);
      e.target.value = "";
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Reading and Audio Settings"
    >
      <div
        onTouchStart={(e) => {
          touchStartY.current = e.touches[0].clientY;
        }}
        onTouchEnd={(e) => {
          if (touchStartY.current !== null) {
            const dy = e.changedTouches[0].clientY - touchStartY.current;
            if (dy > 90) onClose();
            touchStartY.current = null;
          }
        }}
        className="w-full max-w-2xl rounded-t-3xl border-t p-5 sm:p-6 shadow-2xl max-h-[86vh] overflow-y-auto safe-bottom"
        style={{
          backgroundColor: "var(--surface-bg)",
          borderColor: "var(--surface-border)",
          color: "var(--surface-text)",
        }}
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-current opacity-20" aria-hidden="true" />
        <div className="flex items-center justify-between pb-4 border-b" style={{ borderColor: "var(--surface-border)" }}>
          <h2 className="text-lg font-bold">Aa &amp; Audio Studio</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-amber-500/15"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4 Tabs */}
        <div className="grid grid-cols-4 gap-1.5 my-4">
          {[
            { id: "typography", label: "Surface", icon: Type },
            { id: "scenarios", label: "Scenarios", icon: Sparkles },
            { id: "audio", label: "Sound", icon: Volume2 },
            { id: "lexicon", label: "Rules", icon: Eye },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id as typeof tab)}
              className={`min-h-[44px] flex items-center justify-center gap-1 rounded-xl text-xs sm:text-sm font-semibold transition ${
                tab === id ? "bg-amber-600 text-white" : "border opacity-80"
              }`}
              style={{ borderColor: "var(--surface-border)" }}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>

        {tab === "typography" && (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider opacity-70 mb-2">
                Calibrated Reading Surface
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdateSettings({ theme: t.id })}
                    className={`min-h-[48px] rounded-xl border-2 px-3 py-2 text-xs font-semibold transition ${
                      settings.theme === t.id ? "border-amber-600 ring-2 ring-amber-500/40" : "border-transparent"
                    }`}
                    style={{ backgroundColor: t.bg, color: t.fg }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider opacity-70 mb-2">
                Dyslexia &amp; Comfort Font
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {FONTS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onUpdateSettings({ font: f.id })}
                    className={`min-h-[48px] rounded-xl border px-3 py-2 text-sm font-medium ${
                      settings.font === f.id ? "bg-amber-600 text-white border-amber-600" : ""
                    }`}
                    style={{ borderColor: "var(--surface-border)" }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <label className="block text-sm">
                <span className="flex justify-between font-medium mb-1">
                  <span>Font Size</span>
                  <span>{settings.fontSize}px</span>
                </span>
                <input
                  type="range"
                  min={15}
                  max={28}
                  step={1}
                  value={settings.fontSize}
                  onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
                  className="w-full accent-amber-600"
                />
              </label>

              <label className="block text-sm">
                <span className="flex justify-between font-medium mb-1">
                  <span>Line Height</span>
                  <span>{settings.lineHeight.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={1.4}
                  max={2.2}
                  step={0.05}
                  value={settings.lineHeight}
                  onChange={(e) => onUpdateSettings({ lineHeight: Number(e.target.value) })}
                  className="w-full accent-amber-600"
                />
              </label>

              <label className="block text-sm">
                <span className="flex justify-between font-medium mb-1">
                  <span>Letter Spacing</span>
                  <span>{settings.letterSpacing.toFixed(2)}em</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={0.12}
                  step={0.01}
                  value={settings.letterSpacing}
                  onChange={(e) => onUpdateSettings({ letterSpacing: Number(e.target.value) })}
                  className="w-full accent-amber-600"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4" style={{ borderColor: "var(--surface-border)" }}>
              <div>
                <p className="font-semibold text-sm">Reading Ruler / Focus Mask (R)</p>
                <p className="text-xs opacity-70">Dims surrounding text outside the active focus window.</p>
              </div>
              <div className="flex items-center gap-2">
                {([2, 3, 4] as const).map((lines) => (
                  <button
                    key={lines}
                    type="button"
                    onClick={() => onUpdateSettings({ rulerLines: lines })}
                    className={`min-h-[40px] px-2.5 rounded-lg text-xs font-semibold border ${
                      settings.readingRuler && settings.rulerLines === lines
                        ? "bg-amber-600 text-white border-amber-600"
                        : settings.rulerLines === lines
                        ? "border-amber-600/60"
                        : ""
                    }`}
                    style={{ borderColor: "var(--surface-border)" }}
                  >
                    {lines}L
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ readingRuler: !settings.readingRuler })}
                  className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold ${
                    settings.readingRuler ? "bg-amber-600 text-white" : "border"
                  }`}
                  style={{ borderColor: "var(--surface-border)" }}
                >
                  {settings.readingRuler ? "On" : "Off"}
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === "scenarios" && (
          <div className="space-y-5">
            {/* Voice Library Launcher */}
            <div className="flex items-center justify-between rounded-2xl border p-4" style={{ borderColor: "var(--surface-border)" }}>
              <div>
                <p className="font-semibold text-sm flex items-center gap-1.5">
                  <Mic2 className="w-4 h-4 text-amber-600" /> Active Voice
                </p>
                <p className="text-xs opacity-75">{selectedVoiceName}</p>
              </div>
              <button
                type="button"
                onClick={onOpenVoiceLibrary}
                className="min-h-[44px] px-4 rounded-xl bg-amber-600 text-white text-xs font-semibold"
              >
                Browse Voices
              </button>
            </div>

            {/* Persona Mode */}
            <div className="grid grid-cols-3 gap-2">
              {(["study", "friendly", "storytelling"] as PersonaMode[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    onChangePersona(p);
                    onUpdateSettings({ subScenario: SCENARIOS_BY_PERSONA[p][0].id });
                  }}
                  className={`min-h-[44px] rounded-xl border text-xs font-semibold capitalize ${
                    persona === p ? "bg-amber-600 text-white border-amber-600" : ""
                  }`}
                  style={{ borderColor: "var(--surface-border)" }}
                >
                  {p}
                </button>
              ))}
            </div>

            {/* Granular Sub-Scenarios */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider opacity-70 mb-2">
                {persona} Sub-Scenarios
              </p>
              <div className="grid sm:grid-cols-2 gap-2">
                {SCENARIOS_BY_PERSONA[persona].map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => onUpdateSettings({ subScenario: sc.id })}
                    className={`min-h-[56px] rounded-2xl border p-3 text-left transition ${
                      settings.subScenario === sc.id ? "border-amber-600 bg-amber-500/10" : ""
                    }`}
                    style={{ borderColor: settings.subScenario === sc.id ? "#D97706" : "var(--surface-border)" }}
                  >
                    <p className="font-bold text-sm">{sc.label}</p>
                    <p className="text-xs opacity-70">{sc.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Sleep Timer */}
            <div className="rounded-2xl border p-4 space-y-2" style={{ borderColor: "var(--surface-border)" }}>
              <p className="font-semibold text-sm flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-600" /> Sleep Timer (30s fade-out)
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { id: "off", label: "Off" },
                    { id: "15m", label: "15 min" },
                    { id: "30m", label: "30 min" },
                    { id: "end_of_chapter", label: "Chapter End" },
                  ] as { id: SleepTimerMode; label: string }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdateSettings({ sleepTimer: t.id })}
                    className={`min-h-[42px] rounded-xl border text-xs font-semibold ${
                      settings.sleepTimer === t.id ? "bg-amber-600 text-white border-amber-600" : ""
                    }`}
                    style={{ borderColor: "var(--surface-border)" }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "audio" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between rounded-2xl border p-4" style={{ borderColor: "var(--surface-border)" }}>
              <div>
                <p className="font-semibold text-sm">Play Ambient While Paused</p>
                <p className="text-xs opacity-70">Keep background soundscape playing when TTS pauses.</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ playAmbientWhilePaused: !settings.playAmbientWhilePaused })
                }
                className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold ${
                  settings.playAmbientWhilePaused ? "bg-amber-600 text-white" : "border"
                }`}
                style={{ borderColor: "var(--surface-border)" }}
              >
                {settings.playAmbientWhilePaused ? "On" : "Off"}
              </button>
            </div>

            {/* 10 Built-in Soundscapes */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider opacity-70 mb-2">
                Ambient Soundscapes (Auto -40% Ducking During Speech)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
                {BUILTIN_SOUNDSCAPES.map((amb) => (
                  <button
                    key={amb.id}
                    type="button"
                    onClick={() => onUpdateSettings({ ambientSound: amb.id })}
                    className={`min-h-[44px] rounded-xl border px-2.5 text-xs font-medium text-left ${
                      settings.ambientSound === amb.id ? "bg-amber-600 text-white border-amber-600" : ""
                    }`}
                    style={{ borderColor: "var(--surface-border)" }}
                  >
                    <div className="font-semibold truncate">{amb.label}</div>
                    <div className="text-[10px] opacity-70">{amb.category}</div>
                  </button>
                ))}
              </div>
              <label className="block text-sm">
                <span className="flex justify-between font-medium mb-1">
                  <span>Soundscape Volume</span>
                  <span>{Math.round(settings.ambientVolume * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.ambientVolume}
                  onChange={(e) => onUpdateSettings({ ambientVolume: Number(e.target.value) })}
                  className="w-full accent-amber-600"
                />
              </label>
            </div>

            {/* Custom Soundscapes Uploader */}
            <div className="rounded-2xl border p-4 space-y-3" style={{ borderColor: "var(--surface-border)" }}>
              <p className="font-semibold text-sm">Custom Soundscapes (.mp3 / .wav / .ogg)</p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="Soundscape name (e.g. Night Ocean)"
                  value={customSoundName}
                  onChange={(e) => setCustomSoundName(e.target.value)}
                  className="min-h-[44px] flex-1 rounded-xl border px-3 text-sm bg-transparent"
                  style={{ borderColor: "var(--surface-border)" }}
                />
                <label className="min-h-[44px] px-4 rounded-xl bg-amber-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload className="w-4 h-4" /> Upload Audio
                  <input
                    type="file"
                    accept=".mp3,.wav,.ogg,audio/*"
                    onChange={handleSoundUpload}
                    className="sr-only"
                  />
                </label>
              </div>
              {customSoundscapes.length > 0 && (
                <ul className="space-y-1.5">
                  {customSoundscapes.map((cs) => {
                    const active = settings.ambientSound === `custom:${cs.id}`;
                    return (
                      <li
                        key={cs.id}
                        className="flex items-center justify-between rounded-xl border px-3 py-1.5 text-xs"
                        style={{ borderColor: "var(--surface-border)" }}
                      >
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ ambientSound: `custom:${cs.id}` })}
                          className={`font-semibold text-left flex-1 ${active ? "text-amber-600" : ""}`}
                        >
                          {cs.name} {active ? "(Playing)" : ""}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${cs.name}`}
                          onClick={() => onDeleteSoundscape(cs.id)}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center text-red-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Offline Audiobook Export */}
            <div className="rounded-2xl border p-4 space-y-3" style={{ borderColor: "var(--surface-border)" }}>
              <p className="font-semibold text-sm">Offline Audiobook Export</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => onExportAudio("mp3")}
                  className="min-h-[48px] px-4 rounded-xl bg-amber-600 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {isExporting ? "Rendering..." : "Export .MP3"}
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => onExportAudio("m4b")}
                  className="min-h-[48px] px-4 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
                  style={{ borderColor: "var(--surface-border)" }}
                >
                  <Download className="w-4 h-4" />
                  Export .M4B (Chapters)
                </button>
              </div>
            </div>

            {/* Optional Remote Backend URL for Mobile */}
            <div className="rounded-2xl border p-4 space-y-2" style={{ borderColor: "var(--surface-border)" }}>
              <p className="font-semibold text-sm">Backend Server URL (Optional)</p>
              <p className="text-xs opacity-70">
                Leave default for on-device playback &amp; parsing, or enter your LAN/Cloud FastAPI URL (e.g. http://192.168.1.10:8010).
              </p>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={backendUrl}
                  onChange={(e) => setBackendUrl(e.target.value)}
                  className="min-h-[44px] flex-1 rounded-xl border px-3 text-xs bg-transparent"
                  style={{ borderColor: "var(--surface-border)" }}
                />
                <button
                  type="button"
                  onClick={() => setCustomApiBase(backendUrl)}
                  className="min-h-[44px] px-4 rounded-xl bg-amber-600 text-white text-xs font-semibold"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === "lexicon" && (
          <div className="space-y-5">
            {/* Smart Skip Rules */}
            <div className="rounded-2xl border p-4 space-y-2.5" style={{ borderColor: "var(--surface-border)" }}>
              <p className="font-semibold text-sm">Smart Skip Rules</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: "skipCitations", label: "Skip Citations [1]" },
                  { key: "skipUrls", label: "Skip URLs" },
                  { key: "skipTables", label: "Skip Tables" },
                ].map(({ key, label }) => {
                  const active = settings.smartSkip[key as keyof typeof settings.smartSkip];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          smartSkip: { ...settings.smartSkip, [key]: !active },
                        })
                      }
                      className={`min-h-[44px] rounded-xl border px-2 text-xs font-semibold ${
                        active ? "bg-amber-600 text-white border-amber-600" : ""
                      }`}
                      style={{ borderColor: "var(--surface-border)" }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pronunciation Lexicon */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs opacity-75">
                  Phonetic replacements applied before TTS synthesis.
                </p>
                <label className="min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-amber-500/15 transition" style={{ borderColor: "var(--surface-border)" }}>
                  <Upload className="w-3.5 h-3.5 text-amber-600" />
                  {importingPhonetics ? "Synthesizing..." : "Import Phonetics (.PDF, .DOCX, .CSV, .TXT, .JSON)"}
                  <input
                    type="file"
                    accept=".pdf,.docx,.csv,.json,.txt,.md"
                    onChange={handlePhoneticFileUpload}
                    disabled={importingPhonetics}
                    className="sr-only"
                  />
                </label>
              </div>
              {phoneticImportStatus && (
                <p className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs">
                  {phoneticImportStatus}
                </p>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="Word or Regex (e.g. PyMuPDF)"
                  value={newPattern}
                  onChange={(e) => setNewPattern(e.target.value)}
                  className="min-h-[48px] flex-1 rounded-xl border px-3 text-sm bg-transparent"
                  style={{ borderColor: "var(--surface-border)" }}
                />
                <input
                  type="text"
                  placeholder="Spoken as (e.g. Pie Mew P D F)"
                  value={newReplacement}
                  onChange={(e) => setNewReplacement(e.target.value)}
                  className="min-h-[48px] flex-1 rounded-xl border px-3 text-sm bg-transparent"
                  style={{ borderColor: "var(--surface-border)" }}
                />
                <button
                  type="button"
                  onClick={addRule}
                  className="min-h-[48px] px-4 rounded-xl bg-amber-600 text-white font-semibold inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4" /> Add
                </button>
              </div>

              <ul className="space-y-2">
                {rules.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between rounded-xl border px-3 py-2 text-sm"
                    style={{ borderColor: "var(--surface-border)" }}
                  >
                    <span>
                      <strong>{r.pattern}</strong> → <span className="opacity-80">{r.replacement}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete rule ${r.pattern}`}
                      onClick={() => onUpdateRules(rules.filter((x) => x.id !== r.id))}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-red-500 hover:bg-red-500/10 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
