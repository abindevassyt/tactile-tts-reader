"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Brain,
  FolderOpen,
  Languages,
  Layers,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Settings as SettingsIcon,
  Sparkles,
  X,
} from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import { DynamicPillPlayer } from "@/components/DynamicPillPlayer";
import { IngestModal } from "@/components/IngestModal";
import { LibraryScreen } from "@/components/LibraryScreen";
import { ReaderCanvas } from "@/components/ReaderCanvas";
import { ScenarioPickerModal } from "@/components/ScenarioPickerModal";
import { SettingsView } from "@/components/SettingsView";
import { StudyCompanionDrawer } from "@/components/StudyCompanionDrawer";
import { TranslationScenarioStudio } from "@/components/TranslationScenarioStudio";
import { VoiceSelectorDrawer } from "@/components/VoiceSelectorDrawer";
import { useTtsPlayer } from "@/hooks/useTtsPlayer";
import { ambientEngine } from "@/lib/ambientAudio";
import {
  exportDocumentAudioFile,
  fetchVoices,
  generatePodcastApi,
  importPhoneticsFile,
  ingestDocumentUrl,
  ingestRawText,
  requestAiAssist,
  runOralExamApi,
  uploadDocumentWithProgress,
} from "@/lib/api";
import {
  DEFAULT_SETTINGS,
  deleteBookmark,
  deleteCustomSoundscape,
  loadAnalytics,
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
  AppTab,
  AudioBookmark,
  ContentBlock,
  CustomSoundscape,
  ListeningAnalytics,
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

export default function AuraReadApp() {
  const [activeTab, setActiveTab] = useState<AppTab>("library");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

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
  const [analytics, setAnalytics] = useState<ListeningAnalytics>(() => loadAnalytics());
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const [renderingProgress, setRenderingProgress] = useState({
    active: false,
    percent: 0,
    label: "",
    etaSec: 0,
  });

  const [voiceOpen, setVoiceOpen] = useState(false);
  const [studyOpen, setStudyOpen] = useState(false);
  const [ingestOpen, setIngestOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [scenarioPickerOpen, setScenarioPickerOpen] = useState(false);

  // Voice Q&A + Oral Exam + Podcast Modals
  const [voiceQaOpen, setVoiceQaOpen] = useState(false);
  const [voiceQaQuestion, setVoiceQaQuestion] = useState("");
  const [voiceQaAnswer, setVoiceQaAnswer] = useState("");
  const [isListeningVoice, setIsListeningVoice] = useState(false);

  const [oralExamOpen, setOralExamOpen] = useState(false);
  const [oralPassage, setOralPassage] = useState("");
  const [oralQuestion, setOralQuestion] = useState("");
  const [oralAnswer, setOralAnswer] = useState("");
  const [oralFeedback, setOralFeedback] = useState("");

  const [podcastOpen, setPodcastOpen] = useState(false);
  const [podcastScript, setPodcastScript] = useState<{ speaker: string; voice_id: string; text: string }[]>([]);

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
    setAnalytics(loadAnalytics());

    fetchVoices().then((v) => {
      if (v.length) setVoices(v);
    });

    loadOfflineDocuments().then((docs) => {
      if (docs.length) {
        setLibraryDocs(docs);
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
      if (patch.mixer) {
        ambientEngine.updateMixer(next.mixer);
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
      const existing = new Set(rules.map((r) => r.pattern.toLowerCase()));
      const newOnes: PronunciationRule[] = [];
      for (const item of extracted) {
        if (!existing.has(item.pattern.toLowerCase())) {
          existing.add(item.pattern.toLowerCase());
          newOnes.push({
            id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            pattern: item.pattern,
            replacement: item.replacement,
            is_regex: item.is_regex,
            case_sensitive: item.case_sensitive,
          });
        }
      }
      if (newOnes.length > 0) updateRules([...newOnes, ...rules]);
      return extracted.length;
    },
    [rules, updateRules]
  );

  const handleOralExamPrompt = useCallback(async (passage: string) => {
    setOralPassage(passage);
    setOralAnswer("");
    setOralFeedback("");
    setOralExamOpen(true);
    const res = await runOralExamApi(passage);
    setOralQuestion(res.question);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(res.question));
    }
  }, []);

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
    settings.tone,
    speed,
    settings.dialogueMode,
    rules,
    blockActions,
    settings.smartSkip,
    settings.mixer,
    settings.playAmbientWhilePaused,
    settings.sleepTimer,
    () => updateSettings({ sleepTimer: "off" }),
    handleOralExamPrompt
  );

  useEffect(() => {
    setAnalytics(loadAnalytics());
  }, [activeWordIndex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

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

  const loadNewDocument = async (newDoc: ParsedDocument, askScenario = true) => {
    stopAllAudio();
    newDoc.metadata.persona = persona;
    setDoc(newDoc);
    await saveDocumentOffline(newDoc);
    setLibraryDocs(await loadOfflineDocuments());
    setBookmarks(loadBookmarks(newDoc.metadata.id));
    const savedProgress = loadReadingProgress(newDoc.metadata.id);
    seekToWord(savedProgress ? savedProgress.wordIndex : 0, false);
    setActiveTab("reader");
    if (askScenario) {
      setScenarioPickerOpen(true);
    }
  };

  const handleTapToAskVoice = () => {
    const wasPlaying = isPlaying;
    if (wasPlaying) stopAllAudio();
    setVoiceQaAnswer("");
    setVoiceQaQuestion("");
    setVoiceQaOpen(true);

    const SpeechRec =
      typeof window !== "undefined"
        ? (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
            .SpeechRecognition ||
          (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition
        : undefined;

    if (SpeechRec) {
      const rec = new SpeechRec() as {
        lang: string;
        onresult: (e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void;
        onend: () => void;
        start: () => void;
      };
      rec.lang = "en-US";
      setIsListeningVoice(true);
      rec.onresult = (e) => {
        const transcript = e.results[0][0].transcript;
        setVoiceQaQuestion(transcript);
        submitVoiceQa(transcript);
      };
      rec.onend = () => setIsListeningVoice(false);
      try {
        rec.start();
      } catch {
        setIsListeningVoice(false);
      }
    }
  };

  const submitVoiceQa = async (q: string) => {
    if (!q.trim()) return;
    const activeWord = flatWords[activeWordIndex];
    const ch = doc?.chapters[activeWord?.chapterIndex ?? 0];
    const blk = ch?.blocks[activeWord?.blockIndex ?? 0];
    const passage = blk?.raw_text || ch?.blocks.map((b) => b.raw_text).join(" ") || "AuraRead document context.";
    const res = await requestAiAssist("qa", passage, ch?.title, q);
    setVoiceQaAnswer(res.result);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(res.result));
    }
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
      setAiContent("Offline explanation unavailable.");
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
    const targetText = qaContextText || (ch ? ch.blocks.map((b) => b.raw_text).join("\n\n") : "");
    setAiTitle(`Q: ${question}`);
    setIsLoadingAi(true);
    try {
      const res = await requestAiAssist("qa", targetText, ch?.title, question);
      setAiContent(res.result);
      setAiProvider(res.provider);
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
      const res = await requestAiAssist("summarize_chapter", ch.blocks.map((b) => b.raw_text).join("\n\n"), ch.title);
      setAiContent(res.result);
      setAiProvider(res.provider);
    } finally {
      setIsLoadingAi(false);
    }
  };

  const handleGeneratePodcast = async () => {
    if (!doc) {
      alert("Please open or upload a document first.");
      return;
    }
    const text = doc.chapters.flatMap((c) => c.blocks.map((b) => b.raw_text)).join("\n\n");
    const res = await generatePodcastApi(text.slice(0, 5000), doc.metadata.title);
    setPodcastScript(res.script);
    setPodcastOpen(true);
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
      snippet: flatWords.slice(activeWordIndex, activeWordIndex + 12).map((x) => x.text).join(" "),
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
    updateSettings({ mixer: { ...settings.mixer, envTrack: `custom:${item.id}` } });
  };

  const handleDeleteSoundscape = async (id: string) => {
    await deleteCustomSoundscape(id);
    const updated = await loadCustomSoundscapes();
    setCustomSoundscapes(updated);
    ambientEngine.setCustomSoundscapes(updated);
    if (settings.mixer.envTrack === `custom:${id}`) {
      updateSettings({ mixer: { ...settings.mixer, envTrack: "none" } });
    }
  };

  const handleExportAudio = async (format: "mp3" | "m4b") => {
    if (!doc) {
      alert("Open a document first to export audio.");
      return;
    }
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
      alert("Audio export requires connection to the FastAPI backend.");
    } finally {
      setIsExporting(false);
    }
  };

  const selectedVoiceName = useMemo(() => {
    if (!settings.selectedVoiceId) return "Auto-Cast Voice";
    return voices.find((v) => v.id === settings.selectedVoiceId)?.name || "Prof. Helen";
  }, [settings.selectedVoiceId, voices]);

  const NAV_ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "library", label: "Library", icon: FolderOpen },
    { id: "reader", label: "Reader", icon: BookOpen },
    { id: "translate", label: "Translate", icon: Languages },
    { id: "scenarios", label: "Scenarios", icon: Layers },
    { id: "settings", label: "Settings", icon: SettingsIcon },
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusMessage}
      </div>

      {/* Desktop Collapsible Left Sidebar */}
      <aside
        aria-label="Primary Navigation"
        className={`hidden md:flex flex-col shrink-0 border-r sticky top-0 h-screen transition-all duration-200 ${
          sidebarCollapsed ? "w-20" : "w-56"
        }`}
        style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
      >
        <div className="p-4 flex items-center justify-between border-b" style={{ borderColor: "var(--surface-border)" }}>
          {!sidebarCollapsed && (
            <span className="font-bold text-base flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-[#FF5A36] text-white flex items-center justify-center text-xs">
                A
              </span>
              AuraRead
            </span>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-[#FF5A36]/10"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 p-2 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-semibold transition ${
                  active ? "bg-[#FF5A36]/12 text-[#FF5A36]" : "opacity-75 hover:opacity-100"
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                {!sidebarCollapsed && <span>{label}</span>}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Workspace Area */}
      <div className="flex-1 min-w-0 relative">
        {activeTab === "library" && (
          <LibraryScreen
            documents={libraryDocs}
            activeDocId={doc?.metadata.id || null}
            userEmail={userEmail}
            renderingProgress={renderingProgress}
            onSelectDocument={(selected) => {
              setDoc(selected);
              setBookmarks(loadBookmarks(selected.metadata.id));
              setActiveTab("reader");
            }}
            onOpenIngest={() => setIngestOpen(true)}
            onOpenAuth={() => setAuthOpen(true)}
            onJoinStudyGroup={(code) => {
              setAiTitle(`Study Group: ${code}`);
              setAiContent(`Connected to shared listen-along room ${code}. Playback position syncs with participants.`);
              setStudyOpen(true);
            }}
          />
        )}

        {activeTab === "reader" && (
          <>
            {/* Reader Top Bar */}
            <header
              className="sticky top-0 z-20 px-4 py-2.5 flex items-center justify-between gap-2 backdrop-blur-md border-b"
              style={{
                backgroundColor: "color-mix(in srgb, var(--surface-bg) 88%, transparent)",
                borderColor: "var(--surface-border)",
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTab("library")}
                className="min-h-[40px] px-2 rounded-full inline-flex items-center gap-1 text-xs font-semibold hover:bg-[#FF5A36]/10"
              >
                <ArrowLeft className="w-4 h-4" /> Library
              </button>

              <div className="text-center min-w-0">
                <p className="text-xs sm:text-sm font-bold truncate">
                  {doc ? doc.metadata.title : "AuraRead Reader"}
                </p>
                {doc && (
                  <p className="text-[10px] opacity-65">
                    {doc.metadata.page_count} pages • {persona} mode
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setStudyOpen(true)}
                  aria-label="Bookmarks & AI Study"
                  className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-[#FF5A36]/10"
                >
                  <Bookmark className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setStudyOpen(true)}
                  aria-label="AI Study Companion"
                  className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-[#FF5A36]/10 text-[#FF5A36]"
                >
                  <Brain className="w-4 h-4" />
                </button>
              </div>
            </header>

            {doc ? (
              <ReaderCanvas
                doc={doc}
                settings={settings}
                activeWordIndex={activeWordIndex}
                flatWords={flatWords}
                blockActions={blockActions}
                onChangeBlockAction={(id, action) => setBlockActions((p) => ({ ...p, [id]: action }))}
                onWordClick={(idx) => seekToWord(idx, true)}
                onSkipSeconds={skipSeconds}
                onToggleChrome={() => {}}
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
                onQuickTextOptions={() => setActiveTab("settings")}
                onQuickSoundscape={() => setActiveTab("settings")}
                onQuickSleepTimer={() => setActiveTab("settings")}
                onQuickVoiceQa={handleTapToAskVoice}
              />
            ) : (
              <main className="mx-auto flex min-h-[75vh] max-w-md flex-col items-center justify-center px-6 text-center">
                <BookOpen className="w-12 h-12 text-[#FF5A36] mb-4" />
                <h1 className="text-2xl font-bold">No Document Loaded</h1>
                <p className="text-xs opacity-70 mt-2 mb-6">
                  Import a PDF, DOCX, EPUB, URL, or paste text from your Library.
                </p>
                <button
                  type="button"
                  onClick={() => setIngestOpen(true)}
                  className="min-h-[48px] px-6 rounded-full bg-[#FF5A36] text-white font-semibold text-sm"
                >
                  Open Document
                </button>
              </main>
            )}
          </>
        )}

        {activeTab === "translate" && (
          <TranslationScenarioStudio
            view="translate"
            doc={doc}
            persona={persona}
            settings={settings}
            voices={voices}
            onChangePersona={setPersona}
            onUpdateSettings={updateSettings}
            onVoiceAdded={(v) => setVoices((prev) => [v, ...prev])}
            onGeneratePodcast={handleGeneratePodcast}
            onStartShadowPlayback={async (orig, trans, lang) => {
              const combined = `${orig}\n\n${trans}`;
              const shadowDoc = await ingestRawText(`Shadow (${lang.toUpperCase()})`, combined);
              await loadNewDocument(shadowDoc, false);
              seekToWord(0, true);
            }}
          />
        )}

        {activeTab === "scenarios" && (
          <TranslationScenarioStudio
            view="scenarios"
            doc={doc}
            persona={persona}
            settings={settings}
            voices={voices}
            onChangePersona={setPersona}
            onUpdateSettings={updateSettings}
            onVoiceAdded={(v) => setVoices((prev) => [v, ...prev])}
            onGeneratePodcast={handleGeneratePodcast}
            onStartShadowPlayback={async () => {}}
          />
        )}

        {activeTab === "settings" && (
          <SettingsView
            settings={settings}
            onUpdateSettings={updateSettings}
            rules={rules}
            onUpdateRules={updateRules}
            onImportPhoneticsFile={handleImportPhoneticsFile}
            customSoundscapes={customSoundscapes}
            onUploadSoundscape={handleUploadSoundscape}
            onDeleteSoundscape={handleDeleteSoundscape}
            onOpenVoiceSelector={() => setVoiceOpen(true)}
            selectedVoiceName={selectedVoiceName}
            onExportAudio={handleExportAudio}
            isExporting={isExporting}
            userEmail={userEmail}
            onOpenAuth={() => setAuthOpen(true)}
            analytics={analytics}
            offlineDocCount={libraryDocs.length}
          />
        )}
      </div>

      {/* Persistent Floating Dynamic Pill Player */}
      <DynamicPillPlayer
        playbackState={playbackState}
        speed={speed}
        persona={persona}
        subScenario={settings.subScenario}
        voiceName={selectedVoiceName}
        bufferedRatio={bufferedRatio}
        synthesizingRatio={synthesizingRatio}
        progressRatio={progressRatio}
        etaMinutes={etaMinutes}
        onRewind15={() => skipSeconds(-15)}
        onForward15={() => skipSeconds(15)}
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
        onOpenVoiceSelector={() => setVoiceOpen(true)}
        onTapToAskVoice={handleTapToAskVoice}
      />

      {/* Mobile 5-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t grid grid-cols-5 safe-bottom backdrop-blur-xl"
        style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                active ? "text-[#FF5A36]" : "opacity-65"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Drawers */}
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
        onUploadFile={async (file, onProgress) => {
          setRenderingProgress({ active: true, percent: 15, label: "Analyzing layout & rendering voices...", etaSec: 8 });
          try {
            const parsed = await uploadDocumentWithProgress(file, (page, total, stage) => {
              const pct = Math.min(95, Math.round((page / Math.max(1, total)) * 100));
              setRenderingProgress({
                active: true,
                percent: pct,
                label: `${stage} (${page}/${total})...`,
                etaSec: Math.max(1, total - page),
              });
              onProgress?.(page, total, stage);
            });
            await loadNewDocument(parsed);
          } finally {
            setRenderingProgress({ active: false, percent: 100, label: "", etaSec: 0 });
          }
        }}
        onIngestUrl={async (u) => loadNewDocument(await ingestDocumentUrl(u))}
        onIngestText={async (t, txt) => loadNewDocument(await ingestRawText(t, txt))}
        libraryDocs={libraryDocs}
        onSelectLibraryDoc={(d) => {
          setDoc(d);
          setActiveTab("reader");
        }}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        userEmail={userEmail}
        onAuthChanged={setUserEmail}
        onEnableAccessibilityPreset={() =>
          updateSettings({ font: "dyslexic", readingRuler: true, lineHeight: 1.8 })
        }
      />

      <ScenarioPickerModal
        open={scenarioPickerOpen}
        documentTitle={doc?.metadata.title || "Uploaded Document"}
        initialPersona={persona}
        initialScenario={settings.subScenario}
        onConfirm={async (chosenPersona, chosenScenario) => {
          setPersona(chosenPersona);
          updateSettings({ subScenario: chosenScenario });
          if (doc) {
            const updated = {
              ...doc,
              metadata: { ...doc.metadata, persona: chosenPersona },
            };
            setDoc(updated);
            await saveDocumentOffline(updated);
            setLibraryDocs(await loadOfflineDocuments());
          }
          setScenarioPickerOpen(false);
          setActiveTab("reader");
        }}
        onClose={() => setScenarioPickerOpen(false)}
      />

      {/* Tap-to-Ask Voice Q&A Modal */}
      {voiceQaOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-3xl border p-5 space-y-3 shadow-2xl" style={{ backgroundColor: "var(--surface-bg)", borderColor: "var(--surface-border)" }}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Mic className="w-4 h-4 text-[#FF5A36]" /> Tap-to-Ask Voice Q&amp;A
              </h3>
              <button type="button" onClick={() => setVoiceQaOpen(false)} aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            {isListeningVoice && <p className="text-xs text-[#FF5A36] font-semibold">Listening...</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitVoiceQa(voiceQaQuestion);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                placeholder="Ask about the current passage..."
                value={voiceQaQuestion}
                onChange={(e) => setVoiceQaQuestion(e.target.value)}
                className="min-h-[44px] flex-1 rounded-xl border px-3 text-xs bg-transparent"
                style={{ borderColor: "var(--surface-border)" }}
              />
              <button type="submit" className="min-h-[44px] px-4 rounded-xl bg-[#FF5A36] text-white text-xs font-semibold">
                Ask
              </button>
            </form>
            {voiceQaAnswer && (
              <div className="rounded-2xl border p-3 text-xs leading-relaxed" style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--surface-border)" }}>
                {voiceQaAnswer}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setVoiceQaOpen(false);
                seekToWord(activeWordIndex, true);
              }}
              className="min-h-[42px] w-full rounded-xl border text-xs font-semibold"
              style={{ borderColor: "var(--surface-border)" }}
            >
              Resume Reading at Word #{activeWordIndex + 1}
            </button>
          </div>
        </div>
      )}

      {/* Interactive Mock Oral Exam Modal */}
      {oralExamOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-3xl border p-5 space-y-3 shadow-2xl" style={{ backgroundColor: "var(--surface-bg)", borderColor: "var(--surface-border)" }}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FF5A36]" /> Mock Oral Exam
              </h3>
              <button type="button" onClick={() => setOralExamOpen(false)} aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm font-medium">{oralQuestion}</p>
            <textarea
              rows={3}
              placeholder="Type or dictate your spoken answer..."
              value={oralAnswer}
              onChange={(e) => setOralAnswer(e.target.value)}
              className="w-full rounded-xl border p-3 text-xs bg-transparent"
              style={{ borderColor: "var(--surface-border)" }}
            />
            <button
              type="button"
              onClick={async () => {
                const res = await runOralExamApi(oralPassage, oralQuestion, oralAnswer);
                setOralFeedback(res.feedback || "");
                if (res.feedback && typeof window !== "undefined" && "speechSynthesis" in window) {
                  window.speechSynthesis.speak(new SpeechSynthesisUtterance(res.feedback));
                }
              }}
              className="min-h-[44px] w-full rounded-xl bg-[#FF5A36] text-white text-xs font-semibold"
            >
              Evaluate Answer
            </button>
            {oralFeedback && <p className="text-xs rounded-xl p-3 bg-[#FF5A36]/10">{oralFeedback}</p>}
            <button
              type="button"
              onClick={() => {
                setOralExamOpen(false);
                seekToWord(activeWordIndex, true);
              }}
              className="min-h-[40px] w-full rounded-xl border text-xs font-semibold"
              style={{ borderColor: "var(--surface-border)" }}
            >
              Continue Lecture
            </button>
          </div>
        </div>
      )}

      {/* Dual-Host AI Podcast Modal */}
      {podcastOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-3xl border p-5 space-y-3 shadow-2xl max-h-[82vh] overflow-y-auto" style={{ backgroundColor: "var(--surface-bg)", borderColor: "var(--surface-border)" }}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Dual-Host AI Podcast Script</h3>
              <button type="button" onClick={() => setPodcastOpen(false)} aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {podcastScript.map((line, i) => (
                <div key={i} className="rounded-xl border p-2.5" style={{ borderColor: "var(--surface-border)" }}>
                  <span className="font-bold text-[#FF5A36]">{line.speaker}: </span>
                  <span>{line.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
