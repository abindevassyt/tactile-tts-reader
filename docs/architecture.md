---
layout: default
title: System Architecture — Tactile Reader
---

# System Architecture

[Back to Home](./){: .btn }

## 1. Backend Pipeline (`FastAPI`)

1. **Ingestion & Smart Cleaning (`/api/documents/upload-stream`)**
   - Streams Server-Sent Events (`Page X of Y`) while extracting text or running OCR fallback.
   - Strips repeated running headers, footers, page numbers, watermarks, and footnote markers.
   - Merges trailing hyphenated words and incomplete sentences across PDF page breaks before tokenizing into chapters, blocks, sentences, and word tokens.
2. **TTS Streaming, Phonetics & Voice Routing (`/api/tts/stream`, `/api/tts/import-phonetics`)**
   - Applies Smart Skip rules (citations, URLs, tables) and custom regex/phonetic pronunciation rules (including rules synthesized from uploaded `.pdf`, `.docx`, `.csv`, `.json`, `.txt`, and `.md` files).
   - Routes to curated neural voices (`GET /api/tts/voices`) and supports 12 granular sub-scenarios.
   - Emits NDJSON audio chunks paired with exact `WordBoundary` timestamps for sub-500ms playback start.
3. **AI Study Companion & Audio Export (`/api/ai/assist`, `/api/documents/export-audio`)**
   - Supports Chapter Summarization, Plain-Language Explanation, Two-Host Debate generation, Short Bullets, and Paragraph Q&A.
   - Stitches full documents into downloadable `.mp3` or chapter-indexed `.m4b` audiobooks.

## 2. Frontend Architecture (`Next.js 14 + Web Audio API`)

- **MasterAudioCoordinator (`useTtsPlayer.ts`):** Coordinates TTS playback, `AbortController` cancellations, IndexedDB segment caching, Web Speech API fallback, Media Session API, Screen Wake Lock, and Sleep Timer fade-outs.
- **AmbientAudioEngine (`ambientAudio.ts`):** Synthesizes 10 seamless soundscapes + custom user audio loops with automatic `-40%` speech ducking and `250ms` pause fades.
