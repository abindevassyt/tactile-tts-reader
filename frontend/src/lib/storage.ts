import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  AudioBookmark,
  CustomSoundscape,
  ListeningAnalytics,
  ParsedDocument,
  PronunciationRule,
  ReaderSettings,
  ReadingProgress,
} from "@/types/reader";

const DB_NAME = "auraread_v2_db";
const DB_VERSION = 2;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("documents")) {
        db.createObjectStore("documents", { keyPath: "metadata.id" });
      }
      if (!db.objectStoreNames.contains("audio_cache")) {
        db.createObjectStore("audio_cache", { keyPath: "cacheKey" });
      }
      if (!db.objectStoreNames.contains("custom_soundscapes")) {
        db.createObjectStore("custom_soundscapes", { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveDocumentOffline(doc: ParsedDocument): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction("documents", "readwrite");
    tx.objectStore("documents").put(doc);
    if (supabase) {
      await supabase.from("documents").upsert({
        id: doc.metadata.id,
        title: doc.metadata.title,
        payload: doc,
        updated_at: new Date().toISOString(),
      });
    }
  } catch {
    if (typeof window !== "undefined") {
      localStorage.setItem(`doc_${doc.metadata.id}`, JSON.stringify(doc));
    }
  }
}

export async function loadOfflineDocuments(): Promise<ParsedDocument[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("documents", "readonly");
      const req = tx.objectStore("documents").getAll();
      req.onsuccess = () => resolve((req.result as ParsedDocument[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function migrateGuestDocumentsToSupabase(userId: string): Promise<number> {
  if (!supabase) return 0;
  const docs = await loadOfflineDocuments();
  let migrated = 0;
  for (const doc of docs) {
    const { error } = await supabase.from("documents").upsert({
      id: doc.metadata.id,
      user_id: userId,
      title: doc.metadata.title,
      payload: doc,
      updated_at: new Date().toISOString(),
    });
    if (!error) migrated++;
  }
  return migrated;
}

export async function saveCustomSoundscape(item: CustomSoundscape): Promise<void> {
  const db = await openDB();
  const tx = db.transaction("custom_soundscapes", "readwrite");
  tx.objectStore("custom_soundscapes").put(item);
}

export async function loadCustomSoundscapes(): Promise<CustomSoundscape[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve) => {
      const tx = db.transaction("custom_soundscapes", "readonly");
      const req = tx.objectStore("custom_soundscapes").getAll();
      req.onsuccess = () => resolve((req.result as CustomSoundscape[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function deleteCustomSoundscape(id: string): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction("custom_soundscapes", "readwrite");
    tx.objectStore("custom_soundscapes").delete(id);
  } catch {}
}

export async function cacheAudioSegment(cacheKey: string, payload: unknown): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction("audio_cache", "readwrite");
    tx.objectStore("audio_cache").put({ cacheKey, payload, savedAt: Date.now() });
  } catch {}
}

export async function getCachedAudioSegment<T>(cacheKey: string): Promise<T | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve) => {
      const tx = db.transaction("audio_cache", "readonly");
      const req = tx.objectStore("audio_cache").get(cacheKey);
      req.onsuccess = () => resolve(req.result ? (req.result.payload as T) : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

const SETTINGS_KEY = "auraread_v2_settings";
const RULES_KEY = "auraread_v2_pronunciation";
const BOOKMARKS_KEY = "auraread_v2_bookmarks";
const PROGRESS_KEY = "auraread_v2_progress";
const ANALYTICS_KEY = "auraread_v2_analytics";

export const DEFAULT_SETTINGS: ReaderSettings = {
  theme: "warm-paper",
  font: "lexend",
  fontSize: 19,
  lineHeight: 1.8,
  letterSpacing: 0.01,
  readingRuler: false,
  rulerLines: 2,
  dialogueMode: true,
  childYouthMode: true,
  mixer: {
    musicTrack: "none",
    musicVolume: 0.25,
    envTrack: "none",
    envVolume: 0.3,
    focusTrack: "none",
    focusVolume: 0.2,
  },
  playAmbientWhilePaused: false,
  nonProseDefault: "summarize",
  subScenario: "classroom_lecture",
  selectedVoiceId: "helen-prof",
  tone: {
    warmth: 0.5,
    pitchOffsetHz: 0,
    enunciationClarity: 0.75,
  },
  smartSkip: {
    skipCitations: true,
    skipUrls: true,
    skipHeadersFooters: true,
    skipTables: false,
    skipParentheticals: false,
    skipMath: false,
  },
  sleepTimer: "off",
  shadowMode: false,
  targetLang: "es",
};

export function loadSettings(): ReaderSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw
      ? {
          ...DEFAULT_SETTINGS,
          ...JSON.parse(raw),
          mixer: { ...DEFAULT_SETTINGS.mixer, ...(JSON.parse(raw).mixer || {}) },
          tone: { ...DEFAULT_SETTINGS.tone, ...(JSON.parse(raw).tone || {}) },
          smartSkip: { ...DEFAULT_SETTINGS.smartSkip, ...(JSON.parse(raw).smartSkip || {}) },
        }
      : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ReaderSettings): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadPronunciationRules(): PronunciationRule[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RULES_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [
    { id: "r1", pattern: "PyMuPDF", replacement: "Pie Mew P D F", is_regex: false, case_sensitive: false },
    { id: "r2", pattern: "WCAG", replacement: "W CAG", is_regex: false, case_sensitive: false },
    { id: "r3", pattern: "Miller's law", replacement: "Millers law", is_regex: false, case_sensitive: false },
  ];
}

export function savePronunciationRules(rules: PronunciationRule[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(RULES_KEY, JSON.stringify(rules));
}

export function loadBookmarks(docId?: string): AudioBookmark[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    const all: AudioBookmark[] = raw ? JSON.parse(raw) : [];
    return docId ? all.filter((b) => b.documentId === docId) : all;
  } catch {
    return [];
  }
}

export function saveBookmark(bm: AudioBookmark): AudioBookmark[] {
  if (typeof window === "undefined") return [];
  const all = loadBookmarks();
  const next = [bm, ...all];
  localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
  return next.filter((b) => b.documentId === bm.documentId);
}

export function deleteBookmark(id: string, docId: string): AudioBookmark[] {
  if (typeof window === "undefined") return [];
  const all = loadBookmarks().filter((b) => b.id !== id);
  localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(all));
  return all.filter((b) => b.documentId === docId);
}

export function saveReadingProgress(progress: ReadingProgress): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(`${PROGRESS_KEY}_${progress.documentId}`, JSON.stringify(progress));
}

export function loadReadingProgress(docId: string): ReadingProgress | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(`${PROGRESS_KEY}_${docId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function loadAnalytics(): ListeningAnalytics {
  const today = new Date().toISOString().slice(0, 10);
  const fallback: ListeningAnalytics = {
    streakDays: 1,
    lastActiveDate: today,
    wordsRead: 0,
    minutesSaved: 0,
    sessionsCompleted: 0,
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(ANALYTICS_KEY);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function recordWordsRead(wordCount: number, speed: number): ListeningAnalytics {
  const cur = loadAnalytics();
  const today = new Date().toISOString().slice(0, 10);
  const streakDays = cur.lastActiveDate === today ? cur.streakDays : cur.streakDays + 1;
  const baseMins = wordCount / 160;
  const saved = speed > 1 ? baseMins - baseMins / speed : 0;
  const next: ListeningAnalytics = {
    streakDays,
    lastActiveDate: today,
    wordsRead: cur.wordsRead + wordCount,
    minutesSaved: Math.round((cur.minutesSaved + saved) * 10) / 10,
    sessionsCompleted: cur.sessionsCompleted + 1,
  };
  if (typeof window !== "undefined") {
    localStorage.setItem(ANALYTICS_KEY, JSON.stringify(next));
  }
  return next;
}
