"use client";

import React, { useMemo, useRef, useState } from "react";
import { Check, Loader2, Volume2, X } from "lucide-react";
import { previewVoice } from "@/lib/api";
import { VoiceProfile } from "@/types/reader";

interface VoiceSelectorDrawerProps {
  open: boolean;
  onClose: () => void;
  voices: VoiceProfile[];
  selectedVoiceId: string | null;
  onSelectVoice: (voiceId: string | null) => void;
}

export function VoiceSelectorDrawer({
  open,
  onClose,
  voices,
  selectedVoiceId,
  onSelectVoice,
}: VoiceSelectorDrawerProps) {
  const [genderFilter, setGenderFilter] = useState<string>("All");
  const [ageFilter, setAgeFilter] = useState<string>("All");
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const filtered = useMemo(() => {
    return voices.filter((v) => {
      if (genderFilter !== "All" && v.gender !== genderFilter) return false;
      if (ageFilter !== "All" && v.age_group !== ageFilter) return false;
      return true;
    });
  }, [voices, genderFilter, ageFilter]);

  if (!open) return null;

  const handlePreview = async (voiceId: string) => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.src = "";
    }
    setPreviewingId(voiceId);
    try {
      const blob = await previewVoice(voiceId);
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Voice Library Selector"
    >
      <div
        className="w-full max-w-2xl rounded-t-3xl border-t p-5 sm:p-6 shadow-2xl max-h-[85vh] overflow-y-auto safe-bottom"
        style={{
          backgroundColor: "var(--surface-bg)",
          borderColor: "var(--surface-border)",
          color: "var(--surface-text)",
        }}
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-current opacity-20" aria-hidden="true" />
        <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: "var(--surface-border)" }}>
          <div>
            <h2 className="text-lg font-bold">Expanded Voice Library</h2>
            <p className="text-xs opacity-70">Filter by gender &amp; age group, or preview any voice.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Voice Library"
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-amber-500/15"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filters */}
        <div className="my-4 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {["All", "Female", "Male"].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenderFilter(g)}
                className={`min-h-[38px] px-3 rounded-full text-xs font-semibold border ${
                  genderFilter === g ? "bg-amber-600 text-white border-amber-600" : ""
                }`}
                style={{ borderColor: "var(--surface-border)" }}
              >
                {g === "All" ? "All Genders" : g}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["All", "Child", "Young Adult", "Adult", "Senior"].map((age) => (
              <button
                key={age}
                type="button"
                onClick={() => setAgeFilter(age)}
                className={`min-h-[38px] px-3 rounded-full text-xs font-semibold border ${
                  ageFilter === age ? "bg-amber-600 text-white border-amber-600" : ""
                }`}
                style={{ borderColor: "var(--surface-border)" }}
              >
                {age === "All" ? "All Ages" : age}
              </button>
            ))}
          </div>
        </div>

        {/* Auto-select by scenario */}
        <button
          type="button"
          onClick={() => {
            onSelectVoice(null);
            onClose();
          }}
          className={`w-full mb-3 min-h-[48px] rounded-2xl border px-4 py-2 text-left flex items-center justify-between ${
            selectedVoiceId === null ? "border-amber-600 bg-amber-500/10" : ""
          }`}
          style={{ borderColor: selectedVoiceId === null ? "#D97706" : "var(--surface-border)" }}
        >
          <div>
            <p className="font-semibold text-sm">Auto-Cast by Persona &amp; Scenario</p>
            <p className="text-xs opacity-70">Recommended for Kids/Bedtime, Two-Host Debate &amp; Dialogue.</p>
          </div>
          {selectedVoiceId === null && <Check className="w-5 h-5 text-amber-600" />}
        </button>

        {/* Voice List */}
        <ul className="space-y-2.5">
          {filtered.map((v) => {
            const isSelected = selectedVoiceId === v.id;
            return (
              <li
                key={v.id}
                className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition ${
                  isSelected ? "border-amber-600 bg-amber-500/10" : ""
                }`}
                style={{ borderColor: isSelected ? "#D97706" : "var(--surface-border)" }}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectVoice(v.id);
                    onClose();
                  }}
                  className="flex-1 text-left min-h-[48px]"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-sm">{v.name}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400">
                      {v.age_group}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold border opacity-80" style={{ borderColor: "var(--surface-border)" }}>
                      {v.gender} • {v.accent}
                    </span>
                  </div>
                  <p className="text-xs opacity-75 mt-1">{v.style} — {v.description}</p>
                </button>

                <button
                  type="button"
                  onClick={() => handlePreview(v.id)}
                  aria-label={`Preview ${v.name}`}
                  className="min-w-[48px] min-h-[48px] px-3 rounded-xl border flex items-center justify-center gap-1 text-xs font-semibold hover:bg-amber-500/15"
                  style={{ borderColor: "var(--surface-border)" }}
                >
                  {previewingId === v.id ? (
                    <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-amber-600" />
                  )}
                  <span className="hidden sm:inline">3s</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
