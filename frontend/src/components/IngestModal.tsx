"use client";

import React, { useState } from "react";
import { FileUp, Globe, FileText, Library, X } from "lucide-react";
import { ParsedDocument } from "@/types/reader";

interface IngestModalProps {
  open: boolean;
  onClose: () => void;
  onUploadFile: (
    file: File,
    onProgress?: (page: number, total: number, stage: string) => void
  ) => Promise<void>;
  onIngestUrl: (url: string) => Promise<void>;
  onIngestText: (title: string, text: string) => Promise<void>;
  libraryDocs: ParsedDocument[];
  onSelectLibraryDoc: (doc: ParsedDocument) => void;
}

export function IngestModal({
  open,
  onClose,
  onUploadFile,
  onIngestUrl,
  onIngestText,
  libraryDocs,
  onSelectLibraryDoc,
}: IngestModalProps) {
  const [tab, setTab] = useState<"file" | "url" | "text" | "library">("file");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [rawText, setRawText] = useState("");
  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [error, setError] = useState("");

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setProgressText("Starting upload...");
    setError("");
    try {
      await onUploadFile(file, (page, total, stage) => {
        setProgressText(`${stage}: Page ${page} of ${total}`);
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse file");
    } finally {
      setLoading(false);
      setProgressText("");
    }
  };

  const handleUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setLoading(true);
    setError("");
    try {
      await onIngestUrl(url.trim());
      setUrl("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to extract URL");
    } finally {
      setLoading(false);
    }
  };

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim()) return;
    setLoading(true);
    setError("");
    try {
      await onIngestText(title.trim() || "Pasted Document", rawText);
      setTitle("");
      setRawText("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse text");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Open or Import Document"
    >
      <div
        className="w-full max-w-lg rounded-3xl border p-5 sm:p-6 shadow-2xl space-y-4"
        style={{
          backgroundColor: "var(--surface-bg)",
          borderColor: "var(--surface-border)",
          color: "var(--surface-text)",
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Import Document</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full hover:bg-amber-500/15"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {[
            { id: "file", label: "File", icon: FileUp },
            { id: "url", label: "URL", icon: Globe },
            { id: "text", label: "Paste", icon: FileText },
            { id: "library", label: "Offline", icon: Library },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id as typeof tab);
                setError("");
              }}
              className={`min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1 border ${
                tab === id ? "bg-amber-600 text-white border-amber-600" : ""
              }`}
              style={{ borderColor: "var(--surface-border)" }}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 p-3 text-xs text-red-500">
            {error}
          </div>
        )}

        {tab === "file" && (
          <label
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer hover:border-amber-600 transition"
            style={{ borderColor: "var(--surface-border)" }}
          >
            <FileUp className="w-8 h-8 text-amber-600 mb-2" />
            <span className="font-semibold text-sm">
              {loading ? progressText || "Parsing & Cleaning Document..." : "Choose .PDF, .DOCX, .EPUB, .TXT, or .MD"}
            </span>
            <span className="text-xs opacity-65 mt-1">
              Automatically strips headers, footers, page numbers &amp; runs OCR if scanned.
            </span>
            <input
              type="file"
              accept=".pdf,.docx,.epub,.txt,.md"
              onChange={handleFileChange}
              disabled={loading}
              className="sr-only"
            />
          </label>
        )}

        {tab === "url" && (
          <form onSubmit={handleUrlSubmit} className="space-y-3">
            <input
              type="url"
              required
              placeholder="https://example.com/article"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border px-3 text-sm bg-transparent"
              style={{ borderColor: "var(--surface-border)" }}
            />
            <button
              type="submit"
              disabled={loading}
              className="min-h-[48px] w-full rounded-xl bg-amber-600 text-white font-semibold text-sm disabled:opacity-50"
            >
              {loading ? "Extracting Reader Mode..." : "Extract Article"}
            </button>
          </form>
        )}

        {tab === "text" && (
          <form onSubmit={handleTextSubmit} className="space-y-3">
            <input
              type="text"
              placeholder="Document title (optional)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border px-3 text-sm bg-transparent"
              style={{ borderColor: "var(--surface-border)" }}
            />
            <textarea
              rows={5}
              required
              placeholder="Paste markdown or plain text..."
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              className="w-full rounded-xl border p-3 text-sm bg-transparent"
              style={{ borderColor: "var(--surface-border)" }}
            />
            <button
              type="submit"
              disabled={loading}
              className="min-h-[48px] w-full rounded-xl bg-amber-600 text-white font-semibold text-sm disabled:opacity-50"
            >
              {loading ? "Processing..." : "Open in Reader"}
            </button>
          </form>
        )}

        {tab === "library" && (
          <ul className="max-h-64 overflow-y-auto space-y-2">
            {libraryDocs.length === 0 ? (
              <li className="text-xs opacity-65 py-6 text-center">No cached documents yet.</li>
            ) : (
              libraryDocs.map((d) => (
                <li key={d.metadata.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectLibraryDoc(d);
                      onClose();
                    }}
                    className="w-full min-h-[48px] text-left rounded-xl border px-3 py-2 hover:border-amber-600 transition"
                    style={{ borderColor: "var(--surface-border)" }}
                  >
                    <p className="font-semibold text-sm truncate">{d.metadata.title}</p>
                    <p className="text-xs opacity-65">
                      {d.metadata.source_type.toUpperCase()} • {d.metadata.word_count} words
                    </p>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
