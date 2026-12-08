export type BlockType =
  | "heading"
  | "paragraph"
  | "bullet"
  | "dialogue"
  | "table"
  | "code"
  | "quote";

export type NonProseAction = "read" | "skip" | "summarize";
export type PersonaMode = "study" | "storytelling" | "friendly";

export type SubScenario =
  // Study
  | "classroom_lecture"
  | "two_host_debate"
  | "short_bullets"
  | "exam_cram"
  // Friendly
  | "life_advice"
  | "friend_to_friend"
  | "morning_briefing"
  | "casual_podcast"
  // Storytelling
  | "romance"
  | "psychological_thriller"
  | "dark_mystery"
  | "kids_bedtime";

export type AudioPlaybackState = "IDLE" | "BUFFERING" | "PLAYING" | "PAUSED" | "ENDED";

export type SurfaceTheme = "warm-paper" | "pastel-blue" | "high-contrast-dark" | "oled-black";
export type FontChoice = "lexend" | "dyslexic" | "sans" | "serif";

export type BuiltinAmbientId =
  | "none"
  | "library"
  | "lofi"
  | "rain"
  | "fireplace"
  | "train"
  | "thunderstorm"
  | "thriller"
  | "coffee"
  | "forest"
  | "alpha";

export type AmbientSoundType = BuiltinAmbientId | `custom:${string}`;

export type SleepTimerMode = "off" | "15m" | "30m" | "end_of_chapter";

export interface VoiceProfile {
  id: string;
  name: string;
  gender: "Female" | "Male" | "Neutral";
  age_group: "Child" | "Young Adult" | "Adult" | "Senior";
  accent: string;
  style: string;
  provider: string;
  provider_voice_id: string;
  description: string;
}

export interface CustomSoundscape {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  createdAt: string;
}

export interface SmartSkipRules {
  skipCitations: boolean;
  skipUrls: boolean;
  skipTables: boolean;
}

export interface WordToken {
  id: string;
  text: string;
  index: number;
  start_ms?: number | null;
  end_ms?: number | null;
  is_dialogue?: boolean;
}

export interface Sentence {
  id: string;
  text: string;
  words: WordToken[];
  is_dialogue: boolean;
  speaker?: string | null;
}

export interface ContentBlock {
  id: string;
  type: BlockType;
  level: number;
  raw_text: string;
  sentences: Sentence[];
  non_prose_action: NonProseAction;
  summary_text?: string | null;
  page_number?: number | null;
}

export interface Chapter {
  id: string;
  title: string;
  index: number;
  blocks: ContentBlock[];
}

export interface DocumentMetadata {
  id: string;
  title: string;
  author?: string | null;
  source_type: "pdf" | "docx" | "epub" | "txt" | "md" | "url" | "sample";
  source_name: string;
  page_count: number;
  word_count: number;
  estimated_minutes: number;
  ocr_used: boolean;
  cleaned_noise_count: number;
}

export interface ParsedDocument {
  metadata: DocumentMetadata;
  chapters: Chapter[];
}

export interface PronunciationRule {
  id: string;
  pattern: string;
  replacement: string;
  is_regex: boolean;
  case_sensitive: boolean;
}

export interface AudioBookmark {
  id: string;
  documentId: string;
  chapterIndex: number;
  blockIndex: number;
  wordIndex: number;
  note: string;
  voiceNoteDataUrl?: string;
  createdAt: string;
  snippet: string;
}

export interface ReaderSettings {
  theme: SurfaceTheme;
  font: FontChoice;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  readingRuler: boolean;
  rulerLines: 2 | 3 | 4;
  dialogueMode: boolean;
  ambientSound: AmbientSoundType;
  ambientVolume: number;
  playAmbientWhilePaused: boolean;
  nonProseDefault: NonProseAction;
  subScenario: SubScenario;
  selectedVoiceId: string | null;
  smartSkip: SmartSkipRules;
  sleepTimer: SleepTimerMode;
}

export interface ReadingProgress {
  documentId: string;
  chapterIndex: number;
  blockIndex: number;
  wordIndex: number;
  updatedAt: string;
}
