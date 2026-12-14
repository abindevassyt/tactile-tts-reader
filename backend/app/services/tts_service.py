import base64
import io
import json
import logging
import math
import re
import struct
import wave
from typing import AsyncGenerator, Dict, List, Optional, Tuple
import edge_tts

from app.models.schemas import (
    AIAssistRequest,
    PersonaMode,
    SmartSkipRules,
    SubScenario,
    TTSStreamRequest,
    VoicePreviewRequest,
    WordTimestamp,
)
from app.services.ai_service import run_ai_assist
from app.services.pronunciation import apply_pronunciation_rules
from app.services.translate_service import LOCALIZED_VOICES
from app.services.voice_catalog import get_voice_by_id, resolve_scenario_voices

logger = logging.getLogger(__name__)

DIALOGUE_SPLIT_RE = re.compile(r'("[^"]+"|“[^”]+”)')
HOST_LINE_RE = re.compile(r'^(Host\s+[AB]):\s*"?(.+?)"?\s*$', re.IGNORECASE)
CITATION_RE = re.compile(r"\s*\[\d+(?:[-,]\s*\d+)*\]")
URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
PAREN_SKIP_RE = re.compile(r"\s*\([^)]{1,140}\)")
MATH_SKIP_RE = re.compile(r"\$\$?[^$]+\$\$?|\\\[[^\]]+\\\]")


def apply_smart_skip(text: str, rules: SmartSkipRules) -> str:
    out = text
    if rules.skip_citations:
        out = CITATION_RE.sub("", out)
    if rules.skip_urls:
        out = URL_RE.sub("link", out)
    if rules.skip_parentheticals:
        out = PAREN_SKIP_RE.sub("", out)
    if rules.skip_math:
        out = MATH_SKIP_RE.sub("equation", out)
    return re.sub(r"\s{2,}", " ", out).strip()


def split_dialogue_segments(
    text: str,
    enable_dialogue: bool,
    is_kids_bedtime: bool = False,
    is_debate: bool = False,
) -> List[Tuple[str, str]]:
    """
    Split text into (segment_text, speaker_role) tuples.
    Roles: 'narrator' | 'dialogue' | 'child_girl' | 'child_boy' | 'host_a' | 'host_b'
    """
    if is_debate:
        segments: List[Tuple[str, str]] = []
        for line in text.splitlines():
            m = HOST_LINE_RE.match(line.strip())
            if m:
                role = "host_a" if m.group(1).lower().endswith("a") else "host_b"
                segments.append((m.group(2).strip(), role))
            elif line.strip():
                segments.append((line.strip(), "host_a"))
        if segments:
            return segments

    if not enable_dialogue:
        return [(text, "narrator")]

    parts = DIALOGUE_SPLIT_RE.split(text)
    segments = []
    child_toggle = 0
    for part in parts:
        cleaned = part.strip()
        if not cleaned:
            continue
        is_quote = (cleaned.startswith('"') and cleaned.endswith('"')) or (
            cleaned.startswith("“") and cleaned.endswith("”")
        )
        if is_quote:
            if is_kids_bedtime:
                role = "child_girl" if child_toggle % 2 == 0 else "child_boy"
                child_toggle += 1
            else:
                role = "dialogue"
            segments.append((cleaned, role))
        else:
            segments.append((cleaned, "narrator"))
    return segments or [(text, "narrator")]


def _speed_to_edge_rate(speed: float, rate_offset: int = 0) -> str:
    pct = int(round((speed - 1.0) * 100)) + rate_offset
    pct = max(-60, min(250, pct))
    return f"{pct:+d}%"


def _generate_chime_wav_bytes(duration_ms: int = 240, freq_hz: float = 528.0) -> bytes:
    sample_rate = 24000
    n_samples = int(sample_rate * duration_ms / 1000)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(n_samples):
            t = i / sample_rate
            env = math.exp(-t * 14.0) * min(1.0, t * 80.0)
            sample = int(
                32767
                * 0.16
                * env
                * (math.sin(2 * math.pi * freq_hz * t) + 0.5 * math.sin(2 * math.pi * freq_hz * 1.5 * t))
            )
            frames.extend(struct.pack("<h", max(-32767, min(32767, sample))))
        wf.writeframes(bytes(frames))
    return buf.getvalue()


