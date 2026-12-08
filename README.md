# FolioWave — Multipurpose Text-to-Speech (TTS) Studio

<p align="left">
  <img src="docs/assets/foliowave-logo.svg" alt="FolioWave Logo" width="84" />
</p>

> *Where Paper Meets Voice.*

[![Next.js](https://img.shields.io/badge/Next.js-14%20App%20Router-black?logo=next.js)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Python%203.11-009688?logo=fastapi)](https://fastapi.tiangolo.com/)
[![WCAG AAA](https://img.shields.io/badge/Accessibility-WCAG%20AAA-D97706)](https://www.w3.org/WAI/WCAG21/quickref/)
[![GitHub Pages](https://img.shields.io/badge/Docs-Jekyll%20GitHub%20Pages-222222?logo=github)](https://abindevassyt.github.io/tactile-tts-reader/)

A full-stack, WCAG AAA accessible, mobile-first PWA Text-to-Speech Reader engineered to convert `.pdf`, `.docx`, `.epub`, `.txt`, `.md`, and web article URLs into natural, context-aware audio experiences with 60fps karaoke word highlighting.

> **Documentation Site (Jekyll / GitHub Pages):** https://abindevassyt.github.io/tactile-tts-reader/

---

## Core Design Philosophy — "Tactile Paper & Audio Wave"

Dedicate **85% of the viewport** to warm, distraction-free typography while anchoring all playback, pacing, and persona controls inside a single adaptive floating **Dynamic Pill** player with a dual-layer buffering & synthesis progress bar.

---

## Key Features

### 1. Multi-Format Document Ingestion & Smart Cleaning
- **Formats:** `.pdf` (PyMuPDF), `.docx` (python-docx), `.epub` (EbookLib), `.txt`, `.md`, and clean web article URLs (`readability-lxml` + `BeautifulSoup`).
- **Structural Noise Filtering:** Automatically detects and strips running headers, footers, page numbers, watermarks, and inline footnote markers.
- **Cross-Page Sentence Reconstruction:** De-hyphenates line breaks and merges incomplete sentences across PDF page boundaries before TTS chunking.
- **OCR Fallback:** Google Cloud Vision API with local Tesseract fallback for scanned PDFs.
- **SSE Progress Streaming:** Real-time `Page X of Y` parsing updates via `/api/documents/upload-stream`.
- **Non-Prose Handling:** Isolates tables and code blocks with per-block `Read` / `Summarize` / `Skip` controls.

### 2. Unified MasterAudioCoordinator & Contextual Voice Engine
- **Single State Machine:** `IDLE | BUFFERING | PLAYING | PAUSED | ENDED` strictly synchronizes TTS speech with ambient soundscapes (`250ms` fade-out on pause, `-40%` auto-ducking during active speech).
- **`AbortController` Queue Flushing:** Zero audio overlap when switching voices, scenarios, or speed (`0.5x–3.5x`) mid-playback.
- **Expanded Voice Library:** 10+ curated voices across `Female`, `Male`, `Child` (*Young Girl*, *Young Boy*), `Young Adult`, `Adult`, and `Senior` with instant **3-second audio preview**.
- **12+ Granular Sub-Scenarios:**
  - **Study:** `Classroom Lecture`, `Two-Host Debate` (AI 2-voice script), `Short Bullets` (AI condensed takeaways), `Exam Cram`.
  - **Friendly:** `Life Advice`, `Friend-to-Friend`, `Morning Briefing`, `Casual Podcast`.
  - **Storytelling:** `Romance`, `Psychological Thriller`, `Dark Mystery`, `Kids / Bedtime` (auto-casts *Young Girl* / *Young Boy* voices for child dialogue).
- **Custom Pronunciation Lexicon & File Import:** Regex and literal phonetic replacement middleware applied prior to synthesis, plus `POST /api/tts/import-phonetics` to synthesize and import rules from `.pdf`, `.docx`, `.csv`, `.json`, `.txt`, and `.md` files.

### 3. Synchronized Karaoke, Soundscapes & Study Tools
- **60fps Karaoke Highlighting:** Active word highlighted in Warm Amber (`#D97706`), active sentence softly tinted, smooth auto-scroll, and click-any-word seeking.
- **10 Seamless Ambient Soundscapes + Custom Uploads:** *Quiet Library*, *Lo-Fi Study Beats*, *Soft Rain*, *Warm Fireplace*, *Midnight Train*, *Thunderstorm*, *Dark Thriller Drone*, *Coffee Shop*, *Forest Wind*, *Alpha Waves*, plus custom `.mp3`/`.wav`/`.ogg` uploads saved to IndexedDB.
- **AI Study Companion:** One-click *Summarize Chapter*, *Explain Simply*, and **Tap-to-Ask Paragraph Q&A** (Gemini 2.0 Flash with local extractive fallback).
- **Audio Bookmarks & Offline Export:** Timestamped text & voice-memo bookmarks, plus `.mp3` and chapter-indexed `.m4b` audiobook export.
- **Sleep Timer & Smart Skip:** `15m`, `30m`, or `End of Chapter` with 30s fade-out; skip citations `[1]`, URLs, and tables.

### 4. WCAG AAA Accessibility & Mobile Ergonomics
- **Calibrated Surfaces:** *Warm Paper* (`#FAF8F5`), *Pastel Blue* (`#EEF4F8`), *High-Contrast Dark* (`#121214`), and *OLED Black* (`#000000`).
- **Dyslexia Typography:** *Lexend*, *OpenDyslexic*, *Sans*, and *Serif* with adjustable font size, line height (`1.4–2.2`), letter spacing, and ragged-right alignment.
- **Reading Ruler / Focus Mask (`R`):** Isolates a 2–4 line horizontal window centered on the active word.
- **Media Session & Wake Lock:** Lock-screen/Bluetooth playback controls, Screen Wake Lock, swipeable mobile bottom sheets (`safe-area-inset`), `48x48px` touch targets, and full keyboard shortcuts.

---

## Architecture & Directory Structure

```text
tts-reader/
├── .env.example          # Environment variable template
├── README.md             # Project documentation
├── docs/                 # Jekyll site for GitHub Pages
│   ├── _config.yml
│   ├── index.md
│   └── architecture.md
├── backend/              # Python FastAPI service
│   ├── app/
│   │   ├── main.py       # FastAPI entrypoint & CORS
│   │   ├── config.py     # Pydantic settings
│   │   ├── models/       # Document, TTS, Voice, AI & Export schemas
│   │   ├── routers/      # /api/documents, /api/tts, /api/ai
│   │   └── services/     # Parser, Cleaner, OCR, Voice Catalog, TTS, AI, Export
│   └── tests/            # Pytest suite
└── frontend/             # Next.js 14 (App Router, TypeScript, Tailwind CSS)
    └── src/
        ├── app/          # Layout, Tactile Paper themes, Reader page
        ├── components/   # ReaderCanvas, DynamicPillPlayer, VoiceSelectorDrawer, SettingsDrawer, StudyCompanionDrawer, IngestModal, AuthModal
        ├── hooks/        # useTtsPlayer (MasterAudioCoordinator)
        ├── lib/          # API client, IndexedDB/Supabase storage, Web Audio API soundscapes
        └── types/        # Shared TypeScript interfaces
```

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health & provider status |
| `GET` | `/api/documents/sample` | Pre-loaded multi-section sample document |
| `POST` | `/api/documents/upload` | Upload `.pdf`, `.docx`, `.epub`, `.txt`, `.md` |
| `POST` | `/api/documents/upload-stream` | SSE streaming upload with `Page X of Y` progress |
| `POST` | `/api/documents/url` | Reader Mode web article extraction |
| `POST` | `/api/documents/text` | Parse raw text or markdown |
| `POST` | `/api/documents/export-audio` | Export narrated `.mp3` or `.m4b` audiobook |
| `GET` | `/api/tts/voices` | List curated voices with metadata tags |
| `POST` | `/api/tts/preview` | 3-second instant audio preview for a voice |
| `POST` | `/api/tts/stream` | NDJSON audio + word-level timestamp stream |
| `POST` | `/api/tts/import-phonetics` | Extract phonetic rules from `.pdf`, `.docx`, `.csv`, `.json`, `.txt`, `.md` |
| `POST` | `/api/ai/assist` | Summarize, Explain Simply, Debate/Bullets, Q&A |

---

## Quick Start

### 1. Cloud Backend Deployment (1-Click Render with OCR + FFmpeg)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/abindevassyt/tactile-tts-reader)

`render.yaml` and `backend/Dockerfile` include **Tesseract OCR** and **FFmpeg** pre-installed so scanned PDFs, `.mp3`/`.m4b` audio export, Edge-TTS streaming, and phonetic file import work out of the box. Once deployed, copy your HTTPS URL (e.g., `https://foliowave-api.onrender.com`) into **Aa → Sound → Backend Server URL** inside the Android APK.

### 2. Local Backend (FastAPI)

```bash
cd backend
python -m venv .venv
# Windows:
.\.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Run backend tests:

```bash
pytest -v
```

### 2. Frontend (Next.js PWA)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`. The app includes a pre-loaded sample document and automatic client-side Web Speech API fallback so you can test all features immediately without cloud API keys.

---

## Keyboard & Touch Shortcuts

- `Space`: Play / Pause
- `Left` / `Right` Arrow: Rewind / Forward 15 seconds
- `Up` / `Down` Arrow: Adjust playback speed (`0.5x` – `3.5x`)
- `R`: Toggle Reading Ruler / Focus Mask
- **Touch:** Single-tap canvas to toggle top chrome; double-tap left/right edges to seek ±15s; swipe down on bottom sheets to dismiss.

---

## Environment Variables (`.env.example`)

- `NEXT_PUBLIC_API_URL`: FastAPI base URL (default `http://localhost:8000`)
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Optional Supabase Auth & PostgreSQL sync (falls back cleanly to IndexedDB + `localStorage` Guest mode)
- `GEMINI_API_KEY`: Optional Gemini 2.0 Flash key for AI Study Companion (falls back to local extractive summarizer)
- `GOOGLE_CLOUD_VISION_API_KEY` / `TESSERACT_CMD`: Optional OCR engines for scanned PDFs
- `OPENAI_API_KEY`, `ELEVENLABS_API_KEY`, `AZURE_SPEECH_KEY`, `DEEPGRAM_API_KEY`: Optional cloud TTS keys (defaults to Edge-TTS neural voices + Web Speech fallback)
