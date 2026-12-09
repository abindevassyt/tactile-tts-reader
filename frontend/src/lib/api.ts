import { parseFileClientSide, parsePlainTextClient } from "@/lib/clientParser";
import {
  NonProseAction,
  ParsedDocument,
  PersonaMode,
  PronunciationRule,
  SubScenario,
  VoiceProfile,
} from "@/types/reader";

const API_URL_STORAGE_KEY = "tactile_tts_api_url_v1";

export function getApiBase(): string {
  if (typeof window !== "undefined") {
    const custom = localStorage.getItem(API_URL_STORAGE_KEY);
    if (custom && custom.trim()) return custom.trim().replace(/\/+$/, "");
  }
  return process.env.NEXT_PUBLIC_API_URL || "https://tactile-tts-reader.onrender.com";
}

export function setCustomApiBase(url: string): void {
  if (typeof window === "undefined") return;
  if (url.trim()) localStorage.setItem(API_URL_STORAGE_KEY, url.trim());
  else localStorage.removeItem(API_URL_STORAGE_KEY);
}

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://tactile-tts-reader.onrender.com";

export const BUILTIN_FALLBACK_VOICES: VoiceProfile[] = [
  {
    id: "aria-expressive",
    name: "Aria (Expressive)",
    gender: "Female",
    age_group: "Young Adult",
    accent: "US English",
    style: "Storytelling & Warm",
    provider: "device-tts",
    provider_voice_id: "en-US",
    description: "Expressive voice for fiction, romance, and dialogue.",
  },
  {
    id: "andrew-lecture",
    name: "Andrew (Lecturer)",
    gender: "Male",
    age_group: "Adult",
    accent: "US English",
    style: "Clear & Study",
    provider: "device-tts",
    provider_voice_id: "en-US",
    description: "Crisp, balanced voice tuned for technical and academic study.",
  },
  {
    id: "ana-young-girl",
    name: "Ana (Young Girl)",
    gender: "Female",
    age_group: "Child",
    accent: "US English",
    style: "Playful & Bedtime",
    provider: "device-tts",
    provider_voice_id: "en-US",
    description: "Youthful voice for kids stories and bedtime dialogue.",
  },
  {
    id: "leo-young-boy",
    name: "Leo (Young Boy)",
    gender: "Male",
    age_group: "Child",
    accent: "US English",
    style: "Bright & Curious",
    provider: "device-tts",
    provider_voice_id: "en-US",
    description: "Youthful boy voice for children's books.",
  },
  {
    id: "davis-senior",
    name: "Arthur (Senior)",
    gender: "Male",
    age_group: "Senior",
    accent: "US English",
    style: "Wise & Measured",
    provider: "device-tts",
    provider_voice_id: "en-US",
    description: "Unhurried senior storyteller voice.",
  },
];

async function fetchWithTimeout(input: string, init: RequestInit, timeoutMs = 4000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function uploadDocumentWithProgress(
  file: File,
  onProgress?: (page: number, total: number, stage: string) => void
): Promise<ParsedDocument> {
  const base = getApiBase();
  const form = new FormData();
  form.append("file", file);

  try {
    const res = await fetchWithTimeout(`${base}/api/documents/upload-stream`, {
      method: "POST",
      body: form,
    }, 6000);

    if (res.ok && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";

        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          const evt = JSON.parse(line.slice(5).trim());
          if (evt.type === "progress" && onProgress) {
            onProgress(evt.page, evt.total, evt.stage);
          } else if (evt.type === "complete") {
            return evt.document as ParsedDocument;
          } else if (evt.type === "error") {
            throw new Error(evt.detail || "Failed to parse document");
          }
        }
      }
    }
  } catch {
    // Fall back to on-device client-side parser when backend is unreachable (mobile offline mode)
  }

  onProgress?.(1, 1, "Parsing locally on device");
  return await parseFileClientSide(file);
}

