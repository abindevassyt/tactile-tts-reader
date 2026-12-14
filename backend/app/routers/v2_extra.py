from fastapi import APIRouter
from app.models.schemas import (
    CastDialogueRequest,
    CastDialogueResponse,
    TranslateRequest,
    TranslateResponse,
)
from app.services.nlp_service import cast_dialogue_segments
from app.services.translate_service import LOCALIZED_VOICES, translate_text

router = APIRouter(tags=["AuraRead v2.0 NLP & Translation"])


@router.post("/api/nlp/cast-dialogue", response_model=CastDialogueResponse)
async def nlp_cast_dialogue(req: CastDialogueRequest):
    """Tag [Narrator], [Character A], [Child Dialogue], and [Inner Monologue] and cast voices."""
    return cast_dialogue_segments(req)


@router.post("/api/translate", response_model=TranslateResponse)
async def translate_document(req: TranslateRequest):
    """Translate text into 50+ languages with localized neural voice IDs."""
    return await translate_text(req)


@router.get("/api/languages")
async def list_supported_languages():
    """Return 50+ supported translation & TTS languages."""
    return {"count": len(LOCALIZED_VOICES), "languages": list(LOCALIZED_VOICES.keys())}
