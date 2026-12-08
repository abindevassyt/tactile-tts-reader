"use client";

import React, { useRef, useState } from "react";
import { Bookmark, Mic, Send, Square, Sparkles, Trash2, X } from "lucide-react";
import { AudioBookmark } from "@/types/reader";

interface StudyCompanionDrawerProps {
  open: boolean;
  onClose: () => void;
  aiTitle: string;
  aiContent: string;
  aiProvider: string;
  isLoadingAi: boolean;
  onSummarizeChapter: () => void;
  onAskParagraphQuestion: (question: string) => void;
  bookmarks: AudioBookmark[];
  onAddBookmark: (note: string, voiceNoteDataUrl?: string) => void;
  onJumpToBookmark: (bm: AudioBookmark) => void;
  onDeleteBookmark: (id: string) => void;
}

export function StudyCompanionDrawer({
  open,
  onClose,
  aiTitle,
  aiContent,
  aiProvider,
  isLoadingAi,
  onSummarizeChapter,
  onAskParagraphQuestion,
  bookmarks,
  onAddBookmark,
  onJumpToBookmark,
  onDeleteBookmark,
}: StudyCompanionDrawerProps) {
  const [noteText, setNoteText] = useState("");
  const [qaInput, setQaInput] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [voiceDataUrl, setVoiceDataUrl] = useState<string | undefined>(undefined);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  if (!open) return null;

  const toggleRecord = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => chunksRef.current.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = () => setVoiceDataUrl(reader.result as string);
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start();
      mediaRecorderRef.current = rec;
      setIsRecording(true);
    } catch {
      alert("Microphone permission is required to record voice memos.");
    }
  };

  const submitBookmark = () => {
    if (!noteText.trim() && !voiceDataUrl) return;
    onAddBookmark(noteText.trim() || "Voice Memo", voiceDataUrl);
    setNoteText("");
    setVoiceDataUrl(undefined);
  };

  const submitQa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaInput.trim()) return;
    onAskParagraphQuestion(qaInput.trim());
    setQaInput("");
  };

  return (
    <aside
      aria-label="AI Study Companion and Bookmarks"
      className="fixed inset-y-0 right-0 z-50 w-full max-w-md border-l shadow-2xl flex flex-col safe-bottom"
      style={{
        backgroundColor: "var(--surface-bg)",
        borderColor: "var(--surface-border)",
        color: "var(--surface-text)",
      }}
    >
      <div className="flex items-center justify-between p-4 border-b" style={{ borderColor: "var(--surface-border)" }}>
        <h2 className="font-bold text-lg flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-600" /> Study &amp; Bookmarks
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Study Companion"
          className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-amber-500/15"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* AI Study Companion & Paragraph Q&A */}
        <section className="rounded-2xl border p-4 space-y-3" style={{ borderColor: "var(--surface-border)", backgroundColor: "var(--surface-card)" }}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-sm">{aiTitle || "AI Study Companion"}</h3>
            <button
              type="button"
              onClick={onSummarizeChapter}
              disabled={isLoadingAi}
              className="min-h-[40px] px-3 rounded-xl bg-amber-600 text-white text-xs font-semibold disabled:opacity-50"
            >
              {isLoadingAi ? "Thinking..." : "Summarize Chapter"}
            </button>
          </div>
          {aiContent ? (
            <div className="text-sm leading-relaxed space-y-2">
              <p className="whitespace-pre-line">{aiContent}</p>
              {aiProvider && (
                <p className="text-[11px] opacity-60">Generated via {aiProvider}</p>
              )}
            </div>
          ) : (
            <p className="text-xs opacity-70">
              Tap &ldquo;Summarize Chapter&rdquo;, &ldquo;Explain Simply&rdquo;, or &ldquo;Ask Q&amp;A&rdquo; on any paragraph.
            </p>
          )}

          {/* Tap-to-Ask Paragraph Q&A Form */}
          <form onSubmit={submitQa} className="flex gap-2 pt-2 border-t" style={{ borderColor: "var(--surface-border)" }}>
            <input
              type="text"
              placeholder="Ask a question about this passage..."
              value={qaInput}
              onChange={(e) => setQaInput(e.target.value)}
              className="min-h-[44px] flex-1 rounded-xl border px-3 text-xs bg-transparent"
              style={{ borderColor: "var(--surface-border)" }}
            />
            <button
              type="submit"
              disabled={isLoadingAi}
              aria-label="Ask AI"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-amber-600 text-white flex items-center justify-center disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>

        {/* Audio Bookmarks */}
        <section className="space-y-3">
          <h3 className="font-semibold text-sm flex items-center gap-1.5">
            <Bookmark className="w-4 h-4 text-amber-600" /> Audio Bookmarks ({bookmarks.length})
          </h3>

          <div className="space-y-2">
            <textarea
              rows={2}
              placeholder="Save a note at the current word position..."
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              className="w-full rounded-xl border p-3 text-sm bg-transparent"
              style={{ borderColor: "var(--surface-border)" }}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleRecord}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                  isRecording ? "bg-red-600 text-white border-red-600" : ""
                }`}
                style={{ borderColor: "var(--surface-border)" }}
              >
                {isRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {isRecording ? "Stop Memo" : voiceDataUrl ? "Memo Ready" : "Voice Memo"}
              </button>
              <button
                type="button"
                onClick={submitBookmark}
                className="min-h-[44px] flex-1 rounded-xl bg-amber-600 text-white text-xs font-semibold"
              >
                Save Bookmark Here
              </button>
            </div>
          </div>

          <ul className="space-y-2">
            {bookmarks.map((bm) => (
              <li
                key={bm.id}
                className="rounded-xl border p-3 text-sm space-y-2"
                style={{ borderColor: "var(--surface-border)" }}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onJumpToBookmark(bm)}
                    className="text-left font-medium hover:text-amber-600 transition"
                  >
                    {bm.note}
                  </button>
                  <button
                    type="button"
                    aria-label="Delete bookmark"
                    onClick={() => onDeleteBookmark(bm.id)}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs opacity-65 line-clamp-2">&ldquo;{bm.snippet}...&rdquo;</p>
                {bm.voiceNoteDataUrl && (
                  <audio controls src={bm.voiceNoteDataUrl} className="w-full h-8" />
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </aside>
  );
}
