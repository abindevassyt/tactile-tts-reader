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

export const SUPPORTED_LANGUAGES: { code: string; label: string }[] = [
  { code: "es", label: "Spanish (Español)" },
  { code: "fr", label: "French (Français)" },
  { code: "de", label: "German (Deutsch)" },
  { code: "it", label: "Italian (Italiano)" },
  { code: "pt", label: "Portuguese (Português)" },
  { code: "hi", label: "Hindi (हिन्दी)" },
  { code: "ta", label: "Tamil (தமிழ்)" },
  { code: "te", label: "Telugu (తెలుగు)" },
  { code: "ml", label: "Malayalam (മലയാളം)" },
  { code: "kn", label: "Kannada (ಕನ್ನಡ)" },
  { code: "bn", label: "Bengali (বাংলা)" },
  { code: "mr", label: "Marathi (मराठी)" },
  { code: "gu", label: "Gujarati (ગુજરાતી)" },
  { code: "pa", label: "Punjabi (ਪੰਜਾਬੀ)" },
  { code: "ur", label: "Urdu (اردو)" },
  { code: "ja", label: "Japanese (日本語)" },
  { code: "ko", label: "Korean (한국어)" },
  { code: "zh", label: "Chinese (中文)" },
  { code: "ar", label: "Arabic (العربية)" },
  { code: "ru", label: "Russian (Русский)" },
  { code: "nl", label: "Dutch (Nederlands)" },
  { code: "tr", label: "Turkish (Türkçe)" },
  { code: "pl", label: "Polish (Polski)" },
  { code: "sv", label: "Swedish (Svenska)" },
  { code: "no", label: "Norwegian (Norsk)" },
  { code: "da", label: "Danish (Dansk)" },
  { code: "fi", label: "Finnish (Suomi)" },
  { code: "el", label: "Greek (Ελληνικά)" },
  { code: "cs", label: "Czech (Čeština)" },
  { code: "ro", label: "Romanian (Română)" },
  { code: "hu", label: "Hungarian (Magyar)" },
  { code: "uk", label: "Ukrainian (Українська)" },
  { code: "vi", label: "Vietnamese (Tiếng Việt)" },
  { code: "th", label: "Thai (ไทย)" },
  { code: "id", label: "Indonesian (Bahasa)" },
  { code: "ms", label: "Malay (Melayu)" },
  { code: "fil", label: "Filipino (Tagalog)" },
  { code: "he", label: "Hebrew (עברית)" },
  { code: "fa", label: "Persian (فارسی)" },
  { code: "sw", label: "Swahili (Kiswahili)" },
  { code: "af", label: "Afrikaans" },
  { code: "ca", label: "Catalan (Català)" },
  { code: "hr", label: "Croatian (Hrvatski)" },
  { code: "sk", label: "Slovak (Slovenčina)" },
  { code: "bg", label: "Bulgarian (Български)" },
  { code: "lt", label: "Lithuanian (Lietuvių)" },
  { code: "lv", label: "Latvian (Latviešu)" },
  { code: "et", label: "Estonian (Eesti)" },
  { code: "sl", label: "Slovenian (Slovenščina)" },
  { code: "sr", label: "Serbian (Српски)" },
  { code: "en", label: "English" },
];

export const BUILTIN_FALLBACK_VOICES: VoiceProfile[] = [
  {
    id: "helen-prof",
    name: "Prof. Helen",
    gender: "Female",
    age_group: "Adult",
    accent: "US English",
    style: "Clear",
    provider: "azure-neural",
    provider_voice_id: "en-US-JennyNeural",
    description: "Crisp university lecture voice ideal for cognitive science and study notes.",
  },
  {
    id: "sofia-warm",
    name: "Sofia (Warm)",
    gender: "Female",
    age_group: "Young Adult",
    accent: "Spanish / US",
    style: "Warm",
    provider: "elevenlabs",
    provider_voice_id: "en-US-AriaNeural",
    description: "Warm, expressive voice for storytelling, romance, and bilingual study.",
  },
  {
    id: "diego-narrator",
    name: "Diego (Narrator)",
    gender: "Male",
    age_group: "Adult",
    accent: "Neutral / US",
    style: "Dramatic",
    provider: "elevenlabs",
    provider_voice_id: "en-US-GuyNeural",
    description: "Deep, grounded narrator for thrillers, mysteries, and male dialogue.",
  },
  {
    id: "ana-young-girl",
    name: "Young Girl (Ana)",
    gender: "Female",
    age_group: "Child",
    accent: "US English",
    style: "Expressive",
    provider: "azure-neural",
    provider_voice_id: "en-US-AnaNeural",
    description: "10 yrs • Child-capable neural voice for kids stories and young dialogue.",
  },
  {
    id: "leo-young-boy",
    name: "Young Boy (Leo)",
    gender: "Male",
    age_group: "Child",
    accent: "US English",
    style: "Expressive",
    provider: "azure-neural",
    provider_voice_id: "en-US-ChristopherNeural",
    description: "8 yrs • Prosody-calibrated youthful boy voice for children's adventures.",
  },
  {
    id: "davis-senior",
    name: "Arthur (Senior)",
    gender: "Male",
    age_group: "Senior",
    accent: "US English",
    style: "Dramatic",
    provider: "elevenlabs",
    provider_voice_id: "en-US-DavisNeural",
    description: "Wise, unhurried senior storyteller voice with gravitas.",
  },
];

async function fetchWithTimeout(input: string, init: RequestInit, timeoutMs = 6000): Promise<Response> {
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
    }, 15000);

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
  } catch {}

  onProgress?.(1, 1, "Parsing locally on device");
  return await parseFileClientSide(file);
}

