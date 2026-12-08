from typing import List
from fastapi import APIRouter, HTTPException, Response
from fastapi.responses import StreamingResponse
from app.models.schemas import TTSStreamRequest, VoicePreviewRequest, VoiceProfile
from app.services.tts_service import stream_tts_ndjson, synthesize_voice_preview
from app.services.voice_catalog import VOICE_CATALOG

router = APIRouter(prefix="/api/tts", tags=["TTS"])


@router.get("/voices", response_model=List[VoiceProfile])
async def list_voices():
    """Return the full curated voice library with gender, age group, accent, and style tags."""
    return VOICE_CATALOG


@router.post("/preview")
async def preview_voice(req: VoicePreviewRequest):
    """Return a 3-second instant audio preview for any voice in the catalog."""
    try:
        audio_bytes, mime = await synthesize_voice_preview(req)
        return Response(content=audio_bytes, media_type=mime)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Preview synthesis failed: {exc}") from exc


@router.post("/stream")
async def stream_tts(req: TTSStreamRequest):
    """
    Stream synthesized audio chunks paired with exact word-level timestamps
    as newline-delimited JSON (NDJSON) for sub-500ms playback start.
    """
    return StreamingResponse(
        stream_tts_ndjson(req),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