def _estimate_word_timestamps(
    text: str, speed: float, offset_ms: int = 0, speaker: str = "narrator"
) -> Tuple[List[WordTimestamp], int]:
    words = text.split()
    ms_per_word = max(120, int(340 / max(0.5, speed)))
    timestamps: List[WordTimestamp] = []
    cursor = offset_ms
    for idx, w in enumerate(words):
        dur = max(100, int(ms_per_word * (0.7 + 0.08 * min(10, len(w)))))
        timestamps.append(
            WordTimestamp(
                word=w,
                index=idx,
                start_ms=cursor,
                end_ms=cursor + dur,
                speaker=speaker,
            )
        )
        cursor += dur + 20
    return timestamps, cursor


async def synthesize_segment_edge(
    text: str,
    voice: str,
    speed: float,
    pitch: str,
    offset_ms: int,
    speaker: str,
    rate_offset: int = 0,
) -> Tuple[bytes, List[WordTimestamp], int]:
    rate_str = _speed_to_edge_rate(speed, rate_offset)
    communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate_str, pitch=pitch)
    audio_chunks = bytearray()
    timestamps: List[WordTimestamp] = []
    word_idx = 0
    max_end_ms = offset_ms

    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            audio_chunks.extend(chunk["data"])
        elif chunk["type"] == "WordBoundary":
            start_ms = offset_ms + int(chunk["offset"] / 10_000)
            dur_ms = int(chunk["duration"] / 10_000)
            end_ms = start_ms + max(60, dur_ms)
            timestamps.append(
                WordTimestamp(
                    word=chunk["text"],
                    index=word_idx,
                    start_ms=start_ms,
                    end_ms=end_ms,
                    speaker=speaker,
                )
            )
            word_idx += 1
            if end_ms > max_end_ms:
                max_end_ms = end_ms

    if not timestamps and text.strip():
        timestamps, max_end_ms = _estimate_word_timestamps(text, speed, offset_ms, speaker)

    return bytes(audio_chunks), timestamps, max_end_ms


async def synthesize_voice_preview(req: VoicePreviewRequest) -> Tuple[bytes, str]:
    voice = get_voice_by_id(req.voice_id)
    if not voice:
        raise ValueError(f"Unknown voice_id: {req.voice_id}")
    audio_bytes, _, _ = await synthesize_segment_edge(
        text=req.text[:160],
        voice=voice.provider_voice_id,
        speed=1.0,
        pitch=voice.pitch,
        offset_ms=0,
        speaker="preview",
        rate_offset=voice.rate_offset,
    )
    return audio_bytes, "audio/mpeg"


