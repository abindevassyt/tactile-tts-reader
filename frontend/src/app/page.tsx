"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, FolderPlus, Mic2, Sparkles, UserCircle2 } from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import { DynamicPillPlayer } from "@/components/DynamicPillPlayer";
import { IngestModal } from "@/components/IngestModal";
import { ReaderCanvas } from "@/components/ReaderCanvas";
import { SettingsDrawer } from "@/components/SettingsDrawer";
import { StudyCompanionDrawer } from "@/components/StudyCompanionDrawer";
import { VoiceSelectorDrawer } from "@/components/VoiceSelectorDrawer";
import { useTtsPlayer } from "@/hooks/useTtsPlayer";
import { ambientEngine } from "@/lib/ambientAudio";
import {
  exportDocumentAudioFile,
  fetchVoices,
  importPhoneticsFile,
  ingestDocumentUrl,
  ingestRawText,
  requestAiAssist,
  uploadDocumentWithProgress,
} from "@/lib/api";
import {
  DEFAULT_SETTINGS,
  deleteBookmark,
  deleteCustomSoundscape,
  loadBookmarks,
  loadCustomSoundscapes,
  loadOfflineDocuments,
  loadPronunciationRules,
  loadReadingProgress,
  loadSettings,
  saveBookmark,
  saveCustomSoundscape,
  saveDocumentOffline,
  savePronunciationRules,
  saveSettings,
  supabase,
} from "@/lib/storage";
import {
  AudioBookmark,
  ContentBlock,
  CustomSoundscape,
  NonProseAction,
  ParsedDocument,
  PersonaMode,
  PronunciationRule,
  ReaderSettings,
  SubScenario,
  VoiceProfile,
} from "@/types/reader";

const SPEEDS = [0.75, 1.0, 1.25, 1.5, 2.0, 2.5, 3.0, 3.5, 0.5];
const PERSONAS: PersonaMode[] = ["study", "storytelling", "friendly"];
const DEFAULT_SUBSCENARIO: Record<PersonaMode, SubScenario> = {
  study: "classroom_lecture",
  storytelling: "romance",
  friendly: "friend_to_friend",
};

