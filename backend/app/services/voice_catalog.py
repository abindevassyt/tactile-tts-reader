import json
from pathlib import Path
from typing import Dict, List, Optional
from app.models.schemas import PersonaMode, SubScenario, VoiceProfile

VOICES_JSON_PATH = Path(__file__).resolve().parent.parent / "data" / "voices.json"


def _load_voices() -> List[VoiceProfile]:
    if VOICES_JSON_PATH.exists():
        raw = json.loads(VOICES_JSON_PATH.read_text(encoding="utf-8"))
        return [VoiceProfile(**item) for item in raw]
    return []


VOICE_CATALOG: List[VoiceProfile] = _load_voices()
CUSTOM_CLONED_VOICES: Dict[str, VoiceProfile] = {}
VOICE_BY_ID: Dict[str, VoiceProfile] = {v.id: v for v in VOICE_CATALOG}


def register_cloned_voice(profile: VoiceProfile) -> VoiceProfile:
    CUSTOM_CLONED_VOICES[profile.id] = profile
    VOICE_BY_ID[profile.id] = profile
    return profile


def list_all_voices() -> List[VoiceProfile]:
    return [*CUSTOM_CLONED_VOICES.values(), *VOICE_CATALOG]


def get_voice_by_id(voice_id: Optional[str]) -> Optional[VoiceProfile]:
    if not voice_id:
        return None
    return VOICE_BY_ID.get(voice_id)


def resolve_scenario_voices(
    persona: PersonaMode,
    sub_scenario: Optional[SubScenario],
    explicit_voice_id: Optional[str],
) -> Dict[str, VoiceProfile]:
    explicit = get_voice_by_id(explicit_voice_id)

    defaults = {
        PersonaMode.STUDY: ("helen-prof", "andrew-lecture"),
        PersonaMode.STORYTELLING: ("sofia-warm", "diego-narrator"),
        PersonaMode.FRIENDLY: ("maya-friendly", "ryan-podcast"),
    }

    scenario_map = {
        SubScenario.CLASSROOM_LECTURE: ("helen-prof", "andrew-lecture"),
        SubScenario.TWO_HOST_DEBATE: ("andrew-lecture", "sofia-warm"),
        SubScenario.SHORT_BULLETS: ("helen-prof", "andrew-lecture"),
        SubScenario.MOCK_ORAL_EXAM: ("helen-prof", "maya-friendly"),
        SubScenario.EXAM_CRAM: ("andrew-lecture", "ryan-podcast"),
        SubScenario.LIFE_ADVICE: ("sofia-warm", "davis-senior"),
        SubScenario.FRIEND_TO_FRIEND: ("maya-friendly", "ryan-podcast"),
        SubScenario.MORNING_BRIEFING: ("helen-prof", "maya-friendly"),
        SubScenario.CASUAL_PODCAST: ("ryan-podcast", "maya-friendly"),
        SubScenario.ROMANCE: ("elena-romance", "diego-narrator"),
        SubScenario.PSYCHOLOGICAL_THRILLER: ("diego-narrator", "elena-romance"),
        SubScenario.DARK_MYSTERY: ("davis-senior", "diego-narrator"),
        SubScenario.KIDS_BEDTIME: ("libby-senior", "ana-young-girl"),
    }

    narrator_id, secondary_id = scenario_map.get(sub_scenario, defaults[persona])
    narrator = explicit or VOICE_BY_ID.get(narrator_id) or VOICE_CATALOG[0]
    secondary = VOICE_BY_ID.get(secondary_id) or VOICE_CATALOG[1]
    if secondary.id == narrator.id and len(VOICE_CATALOG) > 1:
        secondary = next((v for v in VOICE_CATALOG if v.id != narrator.id), secondary)

    return {
        "narrator": narrator,
        "dialogue": secondary,
        "child_girl": VOICE_BY_ID.get("ana-young-girl", narrator),
        "child_boy": VOICE_BY_ID.get("leo-young-boy", narrator),
    }
