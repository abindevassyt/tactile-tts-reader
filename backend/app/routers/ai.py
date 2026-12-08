from fastapi import APIRouter
from app.models.schemas import AIAssistRequest, AIAssistResponse
from app.services.ai_service import run_ai_assist

router = APIRouter(prefix="/api/ai", tags=["AI Companion"])


@router.post("/assist", response_model=AIAssistResponse)
async def ai_assist(req: AIAssistRequest):
    """Summarize a chapter, explain a paragraph simply, or summarize a table/code block."""
    return await run_ai_assist(req)
