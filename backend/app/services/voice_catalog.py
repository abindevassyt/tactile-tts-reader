from typing import Dict, List, Optional
from app.models.schemas import PersonaMode, SubScenario, VoiceProfile

VOICE_CATALOG: List[VoiceProfile] = [
    # Adult & Young Adult Female
    VoiceProfile(
        id="aria-expressive",
        name="Aria (Expressive)",
        gender="Female",
        age_group="Young Adult",
        accent="US English",
        style="Storytelling & Warm",
        provider="azure-neural",
        provider_voice_id="en-US-AriaNeural",
        pitch="+0Hz",
        description="Expressive neural voice ideal for fiction, romance, and dialogue.",
    ),
    VoiceProfile(
        id="jenny-friendly",
        name="Jenny (Conversational)",
        gender="Female",
        age_group="Adult",
        accent="US English",
        style="Friendly & Casual",
        provider="azure-neural",
        provider_voice_id="en-US-JennyNeural",
        pitch="+1Hz",
        description="Warm conversational voice for morning briefings and essays.",
    ),
    VoiceProfile(
        id="sonia-british",
        name="Sonia (British)",
        gender="Female",
        age_group="Adult",
        accent="UK English",
        style="Crisp & Academic",
        provider="azure-neural",
        provider_voice_id="en-GB-SoniaNeural",
        pitch="+0Hz",
        description="Articulate British voice suited for lectures and research papers.",
    ),
    # Adult & Young Adult Male
    VoiceProfile(
        id="andrew-lecture",
        name="Andrew (Lecturer)",
        gender="Male",
        age_group="Adult",
        accent="US English",
        style="Clear & Study",
        provider="azure-neural",
        provider_voice_id="en-US-AndrewNeural",
        pitch="+0Hz",
        description="Crisp, balanced voice tuned for technical and academic study.",
    ),
    VoiceProfile(
        id="guy-thriller",
        name="Guy (Narrator)",
        gender="Male",
        age_group="Adult",
        accent="US English",
        style="Dramatic & Thriller",
        provider="elevenlabs",
        provider_voice_id="en-US-GuyNeural",
        pitch="-3Hz",
        description="Rich, grounded voice for mysteries, thrillers, and debate co-hosting.",
    ),
    VoiceProfile(
        id="ryan-british",
        name="Ryan (Podcast Host)",
        gender="Male",
        age_group="Young Adult",
        accent="UK English",
        style="Energetic & Podcast",
        provider="azure-neural",
        provider_voice_id="en-GB-RyanNeural",
        pitch="+0Hz",
        description="Upbeat British host voice for casual podcasts and life advice.",
    ),
    # Child Voices (Young Girl & Young Boy)
    VoiceProfile(
        id="ana-young-girl",
        name="Ana (Young Girl)",
        gender="Female",
        age_group="Child",
        accent="US English",
        style="Playful & Bedtime",
        provider="azure-neural",
        provider_voice_id="en-US-AnaNeural",
        pitch="+4Hz",
        rate_offset=-4,
        description="Authentic child-capable neural voice for kids stories and young dialogue.",
    ),
    VoiceProfile(
        id="leo-young-boy",
        name="Leo (Young Boy)",
        gender="Male",
        age_group="Child",
        accent="US English",
        style="Bright & Curious",
        provider="edge-neural",
        provider_voice_id="en-US-ChristopherNeural",
        pitch="+14Hz",
        rate_offset=2,
        description="Prosody-calibrated youthful boy voice for children's books and dialogue.",
    ),
    # Senior Voices
    VoiceProfile(
        id="davis-senior",
        name="Arthur (Senior)",
        gender="Male",
        age_group="Senior",
        accent="US English",
        style="Wise & Measured",
        provider="elevenlabs",
        provider_voice_id="en-US-DavisNeural",
        pitch="-8Hz",
        rate_offset=-6,
        description="Deep, unhurried senior storyteller voice with gravitas.",
    ),
    VoiceProfile(
        id="libby-senior",
        name="Eleanor (Senior)",
        gender="Female",
        age_group="Senior",
        accent="UK English",
        style="Gentle & Classic",
        provider="azure-neural",
        provider_voice_id="en-GB-LibbyNeural",
        pitch="-5Hz",
        rate_offset=-5,
        description="Gentle, classic British grandmotherly tone for memoirs and bedtime.",
    ),
]

VOICE_BY_ID: Dict[str, VoiceProfile] = {v.id: v for v in VOICE_CATALOG}


def get_voice_by_id(voice_id: Optional[str]) -> Optional[VoiceProfile]:
    if not voice_id:
        return None
    return VOICE_BY_ID.get(voice_id)


def resolve_scenario_voices(
    persona: PersonaMode,
    sub_scenario: Optional[SubScenario],
    explicit_voice_id: Optional[str],
) -> Dict[str, VoiceProfile]:
    """
    Resolve narrator, dialogue/secondary, and child voices based on explicit selection,
    persona, and granular sub-scenario.
    """
    explicit = get_voice_by_id(explicit_voice_id)

    defaults = {
        PersonaMode.STUDY: ("andrew-lecture", "sonia-british"),
        PersonaMode.STORYTELLING: ("aria-expressive", "guy-thriller"),
        PersonaMode.FRIENDLY: ("jenny-friendly", "ryan-british"),
    }

    scenario_map = {
        SubScenario.CLASSROOM_LECTURE: ("andrew-lecture", "sonia-british"),
        SubScenario.TWO_HOST_DEBATE: ("andrew-lecture", "aria-expressive"),
        SubScenario.SHORT_BULLETS: ("sonia-british", "andrew-lecture"),
        SubScenario.EXAM_CRAM: ("andrew-lecture", "ryan-british"),
        SubScenario.LIFE_ADVICE: ("jenny-friendly", "davis-senior"),
        SubScenario.FRIEND_TO_FRIEND: ("jenny-friendly", "ryan-british"),
        SubScenario.MORNING_BRIEFING: ("sonia-british", "jenny-friendly"),
        SubScenario.CASUAL_PODCAST: ("ryan-british", "jenny-friendly"),
        SubScenario.ROMANCE: ("aria-expressive", "guy-thriller"),
        SubScenario.PSYCHOLOGICAL_THRILLER: ("guy-thriller", "aria-expressive"),
        SubScenario.DARK_MYSTERY: ("davis-senior", "guy-thriller"),
        SubScenario.KIDS_BEDTIME: ("libby-senior", "ana-young-girl"),
    }

    narrator_id, secondary_id = scenario_map.get(sub_scenario, defaults[persona])
    narrator = explicit or VOICE_BY_ID[narrator_id]
    secondary = VOICE_BY_ID[secondary_id]
    if secondary.id == narrator.id:
        secondary = VOICE_BY_ID["guy-thriller"] if narrator.gender == "Female" else VOICE_BY_ID["aria-expressive"]

    return {
        "narrator": narrator,
        "dialogue": secondary,
        "child_girl": VOICE_BY_ID["ana-young-girl"],
        "child_boy": VOICE_BY_ID["leo-young-boy"],
    }
