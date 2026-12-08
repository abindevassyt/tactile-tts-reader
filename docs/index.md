---
layout: default
title: FolioWave — Multipurpose TTS Studio
---

<img src="./assets/foliowave-logo.svg" alt="FolioWave Logo" width="76" />

# FolioWave — Where Paper Meets Voice

**FolioWave** is a full-stack, WCAG AAA accessible, mobile-first PWA & Android app that converts PDFs, Word documents (`.docx`), e-books (`.epub`), plain text, Markdown, and web articles into natural, context-aware audio experiences.

[View Source on GitHub](https://github.com/abindevassyt/tactile-tts-reader){: .btn }
[System Architecture](./architecture){: .btn }

---

## Design Philosophy: "Tactile Paper & Audio Wave"

- **85% Distraction-Free Reading Canvas** with auto-hiding top chrome during playback.
- **Floating Dynamic Pill Player** featuring a dual-layer buffering & synthesis progress bar, ETA badge, Rewind 15s, Play/Pause with live waveform, Speed (`0.5x–3.5x`), Persona switcher, and `Aa / Audio` drawer.
- **Four Calibrated Surfaces:** Warm Paper (`#FAF8F5`), Pastel Blue (`#EEF4F8`), High-Contrast Dark (`#121214`), and Pure OLED Black (`#000000`) with Warm Amber (`#D97706`) active-word playhead.

---

## Core Capabilities

| Module | Highlights |
| :--- | :--- |
| **Document Ingestion** | PyMuPDF (`.pdf`), python-docx (`.docx`), EbookLib (`.epub`), `.txt`, `.md`, Readability URL extraction, SSE `Page X of Y` progress, OCR fallback, cross-page sentence & hyphen merging |
| **MasterAudioCoordinator** | Unified `IDLE \| BUFFERING \| PLAYING \| PAUSED \| ENDED` state machine, `AbortController` queue flushing, Media Session lock-screen controls, Screen Wake Lock |
| **Voices & Scenarios** | 10+ voices (Female, Male, Young Boy, Young Girl, Senior) with 3s preview, 12 sub-scenarios (`Two-Host Debate`, `Short Bullets`, `Kids / Bedtime`, `Psychological Thriller`), plus `.pdf`/`.docx`/`.csv`/`.json` phonetic rule file import |
| **Soundscapes & Tools** | 10 procedural loops with `-40%` speech ducking, custom `.mp3`/`.wav`/`.ogg` uploads, 60fps karaoke highlighting, Reading Ruler (`R`), Sleep Timer, Smart Skip, Paragraph Q&A, `.mp3`/`.m4b` export |
| **Storage & Auth** | Supabase Auth (Email, Google OAuth, Magic Link) + Guest mode with IndexedDB offline caching and automatic migration on signup |

---

## Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/abindevassyt/tactile-tts-reader.git
cd tactile-tts-reader

# 2. Start Backend (FastAPI)
cd backend
python -m venv .venv
.\.venv\Scripts\activate   # Windows (or source .venv/bin/activate on macOS/Linux)
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# 3. Start Frontend (Next.js)
cd ../frontend
npm install
npm run dev
```

Visit `http://localhost:3000` to launch the reader immediately with the pre-loaded sample document.
