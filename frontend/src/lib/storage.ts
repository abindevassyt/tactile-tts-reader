import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  AudioBookmark,
  CustomSoundscape,
  ParsedDocument,
  PronunciationRule,
  ReaderSettings,
  ReadingProgress,
} from "@/types/reader";

const DB_NAME = "tactile_tts_reader_db";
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

const SETTINGS_KEY = "tactile_tts_settings_v2";
const RULES_KEY = "tactile_tts_pronunciation_v1";
const BOOKMARKS_KEY = "tactile_tts_bookmarks_v1";
const PROGRESS_KEY = "tactile_tts_progress_v1";

export const DEFAULT_SETTINGS: ReaderSettings = {
  theme: "warm-paper",
  font: "lexend",
  fontSize: 19,
  lineHeight: 1.75,
  letterSpacing: 0.01,
  readingRuler: false,
  rulerLines: 3,
  dialogueMode: true,
  ambientSound: "none",
  ambientVolume: 0.25,
  playAmbientWhilePaused: false,
  nonProseDefault: "summarize",
  subScenario: "classroom_lecture",
  selectedVoiceId: null,
  smartSkip: {
    skipCitations: false,
    skipUrls: false,
    skipTables: false,
  },
  sleepTimer: "off",
};

export function loadSettings(): ReaderSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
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
    { id: "r3", pattern: "Kubernetes", replacement: "Koo-ber-net-ees", is_regex: false, case_sensitive: false },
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
  if (supabase) {
    supabase.from("bookmarks").upsert(bm).then(() => {});
  }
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
  if (supabase) {
    supabase.from("reading_progress").upsert(progress).then(() => {});
  }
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
