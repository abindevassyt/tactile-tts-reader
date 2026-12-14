"use client";

import React, { useState } from "react";
import { BookOpen, Sparkles, X } from "lucide-react";
import { PersonaMode, SubScenario } from "@/types/reader";

interface ScenarioPickerModalProps {
  open: boolean;
  documentTitle: string;
  initialPersona: PersonaMode;
  initialScenario: SubScenario;
  onConfirm: (persona: PersonaMode, subScenario: SubScenario) => void;
  onClose: () => void;
}

const OPTIONS: Record<PersonaMode, { id: SubScenario; label: string; desc: string }[]> = {
  study: [
    { id: "classroom_lecture", label: "Classroom Lecture", desc: "Clear professor cadence + section chimes" },
    { id: "two_host_debate", label: "Two-Host AI Debate", desc: "Converts text into 2-voice debate" },
    { id: "short_bullets", label: "Short Bullets & Flashcards", desc: "Key takeaways with retention pauses" },
    { id: "mock_oral_exam", label: "Mock Oral Exam", desc: "Asks spoken comprehension questions" },
    { id: "exam_cram", label: "Exam Cram", desc: "Brisk high-retention academic pace" },
  ],
  storytelling: [
    { id: "romance", label: "Romance & Drama", desc: "Soft emotional inflection & dialogue" },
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

export function ScenarioPickerModal({
  open,
  documentTitle,
  initialPersona,
  initialScenario,
  onConfirm,
  onClose,
}: ScenarioPickerModalProps) {
  const [persona, setPersona] = useState<PersonaMode>(initialPersona);
  const [subScenario, setSubScenario] = useState<SubScenario>(initialScenario);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Choose Listening Scenario"
    >
      <div
        className="w-full max-w-lg rounded-3xl border p-5 sm:p-6 shadow-2xl space-y-4 max-h-[88vh] overflow-y-auto"
        style={{
          backgroundColor: "var(--surface-bg)",
          borderColor: "var(--surface-border)",
          color: "var(--surface-text)",
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF5A36] flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> Document Ready
            </p>
            <h2 className="text-lg font-bold mt-0.5">Choose Listening Scenario</h2>
            <p className="text-xs opacity-70 truncate max-w-xs">{documentTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Skip scenario selection"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-[#FF5A36]/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(["study", "storytelling", "friendly"] as PersonaMode[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setPersona(p);
                setSubScenario(OPTIONS[p][0].id);
              }}
              className={`min-h-[42px] rounded-xl border text-xs font-bold capitalize transition ${
                persona === p
                  ? "bg-[#1E1E24] text-white border-[#1E1E24] dark:bg-white dark:text-black"
                  : ""
              }`}
              style={{ borderColor: persona === p ? undefined : "var(--surface-border)" }}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 gap-2">
          {OPTIONS[persona].map((opt) => {
            const active = subScenario === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSubScenario(opt.id)}
                className={`rounded-2xl border p-3 text-left transition ${
                  active ? "border-[#FF5A36] ring-2 ring-[#FF5A36]/25" : ""
                }`}
                style={{
                  backgroundColor: "var(--surface-card)",
                  borderColor: active ? "#FF5A36" : "var(--surface-border)",
                }}
              >
                <p className="font-bold text-xs">{opt.label}</p>
                <p className="text-[11px] opacity-70 mt-0.5">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onConfirm(persona, subScenario)}
          className="min-h-[48px] w-full rounded-xl bg-[#FF5A36] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-md"
        >
          <BookOpen className="w-4 h-4" /> Start Reading with Scenario
        </button>
      </div>
    </div>
  );
}
