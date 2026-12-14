"use client";

import React, { useEffect, useRef, useState } from "react";
import { Sparkles, Table as TableIcon, Code2, BookmarkPlus, MessageCircleQuestion, Mic, Clock, Volume2, Type } from "lucide-react";
import {
  ContentBlock,
  NonProseAction,
  ParsedDocument,
  ReaderSettings,
} from "@/types/reader";
import { FlattenedWord } from "@/hooks/useTtsPlayer";

interface ReaderCanvasProps {
  doc: ParsedDocument;
  settings: ReaderSettings;
  activeWordIndex: number;
  flatWords: FlattenedWord[];
  blockActions: Record<string, NonProseAction>;
  onChangeBlockAction: (blockId: string, action: NonProseAction) => void;
  onWordClick: (wordIndex: number) => void;
  onSkipSeconds: (sec: number) => void;
  onToggleChrome: () => void;
  onExplainBlock: (block: ContentBlock) => void;
  onAskBlock: (block: ContentBlock) => void;
  onBookmarkBlock: (chapterIdx: number, blockIdx: number, wordIdx: number, snippet: string) => void;
  onQuickTextOptions?: () => void;
  onQuickSoundscape?: () => void;
  onQuickSleepTimer?: () => void;
  onQuickVoiceQa?: () => void;
}

