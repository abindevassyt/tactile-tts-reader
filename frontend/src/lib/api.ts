import {
  NonProseAction,
  ParsedDocument,
  PersonaMode,
  PronunciationRule,
  SubScenario,
  VoiceProfile,
} from "@/types/reader";

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const LOCAL_FALLBACK_SAMPLE: ParsedDocument = {
  metadata: {
    id: "sample-local-01",
    title: "The Architecture of Calm Attention",
    author: "Tactile Reader Studio",
    source_type: "sample",
    source_name: "sample-guide.md",
    page_count: 2,
    word_count: 142,
    estimated_minutes: 0.9,
    ocr_used: false,
    cleaned_noise_count: 0,
  },
  chapters: [
    {
      id: "ch-1",
      title: "The Architecture of Calm Attention",
      index: 0,
      blocks: [
        {
          id: "blk-h1",
          type: "heading",
          level: 1,
          raw_text: "The Architecture of Calm Attention",
          non_prose_action: "read",
          sentences: [
            {
              id: "s-1",
              text: "The Architecture of Calm Attention",
              is_dialogue: false,
              words: [
                { id: "w-0", text: "The", index: 0 },
                { id: "w-1", text: "Architecture", index: 1 },
                { id: "w-2", text: "of", index: 2 },
                { id: "w-3", text: "Calm", index: 3 },
                { id: "w-4", text: "Attention", index: 4 },
              ],
            },
          ],
        },
        {
          id: "blk-p1",
          type: "paragraph",
          level: 0,
          raw_text:
            "Welcome to Tactile Reader, a multipurpose text-to-speech studio designed for deep comprehension, expressive storytelling, and neurodivergent comfort. Notice how the active word is highlighted in Warm Amber while the surrounding sentence gently guides your eyes.",
          non_prose_action: "read",
          sentences: [
            {
              id: "s-2",
              text: "Welcome to Tactile Reader, a multipurpose text-to-speech studio designed for deep comprehension, expressive storytelling, and neurodivergent comfort.",
              is_dialogue: false,
              words: "Welcome to Tactile Reader, a multipurpose text-to-speech studio designed for deep comprehension, expressive storytelling, and neurodivergent comfort."
                .split(" ")
                .map((t, i) => ({ id: `w-${5 + i}`, text: t, index: 5 + i })),
            },
            {
              id: "s-3",
              text: "Notice how the active word is highlighted in Warm Amber while the surrounding sentence gently guides your eyes.",
              is_dialogue: false,
              words: "Notice how the active word is highlighted in Warm Amber while the surrounding sentence gently guides your eyes."
                .split(" ")
                .map((t, i) => ({ id: `w-${24 + i}`, text: t, index: 24 + i })),
            },
          ],
        },
        {
          id: "blk-b1",
          type: "bullet",
          level: 0,
          raw_text: "Study Mode introduces crisp articulation, 800ms pauses after headings, and 400ms pauses after bullet items.",
          non_prose_action: "read",
          sentences: [
            {
              id: "s-4",
              text: "Study Mode introduces crisp articulation, 800ms pauses after headings, and 400ms pauses after bullet items.",
              is_dialogue: false,
              words: "Study Mode introduces crisp articulation, 800ms pauses after headings, and 400ms pauses after bullet items."
                .split(" ")
                .map((t, i) => ({ id: `w-${43 + i}`, text: t, index: 43 + i })),
            },
          ],
        },
      ],
    },
    {
      id: "ch-2",
      title: "Chapter 2: A Dialogue in the Observatory",
      index: 1,
      blocks: [
        {
          id: "blk-h2",
          type: "heading",
          level: 2,
          raw_text: "Chapter 2: A Dialogue in the Observatory",
          non_prose_action: "read",
          sentences: [
            {
              id: "s-5",
              text: "Chapter 2: A Dialogue in the Observatory",
              is_dialogue: false,
              words: "Chapter 2: A Dialogue in the Observatory"
                .split(" ")
                .map((t, i) => ({ id: `w-${59 + i}`, text: t, index: 59 + i })),
            },
          ],
        },
        {
          id: "blk-d1",
          type: "paragraph",
          level: 0,
          raw_text:
            '"Are you sure the neural prosody engine can distinguish spoken dialogue from narration in real time?" Maya asked, leaning over the spectrogram monitor.',
          non_prose_action: "read",
          sentences: [
            {
              id: "s-6",
              text: '"Are you sure the neural prosody engine can distinguish spoken dialogue from narration in real time?" Maya asked, leaning over the spectrogram monitor.',
              is_dialogue: true,
              speaker: "character",
              words: '"Are you sure the neural prosody engine can distinguish spoken dialogue from narration in real time?" Maya asked, leaning over the spectrogram monitor.'
                .split(" ")
                .map((t, i) => ({
                  id: `w-${66 + i}`,
                  text: t,
                  index: 66 + i,
                  is_dialogue: i < 16,
                })),
            },
          ],
        },
      ],
    },
  ],
};

export async function fetchSampleDocument(): Promise<ParsedDocument> {
  try {
    const res = await fetch(`${API_BASE}/api/documents/sample`, { cache: "no-store" });
    if (!res.ok) throw new Error("Failed");
    return await res.json();
  } catch {
    return LOCAL_FALLBACK_SAMPLE;
  }
}

export async function uploadDocumentWithProgress(
  file: File,
  onProgress?: (page: number, total: number, stage: string) => void
): Promise<ParsedDocument> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/api/documents/upload-stream`, {
    method: "POST",
    body: form,
  });

  if (!res.ok || !res.body) {
    // Fallback to standard upload endpoint
    const fallbackRes = await fetch(`${API_BASE}/api/documents/upload`, {
      method: "POST",
      body: form,
    });
    if (!fallbackRes.ok) {
      const err = await fallbackRes.json().catch(() => ({ detail: "Upload failed" }));
      throw new Error(err.detail || "Upload failed");
    }
    return await fallbackRes.json();
  }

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
  throw new Error("Document stream ended unexpectedly");
}

export async function ingestDocumentUrl(url: string): Promise<ParsedDocument> {
  const res = await fetch(`${API_BASE}/api/documents/url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "URL extraction failed" }));
    throw new Error(err.detail || "URL extraction failed");
  }
  return await res.json();
}

export async function ingestRawText(title: string, text: string): Promise<ParsedDocument> {
  const res = await fetch(`${API_BASE}/api/documents/text`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, text, format: "md" }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Text ingestion failed" }));
    throw new Error(err.detail || "Text ingestion failed");
  }
  return await res.json();
}

export async function fetchVoices(): Promise<VoiceProfile[]> {
  try {
    const res = await fetch(`${API_BASE}/api/tts/voices`, { cache: "no-store" });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

export async function previewVoice(voiceId: string): Promise<Blob> {
  const res = await fetch(`${API_BASE}/api/tts/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ voice_id: voiceId }),
  });
  if (!res.ok) throw new Error("Voice preview failed");
  return await res.blob();
}

export async function importPhoneticsFile(
  file: File
): Promise<{ pattern: string; replacement: string; is_regex: boolean; case_sensitive: boolean }[]> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/api/tts/import-phonetics`, {
    method: "POST",
    body: form,
  });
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
  const res = await fetch(`${API_BASE}/api/ai/assist`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, text, context_title: contextTitle, question }),
  });
  if (!res.ok) {
    throw new Error("AI Assist request failed");
  }
  return await res.json();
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
  const res = await fetch(`${API_BASE}/api/documents/export-audio`, {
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
