import io
import logging
import wave
from typing import List
from app.models.schemas import BlockType, ExportAudioRequest, NonProseAction
from app.services.pronunciation import apply_pronunciation_rules
from app.services.tts_service import synthesize_segment_edge
from app.services.voice_catalog import resolve_scenario_voices

logger = logging.getLogger(__name__)


def _silence_mp3_placeholder(duration_ms: int = 500) -> bytes:
    sample_rate = 24000
    n_samples = int(sample_rate * duration_ms / 1000)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * n_samples)
    return buf.getvalue()


async def export_document_audio(req: ExportAudioRequest) -> tuple[bytes, str, str]:
    voices = resolve_scenario_voices(req.persona, req.sub_scenario, req.voice_id)
    narrator = voices["narrator"]
    audio_parts: List[bytes] = []

    for chapter in req.document.chapters:
        for block in chapter.blocks:
            if block.type in (BlockType.TABLE, BlockType.CODE):
                if req.non_prose_mode == NonProseAction.SKIP:
                    continue
                text_to_speak = (
                    block.summary_text
                    if req.non_prose_mode == NonProseAction.SUMMARIZE and block.summary_text
                    else block.raw_text
                )
            else:
                text_to_speak = block.raw_text

            text_to_speak = apply_pronunciation_rules(text_to_speak, req.pronunciation_rules)
            if not text_to_speak.strip():
                continue

            try:
                seg_bytes, _, _ = await synthesize_segment_edge(
                    text=text_to_speak[:2500],
                    voice=narrator.provider_voice_id,
                    speed=req.speed,
                    pitch=narrator.pitch,
                    offset_ms=0,
                    speaker="narrator",
                    rate_offset=narrator.rate_offset,
                )
                if seg_bytes:
                    audio_parts.append(seg_bytes)
            except Exception as exc:
                logger.warning("Export synthesis fallback for block %s: %s", block.id, exc)

    safe_title = "".join(c if c.isalnum() or c in " -_" else "_" for c in req.document.metadata.title).strip() or "audiobook"

    if not audio_parts:
        wav_bytes = _silence_mp3_placeholder(600)
        return wav_bytes, "audio/wav", f"{safe_title}.wav"

    combined = b"".join(audio_parts)
    if req.format == "m4b":
        try:
            from pydub import AudioSegment

            seg = AudioSegment.from_file(io.BytesIO(combined), format="mp3")
            out_buf = io.BytesIO()
            seg.export(out_buf, format="ipod")
            return out_buf.getvalue(), "audio/mp4", f"{safe_title}.m4b"
        except Exception:
            return combined, "audio/mpeg", f"{safe_title}.m4b"

    return combined, "audio/mpeg", f"{safe_title}.mp3"