export function ReaderCanvas({
  doc,
  settings,
  activeWordIndex,
  flatWords,
  blockActions,
  onChangeBlockAction,
  onWordClick,
  onSkipSeconds,
  onToggleChrome,
  onExplainBlock,
  onAskBlock,
  onBookmarkBlock,
  onQuickTextOptions,
  onQuickSoundscape,
  onQuickSleepTimer,
  onQuickVoiceQa,
}: ReaderCanvasProps) {
  const activeWordRef = useRef<HTMLSpanElement | null>(null);
  const [rulerTop, setRulerTop] = useState<number>(220);
  const lastTapRef = useRef<{ time: number; x: number }>({ time: 0, x: 0 });

  const activeWordMeta = flatWords[activeWordIndex];

  // Auto-scroll smoothly & position Reading Ruler centered on the active word
  useEffect(() => {
    const el = activeWordRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setRulerTop(rect.top + rect.height / 2);

    const vh = window.innerHeight;
    if (rect.top < vh * 0.22 || rect.bottom > vh * 0.72) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeWordIndex]);

  const fontClass =
    settings.font === "dyslexic"
      ? "font-dyslexic"
      : settings.font === "serif"
      ? "font-serif"
      : settings.font === "sans"
      ? "font-sans"
      : "font-lexend";

  // Build word lookup map: wordId -> globalWordIndex
  const wordIndexLookup = React.useMemo(() => {
    const map = new Map<string, number>();
    doc.chapters.forEach((ch) => {
      ch.blocks.forEach((blk) => {
        const action = blockActions[blk.id] ?? blk.non_prose_action;
        if ((blk.type === "table" || blk.type === "code") && action === "skip") return;
        blk.sentences.forEach((s) => {
          s.words.forEach((w) => {
            // Match by unique combination of sentence + word id
            map.set(`${s.id}:${w.id}`, w.index);
          });
        });
      });
    });
    return map;
  }, [doc, blockActions]);

  // Compute global word index using flatWords order
  let runningWordPtr = 0;

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("[data-word-btn]")) return;

    const now = Date.now();
    const dt = now - lastTapRef.current.time;
    const width = window.innerWidth;
    if (dt < 300) {
      // Double-tap left/right 35% zones to seek +/- 15s
      if (e.clientX < width * 0.35) {
        onSkipSeconds(-15);
      } else if (e.clientX > width * 0.65) {
        onSkipSeconds(15);
      } else {
        onToggleChrome();
      }
      lastTapRef.current = { time: 0, x: 0 };
    } else {
      lastTapRef.current = { time: now, x: e.clientX };
      setTimeout(() => {
        if (lastTapRef.current.time === now) {
          onToggleChrome();
        }
      }, 310);
    }
  };

  const rulerWindowHeight = settings.fontSize * settings.lineHeight * settings.rulerLines;

  return (
    <main
      aria-label="Document Reader Canvas"
      onPointerUp={handleCanvasPointerUp}
      className={`relative mx-auto w-full min-h-[85vh] px-5 sm:px-10 pt-20 pb-36 max-w-3xl text-left ${fontClass}`}
      style={{
        fontSize: `${settings.fontSize}px`,
        lineHeight: settings.lineHeight,
        letterSpacing: `${settings.letterSpacing}em`,
      }}
    >
      {/* Reading Ruler / Focus Mask Overlay */}
      {settings.readingRuler && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-20 transition-all duration-150"
        >
          <div
            className="w-full bg-black/55 backdrop-blur-[1px] transition-all duration-150"
            style={{ height: Math.max(0, rulerTop - rulerWindowHeight / 2) }}
          />
          <div
            className="w-full border-y-2 border-[#FF5A36]/65 bg-transparent"
            style={{ height: rulerWindowHeight }}
          />
          <div className="w-full flex-1 h-screen bg-black/55 backdrop-blur-[1px]" />
        </div>
      )}

      {/* Document Header */}
      <header className="mb-10 border-b pb-6" style={{ borderColor: "var(--surface-border)" }}>
        <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-wider opacity-70 mb-2">
          <span>{doc.metadata.source_type}</span>
          <span>•</span>
          <span>{doc.metadata.word_count} words</span>
          <span>•</span>
          <span>~{doc.metadata.estimated_minutes} min</span>
          {doc.metadata.ocr_used && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-600 font-semibold">
              OCR Extracted
            </span>
          )}
          {doc.metadata.cleaned_noise_count > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 font-semibold">
              {doc.metadata.cleaned_noise_count} noise lines stripped
            </span>
          )}
        </div>
        <h1 className="text-2xl sm:text-4xl font-bold tracking-tight leading-tight">
          {doc.metadata.title}
        </h1>
        {doc.metadata.author && (
          <p className="mt-2 text-sm opacity-75">By {doc.metadata.author}</p>
        )}
      </header>

      {/* Chapters & Blocks */}
      <div className="space-y-8">
        {doc.chapters.map((chapter, cIdx) => (
          <section key={chapter.id} aria-label={chapter.title} className="space-y-5">
            {chapter.blocks.map((block, bIdx) => {
              const action = blockActions[block.id] ?? block.non_prose_action;
              const isNonProse = block.type === "table" || block.type === "code";

              if (isNonProse) {
                const startIdx = action === "skip" ? -1 : runningWordPtr;
                if (action !== "skip") {
                  block.sentences.forEach((s) => {
                    runningWordPtr += s.words.length;
                  });
                }
                return (
                  <div
                    key={block.id}
                    className="rounded-2xl border p-4 text-sm space-y-3"
                    style={{
                      backgroundColor: "var(--surface-card)",
                      borderColor: "var(--surface-border)",
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold uppercase text-xs tracking-wider text-amber-600">
                        {block.type === "table" ? (
                          <TableIcon className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Code2 className="w-4 h-4" aria-hidden="true" />
                        )}
                        {block.type} Block
                      </span>
                      <div className="flex items-center gap-1">
                        {(["read", "summarize", "skip"] as NonProseAction[]).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => onChangeBlockAction(block.id, opt)}
                            className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium capitalize transition ${
                              action === opt
                                ? "bg-amber-600 text-white"
                                : "hover:bg-amber-500/15 opacity-75"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {action === "skip" ? (
                      <p className="italic opacity-60">Skipped during narration.</p>
                    ) : action === "summarize" && block.summary_text ? (
                      <p
                        onClick={() => startIdx >= 0 && onWordClick(startIdx)}
                        className="cursor-pointer font-medium"
                      >
                        {block.summary_text}
                      </p>
                    ) : (
                      <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed opacity-90">
                        {block.raw_text}
                      </pre>
                    )}
                  </div>
                );
              }

              const blockStartWordPtr = runningWordPtr;
              const isHeading = block.type === "heading";
              const HeadingTag =
                block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";

              const content = (
                <div className="group relative">
                  {/* Hover quick-actions: Explain Simply, Ask Q&A & Bookmark */}
                  <div className="mb-1 flex flex-wrap items-center gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => onExplainBlock(block)}
                      className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500/25"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      Explain Simply
                    </button>
                    <button
                      type="button"
                      onClick={() => onAskBlock(block)}
                      className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium hover:bg-amber-500/15 opacity-85"
                    >
                      <MessageCircleQuestion className="w-3.5 h-3.5" aria-hidden="true" />
                      Ask Q&amp;A
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onBookmarkBlock(
                          cIdx,
                          bIdx,
                          blockStartWordPtr,
                          block.raw_text.slice(0, 90)
                        )
                      }
                      className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium hover:bg-amber-500/15 opacity-75"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      Bookmark
                    </button>
                  </div>

                  {block.sentences.map((sentence) => {
                    const isSentenceActive = activeWordMeta?.sentenceId === sentence.id;
                    return (
                      <span
                        key={sentence.id}
                        className="rounded px-0.5 transition-colors duration-150"
                        style={{
                          backgroundColor: isSentenceActive
                            ? "var(--sentence-tint)"
                            : "transparent",
                        }}
                      >
                        {sentence.words.map((word) => {
                          const globalIdx = runningWordPtr++;
                          const isWordActive = globalIdx === activeWordIndex;
                          void wordIndexLookup;
                          return (
                            <React.Fragment key={word.id}>
                              <span
                                ref={isWordActive ? activeWordRef : undefined}
                                data-word-btn="true"
                                role="button"
                                tabIndex={0}
                                onClick={() => onWordClick(globalIdx)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    onWordClick(globalIdx);
                                  }
                                }}
                                className={`inline cursor-pointer rounded px-0.5 transition-colors duration-75 ${
                                  isWordActive
                                    ? "font-semibold shadow-sm"
                                    : "hover:bg-amber-500/15"
                                } ${
                                  word.is_dialogue
                                    ? "italic"
                                    : ""
                                }`}
                                style={
                                  isWordActive
                                    ? {
                                        backgroundColor: "#FF5A36",
                                        color: "#FFFFFF",
                                      }
                                    : undefined
                                }
                              >
                                {word.text}
                              </span>{" "}
                            </React.Fragment>
                          );
                        })}
                      </span>
                    );
                  })}
                </div>
              );

              if (isHeading) {
                return (
                  <HeadingTag
                    key={block.id}
                    className={`font-bold tracking-tight pt-4 ${
                      block.level === 1
                        ? "text-2xl sm:text-3xl"
                        : block.level === 2
                        ? "text-xl sm:text-2xl"
                        : "text-lg sm:text-xl"
                    }`}
                  >
                    {content}
                  </HeadingTag>
                );
              }

              if (block.type === "bullet") {
                return (
                  <div key={block.id} className="flex items-start gap-3 pl-2">
                    <span
                      aria-hidden="true"
                      className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-amber-600"
                    />
                    <div className="flex-1">{content}</div>
                  </div>
                );
              }

              if (block.type === "quote") {
                return (
                  <blockquote
                    key={block.id}
                    className="border-l-4 border-amber-600 pl-4 italic opacity-90"
                  >
                    {content}
                  </blockquote>
                );
              }

              return <div key={block.id}>{content}</div>;
            })}
          </section>
        ))}
      </div>
      {/* Floating Right-Edge Quick-Access Pills (Text Options, Soundscape, Sleep Timer, Voice Q&A) */}
      <div className="fixed right-3 bottom-44 z-20 flex flex-col gap-2">
        {onQuickTextOptions && (
          <button
            type="button"
            onClick={onQuickTextOptions}
            title="Text Options (Aa)"
            className="min-w-[44px] min-h-[44px] rounded-2xl border shadow-md flex items-center justify-center backdrop-blur-md hover:border-[#FF5A36]"
            style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
          >
            <Type className="w-4 h-4" />
          </button>
        )}
        {onQuickSoundscape && (
          <button
            type="button"
            onClick={onQuickSoundscape}
            title="Soundscape Mixer"
            className="min-w-[44px] min-h-[44px] rounded-2xl border shadow-md flex items-center justify-center backdrop-blur-md hover:border-[#FF5A36]"
            style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
          >
            <Volume2 className="w-4 h-4" />
          </button>
        )}
        {onQuickSleepTimer && (
          <button
            type="button"
            onClick={onQuickSleepTimer}
            title="Sleep Timer"
            className="min-w-[44px] min-h-[44px] rounded-2xl border shadow-md flex items-center justify-center backdrop-blur-md hover:border-[#FF5A36]"
            style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
          >
            <Clock className="w-4 h-4" />
          </button>
        )}
        {onQuickVoiceQa && (
          <button
            type="button"
            onClick={onQuickVoiceQa}
            title="Tap-to-Ask Voice Q&A"
            className="min-w-[44px] min-h-[44px] rounded-2xl border shadow-md flex items-center justify-center bg-[#FF5A36] text-white"
          >
            <Mic className="w-4 h-4" />
          </button>
        )}
      </div>
    </main>
  );
}
