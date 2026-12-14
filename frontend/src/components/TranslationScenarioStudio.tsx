"use client";

import React, { useRef, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  Languages,
  Loader2,
  Mic,
  Play,
  Plus,
  Radio,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import {
  cloneVoiceApi,
  previewVoice,
  SUPPORTED_LANGUAGES,
  translateTextApi,
} from "@/lib/api";
import {
  ParsedDocument,
  PersonaMode,
  ReaderSettings,
  SubScenario,
  VoiceProfile,
} from "@/types/reader";

interface TranslationScenarioStudioProps {
  view?: "translate" | "scenarios" | "both";
  doc: ParsedDocument | null;
  persona: PersonaMode;
  settings: ReaderSettings;
  voices: VoiceProfile[];
  onChangePersona: (p: PersonaMode) => void;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  onVoiceAdded: (v: VoiceProfile) => void;
  onGeneratePodcast: () => void;
  onStartShadowPlayback: (original: string, translated: string, targetLang: string) => void;
}

const SCENARIO_PRESETS: Record<
  PersonaMode,
  { id: SubScenario; label: string; desc: string; badge?: string }[]
> = {
  study: [
    { id: "classroom_lecture", label: "Classroom Lecture", desc: "Clear professor cadence + section chimes" },
    { id: "two_host_debate", label: "Two-Host AI Debate", desc: "Converts text into 2-voice debate", badge: "AI" },
    { id: "short_bullets", label: "Short Bullets & Flashcards", desc: "Key points with retention pauses", badge: "AI" },
    { id: "mock_oral_exam", label: "Mock Oral Exam", desc: "Asks spoken comprehension questions", badge: "Mic" },
    { id: "exam_cram", label: "Exam Cram", desc: "Brisk high-retention academic pace" },
  ],
  storytelling: [
    { id: "romance", label: "Romance & Drama", desc: "Soft emotional inflection • Elena & Diego" },
    { id: "psychological_thriller", label: "Psychological Thriller", desc: "Tense whispers & lower pitch" },
    { id: "dark_mystery", label: "Dark Mystery", desc: "Deep, unhurried noir narration" },
    { id: "kids_bedtime", label: "Kids & Bedtime", desc: "Young Boy/Girl voices + bedtime fade" },
  ],
  friendly: [
    { id: "friend_to_friend", label: "Friend-to-Friend", desc: "Upbeat conversational cadence (1.08x)" },
    { id: "morning_briefing", label: "Morning Briefing", desc: "Crisp summary for news & essays" },
    { id: "life_advice", label: "Life Advice / Podcaster", desc: "Warm empathetic pacing (0.95x)" },
    { id: "casual_podcast", label: "Casual Podcast", desc: "Energetic British host tone" },
  ],
};

export function TranslationScenarioStudio({
  view = "both",
  doc,
  persona,
  settings,
  voices,
  onChangePersona,
  onUpdateSettings,
  onVoiceAdded,
  onGeneratePodcast,
  onStartShadowPlayback,
}: TranslationScenarioStudioProps) {
  const samplePassage =
    doc?.chapters?.[0]?.blocks?.find((b) => b.type === "paragraph")?.raw_text ||
    "In every story, there is a moment of truth when the hero must decide.";

  const [sourceText, setSourceText] = useState(samplePassage);
  const [translatedText, setTranslatedText] = useState("");
  const [translating, setTranslating] = useState(false);
  const [localizedVoice, setLocalizedVoice] = useState("");
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [ageFilter, setAgeFilter] = useState<string>("All");
  const [genderFilter, setGenderFilter] = useState<string>("All");

  // Voice Clone Modal state
  const [cloneOpen, setCloneOpen] = useState(false);
  const [cloneName, setCloneName] = useState("");
  const [cloneGender, setCloneGender] = useState("Female");
  const [cloneAge, setCloneAge] = useState("Adult");
  const [isRecording, setIsRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const handleTranslate = async () => {
    setTranslating(true);
    try {
      const res = await translateTextApi(sourceText, "en", settings.targetLang);
      setTranslatedText(res.translated_text);
      setLocalizedVoice(res.localized_voice_id);
    } finally {
      setTranslating(false);
    }
  };

  const handleAudition = async (voiceId: string) => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.src = "";
    }
    setPreviewingId(voiceId);
    try {
      const blob = await previewVoice(voiceId, settings.subScenario);
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      previewAudioRef.current = audio;
      audio.onended = () => {
        setPreviewingId(null);
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => setPreviewingId(null);
      await audio.play();
    } catch {
      setPreviewingId(null);
    }
  };

  const toggleCloneRecord = async () => {
    if (isRecording && mediaRecRef.current) {
      mediaRecRef.current.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => chunksRef.current.push(e.data);
      rec.onstop = () => {
        setRecordedBlob(new Blob(chunksRef.current, { type: "audio/webm" }));
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start();
      mediaRecRef.current = rec;
      setIsRecording(true);
    } catch {
      alert("Microphone permission is needed to record a 15-30s voice sample.");
    }
  };

  const submitClone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordedBlob) return;
    const profile = await cloneVoiceApi(
      cloneName.trim() || "Parent / Teacher Voice",
      cloneGender,
      cloneAge,
      "Warm",
      recordedBlob
    );
    onVoiceAdded(profile);
    onUpdateSettings({ selectedVoiceId: profile.id });
    setCloneOpen(false);
    setCloneName("");
    setRecordedBlob(null);
  };

  const filteredVoices = voices.filter((v) => {
    if (ageFilter !== "All" && v.age_group !== ageFilter) return false;
    if (genderFilter !== "All" && v.gender !== genderFilter) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-8 pt-6 pb-40 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          {view === "translate" ? (
            <>
              <Languages className="w-6 h-6 text-[#FF5A36]" />
              Translation &amp; Bilingual Studio
            </>
          ) : view === "scenarios" ? (
            <>
              <Sparkles className="w-6 h-6 text-[#FF5A36]" />
              Scenarios &amp; Voice Studio
            </>
          ) : (
            <>
              <Languages className="w-6 h-6 text-[#FF5A36]" />
              Translation &amp; Scenario Studio
            </>
          )}
        </h1>
        {view !== "translate" && (
          <button
            type="button"
            onClick={onGeneratePodcast}
            className="min-h-[40px] px-3.5 rounded-full bg-[#FF5A36]/12 text-[#FF5A36] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#FF5A36]/20"
          >
            <Radio className="w-4 h-4" /> Dual-Host AI Podcast
          </button>
        )}
      </div>

      {/* Bilingual Translation Split Card */}
      {view !== "scenarios" && (
      <section
        className="rounded-3xl border p-4 sm:p-5 space-y-3"
        style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="px-2.5 py-1 rounded-full border" style={{ borderColor: "var(--surface-border)" }}>
              Original: English
            </span>
            <ArrowLeftRight className="w-4 h-4 opacity-50" />
            <select
              aria-label="Target language"
              value={settings.targetLang}
              onChange={(e) => onUpdateSettings({ targetLang: e.target.value })}
              className="rounded-full border px-3 py-1 text-xs font-semibold bg-transparent"
              style={{ borderColor: "var(--surface-border)" }}
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="text-black">
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleTranslate}
            disabled={translating}
            className="min-h-[38px] px-4 rounded-full bg-[#FF5A36] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {translating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Translate
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          <div className="rounded-2xl border p-3 space-y-1.5" style={{ borderColor: "var(--surface-border)" }}>
            <p className="text-[11px] font-semibold opacity-65">Original Text (English)</p>
            <textarea
              rows={3}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              className="w-full text-sm bg-transparent resize-none focus:outline-none"
            />
          </div>

          <div className="rounded-2xl border p-3 space-y-2" style={{ borderColor: "var(--surface-border)", backgroundColor: "var(--surface-subtle)" }}>
            <p className="text-[11px] font-semibold opacity-65">
              Translated Text ({SUPPORTED_LANGUAGES.find((l) => l.code === settings.targetLang)?.label})
            </p>
            <p className="text-sm min-h-[60px]">
              {translatedText || "Tap Translate to preview localized Neural TTS output."}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                <Check className="w-3 h-3" /> Neural TTS Ready • Word-Synced {localizedVoice ? `(${localizedVoice})` : ""}
              </span>
              {translatedText && (
                <button
                  type="button"
                  onClick={() => onStartShadowPlayback(sourceText, translatedText, settings.targetLang)}
                  className="px-3 py-1 rounded-full bg-[#FF5A36] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Play className="w-3 h-3 fill-current" /> Shadow Read
                </button>
              )}
            </div>
          </div>
        </div>

        <label className="flex items-center justify-between pt-1 text-xs font-medium cursor-pointer">
          <span>Bilingual Shadow Mode (speaks original sentence, then translated sentence)</span>
          <input
            type="checkbox"
            checked={settings.shadowMode}
            onChange={(e) => onUpdateSettings({ shadowMode: e.target.checked })}
            className="accent-[#FF5A36] w-4 h-4"
          />
        </label>
      </section>
      )}

      {/* Scenario & Sub-Mode Presets */}
      {view !== "translate" && (
      <>
      <section className="space-y-3">
        <h2 className="text-base font-bold">Scenario &amp; Sub-Mode Presets</h2>
        <div className="flex gap-2">
          {(["study", "storytelling", "friendly"] as PersonaMode[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                onChangePersona(p);
                onUpdateSettings({ subScenario: SCENARIO_PRESETS[p][0].id });
              }}
              className={`min-h-[40px] px-4 rounded-full text-xs font-bold capitalize border transition ${
                persona === p ? "bg-[#1E1E24] text-white border-[#1E1E24] dark:bg-white dark:text-black" : ""
              }`}
              style={{ borderColor: persona === p ? undefined : "var(--surface-border)" }}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 gap-2.5">
          {SCENARIO_PRESETS[persona].map((sc) => {
            const active = settings.subScenario === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onUpdateSettings({ subScenario: sc.id })}
                className={`rounded-2xl border p-3.5 text-left transition ${
                  active ? "border-[#FF5A36] ring-2 ring-[#FF5A36]/25" : ""
                }`}
                style={{
                  backgroundColor: "var(--surface-card)",
                  borderColor: active ? "#FF5A36" : "var(--surface-border)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm">{sc.label}</span>
                  {sc.badge && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FF5A36]/15 text-[#FF5A36]">
                      {sc.badge}
                    </span>
                  )}
                </div>
                <p className="text-xs opacity-70 mt-0.5">{sc.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Voice Selection + Tone Micro-Sliders + Custom Clone */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">Voice Selection ({filteredVoices.length})</h2>
          <button
            type="button"
            onClick={() => setCloneOpen(true)}
            className="min-h-[38px] px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1 hover:border-[#FF5A36]"
            style={{ borderColor: "var(--surface-border)" }}
          >
            <Plus className="w-3.5 h-3.5 text-[#FF5A36]" /> Custom Voice Clone
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {["All", "Child", "Young Adult", "Adult", "Senior"].map((age) => (
            <button
              key={age}
              type="button"
              onClick={() => setAgeFilter(age)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${
                ageFilter === age ? "bg-[#FF5A36] text-white border-[#FF5A36]" : ""
              }`}
              style={{ borderColor: "var(--surface-border)" }}
            >
              {age}
            </button>
          ))}
          {["All", "Female", "Male"].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGenderFilter(g)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${
                genderFilter === g ? "bg-[#1E1E24] text-white border-[#1E1E24]" : ""
              }`}
              style={{ borderColor: "var(--surface-border)" }}
            >
              {g === "All" ? "Any Gender" : g}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {filteredVoices.map((v) => {
            const selected = settings.selectedVoiceId === v.id;
            return (
              <div
                key={v.id}
                className={`rounded-2xl border p-3 flex flex-col justify-between gap-2 ${
                  selected ? "border-[#FF5A36] ring-2 ring-[#FF5A36]/25" : ""
                }`}
                style={{
                  backgroundColor: "var(--surface-card)",
                  borderColor: selected ? "#FF5A36" : "var(--surface-border)",
                }}
              >
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ selectedVoiceId: v.id })}
                  className="text-left space-y-1"
                >
                  <p className="font-bold text-xs truncate">{v.name}</p>
                  <p className="text-[10px] opacity-65">
                    {v.age_group} • {v.gender}
                  </p>
                  <p className="text-[10px] opacity-75 line-clamp-2">{v.style}</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleAudition(v.id)}
                  className="min-h-[34px] w-full rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#FF5A36]/10"
                  style={{ borderColor: "var(--surface-border)" }}
                >
                  {previewingId === v.id ? (
                    <Loader2 className="w-3 h-3 animate-spin text-[#FF5A36]" />
                  ) : (
                    <Volume2 className="w-3 h-3 text-[#FF5A36]" />
                  )}
                  Play Sample
                </button>
              </div>
            );
          })}
        </div>

        {/* Vocal Tone Micro-Sliders */}
        <div
          className="rounded-2xl border p-4 grid sm:grid-cols-3 gap-4"
          style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
        >
          <label className="text-xs space-y-1">
            <span className="flex justify-between font-semibold">
              <span>Warmth</span>
              <span>{Math.round(settings.tone.warmth * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.tone.warmth}
              onChange={(e) =>
                onUpdateSettings({ tone: { ...settings.tone, warmth: Number(e.target.value) } })
              }
              className="w-full accent-[#FF5A36]"
            />
          </label>
          <label className="text-xs space-y-1">
            <span className="flex justify-between font-semibold">
              <span>Pitch Offset</span>
              <span>{settings.tone.pitchOffsetHz >= 0 ? `+${settings.tone.pitchOffsetHz}` : settings.tone.pitchOffsetHz}Hz</span>
            </span>
            <input
              type="range"
              min={-15}
              max={15}
              step={1}
              value={settings.tone.pitchOffsetHz}
              onChange={(e) =>
                onUpdateSettings({ tone: { ...settings.tone, pitchOffsetHz: Number(e.target.value) } })
              }
              className="w-full accent-[#FF5A36]"
            />
          </label>
          <label className="text-xs space-y-1">
            <span className="flex justify-between font-semibold">
              <span>Enunciation Clarity</span>
              <span>{Math.round(settings.tone.enunciationClarity * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.tone.enunciationClarity}
              onChange={(e) =>
                onUpdateSettings({
                  tone: { ...settings.tone, enunciationClarity: Number(e.target.value) },
                })
              }
              className="w-full accent-[#FF5A36]"
            />
          </label>
        </div>
      </section>
      </>
      )}

      {/* Custom Voice Clone Modal */}
      {cloneOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Custom Voice Clone Studio"
        >
          <form
            onSubmit={submitClone}
            className="w-full max-w-md rounded-3xl border p-6 shadow-2xl space-y-4"
            style={{
              backgroundColor: "var(--surface-bg)",
              borderColor: "var(--surface-border)",
              color: "var(--surface-text)",
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg">Custom Voice Clone (15–30s)</h3>
              <button type="button" onClick={() => setCloneOpen(false)} aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs opacity-75">
              Record or upload a 15–30 second sample (e.g. Parent or Teacher voice) for personalized narration.
            </p>
            <input
              type="text"
              required
              placeholder="Voice Name (e.g. Mom's Bedtime Voice)"
              value={cloneName}
              onChange={(e) => setCloneName(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border px-3 text-sm bg-transparent"
              style={{ borderColor: "var(--surface-border)" }}
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={cloneGender}
                onChange={(e) => setCloneGender(e.target.value)}
                className="min-h-[44px] rounded-xl border px-3 text-xs bg-transparent"
                style={{ borderColor: "var(--surface-border)" }}
              >
                <option value="Female" className="text-black">Female</option>
                <option value="Male" className="text-black">Male</option>
              </select>
              <select
                value={cloneAge}
                onChange={(e) => setCloneAge(e.target.value)}
                className="min-h-[44px] rounded-xl border px-3 text-xs bg-transparent"
                style={{ borderColor: "var(--surface-border)" }}
              >
                <option value="Adult" className="text-black">Adult</option>
                <option value="Young Adult" className="text-black">Young Adult</option>
                <option value="Senior" className="text-black">Senior</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleCloneRecord}
                className={`min-h-[46px] flex-1 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                  isRecording ? "bg-red-600 text-white border-red-600" : ""
                }`}
                style={{ borderColor: "var(--surface-border)" }}
              >
                {isRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#FF5A36]" />}
                {isRecording ? "Stop Recording" : recordedBlob ? "Sample Recorded ✓" : "Record Sample"}
              </button>
              <label
                className="min-h-[46px] px-4 rounded-xl border text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
                style={{ borderColor: "var(--surface-border)" }}
              >
                Upload Audio
                <input
                  type="file"
                  accept="audio/*"
                  className="sr-only"
                  onChange={(e) => e.target.files?.[0] && setRecordedBlob(e.target.files[0])}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={!recordedBlob}
              className="min-h-[48px] w-full rounded-xl bg-[#FF5A36] text-white font-semibold text-sm disabled:opacity-40"
            >
              Create Cloned Voice
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
