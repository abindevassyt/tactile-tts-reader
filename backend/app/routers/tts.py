from typing import List
from fastapi import APIRouter, File, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse
from app.models.schemas import PronunciationRule, TTSStreamRequest, VoicePreviewRequest, VoiceProfile
from app.services.pronunciation import parse_phonetic_rules_from_file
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


@router.post("/import-phonetics", response_model=List[PronunciationRule])
async def import_phonetics_file(file: UploadFile = File(...)):
    """
    Parse a .pdf, .docx, .csv, .json, .txt, or .md file containing phonetic/pronunciation
    rules and return extracted PronunciationRule entries.
    """
    filename = file.filename or "phonetics.txt"
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded phonetic file is empty.")
    try:
        rules = parse_phonetic_rules_from_file(data, filename)
        if not rules:
            raise HTTPException(
                status_code=422,
                detail="No phonetic rules found. Use formats like 'Word -> Pronunciation', CSV, JSON, or 'Word (pronunciation)'.",
            )
        return rules
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Failed to extract phonetic rules: {exc}") from exc
