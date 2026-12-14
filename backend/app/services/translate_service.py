import logging
from typing import Dict
import httpx
from app.config import get_settings
from app.models.schemas import TranslateRequest, TranslateResponse

logger = logging.getLogger(__name__)

# Localized neural voices for 50+ languages
LOCALIZED_VOICES: Dict[str, str] = {
    "en": "en-US-JennyNeural",
    "es": "es-ES-ElviraNeural",
    "fr": "fr-FR-DeniseNeural",
    "de": "de-DE-KatjaNeural",
    "it": "it-IT-ElsaNeural",
    "pt": "pt-BR-FranciscaNeural",
    "nl": "nl-NL-ColetteNeural",
    "ru": "ru-RU-SvetlanaNeural",
    "zh": "zh-CN-XiaoxiaoNeural",
    "ja": "ja-JP-NanamiNeural",
    "ko": "ko-KR-SunHiNeural",
    "ar": "ar-SA-ZariyahNeural",
    "hi": "hi-IN-SwaraNeural",
    "ta": "ta-IN-PallaviNeural",
    "te": "te-IN-ShrutiNeural",
    "ml": "ml-IN-SobhanaNeural",
    "kn": "kn-IN-SapnaNeural",
    "bn": "bn-IN-TanishaaNeural",
    "mr": "mr-IN-AarohiNeural",
    "gu": "gu-IN-DhwaniNeural",
    "pa": "pa-IN-GurpreetNeural",
    "ur": "ur-PK-UzmaNeural",
    "tr": "tr-TR-EmelNeural",
    "pl": "pl-PL-ZofiaNeural",
    "sv": "sv-SE-SofieNeural",
    "no": "nb-NO-PernilleNeural",
    "da": "da-DK-ChristelNeural",
    "fi": "fi-FI-NooraNeural",
    "el": "el-GR-AthinaNeural",
    "cs": "cs-CZ-VlastaNeural",
    "ro": "ro-RO-AlinaNeural",
    "hu": "hu-HU-NoemiNeural",
    "uk": "uk-UA-PolinaNeural",
    "vi": "vi-VN-HoaiMyNeural",
    "th": "th-TH-PremwadeeNeural",
    "id": "id-ID-GadisNeural",
    "ms": "ms-MY-YasminNeural",
    "fil": "fil-PH-BlessicaNeural",
    "he": "he-IL-HilaNeural",
    "fa": "fa-IR-DilaraNeural",
    "sw": "sw-KE-ZuriNeural",
    "af": "af-ZA-AdriNeural",
    "ca": "ca-ES-JoanaNeural",
    "hr": "hr-HR-GabrijelaNeural",
    "sk": "sk-SK-ViktoriaNeural",
    "bg": "bg-BG-KalinaNeural",
    "lt": "lt-LT-OnaNeural",
    "lv": "lv-LV-EveritaNeural",
    "et": "et-EE-AnuNeural",
    "sl": "sl-SI-PetraNeural",
    "sr": "sr-RS-SophieNeural",
}


async def translate_text(req: TranslateRequest) -> TranslateResponse:
    settings = get_settings()
    voice_id = LOCALIZED_VOICES.get(req.target_lang, "en-US-JennyNeural")

    # 1. Try Gemini Flash if configured
    if settings.gemini_api_key:
        try:
            url = (
                "https://generativelanguage.googleapis.com/v1beta/models/"
                f"gemini-2.0-flash:generateContent?key={settings.gemini_api_key}"
            )
            prompt = (
                f"Translate the following text from '{req.source_lang}' to '{req.target_lang}'. "
                "Preserve paragraph structure and return ONLY the translated text:\n\n"
                + req.text[:8000]
            )
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(url, json={"contents": [{"parts": [{"text": prompt}]}]})
                resp.raise_for_status()
                data = resp.json()
                cands = data.get("candidates", [])
                if cands:
                    parts = cands[0].get("content", {}).get("parts", [])
                    if parts and "text" in parts[0]:
                        return TranslateResponse(
                            source_lang=req.source_lang,
                            target_lang=req.target_lang,
                            translated_text=parts[0]["text"].strip(),
                            localized_voice_id=voice_id,
                            provider="gemini-2.0-flash",
                        )
        except Exception as exc:
            logger.warning("Gemini translation failed, trying free MyMemory fallback: %s", exc)

    # 2. Try free MyMemory REST API (no API key required) for short passages
    try:
        if req.source_lang != req.target_lang and len(req.text) <= 900:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(
                    "https://api.mymemory.translated.net/get",
                    params={"q": req.text, "langpair": f"{req.source_lang}|{req.target_lang}"},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    translated = data.get("responseData", {}).get("translatedText", "")
                    if translated:
                        return TranslateResponse(
                            source_lang=req.source_lang,
                            target_lang=req.target_lang,
                            translated_text=translated,
                            localized_voice_id=voice_id,
                            provider="mymemory-neural-ready",
                        )
    except Exception as exc:
        logger.warning("MyMemory translation fallback failed: %s", exc)

    # 3. Deterministic offline fallback
    return TranslateResponse(
        source_lang=req.source_lang,
        target_lang=req.target_lang,
        translated_text=f"[{req.target_lang.upper()}] {req.text}",
        localized_voice_id=voice_id,
        provider="offline-preview",
    )
