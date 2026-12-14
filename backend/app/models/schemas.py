from enum import Enum
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class BlockType(str, Enum):
    HEADING = "heading"
    PARAGRAPH = "paragraph"
    BULLET = "bullet"
    DIALOGUE = "dialogue"
    TABLE = "table"
    CODE = "code"
    QUOTE = "quote"


class NonProseAction(str, Enum):
    READ = "read"
    SKIP = "skip"
    SUMMARIZE = "summarize"


class PersonaMode(str, Enum):
    STUDY = "study"
    STORYTELLING = "storytelling"
    FRIENDLY = "friendly"


class SubScenario(str, Enum):
    # Study
    CLASSROOM_LECTURE = "classroom_lecture"
    TWO_HOST_DEBATE = "two_host_debate"
    SHORT_BULLETS = "short_bullets"
    MOCK_ORAL_EXAM = "mock_oral_exam"
    EXAM_CRAM = "exam_cram"
    # Friendly
    LIFE_ADVICE = "life_advice"
    FRIEND_TO_FRIEND = "friend_to_friend"
    MORNING_BRIEFING = "morning_briefing"
    CASUAL_PODCAST = "casual_podcast"
    # Storytelling
    ROMANCE = "romance"
    PSYCHOLOGICAL_THRILLER = "psychological_thriller"
    DARK_MYSTERY = "dark_mystery"
    KIDS_BEDTIME = "kids_bedtime"


class VoiceProfile(BaseModel):
    id: str
    name: str
    gender: Literal["Female", "Male", "Neutral"]
    age_group: Literal["Child", "Young Adult", "Adult", "Senior"]
    accent: str
    style: str
    provider: Literal["azure-neural", "elevenlabs", "edge-neural", "cloned-local"]
    provider_voice_id: str
    pitch: str = "+0Hz"
    rate_offset: int = 0
    description: str = ""
    is_custom_clone: bool = False


class VoiceToneSettings(BaseModel):
    warmth: float = Field(default=0.5, ge=0.0, le=1.0)
    pitch_offset_hz: int = Field(default=0, ge=-15, le=15)
    enunciation_clarity: float = Field(default=0.7, ge=0.0, le=1.0)


class SmartSkipRules(BaseModel):
    skip_citations: bool = False
    skip_urls: bool = False
    skip_headers_footers: bool = True
    skip_tables: bool = False
    skip_parentheticals: bool = False
    skip_math: bool = False


class WordToken(BaseModel):
    id: str
    text: str
    index: int
    start_ms: Optional[int] = None
    end_ms: Optional[int] = None
    is_dialogue: bool = False


class Sentence(BaseModel):
    id: str
    text: str
    words: List[WordToken]
    is_dialogue: bool = False
    speaker: Optional[str] = None


class ContentBlock(BaseModel):
    id: str
    type: BlockType
    level: int = 0
    raw_text: str
    sentences: List[Sentence]
    non_prose_action: NonProseAction = NonProseAction.READ
    summary_text: Optional[str] = None
    page_number: Optional[int] = None


class Chapter(BaseModel):
    id: str
    title: str
    index: int
    blocks: List[ContentBlock]


class DocumentMetadata(BaseModel):
    id: str
    title: str
    author: Optional[str] = None
    source_type: Literal["pdf", "docx", "epub", "txt", "md", "url", "sample"]
    source_name: str
    page_count: int = 1
    word_count: int = 0
    estimated_minutes: float = 0.0
    ocr_used: bool = False
    cleaned_noise_count: int = 0


class ParsedDocument(BaseModel):
    metadata: DocumentMetadata
    chapters: List[Chapter]


class UrlIngestRequest(BaseModel):
    url: str
    title: Optional[str] = None


class TextIngestRequest(BaseModel):
    title: str = "Untitled Document"
    text: str
    format: Literal["txt", "md"] = "txt"


class PronunciationRule(BaseModel):
    pattern: str
    replacement: str
    is_regex: bool = False
    case_sensitive: bool = False


class TTSStreamRequest(BaseModel):
    text: str
    persona: PersonaMode = PersonaMode.STUDY
    sub_scenario: Optional[SubScenario] = None
    voice_id: Optional[str] = None
    target_lang: Optional[str] = None
    tone: VoiceToneSettings = Field(default_factory=VoiceToneSettings)
    speed: float = Field(default=1.0, ge=0.5, le=3.5)
    dialogue_mode: bool = True
    is_heading: bool = False
    is_bullet: bool = False
    pronunciation_rules: List[PronunciationRule] = Field(default_factory=list)
    smart_skip: SmartSkipRules = Field(default_factory=SmartSkipRules)
    block_id: Optional[str] = None


class VoicePreviewRequest(BaseModel):
    voice_id: str
    scenario: Optional[SubScenario] = None
    text: str = "Hello! Welcome to AuraRead, where your documents come alive."


class WordTimestamp(BaseModel):
    word: str
    index: int
    start_ms: int
    end_ms: int
    speaker: str = "narrator"


class AIAssistRequest(BaseModel):
    action: Literal[
        "summarize_chapter",
        "explain_simply",
        "summarize_table_or_code",
        "qa",
        "two_host_debate",
        "short_bullets",
    ]
    text: str
    context_title: Optional[str] = None
    question: Optional[str] = None


class AIAssistResponse(BaseModel):
    action: str
    result: str
    provider: str


class CastSegment(BaseModel):
    text: str
    tag: Literal["Narrator", "Character A", "Child Dialogue", "Inner Monologue"]
    assigned_voice_id: str
    assigned_voice_name: str


class CastDialogueRequest(BaseModel):
    text: str
    sub_scenario: Optional[SubScenario] = None


class CastDialogueResponse(BaseModel):
    segments: List[CastSegment]


class TranslateRequest(BaseModel):
    text: str
    source_lang: str = "en"
    target_lang: str = "es"


class TranslateResponse(BaseModel):
    source_lang: str
    target_lang: str
    translated_text: str
    localized_voice_id: str
    provider: str


class PodcastRequest(BaseModel):
    text: str
    title: Optional[str] = None


class PodcastLine(BaseModel):
    speaker: Literal["Host A", "Host B"]
    voice_id: str
    text: str


class PodcastResponse(BaseModel):
    title: str
    script: List[PodcastLine]
    provider: str


class OralExamRequest(BaseModel):
    passage: str
    user_answer: Optional[str] = None
    question: Optional[str] = None


class OralExamResponse(BaseModel):
    question: str
    feedback: Optional[str] = None
    score_hint: Optional[str] = None


class ExportAudioRequest(BaseModel):
    document: ParsedDocument
    persona: PersonaMode = PersonaMode.STUDY
    sub_scenario: Optional[SubScenario] = None
    voice_id: Optional[str] = None
    speed: float = Field(default=1.0, ge=0.5, le=3.5)
    format: Literal["mp3", "m4b", "wav"] = "mp3"
    pronunciation_rules: List[PronunciationRule] = Field(default_factory=list)
    non_prose_mode: NonProseAction = NonProseAction.SUMMARIZE
