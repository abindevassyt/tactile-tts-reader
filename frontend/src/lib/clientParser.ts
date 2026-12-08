import JSZip from "jszip";
import { Chapter, ContentBlock, ParsedDocument, Sentence, WordToken } from "@/types/reader";

const DIALOGUE_RE = /("[^"]+"|“[^”]+”)/;
const SENTENCE_SPLIT_RE = /(?<=[.!?\"”])\s+(?=[A-Z0-9"“‘'(])/;

function tokenizeSentence(text: string, sentId: string, wordCounter: { count: number }): Sentence {
  const isDialogue = DIALOGUE_RE.test(text);
  const tokens = text.split(/\s+/).filter(Boolean);
  let inQuote = false;
  const words: WordToken[] = tokens.map((tok) => {
    if (tok.startsWith('"') || tok.startsWith("“")) inQuote = true;
    const idx = wordCounter.count++;
    const w: WordToken = {
      id: `w-${idx}`,
      text: tok,
      index: idx,
      is_dialogue: inQuote || tok.includes('"') || tok.includes("“") || tok.includes("”"),
    };
    if (
      tok.endsWith('"') ||
      tok.endsWith("”") ||
      tok.endsWith('".') ||
      tok.endsWith('",') ||
      tok.endsWith('”.')
    ) {
      inQuote = false;
    }
    return w;
  });

  return {
    id: sentId,
    text,
    words,
    is_dialogue: isDialogue,
    speaker: isDialogue ? "character" : "narrator",
  };
}

export function parsePlainTextClient(
  text: string,
  title: string,
  sourceType: "txt" | "md" | "pdf" | "docx" | "epub" = "txt",
  sourceName = "document.txt"
): ParsedDocument {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const chapters: Chapter[] = [];
  let currentChapter: Chapter = {
    id: `ch-0`,
    title: title || "Chapter 1",
    index: 0,
    blocks: [],
  };
  const wordCounter = { count: 0 };
  let paraBuf: string[] = [];

  const pushBlock = (type: ContentBlock["type"], rawText: string, level = 0) => {
    const clean = rawText.trim();
    if (!clean) return;
    if (type === "heading" && level <= 2 && currentChapter.blocks.length > 0) {
      chapters.push(currentChapter);
      currentChapter = {
        id: `ch-${chapters.length}`,
        title: clean.slice(0, 120),
        index: chapters.length,
        blocks: [],
      };
    }

    const rawSents = clean.split(SENTENCE_SPLIT_RE).filter((s) => s.trim());
    const sentences = (rawSents.length ? rawSents : [clean]).map((s, idx) =>
      tokenizeSentence(s.trim(), `s-${currentChapter.blocks.length}-${idx}-${wordCounter.count}`, wordCounter)
    );

    currentChapter.blocks.push({
      id: `blk-${chapters.length}-${currentChapter.blocks.length}`,
      type,
      level,
      raw_text: clean,
      sentences,
      non_prose_action: "read",
    });
  };

  const flushPara = () => {
    if (paraBuf.length > 0) {
      pushBlock("paragraph", paraBuf.join(" "));
      paraBuf = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      continue;
    }
    const hMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (hMatch) {
      flushPara();
      pushBlock("heading", hMatch[2], hMatch[1].length);
      continue;
    }
    if (/^(?:[-•*●▪]|\d+[.)])\s+/.test(trimmed)) {
      flushPara();
      pushBlock("bullet", trimmed.replace(/^(?:[-•*●▪]|\d+[.)])\s+/, ""));
      continue;
    }
    if (trimmed.startsWith(">")) {
      flushPara();
      pushBlock("quote", trimmed.replace(/^>+\s*/, ""));
      continue;
    }
    paraBuf.push(trimmed);
  }
  flushPara();

  if (currentChapter.blocks.length > 0 || chapters.length === 0) {
    chapters.push(currentChapter);
  }

  return {
    metadata: {
      id: `doc-local-${Date.now()}`,
      title: title || sourceName,
      source_type: sourceType,
      source_name: sourceName,
      page_count: Math.max(1, chapters.length),
      word_count: wordCounter.count,
      estimated_minutes: Math.round((wordCounter.count / 160) * 10) / 10,
      ocr_used: false,
      cleaned_noise_count: 0,
    },
    chapters,
  };
}

export async function parseFileClientSide(file: File): Promise<ParsedDocument> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "txt";
  const baseTitle = file.name.replace(/\.[^.]+$/, "");

  if (ext === "txt" || ext === "md" || ext === "markdown") {
    const text = await file.text();
    return parsePlainTextClient(text, baseTitle, ext === "txt" ? "txt" : "md", file.name);
  }

  if (ext === "docx") {
    const buf = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buf);
    const docXml = await zip.file("word/document.xml")?.async("string");
    if (!docXml) throw new Error("Invalid .docx file.");
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(docXml, "application/xml");
    const paras = Array.from(xmlDoc.getElementsByTagName("w:p"));
    const lines = paras
      .map((p) =>
        Array.from(p.getElementsByTagName("w:t"))
          .map((t) => t.textContent || "")
          .join("")
          .trim()
      )
      .filter(Boolean);
    return parsePlainTextClient(lines.join("\n\n"), baseTitle, "docx", file.name);
  }

  if (ext === "epub") {
    const buf = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buf);
    const htmlFiles = Object.keys(zip.files)
      .filter((name) => /\.(xhtml|html|htm)$/i.test(name))
      .sort();
    const chunks: string[] = [];
    const parser = new DOMParser();
    for (const path of htmlFiles) {
      const html = await zip.file(path)?.async("string");
      if (!html) continue;
      const doc = parser.parseFromString(html, "text/html");
      const text = doc.body?.innerText || doc.body?.textContent || "";
      if (text.trim()) chunks.push(text.trim());
    }
    if (!chunks.length) throw new Error("No readable chapters found in .epub.");
    return parsePlainTextClient(chunks.join("\n\n"), baseTitle, "epub", file.name);
  }

  if (ext === "pdf") {
    // Lightweight client-side PDF text-stream extraction when backend is offline
    const buf = await file.arrayBuffer();
    const raw = new TextDecoder("latin1").decode(new Uint8Array(buf));
    const matches = raw.match(/\(([^()\\]{2,200})\)\s*Tj/g) || [];
    const extracted = matches
      .map((m) => m.replace(/^\(/, "").replace(/\)\s*Tj$/, ""))
      .join(" ")
      .replace(/\s{2,}/g, " ")
      .trim();
    if (extracted.length > 20) {
      return parsePlainTextClient(extracted, baseTitle, "pdf", file.name);
    }
    throw new Error(
      "This PDF requires the Python PyMuPDF backend (or OCR). Configure your Backend Server URL in Aa → Sound or paste text directly."
    );
  }

  throw new Error(`Unsupported file format .${ext}`);
}
