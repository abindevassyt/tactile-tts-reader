"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { getApiBase } from "@/lib/api";
import { ambientEngine } from "@/lib/ambientAudio";
import {
  cacheAudioSegment,
  getCachedAudioSegment,
  recordWordsRead,
  saveReadingProgress,
} from "@/lib/storage";
import {
  AmbientMixerConfig,
  AudioPlaybackState,
  ContentBlock,
  NonProseAction,
  ParsedDocument,
  PersonaMode,
  PronunciationRule,
  SleepTimerMode,
  SmartSkipRules,
  SubScenario,
  VoiceToneSettings,
} from "@/types/reader";

export interface FlattenedWord {
  wordIndex: number;
  text: string;
  chapterIndex: number;
  blockIndex: number;
  blockId: string;
  sentenceId: string;
  isDialogue: boolean;
}

interface WordTimestampEvent {
  word: string;
  index: number;
  start_ms: number;
  end_ms: number;
  speaker: string;
}

interface StreamChunk {
  type: "chime" | "audio" | "fallback_webspeech" | "done";
  audio_b64?: string;
  mime?: string;
  speaker?: string;
  text?: string;
  timestamps?: WordTimestampEvent[];
  pause_after_ms?: number;
}

function applyRulesClient(text: string, rules: PronunciationRule[]): string {
  let out = text;
  for (const r of rules) {
    if (!r.pattern) continue;
    try {
      const flags = r.case_sensitive ? "g" : "gi";
      const re = r.is_regex
        ? new RegExp(r.pattern, flags)
        : new RegExp(`\\b${r.pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, flags);
      out = out.replace(re, r.replacement);
    } catch {}
  }
  return out;
}

export function useTtsPlayer(
  doc: ParsedDocument | null,
  persona: PersonaMode,
  subScenario: SubScenario,
  voiceId: string | null,
  tone: VoiceToneSettings,
  speed: number,
  dialogueMode: boolean,
  pronunciationRules: PronunciationRule[],
  blockActions: Record<string, NonProseAction>,
  smartSkip: SmartSkipRules,
  mixer: AmbientMixerConfig,
  playAmbientWhilePaused: boolean,
  sleepTimer: SleepTimerMode,
  onSleepTimerDone?: () => void,
  onOralExamPrompt?: (passage: string) => void
) {
  const [playbackState, setPlaybackState] = useState<AudioPlaybackState>("IDLE");
  const [activeWordIndex, setActiveWordIndex] = useState<number>(0);
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>("Ready to read");
  const [bufferedBlockIdx, setBufferedBlockIdx] = useState<number>(0);
  const [synthesizingBlockIdx, setSynthesizingBlockIdx] = useState<number>(0);

  const isPlaying = playbackState === "PLAYING" || playbackState === "BUFFERING";

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stateRef = useRef<AudioPlaybackState>("IDLE");
  const sessionTokenRef = useRef<number>(0);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const currentChapterIdxRef = useRef<number>(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  // Unlock Web Audio AudioContext on first user pointerdown gesture (iOS Safari fix)
  useEffect(() => {
    const unlock = () => ambientEngine.unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true, passive: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  const setCoordinatorState = useCallback(
    (next: AudioPlaybackState) => {
      stateRef.current = next;
      setPlaybackState(next);

      if (next === "PLAYING") {
        ambientEngine.setSpeechDucking(true);
        ambientEngine.resumeFromCoordinator(mixer);
      } else if (next === "PAUSED" || next === "IDLE" || next === "ENDED") {
        ambientEngine.pauseWithFade(playAmbientWhilePaused);
      }

      if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
        navigator.mediaSession.playbackState =
          next === "PLAYING" || next === "BUFFERING"
            ? "playing"
            : next === "PAUSED"
            ? "paused"
            : "none";
      }
    },
    [mixer, playAmbientWhilePaused]
  );

  // Screen Wake Lock during active karaoke playback
  useEffect(() => {
    const active = playbackState === "PLAYING" || playbackState === "BUFFERING";
    if (active && typeof navigator !== "undefined" && "wakeLock" in navigator) {
      (navigator as unknown as { wakeLock: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock
        .request("screen")
        .then((wl) => {
          wakeLockRef.current = wl;
        })
        .catch(() => {});
    } else if (!active && wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, [playbackState]);

  const { flatWords, playableBlocks } = useMemo(() => {
    const words: FlattenedWord[] = [];
    const blocks: {
      chapterIndex: number;
      blockIndex: number;
      block: ContentBlock;
      startWordIdx: number;
      endWordIdx: number;
    }[] = [];
    if (!doc) return { flatWords: words, playableBlocks: blocks };

    let globalIdx = 0;
    doc.chapters.forEach((ch, cIdx) => {
      ch.blocks.forEach((blk, bIdx) => {
        const action = blockActions[blk.id] ?? blk.non_prose_action;
        if ((blk.type === "table" || blk.type === "code") && smartSkip.skipTables) return;
        if ((blk.type === "table" || blk.type === "code") && action === "skip") return;

        const startWordIdx = globalIdx;
        blk.sentences.forEach((sent) => {
          sent.words.forEach((w) => {
            words.push({
              wordIndex: globalIdx,
              text: w.text,
              chapterIndex: cIdx,
              blockIndex: bIdx,
              blockId: blk.id,
              sentenceId: sent.id,
              isDialogue: Boolean(w.is_dialogue || sent.is_dialogue),
            });
            globalIdx++;
          });
        });
        if (globalIdx > startWordIdx) {
          blocks.push({
            chapterIndex: cIdx,
            blockIndex: bIdx,
            block: blk,
            startWordIdx,
            endWordIdx: globalIdx - 1,
          });
        }
      });
    });
    return { flatWords: words, playableBlocks: blocks };
  }, [doc, blockActions, smartSkip.skipTables]);

  const flushAndCancelAudio = useCallback(
    (nextState: AudioPlaybackState = "PAUSED") => {
      sessionTokenRef.current += 1;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      if (typeof window !== "undefined" && Capacitor.isNativePlatform()) {
        import("@capacitor-community/text-to-speech")
          .then(({ TextToSpeech }) => TextToSpeech.stop())
          .catch(() => {});
      }
      setCoordinatorState(nextState);
    },
    [setCoordinatorState]
  );

  const playWithWebSpeechFallback = useCallback(
    (
      text: string,
      startWordIdx: number,
      wordCount: number,
      token: number,
      progressInDoc: number,
      onComplete: () => void
    ) => {
      const processed = applyRulesClient(text, pronunciationRules);
      // Kids & Bedtime gradual wind-down near chapter end
      const bedtimeFactor = subScenario === "kids_bedtime" && progressInDoc > 0.7 ? 0.85 : 1.0;
      const rate = Math.min(3.5, Math.max(0.5, speedRef.current * bedtimeFactor));
      const pitch =
        persona === "storytelling" ? 1.04 : persona === "friendly" ? 1.02 : 1.0;

      if (typeof window !== "undefined" && Capacitor.isNativePlatform()) {
        const estTotalMs = Math.max(400, (wordCount * 340) / rate);
        const startedAt = performance.now();
        const tick = () => {
          if (sessionTokenRef.current !== token || stateRef.current !== "PLAYING") return;
          const elapsed = performance.now() - startedAt;
          const ratio = Math.min(0.99, elapsed / estTotalMs);
          setActiveWordIndex(startWordIdx + Math.floor(ratio * wordCount));
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);

        import("@capacitor-community/text-to-speech")
          .then(({ TextToSpeech }) =>
            TextToSpeech.speak({
              text: processed,
              lang: "en-US",
              rate,
              pitch,
              volume: subScenario === "kids_bedtime" && progressInDoc > 0.75 ? 0.75 : 1.0,
              category: "ambient",
            })
          )
          .then(() => {
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
            if (sessionTokenRef.current === token && stateRef.current === "PLAYING") onComplete();
          })
          .catch(() => {
            setStatusMessage("Visual pacing (no TTS engine installed on device)");
            const remainingMs = Math.max(250, estTotalMs - (performance.now() - startedAt));
            setTimeout(() => {
              if (rafRef.current) cancelAnimationFrame(rafRef.current);
              if (sessionTokenRef.current === token && stateRef.current === "PLAYING") onComplete();
            }, remainingMs);
          });
        return;
      }

      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        onComplete();
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(processed);
      utter.rate = rate;
      utter.pitch = pitch;

      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        const english = voices.filter((v) => v.lang.startsWith("en"));
        if (english.length > 0) {
          const idx = persona === "storytelling" ? Math.min(1, english.length - 1) : 0;
          utter.voice = english[idx];
        }
      }

      let currentOffset = 0;
      const tokens = processed.split(/\s+/);

      utter.onboundary = (event) => {
        if (sessionTokenRef.current !== token) return;
        if (event.name === "word") {
          const charIdx = event.charIndex;
          let acc = 0;
          for (let i = 0; i < tokens.length; i++) {
            if (charIdx <= acc + tokens[i].length) {
              currentOffset = Math.min(wordCount - 1, i);
              setActiveWordIndex(startWordIdx + currentOffset);
              break;
            }
            acc += tokens[i].length + 1;
          }
        }
      };

      const estTotalMs = Math.max(400, (wordCount * 340) / rate);
      const startedAt = performance.now();
      const tick = () => {
        if (sessionTokenRef.current !== token || stateRef.current !== "PLAYING") return;
        const elapsed = performance.now() - startedAt;
        if (currentOffset === 0 && elapsed > 250) {
          const ratio = Math.min(0.99, elapsed / estTotalMs);
          setActiveWordIndex(startWordIdx + Math.floor(ratio * wordCount));
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);

      utter.onend = () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        if (sessionTokenRef.current === token && stateRef.current === "PLAYING") onComplete();
      };
      utter.onerror = () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        if (sessionTokenRef.current === token && stateRef.current === "PLAYING") onComplete();
      };

      window.speechSynthesis.speak(utter);
    },
    [persona, pronunciationRules, subScenario]
  );

  const playAudioBlobWithTimestamps = useCallback(
    (
      b64: string,
      mime: string,
      timestamps: WordTimestampEvent[],
      startWordIdx: number,
      token: number,
      volume = 1.0
    ) =>
      new Promise<void>((resolve) => {
        if (sessionTokenRef.current !== token) return resolve();
        const byteChars = atob(b64);
        const bytes = new Uint8Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) {
          bytes[i] = byteChars.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mime });
        const url = URL.createObjectURL(blob);
        const audio = audioRef.current || new Audio();
        audioRef.current = audio;
        audio.src = url;
        audio.volume = volume;
        audio.playbackRate = 1.0;

        const syncLoop = () => {
          if (sessionTokenRef.current !== token || audio.paused) return;
          const currentMs = audio.currentTime * 1000;
          for (let i = timestamps.length - 1; i >= 0; i--) {
            if (currentMs >= timestamps[i].start_ms) {
              setActiveWordIndex(startWordIdx + timestamps[i].index);
              break;
            }
          }
          rafRef.current = requestAnimationFrame(syncLoop);
        };

        audio.onplay = () => {
          if (sessionTokenRef.current !== token) {
            audio.pause();
            return;
          }
          setCoordinatorState("PLAYING");
          rafRef.current = requestAnimationFrame(syncLoop);
        };
        audio.onended = () => {
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
          URL.revokeObjectURL(url);
          resolve();
        };
        audio.onerror = () => {
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
          URL.revokeObjectURL(url);
          resolve();
        };
        audio.play().catch(() => resolve());
      }),
    [setCoordinatorState]
  );

  const buildCacheKey = useCallback(
    (blockId: string, offset: number) =>
      `${doc?.metadata.id}:${blockId}:${persona}:${subScenario}:${voiceId || "auto"}:${tone.pitchOffsetHz}:${speed}:${dialogueMode}:${smartSkip.skipCitations}:${smartSkip.skipUrls}:${smartSkip.skipParentheticals}:${smartSkip.skipMath}:${offset}`,
    [doc?.metadata.id, persona, subScenario, voiceId, tone.pitchOffsetHz, speed, dialogueMode, smartSkip]
  );

  const playBlockAt = useCallback(
    async (blockQueueIdx: number, wordOffsetInBlock = 0, token = sessionTokenRef.current) => {
      if (sessionTokenRef.current !== token) return;

      if (!doc || blockQueueIdx >= playableBlocks.length) {
        flushAndCancelAudio("ENDED");
        setStatusMessage("Finished reading document");
        return;
      }

      const item = playableBlocks[blockQueueIdx];
      const { block, startWordIdx, endWordIdx, chapterIndex, blockIndex } = item;

      if (
        sleepTimer === "end_of_chapter" &&
        blockQueueIdx > 0 &&
        chapterIndex !== currentChapterIdxRef.current
      ) {
        flushAndCancelAudio("PAUSED");
        setStatusMessage("Sleep timer paused at end of chapter");
        onSleepTimerDone?.();
        return;
      }

      // Interactive Mock Oral Exam trigger at section transitions
      if (
        subScenario === "mock_oral_exam" &&
        blockQueueIdx > 0 &&
        block.type === "heading" &&
        onOralExamPrompt
      ) {
        const prevBlock = playableBlocks[blockQueueIdx - 1]?.block;
        if (prevBlock) {
          flushAndCancelAudio("PAUSED");
          onOralExamPrompt(prevBlock.raw_text);
          return;
        }
      }

      currentChapterIdxRef.current = chapterIndex;
      setActiveBlockId(block.id);
      setSynthesizingBlockIdx(blockQueueIdx + 1);

      const blockWordCount = endWordIdx - startWordIdx + 1;
      const clampedOffset = Math.max(0, Math.min(blockWordCount - 1, wordOffsetInBlock));
      const actualStartWordIdx = startWordIdx + clampedOffset;
      setActiveWordIndex(actualStartWordIdx);

      saveReadingProgress({
        documentId: doc.metadata.id,
        chapterIndex,
        blockIndex,
        wordIndex: actualStartWordIdx,
        updatedAt: new Date().toISOString(),
      });

      const action = blockActions[block.id] ?? block.non_prose_action;
      let textToRead =
        (block.type === "table" || block.type === "code") &&
        action === "summarize" &&
        block.summary_text
          ? block.summary_text
          : block.raw_text;

      if (clampedOffset > 0) {
        const remainingWords = flatWords
          .slice(actualStartWordIdx, endWordIdx + 1)
          .map((w) => w.text)
          .join(" ");
        textToRead = remainingWords || textToRead;
      }

      const progressInDoc = playableBlocks.length > 0 ? blockQueueIdx / playableBlocks.length : 0;
      const bedtimeVolume = subScenario === "kids_bedtime" && progressInDoc > 0.75 ? 0.72 : 1.0;
      const cacheKey = buildCacheKey(block.id, clampedOffset);

      try {
        let chunks = await getCachedAudioSegment<StreamChunk[]>(cacheKey);
        if (sessionTokenRef.current !== token) return;

        if (!chunks) {
          setCoordinatorState("BUFFERING");
          abortRef.current = new AbortController();
          const timeoutId = setTimeout(() => abortRef.current?.abort(), 5000);
          let res: Response;
          try {
            res = await fetch(`${getApiBase()}/api/tts/stream`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: abortRef.current.signal,
              body: JSON.stringify({
                text: textToRead,
                persona,
                sub_scenario: subScenario,
                voice_id: voiceId,
                tone: {
                  warmth: tone.warmth,
                  pitch_offset_hz: tone.pitchOffsetHz,
                  enunciation_clarity: tone.enunciationClarity,
                },
                speed,
                dialogue_mode: dialogueMode,
                is_heading: block.type === "heading",
                is_bullet: block.type === "bullet",
                block_id: block.id,
                smart_skip: {
                  skip_citations: smartSkip.skipCitations,
                  skip_urls: smartSkip.skipUrls,
                  skip_headers_footers: smartSkip.skipHeadersFooters,
                  skip_tables: smartSkip.skipTables,
                  skip_parentheticals: smartSkip.skipParentheticals,
                  skip_math: smartSkip.skipMath,
                },
                pronunciation_rules: pronunciationRules.map(
                  ({ pattern, replacement, is_regex, case_sensitive }) => ({
                    pattern,
                    replacement,
                    is_regex,
                    case_sensitive,
                  })
                ),
              }),
            });
          } finally {
            clearTimeout(timeoutId);
          }

          if (!res.ok || !res.body) throw new Error("Stream unavailable");

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          const collected: StreamChunk[] = [];
          let pauseMs = 0;

          while (true) {
            if (sessionTokenRef.current !== token) break;
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              if (!line.trim() || sessionTokenRef.current !== token) continue;
              const evt: StreamChunk = JSON.parse(line);
              collected.push(evt);
              if (evt.type === "chime" && evt.audio_b64) {
                await playAudioBlobWithTimestamps(
                  evt.audio_b64,
                  evt.mime || "audio/wav",
                  [],
                  actualStartWordIdx,
                  token,
                  bedtimeVolume
                );
              } else if (evt.type === "audio" && evt.audio_b64) {
                setBufferedBlockIdx((prev) => Math.max(prev, blockQueueIdx + 1));
                await playAudioBlobWithTimestamps(
                  evt.audio_b64,
                  evt.mime || "audio/mpeg",
                  evt.timestamps || [],
                  actualStartWordIdx,
                  token,
                  bedtimeVolume
                );
              } else if (evt.type === "fallback_webspeech" && evt.text) {
                setCoordinatorState("PLAYING");
                await new Promise<void>((resWs) =>
                  playWithWebSpeechFallback(
                    evt.text!,
                    actualStartWordIdx,
                    blockWordCount - clampedOffset,
                    token,
                    progressInDoc,
                    resWs
                  )
                );
              } else if (evt.type === "done") {
                pauseMs = evt.pause_after_ms || 0;
              }
            }
          }

          if (collected.some((c) => c.type === "audio")) {
            cacheAudioSegment(cacheKey, collected);
          }

          if (sessionTokenRef.current === token) {
            recordWordsRead(blockWordCount - clampedOffset, speed);
            if (pauseMs > 0) {
              ambientEngine.setSpeechDucking(false); // Swell smoothly during breaks
              await new Promise((r) => setTimeout(r, pauseMs));
            }
            if (sessionTokenRef.current === token) {
              playBlockAt(blockQueueIdx + 1, 0, token);
            }
          }
          return;
        } else {
          setBufferedBlockIdx((prev) => Math.max(prev, blockQueueIdx + 1));
          let pauseMs = 0;
          for (const evt of chunks) {
            if (sessionTokenRef.current !== token) break;
            if (evt.type === "chime" && evt.audio_b64) {
              await playAudioBlobWithTimestamps(
                evt.audio_b64,
                evt.mime || "audio/wav",
                [],
                actualStartWordIdx,
                token,
                bedtimeVolume
              );
            } else if (evt.type === "audio" && evt.audio_b64) {
              await playAudioBlobWithTimestamps(
                evt.audio_b64,
                evt.mime || "audio/mpeg",
                evt.timestamps || [],
                actualStartWordIdx,
                token,
                bedtimeVolume
              );
            } else if (evt.type === "done") {
              pauseMs = evt.pause_after_ms || 0;
            }
          }
          if (sessionTokenRef.current === token) {
            recordWordsRead(blockWordCount - clampedOffset, speed);
            if (pauseMs > 0) {
              ambientEngine.setSpeechDucking(false);
              await new Promise((r) => setTimeout(r, pauseMs));
            }
            if (sessionTokenRef.current === token) {
              playBlockAt(blockQueueIdx + 1, 0, token);
            }
          }
          return;
        }
      } catch {
        if (sessionTokenRef.current !== token) return;
        if (persona === "study" && block.type === "heading") {
          ambientEngine.playSectionChime();
        }
        setCoordinatorState("PLAYING");
        setStatusMessage("Playing via on-device voice");
        playWithWebSpeechFallback(
          textToRead,
          actualStartWordIdx,
          blockWordCount - clampedOffset,
          token,
          progressInDoc,
          () => {
            if (sessionTokenRef.current === token) {
              recordWordsRead(blockWordCount - clampedOffset, speed);
              const pause =
                persona === "study"
                  ? block.type === "heading"
                    ? 800
                    : block.type === "bullet"
                    ? 400
                    : 120
                  : 150;
              setTimeout(() => {
                if (sessionTokenRef.current === token) {
                  playBlockAt(blockQueueIdx + 1, 0, token);
                }
              }, pause);
            }
          }
        );
      }
    },
    [
      doc,
      playableBlocks,
      sleepTimer,
      onSleepTimerDone,
      subScenario,
      onOralExamPrompt,
      blockActions,
      flatWords,
      buildCacheKey,
      setCoordinatorState,
      persona,
      voiceId,
      tone,
      speed,
      dialogueMode,
      smartSkip,
      pronunciationRules,
      flushAndCancelAudio,
      playAudioBlobWithTimestamps,
      playWithWebSpeechFallback,
    ]
  );

  const seekToWord = useCallback(
    (targetWordIdx: number, autoPlay = true) => {
      const clamped = Math.max(0, Math.min(flatWords.length - 1, targetWordIdx));
      setActiveWordIndex(clamped);
      const qIdx = playableBlocks.findIndex(
        (b) => clamped >= b.startWordIdx && clamped <= b.endWordIdx
      );
      if (qIdx === -1) return;
      setActiveBlockId(playableBlocks[qIdx].block.id);

      if (autoPlay) {
        flushAndCancelAudio("BUFFERING");
        const token = sessionTokenRef.current;
        setStatusMessage(`Playing (${subScenario.replace(/_/g, " ")})`);
        const offset = clamped - playableBlocks[qIdx].startWordIdx;
        playBlockAt(qIdx, offset, token);
      }
    },
    [flatWords.length, playableBlocks, flushAndCancelAudio, subScenario, playBlockAt]
  );

  const togglePlayPause = useCallback(() => {
    ambientEngine.unlockAudio();
    if (stateRef.current === "PLAYING" || stateRef.current === "BUFFERING") {
      flushAndCancelAudio("PAUSED");
      setStatusMessage("Paused");
    } else {
      seekToWord(activeWordIndex, true);
    }
  }, [activeWordIndex, seekToWord, flushAndCancelAudio]);

  const skipSeconds = useCallback(
    (seconds: number) => {
      const wordDelta = Math.round(seconds * 2.6 * speed);
      const target = Math.max(0, Math.min(flatWords.length - 1, activeWordIndex + wordDelta));
      seekToWord(target, stateRef.current === "PLAYING" || stateRef.current === "BUFFERING");
    },
    [activeWordIndex, flatWords.length, seekToWord, speed]
  );

  // Flush & restart cleanly on mid-playback voice/scenario/speed/tone change
  const prevConfigRef = useRef({ persona, subScenario, voiceId, speed, pitch: tone.pitchOffsetHz });
  useEffect(() => {
    const prev = prevConfigRef.current;
    const changed =
      prev.persona !== persona ||
      prev.subScenario !== subScenario ||
      prev.voiceId !== voiceId ||
      prev.speed !== speed ||
      prev.pitch !== tone.pitchOffsetHz;
    prevConfigRef.current = { persona, subScenario, voiceId, speed, pitch: tone.pitchOffsetHz };

    if (changed && (stateRef.current === "PLAYING" || stateRef.current === "BUFFERING")) {
      seekToWord(activeWordIndex, true);
    }
  }, [persona, subScenario, voiceId, speed, tone.pitchOffsetHz, activeWordIndex, seekToWord]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && (stateRef.current === "PLAYING" || stateRef.current === "BUFFERING")) {
        flushAndCancelAudio("PAUSED");
        setStatusMessage("Paused on tab switch");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [flushAndCancelAudio]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !doc) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: doc.metadata.title,
      artist: doc.metadata.author || "AuraRead v2.0",
      album: subScenario.replace(/_/g, " "),
    });
    navigator.mediaSession.setActionHandler("play", () => seekToWord(activeWordIndex, true));
    navigator.mediaSession.setActionHandler("pause", () => flushAndCancelAudio("PAUSED"));
    navigator.mediaSession.setActionHandler("seekbackward", () => skipSeconds(-15));
    navigator.mediaSession.setActionHandler("seekforward", () => skipSeconds(15));
  }, [doc, subScenario, activeWordIndex, seekToWord, flushAndCancelAudio, skipSeconds]);

  // Timed Sleep Timer (15m / 30m / 45m with 30s gradual fade-out)
  useEffect(() => {
    if (sleepTimer !== "15m" && sleepTimer !== "30m" && sleepTimer !== "45m") return;
    const mins = sleepTimer === "15m" ? 15 : sleepTimer === "30m" ? 30 : 45;
    const totalMs = mins * 60_000;
    const fadeDelay = Math.max(1000, totalMs - 30_000);

    const fadeTimer = setTimeout(() => {
      ambientEngine.fadeOutOverSeconds(30);
      if (audioRef.current) {
        const startVol = audioRef.current.volume;
        const step = startVol / 30;
        const iv = setInterval(() => {
          if (!audioRef.current || audioRef.current.volume <= step) {
            clearInterval(iv);
          } else {
            audioRef.current.volume = Math.max(0, audioRef.current.volume - step);
          }
        }, 1000);
      }
    }, fadeDelay);

    const stopTimer = setTimeout(() => {
      flushAndCancelAudio("PAUSED");
      setStatusMessage("Sleep timer completed");
      onSleepTimerDone?.();
    }, totalMs);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(stopTimer);
    };
  }, [sleepTimer, flushAndCancelAudio, onSleepTimerDone]);

  useEffect(() => {
    return () => flushAndCancelAudio("IDLE");
  }, [flushAndCancelAudio]);

  const totalBlocks = Math.max(1, playableBlocks.length);
  const progressRatio = flatWords.length > 0 ? activeWordIndex / flatWords.length : 0;
  const bufferedRatio = Math.min(1, Math.max(progressRatio, bufferedBlockIdx / totalBlocks));
  const synthesizingRatio = Math.min(1, Math.max(bufferedRatio, synthesizingBlockIdx / totalBlocks));
  const remainingWords = Math.max(0, flatWords.length - activeWordIndex);
  const etaMinutes = Math.max(0, Math.round((remainingWords / (155 * speed)) * 10) / 10);

  return {
    playbackState,
    isPlaying,
    activeWordIndex,
    activeBlockId,
    flatWords,
    statusMessage,
    bufferedRatio,
    synthesizingRatio,
    progressRatio,
    etaMinutes,
    togglePlayPause,
    seekToWord,
    skipSeconds,
    stopAllAudio: () => flushAndCancelAudio("IDLE"),
  };
}