export default function ReaderPage() {
  const [doc, setDoc] = useState<ParsedDocument | null>(null);
  const [libraryDocs, setLibraryDocs] = useState<ParsedDocument[]>([]);
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_SETTINGS);
  const [rules, setRules] = useState<PronunciationRule[]>([]);
  const [voices, setVoices] = useState<VoiceProfile[]>([]);
  const [customSoundscapes, setCustomSoundscapes] = useState<CustomSoundscape[]>([]);
  const [persona, setPersona] = useState<PersonaMode>("study");
  const [speed, setSpeed] = useState<number>(1.0);
  const [blockActions, setBlockActions] = useState<Record<string, NonProseAction>>({});
  const [bookmarks, setBookmarks] = useState<AudioBookmark[]>([]);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const [chromeVisible, setChromeVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [studyOpen, setStudyOpen] = useState(false);
  const [ingestOpen, setIngestOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const [qaContextText, setQaContextText] = useState("");
  const [aiTitle, setAiTitle] = useState("");
  const [aiContent, setAiContent] = useState("");
  const [aiProvider, setAiProvider] = useState("");
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    const s = loadSettings();
    setSettings(s);
    document.documentElement.setAttribute("data-theme", s.theme);
    setRules(loadPronunciationRules());

    fetchVoices().then((v) => {
      if (v.length) setVoices(v);
    });

    loadOfflineDocuments().then((docs) => {
      if (docs.length) {
        setLibraryDocs(docs);
        // Load most recent non-sample document if present
        const userDocs = docs.filter((d) => d.metadata.source_type !== "sample");
        if (userDocs.length > 0) {
          const latest = userDocs[userDocs.length - 1];
          setDoc(latest);
          setBookmarks(loadBookmarks(latest.metadata.id));
        }
      }
    });

    loadCustomSoundscapes().then((list) => {
      setCustomSoundscapes(list);
      ambientEngine.setCustomSoundscapes(list);
    });

    if (supabase) {
      supabase.auth.getUser().then(({ data }) => {
        if (data?.user?.email) setUserEmail(data.user.email);
      });
    }
  }, []);

  const updateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      document.documentElement.setAttribute("data-theme", next.theme);
      if (patch.ambientSound !== undefined || patch.ambientVolume !== undefined) {
        ambientEngine.play(next.ambientSound, next.ambientVolume);
      }
      return next;
    });
  }, []);

  const updateRules = useCallback((nextRules: PronunciationRule[]) => {
    setRules(nextRules);
    savePronunciationRules(nextRules);
  }, []);

  const handleImportPhoneticsFile = useCallback(
    async (file: File): Promise<number> => {
      const extracted = await importPhoneticsFile(file);
      const existingPatterns = new Set(rules.map((r) => r.pattern.toLowerCase()));
      const newOnes: PronunciationRule[] = [];
      for (const item of extracted) {
        if (!existingPatterns.has(item.pattern.toLowerCase())) {
          existingPatterns.add(item.pattern.toLowerCase());
          newOnes.push({
            id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            pattern: item.pattern,
            replacement: item.replacement,
            is_regex: item.is_regex,
            case_sensitive: item.case_sensitive,
          });
        }
      }
      if (newOnes.length > 0) {
        updateRules([...newOnes, ...rules]);
      }
      return extracted.length;
    },
    [rules, updateRules]
  );

  const {
    playbackState,
    isPlaying,
    activeWordIndex,
    flatWords,
    statusMessage,
    bufferedRatio,
    synthesizingRatio,
    progressRatio,
    etaMinutes,
    togglePlayPause,
    seekToWord,
    skipSeconds,
    stopAllAudio,
  } = useTtsPlayer(
    doc,
    persona,
    settings.subScenario,
    settings.selectedVoiceId,
    speed,
    settings.dialogueMode,
    rules,
    blockActions,
    settings.smartSkip,
    settings.ambientSound,
    settings.ambientVolume,
    settings.playAmbientWhilePaused,
    settings.sleepTimer,
    () => updateSettings({ sleepTimer: "off" })
  );

  // Auto-hide top chrome during active playback
  useEffect(() => {
    if (isPlaying) {
      const t = setTimeout(() => setChromeVisible(false), 1800);
      return () => clearTimeout(t);
    } else {
      setChromeVisible(true);
    }
  }, [isPlaying]);

  // Global keyboard shortcuts (Space, Left/Right, Up/Down, R)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (e.code === "Space") {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        skipSeconds(-15);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        skipSeconds(15);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSpeed((s) => Math.min(3.5, Number((s + 0.25).toFixed(2))));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSpeed((s) => Math.max(0.5, Number((s - 0.25).toFixed(2))));
      } else if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        updateSettings({ readingRuler: !settings.readingRuler });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [togglePlayPause, skipSeconds, updateSettings, settings.readingRuler]);

  const loadNewDocument = async (newDoc: ParsedDocument) => {
    stopAllAudio();
    setDoc(newDoc);
    await saveDocumentOffline(newDoc);
    setLibraryDocs(await loadOfflineDocuments());
    setBookmarks(loadBookmarks(newDoc.metadata.id));
    const savedProgress = loadReadingProgress(newDoc.metadata.id);
    seekToWord(savedProgress ? savedProgress.wordIndex : 0, false);
  };

  const handleExplainBlock = async (block: ContentBlock) => {
    setStudyOpen(true);
    setQaContextText(block.raw_text);
    setAiTitle("Plain-Language Explanation");
    setIsLoadingAi(true);
    try {
      const res = await requestAiAssist("explain_simply", block.raw_text);
      setAiContent(res.result);
      setAiProvider(res.provider);
    } catch {
      setAiContent("Could not reach AI Assist backend. Please ensure the FastAPI server is running.");
      setAiProvider("");
    } finally {
      setIsLoadingAi(false);
    }
  };

  const handleAskBlock = (block: ContentBlock) => {
    setQaContextText(block.raw_text);
    setAiTitle("Ask About This Passage");
    setAiContent(`Selected passage (${block.raw_text.slice(0, 120)}...)\nType your question below.`);
    setAiProvider("");
    setStudyOpen(true);
  };

  const handleAskParagraphQuestion = async (question: string) => {
    if (!doc) return;
    const activeWord = flatWords[activeWordIndex];
    const ch = doc.chapters[activeWord?.chapterIndex ?? 0] || doc.chapters[0];
    const fallbackText = ch ? ch.blocks.map((b) => b.raw_text).join("\n\n") : "";
    const targetText = qaContextText || fallbackText;

    setAiTitle(`Q: ${question}`);
    setIsLoadingAi(true);
    try {
      const res = await requestAiAssist("qa", targetText, ch?.title, question);
      setAiContent(res.result);
      setAiProvider(res.provider);
    } catch {
      setAiContent("Could not reach AI Assist backend.");
      setAiProvider("");
    } finally {
      setIsLoadingAi(false);
    }
  };

  const handleSummarizeChapter = async () => {
    if (!doc) return;
    const activeWord = flatWords[activeWordIndex];
    const ch = doc.chapters[activeWord?.chapterIndex ?? 0] || doc.chapters[0];
    if (!ch) return;
    setAiTitle(`Summary: ${ch.title}`);
    setIsLoadingAi(true);
    try {
      const combinedText = ch.blocks.map((b) => b.raw_text).join("\n\n");
      const res = await requestAiAssist("summarize_chapter", combinedText, ch.title);
      setAiContent(res.result);
      setAiProvider(res.provider);
    } catch {
      setAiContent("Could not reach AI Assist backend. Please ensure the FastAPI server is running.");
      setAiProvider("");
    } finally {
      setIsLoadingAi(false);
    }
  };

  const handleAddBookmark = (note: string, voiceNoteDataUrl?: string) => {
    if (!doc) return;
    const w = flatWords[activeWordIndex];
    const bm: AudioBookmark = {
      id: `bm-${Date.now()}`,
      documentId: doc.metadata.id,
      chapterIndex: w?.chapterIndex ?? 0,
      blockIndex: w?.blockIndex ?? 0,
      wordIndex: activeWordIndex,
      note,
      voiceNoteDataUrl,
      createdAt: new Date().toISOString(),
      snippet: flatWords
        .slice(activeWordIndex, activeWordIndex + 12)
        .map((x) => x.text)
        .join(" "),
    };
    setBookmarks(saveBookmark(bm));
  };

  const handleUploadSoundscape = async (name: string, file: File) => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    const item: CustomSoundscape = {
      id: `snd-${Date.now()}`,
      name,
      mimeType: file.type || "audio/mpeg",
      dataUrl,
      createdAt: new Date().toISOString(),
    };
    await saveCustomSoundscape(item);
    const updated = await loadCustomSoundscapes();
    setCustomSoundscapes(updated);
    ambientEngine.setCustomSoundscapes(updated);
    updateSettings({ ambientSound: `custom:${item.id}` });
  };

  const handleDeleteSoundscape = async (id: string) => {
    await deleteCustomSoundscape(id);
    const updated = await loadCustomSoundscapes();
    setCustomSoundscapes(updated);
    ambientEngine.setCustomSoundscapes(updated);
    if (settings.ambientSound === `custom:${id}`) {
      updateSettings({ ambientSound: "none" });
    }
  };

  const handleExportAudio = async (format: "mp3" | "m4b") => {
    if (!doc) return;
    setIsExporting(true);
    try {
      const blob = await exportDocumentAudioFile(
        doc,
        persona,
        speed,
        format,
        rules,
        settings.nonProseDefault,
        settings.subScenario,
        settings.selectedVoiceId
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${doc.metadata.title.replace(/[^a-z0-9]/gi, "_")}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert("Audio export requires the FastAPI backend to be running.");
    } finally {
      setIsExporting(false);
    }
  };

  const selectedVoiceName = useMemo(() => {
    if (!settings.selectedVoiceId) return "Auto-Cast (by Persona & Scenario)";
    return voices.find((v) => v.id === settings.selectedVoiceId)?.name || settings.selectedVoiceId;
  }, [settings.selectedVoiceId, voices]);

  return (
    <div className="min-h-screen relative">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusMessage}
      </div>

      {/* Auto-Hiding Top Chrome */}
      <header
        className={`fixed top-0 inset-x-0 z-30 transition-all duration-300 ${
          chromeVisible ? "translate-y-0 opacity-100" : "-translate-y-full opacity-0 pointer-events-none"
        }`}
      >
        <div
          className="mx-auto max-w-5xl px-4 py-2.5 flex items-center justify-between gap-2 backdrop-blur-md border-b"
          style={{
            backgroundColor: "color-mix(in srgb, var(--surface-bg) 88%, transparent)",
            borderColor: "var(--surface-border)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-5 h-5 text-amber-600 shrink-0" aria-hidden="true" />
            <span className="font-bold text-sm sm:text-base truncate">
              {doc ? doc.metadata.title : "Tactile Reader"}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIngestOpen(true)}
              aria-label="Import document or URL"
              className="min-w-[48px] min-h-[48px] px-2.5 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1 hover:bg-amber-500/15 transition"
            >
              <FolderPlus className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Open</span>
            </button>
            <button
              type="button"
              onClick={() => setVoiceOpen(true)}
              aria-label="Select voice"
              className="min-w-[48px] min-h-[48px] px-2.5 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1 hover:bg-amber-500/15 transition"
            >
              <Mic2 className="w-4 h-4 text-amber-600" aria-hidden="true" />
              <span className="hidden sm:inline">Voices</span>
            </button>
            <button
              type="button"
              onClick={() => setStudyOpen(true)}
              aria-label="Open AI Study Companion and Bookmarks"
              className="min-w-[48px] min-h-[48px] px-2.5 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1 hover:bg-amber-500/15 transition"
            >
              <Sparkles className="w-4 h-4 text-amber-600" aria-hidden="true" />
              <span className="hidden sm:inline">Study</span>
            </button>
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              aria-label="Account and Cloud Sync"
              className="min-w-[48px] min-h-[48px] px-2 rounded-full inline-flex items-center justify-center hover:bg-amber-500/15 transition"
            >
              <UserCircle2 className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* 85% Viewport Distraction-Free Reader Canvas (or Clean Import Hub when empty) */}
      {doc ? (
        <ReaderCanvas
          doc={doc}
          settings={settings}
          activeWordIndex={activeWordIndex}
          flatWords={flatWords}
          blockActions={blockActions}
          onChangeBlockAction={(id, action) =>
            setBlockActions((prev) => ({ ...prev, [id]: action }))
          }
          onWordClick={(idx) => seekToWord(idx, true)}
          onSkipSeconds={skipSeconds}
          onToggleChrome={() => setChromeVisible((v) => !v)}
          onExplainBlock={handleExplainBlock}
          onAskBlock={handleAskBlock}
          onBookmarkBlock={(cIdx, bIdx, wIdx, snippet) => {
            const bm: AudioBookmark = {
              id: `bm-${Date.now()}`,
              documentId: doc.metadata.id,
              chapterIndex: cIdx,
              blockIndex: bIdx,
              wordIndex: wIdx,
              note: "Quick Bookmark",
              createdAt: new Date().toISOString(),
              snippet,
            };
            setBookmarks(saveBookmark(bm));
            setStudyOpen(true);
          }}
        />
      ) : (
        <main className="mx-auto flex min-h-[85vh] max-w-xl flex-col items-center justify-center px-6 pt-20 pb-36 text-center">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-600/15 text-amber-600">
            <BookOpen className="h-8 w-8" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Open a Document to Begin
          </h1>
          <p className="mt-2 text-sm opacity-75">
            Import a PDF, Word (.docx), EPUB, Markdown, TXT file, web article URL, or paste text directly.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setIngestOpen(true)}
              className="min-h-[48px] px-6 rounded-full bg-amber-600 text-white font-semibold text-sm inline-flex items-center gap-2 shadow-lg"
            >
              <FolderPlus className="w-4 h-4" /> Import Document or Paste Text
            </button>
          </div>
        </main>
      )}

      {/* Persistent Floating Dynamic Pill Player with Dual-Layer Progress Bar */}
      <DynamicPillPlayer
        playbackState={playbackState}
        speed={speed}
        persona={persona}
        subScenario={settings.subScenario}
        bufferedRatio={bufferedRatio}
        synthesizingRatio={synthesizingRatio}
        progressRatio={progressRatio}
        etaMinutes={etaMinutes}
        onRewind15={() => skipSeconds(-15)}
        onTogglePlay={togglePlayPause}
        onCycleSpeed={() => {
          const idx = SPEEDS.indexOf(speed);
          setSpeed(SPEEDS[(idx + 1) % SPEEDS.length]);
        }}
        onCyclePersona={() => {
          const idx = PERSONAS.indexOf(persona);
          const next = PERSONAS[(idx + 1) % PERSONAS.length];
          setPersona(next);
          updateSettings({ subScenario: DEFAULT_SUBSCENARIO[next] });
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Drawers & Modals */}
      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        persona={persona}
        onChangePersona={setPersona}
        onUpdateSettings={updateSettings}
        rules={rules}
        onUpdateRules={updateRules}
        onImportPhoneticsFile={handleImportPhoneticsFile}
        customSoundscapes={customSoundscapes}
        onUploadSoundscape={handleUploadSoundscape}
        onDeleteSoundscape={handleDeleteSoundscape}
        onOpenVoiceLibrary={() => {
          setSettingsOpen(false);
          setVoiceOpen(true);
        }}
        selectedVoiceName={selectedVoiceName}
        onExportAudio={handleExportAudio}
        isExporting={isExporting}
      />

      <VoiceSelectorDrawer
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        voices={voices}
        selectedVoiceId={settings.selectedVoiceId}
        onSelectVoice={(id) => updateSettings({ selectedVoiceId: id })}
      />

      <StudyCompanionDrawer
        open={studyOpen}
        onClose={() => setStudyOpen(false)}
        aiTitle={aiTitle}
        aiContent={aiContent}
        aiProvider={aiProvider}
        isLoadingAi={isLoadingAi}
        onSummarizeChapter={handleSummarizeChapter}
        onAskParagraphQuestion={handleAskParagraphQuestion}
        bookmarks={bookmarks}
        onAddBookmark={handleAddBookmark}
        onJumpToBookmark={(bm) => {
          seekToWord(bm.wordIndex, true);
          setStudyOpen(false);
        }}
        onDeleteBookmark={(id) => doc && setBookmarks(deleteBookmark(id, doc.metadata.id))}
      />

      <IngestModal
        open={ingestOpen}
        onClose={() => setIngestOpen(false)}
        onUploadFile={async (file, onProgress) =>
          loadNewDocument(await uploadDocumentWithProgress(file, onProgress))
        }
        onIngestUrl={async (u) => loadNewDocument(await ingestDocumentUrl(u))}
        onIngestText={async (t, txt) => loadNewDocument(await ingestRawText(t, txt))}
        libraryDocs={libraryDocs}
        onSelectLibraryDoc={(d) => loadNewDocument(d)}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        userEmail={userEmail}
        onAuthChanged={setUserEmail}
      />
    </div>
  );
}
