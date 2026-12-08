"use client";

import React from "react";
import { Loader2, Pause, Play, RotateCcw, SlidersHorizontal } from "lucide-react";
import { AudioPlaybackState, PersonaMode, SubScenario } from "@/types/reader";

interface DynamicPillPlayerProps {
  playbackState: AudioPlaybackState;
  speed: number;
  persona: PersonaMode;
  subScenario: SubScenario;
  bufferedRatio: number;
  synthesizingRatio: number;
  progressRatio: number;
  etaMinutes: number;
  onRewind15: () => void;
  onTogglePlay: () => void;
  onCycleSpeed: () => void;
  onCyclePersona: () => void;
  onOpenSettings: () => void;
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
  bufferedRatio,
  synthesizingRatio,
  progressRatio,
  etaMinutes,
  onRewind15,
  onTogglePlay,
  onCycleSpeed,
  onCyclePersona,
  onOpenSettings,
}: DynamicPillPlayerProps) {
  const isPlaying = playbackState === "PLAYING";
  const isBuffering = playbackState === "BUFFERING";

  return (
    <nav
      aria-label="Audio Playback Controls"
      className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 w-[94vw] max-w-xl"
    >
      {/* ETA badge */}
      <div className="flex justify-center mb-1">
        <span
          className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold backdrop-blur-md border opacity-85"
          style={{
            backgroundColor: "var(--surface-card)",
            borderColor: "var(--surface-border)",
            color: "var(--surface-text)",
          }}
        >
          {subScenario.replace(/_/g, " ")} • {etaMinutes}m left
        </span>
      </div>

      <div
        className="relative overflow-hidden rounded-full shadow-2xl backdrop-blur-xl border transition-colors"
        style={{
          backgroundColor: "var(--surface-card)",
          borderColor: "var(--surface-border)",
          color: "var(--surface-text)",
        }}
      >
        {/* Dual-layer Buffering & Synthesis Progress Bar along top edge */}
        <div
          aria-label="Audio buffering and playback progress"
          className="absolute top-0 inset-x-4 h-1 rounded-full overflow-hidden bg-black/10 dark:bg-white/10"
        >
          {/* Shimmer fill for background synthesis ahead of playhead */}
          <div
            className="absolute inset-y-0 left-0 buffer-shimmer transition-all duration-300"
            style={{ width: `${Math.round(synthesizingRatio * 100)}%` }}
          />
          {/* Solid fill for buffered playable audio */}
          <div
            className="absolute inset-y-0 left-0 bg-amber-500/45 transition-all duration-300"
            style={{ width: `${Math.round(bufferedRatio * 100)}%` }}
          />
          {/* Active playhead position */}
          <div
            className="absolute inset-y-0 left-0 bg-amber-600 transition-all duration-150"
            style={{ width: `${Math.round(progressRatio * 100)}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 pt-2.5">
          {/* 1. Rewind 15s */}
          <button
            type="button"
            onClick={onRewind15}
            aria-label="Rewind 15 seconds"
            title="Rewind 15s (Left Arrow)"
            className="min-w-[48px] min-h-[48px] flex flex-col items-center justify-center rounded-full hover:bg-amber-500/15 active:scale-95 transition"
          >
            <RotateCcw className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] font-semibold leading-none mt-0.5">15s</span>
          </button>

          {/* 2. Play / Pause with animated waveform */}
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying || isBuffering ? "Pause playback" : "Start playback"}
            title="Play / Pause (Space)"
            className="min-w-[64px] min-h-[48px] px-4 flex items-center justify-center gap-2 rounded-full font-semibold text-white shadow-md active:scale-95 transition"
            style={{ backgroundColor: "#D97706" }}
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

          {/* 3. Speed Toggle (0.5x - 3.5x) */}
          <button
            type="button"
            onClick={onCycleSpeed}
            aria-label={`Playback speed ${speed.toFixed(2)}x. Tap to change`}
            title="Cycle Speed (Up / Down Arrows)"
            className="min-w-[54px] min-h-[48px] px-2.5 flex items-center justify-center rounded-full text-sm font-bold hover:bg-amber-500/15 active:scale-95 transition tabular-nums"
          >
            {speed % 1 === 0 ? `${speed}.0x` : `${speed}x`}
          </button>

          {/* 4. Persona Mode Switcher */}
          <button
            type="button"
            onClick={onCyclePersona}
            aria-label={`Voice persona ${PERSONA_LABELS[persona]}. Tap to switch`}
            title="Switch Persona (Study / Storytelling / Friendly)"
            className="min-w-[78px] min-h-[48px] px-3 flex items-center justify-center rounded-full text-xs sm:text-sm font-semibold border hover:bg-amber-500/15 active:scale-95 transition"
            style={{ borderColor: "var(--surface-border)" }}
          >
            {PERSONA_LABELS[persona]}
          </button>

          {/* Secondary Drawer Trigger: Aa / Audio */}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Aa and Audio Settings"
            title="Typography, Scenarios, Voices, Soundscapes & Sleep Timer"
            className="min-w-[56px] min-h-[48px] px-3 flex items-center justify-center gap-1 rounded-full text-xs sm:text-sm font-semibold hover:bg-amber-500/15 active:scale-95 transition"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Aa</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