async def stream_tts_ndjson(req: TTSStreamRequest) -> AsyncGenerator[str, None]:
    cleaned_text = apply_smart_skip(req.text, req.smart_skip)
    if not cleaned_text:
        yield json.dumps({"type": "done", "pause_after_ms": 0}) + "\n"
        return

    # Scenario transforms: Two-Host Debate & Short Bullets
    if req.sub_scenario == SubScenario.TWO_HOST_DEBATE and not req.is_heading:
        ai_res = await run_ai_assist(AIAssistRequest(action="two_host_debate", text=cleaned_text))
        cleaned_text = ai_res.result
    elif req.sub_scenario == SubScenario.SHORT_BULLETS and not req.is_heading:
        ai_res = await run_ai_assist(AIAssistRequest(action="short_bullets", text=cleaned_text))
        cleaned_text = ai_res.result

    processed_text = apply_pronunciation_rules(cleaned_text, req.pronunciation_rules)
    voices = resolve_scenario_voices(req.persona, req.sub_scenario, req.voice_id)

    is_kids_bedtime = req.sub_scenario == SubScenario.KIDS_BEDTIME
    is_debate = req.sub_scenario == SubScenario.TWO_HOST_DEBATE and not req.is_heading
    use_dialogue = (req.persona == PersonaMode.STORYTELLING or is_kids_bedtime) and req.dialogue_mode

    segments = split_dialogue_segments(
        processed_text,
        enable_dialogue=use_dialogue,
        is_kids_bedtime=is_kids_bedtime,
        is_debate=is_debate,
    )

    if req.persona == PersonaMode.STUDY and req.is_heading:
        chime_bytes = _generate_chime_wav_bytes()
        yield json.dumps(
            {
                "type": "chime",
                "audio_b64": base64.b64encode(chime_bytes).decode("ascii"),
                "mime": "audio/wav",
            }
        ) + "\n"

    offset_ms = 0
    global_word_idx = 0

    for seg_text, speaker in segments:
        if speaker == "child_girl":
            profile = voices["child_girl"]
        elif speaker == "child_boy":
            profile = voices["child_boy"]
        elif speaker in ("dialogue", "host_b"):
            profile = voices["dialogue"]
        else:
            profile = voices["narrator"]

        # Scenario prosody & tone micro-slider adjustments
        scenario_rate = profile.rate_offset
        if req.sub_scenario == SubScenario.EXAM_CRAM:
            scenario_rate += 10
        elif req.sub_scenario in (SubScenario.DARK_MYSTERY, SubScenario.PSYCHOLOGICAL_THRILLER):
            scenario_rate -= 6
        elif req.sub_scenario == SubScenario.FRIEND_TO_FRIEND:
            scenario_rate += 8
        elif req.sub_scenario == SubScenario.LIFE_ADVICE:
            scenario_rate -= 5

        voice_id_to_use = (
            LOCALIZED_VOICES.get(req.target_lang, profile.provider_voice_id)
            if req.target_lang
            else profile.provider_voice_id
        )

        pitch_hz = 0
        try:
            pitch_hz = int(profile.pitch.replace("Hz", "").replace("+", ""))
        except ValueError:
            pitch_hz = 0
        pitch_hz += req.tone.pitch_offset_hz
        pitch_str = f"{pitch_hz:+d}Hz"

        try:
            audio_bytes, timestamps, next_offset = await synthesize_segment_edge(
                text=seg_text,
                voice=voice_id_to_use,
                speed=req.speed,
                pitch=pitch_str,
                offset_ms=offset_ms,
                speaker=speaker,
                rate_offset=scenario_rate,
            )
            for ts in timestamps:
                ts.index = global_word_idx
                global_word_idx += 1

            yield json.dumps(
                {
                    "type": "audio",
                    "speaker": speaker,
                    "voice": profile.name,
                    "mime": "audio/mpeg",
                    "audio_b64": base64.b64encode(audio_bytes).decode("ascii"),
                    "timestamps": [t.model_dump() for t in timestamps],
                }
            ) + "\n"
            offset_ms = next_offset
        except Exception as exc:
            logger.warning("TTS synthesis failed (%s), emitting client fallback timestamps", exc)
            timestamps, next_offset = _estimate_word_timestamps(
                seg_text, req.speed, offset_ms, speaker
            )
            for ts in timestamps:
                ts.index = global_word_idx
                global_word_idx += 1
            yield json.dumps(
                {
                    "type": "fallback_webspeech",
                    "text": seg_text,
                    "speaker": speaker,
                    "timestamps": [t.model_dump() for t in timestamps],
                }
            ) + "\n"
            offset_ms = next_offset

    pause_ms = 0
    if req.persona == PersonaMode.STUDY:
        if req.is_heading:
            pause_ms = 800
        elif req.is_bullet:
            pause_ms = 400
    elif req.persona == PersonaMode.STORYTELLING:
        pause_ms = 550 if req.is_heading else 250

    yield json.dumps({"type": "done", "pause_after_ms": pause_ms}) + "\n"
