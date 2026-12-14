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
export type AppTab = "library" | "reader" | "translate" | "scenarios" | "settings";

export type SubScenario =
  // Study
  | "classroom_lecture"
  | "two_host_debate"
  | "short_bullets"
  | "mock_oral_exam"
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

export type SurfaceTheme =
  | "warm-paper"
  | "pastel-blue"
  | "high-contrast-dark"
  | "oled-black"
  | "sepia"
  | "irlen-green";

export type FontChoice = "lexend" | "dyslexic" | "sans" | "serif";

export type MusicTrackId = "none" | "lofi" | "piano";
export type EnvTrackId = "none" | "rain" | "fireplace" | "train" | "thunderstorm" | "coffee" | "forest" | "thriller" | `custom:${string}`;
export type FocusFreqId = "none" | "alpha40" | "theta";

export type SleepTimerMode = "off" | "15m" | "30m" | "45m" | "end_of_chapter";

export interface VoiceToneSettings {
  warmth: number; // 0..1
  pitchOffsetHz: number; // -15..15
  enunciationClarity: number; // 0..1
}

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
  is_custom_clone?: boolean;
}

export interface CustomSoundscape {
  id: string;
  name: string;
  defaultScenario?: SubScenario;
  mimeType: string;
  dataUrl: string;
  createdAt: string;
}

export interface SmartSkipRules {
  skipCitations: boolean;
  skipUrls: boolean;
  skipHeadersFooters: boolean;
  skipTables: boolean;
  skipParentheticals: boolean;
  skipMath: boolean;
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
  persona?: PersonaMode;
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

export interface AmbientMixerConfig {
  musicTrack: MusicTrackId;
  musicVolume: number;
  envTrack: EnvTrackId;
  envVolume: number;
  focusTrack: FocusFreqId;
  focusVolume: number;
}

export interface ReaderSettings {
  theme: SurfaceTheme;
  font: FontChoice;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  readingRuler: boolean;
  rulerLines: 1 | 2 | 3;
  dialogueMode: boolean;
  childYouthMode: boolean;
  mixer: AmbientMixerConfig;
  playAmbientWhilePaused: boolean;
  nonProseDefault: NonProseAction;
  subScenario: SubScenario;
  selectedVoiceId: string | null;
  tone: VoiceToneSettings;
  smartSkip: SmartSkipRules;
  sleepTimer: SleepTimerMode;
  shadowMode: boolean;
  targetLang: string;
}

export interface ReadingProgress {
  documentId: string;
  chapterIndex: number;
  blockIndex: number;
  wordIndex: number;
  updatedAt: string;
}

export interface ListeningAnalytics {
  streakDays: number;
  lastActiveDate: string;
  wordsRead: number;
  minutesSaved: number;
  sessionsCompleted: number;
}
