"use client";

import React, { useMemo, useState } from "react";
import {
  Bell,
  BookOpen,
  FileUp,
  Headphones,
  Link2,
  ScanText,
  Search,
  Share2,
  Users,
} from "lucide-react";
import { loadReadingProgress } from "@/lib/storage";
import { ParsedDocument } from "@/types/reader";

interface LibraryScreenProps {
  documents: ParsedDocument[];
  activeDocId: string | null;
  userEmail: string | null;
  renderingProgress: { active: boolean; percent: number; label: string; etaSec: number };
  onSelectDocument: (doc: ParsedDocument) => void;
  onOpenIngest: (initialTab?: "file" | "url" | "text") => void;
  onOpenAuth: () => void;
  onJoinStudyGroup: (roomCode: string) => void;
}

export function LibraryScreen({
  documents,
  activeDocId,
  userEmail,
  renderingProgress,
  onSelectDocument,
  onOpenIngest,
  onOpenAuth,
  onJoinStudyGroup,
}: LibraryScreenProps) {
  const [filter, setFilter] = useState<"all" | "study" | "storytelling" | "friendly" | "unread">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [studyRoomCode, setStudyRoomCode] = useState("");
  const [copiedRoom, setCopiedRoom] = useState("");

  const filteredDocs = useMemo(() => {
    return documents.filter((d) => {
      if (searchQuery.trim() && !d.metadata.title.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false;
      }
      if (filter === "all") return true;
      if (filter === "unread") {
        const prog = loadReadingProgress(d.metadata.id);
        return !prog || prog.wordIndex === 0;
      }
      return (d.metadata.persona || "study") === filter;
    });
  }, [documents, filter, searchQuery]);

  const greetingName = userEmail ? userEmail.split("@")[0] : "Reader";

  const createStudyRoom = () => {
    const code = `AURA-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    setCopiedRoom(code);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(`${window.location.origin}/?room=${code}`).catch(() => {});
    }
    onJoinStudyGroup(code);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-8 pt-6 pb-36 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenAuth}
          className="flex items-center gap-3 text-left"
        >
          <div className="w-11 h-11 rounded-full bg-[#FF5A36]/15 text-[#FF5A36] flex items-center justify-center font-bold text-base">
            {greetingName.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <p className="text-xs opacity-65">Good day,</p>
            <p className="text-lg font-bold capitalize">{greetingName}</p>
          </div>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowSearch((s) => !s)}
            aria-label="Search library"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center border hover:bg-[#FF5A36]/10"
            style={{ borderColor: "var(--surface-border)" }}
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={createStudyRoom}
            aria-label="Create Shared Study Group"
            title="Share Listen-Along Study Room"
            className="min-w-[44px] min-h-[44px] px-3 rounded-full flex items-center gap-1.5 border text-xs font-semibold hover:bg-[#FF5A36]/10"
            style={{ borderColor: "var(--surface-border)" }}
          >
            <Users className="w-4 h-4 text-[#FF5A36]" />
            <span className="hidden sm:inline">Study Group</span>
          </button>
        </div>
      </div>

      {showSearch && (
        <input
          type="search"
          placeholder="Search your library..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="min-h-[46px] w-full rounded-2xl border px-4 text-sm bg-transparent"
          style={{ borderColor: "var(--surface-border)" }}
        />
      )}

      {copiedRoom && (
        <div
          className="rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ backgroundColor: "var(--surface-card)", borderColor: "#FF5A36" }}
        >
          <span className="flex items-center gap-2 font-semibold">
            <Share2 className="w-4 h-4 text-[#FF5A36]" />
            Study Group Room Active: <code className="px-2 py-0.5 rounded bg-[#FF5A36]/15 text-[#FF5A36]">{copiedRoom}</code> (link copied)
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              placeholder="Join room code..."
              value={studyRoomCode}
              onChange={(e) => setStudyRoomCode(e.target.value)}
              className="h-8 rounded-lg border px-2 text-xs bg-transparent"
              style={{ borderColor: "var(--surface-border)" }}
            />
            <button
              type="button"
              onClick={() => studyRoomCode.trim() && onJoinStudyGroup(studyRoomCode.trim())}
              className="h-8 px-3 rounded-lg bg-[#FF5A36] text-white font-semibold"
            >
              Join
            </button>
          </div>
        </div>
      )}

      {/* Upload Document Dropzone */}
      <div
        className="rounded-3xl border-2 border-dashed p-6 sm:p-8 text-center space-y-3 transition hover:border-[#FF5A36]"
        style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
      >
        <button
          type="button"
          onClick={() => onOpenIngest("file")}
          className="mx-auto flex flex-col items-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#FF5A36]/12 text-[#FF5A36] flex items-center justify-center mb-2">
            <FileUp className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold">Upload Document</h2>
          <p className="text-xs opacity-65 mt-0.5">Drop PDF, DOCX, EPUB, TXT, MD, or web link</p>
        </button>

        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
          {[
            { label: "PDF", tab: "file" as const },
            { label: "DOCX", tab: "file" as const },
            { label: "EPUB", tab: "file" as const },
            { label: "Web URL", tab: "url" as const },
            { label: "Scan OCR", tab: "file" as const },
            { label: "Paste Text", tab: "text" as const },
          ].map((pill) => (
            <button
              key={pill.label}
              type="button"
              onClick={() => onOpenIngest(pill.tab)}
              className="px-3 py-1 rounded-full border text-[11px] font-semibold hover:border-[#FF5A36] hover:text-[#FF5A36] transition"
              style={{ borderColor: "var(--surface-border)" }}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Rendering Progress Card */}
      {renderingProgress.active && (
        <div
          className="rounded-2xl border p-4 space-y-2 shadow-sm"
          style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="flex items-center gap-1.5">
              <ScanText className="w-4 h-4 text-[#FF5A36]" />
              {renderingProgress.label}
            </span>
            <span className="text-[#FF5A36]">
              {renderingProgress.percent}% • {renderingProgress.etaSec}s remaining
            </span>
          </div>
          <div className="h-2 w-full rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
            <div
              className="h-full bg-[#FF5A36] transition-all duration-300"
              style={{ width: `${renderingProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {/* Library Filter Pills */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Library ({filteredDocs.length})</h2>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: `All (${documents.length})` },
            { id: "study", label: "Study" },
            { id: "storytelling", label: "Stories" },
            { id: "friendly", label: "Friendly" },
            { id: "unread", label: "Unread" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id as typeof filter)}
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold border transition ${
                filter === f.id
                  ? "bg-[#1E1E24] text-white border-[#1E1E24] dark:bg-white dark:text-black"
                  : ""
              }`}
              style={{ borderColor: filter === f.id ? undefined : "var(--surface-border)" }}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Document Grid */}
        {filteredDocs.length === 0 ? (
          <div
            className="rounded-2xl border p-8 text-center space-y-2"
            style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
          >
            <BookOpen className="w-8 h-8 mx-auto text-[#FF5A36] opacity-80" />
            <p className="text-sm font-semibold">No documents in your library yet</p>
            <p className="text-xs opacity-65">Upload a PDF, DOCX, EPUB, or paste text to start listening.</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {filteredDocs.map((doc) => {
              const prog = loadReadingProgress(doc.metadata.id);
              const totalWords = Math.max(1, doc.metadata.word_count);
              const pct = prog ? Math.min(100, Math.round((prog.wordIndex / totalWords) * 100)) : 0;
              const isActive = doc.metadata.id === activeDocId;

              return (
                <button
                  key={doc.metadata.id}
                  type="button"
                  onClick={() => onSelectDocument(doc)}
                  className={`rounded-2xl border p-4 text-left space-y-2.5 transition hover:border-[#FF5A36] ${
                    isActive ? "ring-2 ring-[#FF5A36]/40 border-[#FF5A36]" : ""
                  }`}
                  style={{ backgroundColor: "var(--surface-card)", borderColor: isActive ? "#FF5A36" : "var(--surface-border)" }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-sm line-clamp-2">{doc.metadata.title}</h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#FF5A36]/12 text-[#FF5A36] shrink-0">
                      {doc.metadata.ocr_used ? "OCR" : doc.metadata.source_type}
                    </span>
                  </div>

                  <div className="h-1.5 w-full rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
                    <div className="h-full bg-[#FF5A36]" style={{ width: `${pct}%` }} />
                  </div>

                  <div className="flex items-center justify-between text-[11px] opacity-70">
                    <span>
                      {pct}% read • {doc.metadata.estimated_minutes} mins
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Headphones className="w-3 h-3" /> {doc.metadata.word_count}w
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
