"use client";

import React from "react";
import { Loader2, Mic, Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { AudioPlaybackState, PersonaMode, SubScenario } from "@/types/reader";

interface DynamicPillPlayerProps {
  playbackState: AudioPlaybackState;
  speed: number;
  persona: PersonaMode;
  subScenario: SubScenario;
  voiceName: string;
  bufferedRatio: number;
  synthesizingRatio: number;
  progressRatio: number;
  etaMinutes: number;
  onRewind15: () => void;
  onForward15: () => void;
  onTogglePlay: () => void;
  onCycleSpeed: () => void;
  onCyclePersona: () => void;
  onOpenVoiceSelector: () => void;
  onTapToAskVoice: () => void;
}

const PERSONA_LABELS: Record<PersonaMode, string> = {
  study: "Study",
  storytelling: "Story",
  friendly: "Friendly",
};

export function DynamicPillPlayer({
  playbackState,
  speed,
  persona,
  subScenario,
  voiceName,
  bufferedRatio,
  synthesizingRatio,
  progressRatio,
  etaMinutes,
  onRewind15,
  onForward15,
  onTogglePlay,
  onCycleSpeed,
  onCyclePersona,
  onOpenVoiceSelector,
  onTapToAskVoice,
}: DynamicPillPlayerProps) {
  const isPlaying = playbackState === "PLAYING";
  const isBuffering = playbackState === "BUFFERING";

  return (
    <nav
      aria-label="Audio Playback Controls"
      className="fixed bottom-[76px] md:bottom-5 left-1/2 md:left-[calc(50%+112px)] z-30 -translate-x-1/2 w-[94vw] max-w-lg"
    >
      <div
        className="relative overflow-hidden rounded-3xl shadow-2xl backdrop-blur-xl border transition-colors px-3.5 py-2.5"
        style={{
          backgroundColor: "var(--surface-card)",
          borderColor: "var(--surface-border)",
          color: "var(--surface-text)",
        }}
      >
        {/* Top Row: Scenario Chip + ETA + Speed + Tap-to-Ask Mic */}
        <div className="flex items-center justify-between gap-2 pb-2">
          <button
            type="button"
            onClick={onCyclePersona}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize transition hover:opacity-80"
            style={{ backgroundColor: "var(--surface-subtle)" }}
            title="Switch Persona"
          >
            <span>{PERSONA_LABELS[persona]}</span>
            <span>•</span>
            <span className="truncate max-w-[140px]">{subScenario.replace(/_/g, " ")}</span>
            <span className="opacity-60">• {etaMinutes}m</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onTapToAskVoice}
              aria-label="Tap to Ask Voice Question"
              title="Tap-to-Ask Voice Q&A"
              className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center hover:bg-[#FF5A36]/15 text-[#FF5A36] transition"
            >
              <Mic className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCycleSpeed}
              aria-label={`Playback speed ${speed}x`}
              className="min-h-[36px] px-2.5 rounded-full text-xs font-bold tabular-nums border hover:bg-[#FF5A36]/10 transition"
              style={{ borderColor: "var(--surface-border)" }}
            >
              {speed % 1 === 0 ? `${speed}.0x` : `${speed}x`}
            </button>
          </div>
        </div>

        {/* Main Row: Rewind 15s, Coral Play/Pause, Forward 15s, Voice Chip */}
        <div className="flex items-center justify-between gap-2 pb-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRewind15}
              aria-label="Rewind 15 seconds"
              className="min-w-[48px] min-h-[48px] flex flex-col items-center justify-center rounded-full hover:bg-[#FF5A36]/10 active:scale-95 transition"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span className="text-[10px] font-bold leading-none mt-0.5">15</span>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying || isBuffering ? "Pause playback" : "Start playback"}
              className="min-w-[54px] min-h-[54px] px-4 flex items-center justify-center gap-1.5 rounded-full font-semibold text-white shadow-lg active:scale-95 transition"
              style={{ backgroundColor: "#FF5A36" }}
            >
              {isBuffering ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : isPlaying ? (
                <>
                  <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
                  <span className="flex items-center gap-0.5 h-4" aria-hidden="true">
                    <span className="w-0.5 h-3 bg-white rounded-full audio-wave-bar" style={{ animationDelay: "0ms" }} />
                    <span className="w-0.5 h-4 bg-white rounded-full audio-wave-bar" style={{ animationDelay: "150ms" }} />
                    <span className="w-0.5 h-2.5 bg-white rounded-full audio-wave-bar" style={{ animationDelay: "300ms" }} />
                  </span>
                </>
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onForward15}
              aria-label="Forward 15 seconds"
              className="min-w-[48px] min-h-[48px] flex flex-col items-center justify-center rounded-full hover:bg-[#FF5A36]/10 active:scale-95 transition"
            >
              <RotateCw className="w-4 h-4" aria-hidden="true" />
              <span className="text-[10px] font-bold leading-none mt-0.5">15</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenVoiceSelector}
            className="min-h-[44px] max-w-[160px] rounded-2xl border px-3 py-1.5 text-left hover:border-[#FF5A36] transition"
            style={{ borderColor: "var(--surface-border)", backgroundColor: "var(--surface-subtle)" }}
          >
            <div className="text-xs font-bold truncate">{voiceName}</div>
            <div className="text-[10px] opacity-65 truncate">Tap to change voice</div>
          </button>
        </div>

        {/* Dual-layer Buffering & Synthesis Progress Bar */}
        <div
          aria-label="Audio buffering and playback progress"
          className="relative h-1.5 w-full rounded-full overflow-hidden bg-black/10 dark:bg-white/10"
        >
          <div
            className="absolute inset-y-0 left-0 buffer-shimmer transition-all duration-300"
            style={{ width: `${Math.round(synthesizingRatio * 100)}%` }}
          />
          <div
            className="absolute inset-y-0 left-0 bg-[#FF5A36]/40 transition-all duration-300"
            style={{ width: `${Math.round(bufferedRatio * 100)}%` }}
          />
          <div
            className="absolute inset-y-0 left-0 bg-[#FF5A36] transition-all duration-150"
            style={{ width: `${Math.round(progressRatio * 100)}%` }}
          />
        </div>
      </div>
    </nav>
  );
}