export async function ingestDocumentUrl(url: string): Promise<ParsedDocument> {
  const res = await fetchWithTimeout(
    `${getApiBase()}/api/documents/url`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    },
    12000
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "URL extraction failed" }));
    throw new Error(err.detail || "URL extraction failed");
  }
  return await res.json();
}

export async function ingestRawText(title: string, text: string): Promise<ParsedDocument> {
  try {
    const res = await fetchWithTimeout(
      `${getApiBase()}/api/documents/text`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, text, format: "md" }),
      },
      4000
    );
    if (res.ok) return await res.json();
  } catch {}
  return parsePlainTextClient(text, title || "Pasted Document", "md", "pasted.md");
}

export async function fetchVoices(): Promise<VoiceProfile[]> {
  try {
    const res = await fetchWithTimeout(`${getApiBase()}/api/tts/voices`, { cache: "no-store" }, 3500);
    if (!res.ok) return BUILTIN_FALLBACK_VOICES;
    const data = await res.json();
    return Array.isArray(data) && data.length ? data : BUILTIN_FALLBACK_VOICES;
  } catch {
    return BUILTIN_FALLBACK_VOICES;
  }
}

export async function previewVoice(voiceId: string, scenario?: SubScenario): Promise<Blob> {
  const res = await fetchWithTimeout(
    `${getApiBase()}/api/tts/preview`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voice_id: voiceId, scenario }),
    },
    8000
  );
  if (!res.ok) throw new Error("Voice preview failed");
  return await res.blob();
}

export async function cloneVoiceApi(
  name: string,
  gender: string,
  ageGroup: string,
  style: string,
  sample: Blob | File
): Promise<VoiceProfile> {
  const form = new FormData();
  form.append("name", name);
  form.append("gender", gender);
  form.append("age_group", ageGroup);
  form.append("style", style);
  form.append("sample", sample, "voice-sample.webm");
  try {
    const res = await fetchWithTimeout(`${getApiBase()}/api/tts/clone-voice`, { method: "POST", body: form }, 8000);
    if (res.ok) return await res.json();
  } catch {}
  return {
    id: `clone-local-${Date.now()}`,
    name,
    gender: (gender as VoiceProfile["gender"]) || "Female",
    age_group: (ageGroup as VoiceProfile["age_group"]) || "Adult",
    accent: "Custom Sample",
    style,
    provider: "cloned-local",
    provider_voice_id: "en-US-AriaNeural",
    description: "Custom on-device voice profile",
    is_custom_clone: true,
  };
}

export async function importPhoneticsFile(
  file: File
): Promise<{ pattern: string; replacement: string; is_regex: boolean; case_sensitive: boolean }[]> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetchWithTimeout(`${getApiBase()}/api/tts/import-phonetics`, { method: "POST", body: form }, 10000);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Phonetic file import failed" }));
    throw new Error(err.detail || "Phonetic file import failed");
  }
  return await res.json();
}

export async function translateTextApi(
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<{ translated_text: string; localized_voice_id: string; provider: string }> {
  try {
    const res = await fetchWithTimeout(
      `${getApiBase()}/api/translate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, source_lang: sourceLang, target_lang: targetLang }),
      },
      10000
    );
    if (res.ok) return await res.json();
  } catch {}
  return {
    translated_text: `[${targetLang.toUpperCase()}] ${text}`,
    localized_voice_id: "en-US-JennyNeural",
    provider: "offline-preview",
  };
}

export async function runOralExamApi(
  passage: string,
  question?: string,
  userAnswer?: string
): Promise<{ question: string; feedback?: string; score_hint?: string }> {
  try {
    const res = await fetchWithTimeout(
      `${getApiBase()}/api/ai/oral-exam`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passage, question, user_answer: userAnswer }),
      },
      8000
    );
    if (res.ok) return await res.json();
  } catch {}
  return {
    question: `In your own words, what is the key takeaway from: "${passage.slice(0, 90)}..."?`,
    feedback: userAnswer ? "Good effort! Review the highlighted sentence to reinforce key terms." : undefined,
    score_hint: "Offline practice",
  };
}

export async function generatePodcastApi(
  text: string,
  title?: string
): Promise<{ title: string; script: { speaker: string; voice_id: string; text: string }[]; provider: string }> {
  const res = await fetchWithTimeout(
    `${getApiBase()}/api/ai/podcast`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, title }),
    },
    10000
  );
  if (!res.ok) throw new Error("Podcast generation failed");
  return await res.json();
}

export async function requestAiAssist(
  action: "summarize_chapter" | "explain_simply" | "summarize_table_or_code" | "qa",
  text: string,
  contextTitle?: string,
  question?: string
): Promise<{ result: string; provider: string }> {
  try {
    const endpoint = action === "qa" ? "/api/ai/qa" : "/api/ai/assist";
    const body =
      action === "qa"
        ? { passage: text, question: question || "", context_title: contextTitle }
        : { action, text, context_title: contextTitle, question };
    const res = await fetchWithTimeout(
      `${getApiBase()}${endpoint}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      8000
    );
    if (res.ok) return await res.json();
  } catch {}

  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.trim());
  if (action === "qa" && question) {
    const qWords = question.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    const best = [...sentences].sort(
      (a, b) =>
        qWords.filter((w) => b.toLowerCase().includes(w)).length -
        qWords.filter((w) => a.toLowerCase().includes(w)).length
    );
    return { result: `Based on this passage: ${best.slice(0, 2).join(" ")}`, provider: "on-device-fallback" };
  }
  return { result: sentences.slice(0, 3).join(" ") || text.slice(0, 220), provider: "on-device-fallback" };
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
  if (!res.ok) throw new Error("Audio export failed");
  return await res.blob();
}
