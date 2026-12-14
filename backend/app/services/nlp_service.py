import re
from typing import List
from app.models.schemas import CastDialogueRequest, CastDialogueResponse, CastSegment, PersonaMode, SubScenario
from app.services.voice_catalog import resolve_scenario_voices

SPLIT_RE = re.compile(r'("[^"]+"|“[^”]+”|\*[^*]+\*|\[Inner Monologue\][^\n]+)')
CHILD_CUE_RE = re.compile(r"\b(kid|child|boy|girl|little|mom|dad|mama|papa|teddy|bedtime)\b", re.IGNORECASE)


def cast_dialogue_segments(req: CastDialogueRequest) -> CastDialogueResponse:
    voices = resolve_scenario_voices(PersonaMode.STORYTELLING, req.sub_scenario, None)
    parts = SPLIT_RE.split(req.text)
    segments: List[CastSegment] = []
    child_toggle = 0

    for part in parts:
        cleaned = part.strip()
        if not cleaned:
            continue

        if (cleaned.startswith("*") and cleaned.endswith("*")) or cleaned.startswith("[Inner Monologue]"):
            voice = voices["narrator"]
            segments.append(
                CastSegment(
                    text=cleaned.replace("[Inner Monologue]", "").strip("* "),
                    tag="Inner Monologue",
                    assigned_voice_id=voice.id,
                    assigned_voice_name=voice.name,
                )
            )
        elif (cleaned.startswith('"') and cleaned.endswith('"')) or (
            cleaned.startswith("“") and cleaned.endswith("”")
        ):
            is_child = req.sub_scenario == SubScenario.KIDS_BEDTIME or bool(CHILD_CUE_RE.search(cleaned))
            if is_child:
                voice = voices["child_girl"] if child_toggle % 2 == 0 else voices["child_boy"]
                child_toggle += 1
                tag = "Child Dialogue"
            else:
                voice = voices["dialogue"]
                tag = "Character A"
            segments.append(
                CastSegment(
                    text=cleaned,
                    tag=tag,  # type: ignore
                    assigned_voice_id=voice.id,
                    assigned_voice_name=voice.name,
                )
            )
        else:
            voice = voices["narrator"]
            segments.append(
                CastSegment(
                    text=cleaned,
                    tag="Narrator",
                    assigned_voice_id=voice.id,
                    assigned_voice_name=voice.name,
                )
            )

    return CastDialogueResponse(segments=segments)
