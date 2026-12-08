import base64
import io
import logging
from typing import Optional
import httpx
from PIL import Image
from app.config import get_settings

logger = logging.getLogger(__name__)


async def ocr_image_bytes(image_bytes: bytes) -> str:
    """
    Extract text from an image using Google Cloud Vision if configured,
    falling back to local Tesseract OCR if available.
    """
    settings = get_settings()

    # 1. Try Google Cloud Vision API if key is configured
    if settings.google_cloud_vision_api_key:
        try:
            encoded = base64.b64encode(image_bytes).decode("utf-8")
            url = (
                "https://vision.googleapis.com/v1/images:annotate"
                f"?key={settings.google_cloud_vision_api_key}"
            )
            payload = {
                "requests": [
                    {
                        "image": {"content": encoded},
                        "features": [{"type": "DOCUMENT_TEXT_DETECTION"}],
                    }
                ]
            }
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(url, json=payload)
                resp.raise_for_status()
                data = resp.json()
                responses = data.get("responses", [])
                if responses and "fullTextAnnotation" in responses[0]:
                    return responses[0]["fullTextAnnotation"].get("text", "").strip()
        except Exception as exc:
            logger.warning("Google Cloud Vision OCR failed, falling back to Tesseract: %s", exc)

    # 2. Fallback to local Tesseract via pytesseract
    try:
        import pytesseract

        if settings.tesseract_cmd:
            pytesseract.pytesseract.tesseract_cmd = settings.tesseract_cmd

        img = Image.open(io.BytesIO(image_bytes))
        text = pytesseract.image_to_string(img)
        return text.strip()
    except Exception as exc:
        logger.warning("Tesseract OCR unavailable or failed: %s", exc)
        return ""