export async function ingestDocumentUrl(url: string): Promise<ParsedDocument> {
  const base = getApiBase();
  const res = await fetchWithTimeout(
    `${base}/api/documents/url`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    },
    10000
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "URL extraction failed" }));
    throw new Error(err.detail || "URL extraction failed");
  }
  return await res.json();
}

export async function ingestRawText(title: string, text: string): Promise<ParsedDocument> {
  const base = getApiBase();
  try {
    const res = await fetchWithTimeout(
      `${base}/api/documents/text`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, text, format: "md" }),
      },
      3000
    );
    if (res.ok) return await res.json();
  } catch {
    // Offline fallback
  }
  return parsePlainTextClient(text, title || "Pasted Document", "md", "pasted.md");
}

export async function fetchVoices(): Promise<VoiceProfile[]> {
  try {
    const res = await fetchWithTimeout(`${getApiBase()}/api/tts/voices`, { cache: "no-store" }, 2500);
    if (!res.ok) return BUILTIN_FALLBACK_VOICES;
    const data = await res.json();
    return Array.isArray(data) && data.length ? data : BUILTIN_FALLBACK_VOICES;
  } catch {
    return BUILTIN_FALLBACK_VOICES;
  }
}

export async function previewVoice(voiceId: string): Promise<Blob> {
  const res = await fetchWithTimeout(
    `${getApiBase()}/api/tts/preview`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voice_id: voiceId }),
    },
    5000
  );
  if (!res.ok) throw new Error("Voice preview failed");
  return await res.blob();
}

export async function importPhoneticsFile(
  file: File
): Promise<{ pattern: string; replacement: string; is_regex: boolean; case_sensitive: boolean }[]> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetchWithTimeout(
    `${getApiBase()}/api/tts/import-phonetics`,
    {
      method: "POST",
      body: form,
    },
    8000
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Phonetic file import failed" }));
    throw new Error(err.detail || "Phonetic file import failed");
  }
  return await res.json();
}

export async function requestAiAssist(
  action: "summarize_chapter" | "explain_simply" | "summarize_table_or_code" | "qa",
  text: string,
  contextTitle?: string,
  question?: string
): Promise<{ result: string; provider: string }> {
  try {
    const res = await fetchWithTimeout(
      `${getApiBase()}/api/ai/assist`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, text, context_title: contextTitle, question }),
      },
      6000
    );
    if (res.ok) return await res.json();
  } catch {}

  // Offline local extractive fallback
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.trim());
  if (action === "qa" && question) {
    const qWords = question.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    const best = [...sentences].sort(
      (a, b) =>
        qWords.filter((w) => b.toLowerCase().includes(w)).length -
        qWords.filter((w) => a.toLowerCase().includes(w)).length
    );
    return {
      result: `Based on this passage: ${best.slice(0, 2).join(" ")}`,
      provider: "on-device-fallback",
    };
  }
  return {
    result: sentences.slice(0, 3).join(" ") || text.slice(0, 220),
    provider: "on-device-fallback",
  };
}

export async function exportDocumentAudioFile(
  doc: ParsedDocument,
  persona: PersonaMode,
  speed: number,
  format: "mp3" | "m4b",
  rules: PronunciationRule[],
  nonProseMode: NonProseAction,
  subScenario?: SubScenario,
  voiceId?: string | null
): Promise<Blob> {
  const res = await fetch(`${getApiBase()}/api/documents/export-audio`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      document: doc,
      persona,
      sub_scenario: subScenario,
      voice_id: voiceId,
      speed,
      format,
      pronunciation_rules: rules.map(({ pattern, replacement, is_regex, case_sensitive }) => ({
        pattern,
        replacement,
        is_regex,
        case_sensitive,
      })),
      non_prose_mode: nonProseMode,
    }),
  });
  if (!res.ok) {
    throw new Error("Audio export failed");
  }
  return await res.blob();
}
