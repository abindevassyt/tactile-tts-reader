from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional
from app.models.schemas import (
    AIAssistRequest,
    AIAssistResponse,
    OralExamRequest,
    OralExamResponse,
    PodcastRequest,
    PodcastResponse,
)
from app.services.ai_service import generate_podcast, run_ai_assist, run_oral_exam

router = APIRouter(prefix="/api/ai", tags=["AI Companion"])


class VoiceQARequest(BaseModel):
    passage: str
    question: str
    context_title: Optional[str] = None


@router.post("/assist", response_model=AIAssistResponse)
async def ai_assist(req: AIAssistRequest):
    """Summarize a chapter, explain a paragraph simply, or answer Q&A."""
    return await run_ai_assist(req)


@router.post("/qa", response_model=AIAssistResponse)
async def ai_qa(req: VoiceQARequest):
    """Tap-to-Ask Voice Q&A endpoint using document passage context."""
    return await run_ai_assist(
        AIAssistRequest(
            action="qa",
            text=req.passage,
            context_title=req.context_title,
            question=req.question,
        )
    )


@router.post("/podcast", response_model=PodcastResponse)
async def ai_podcast(req: PodcastRequest):
    """Generate a dual-host conversational podcast script from a document."""
    return await generate_podcast(req)


@router.post("/oral-exam", response_model=OralExamResponse)
async def ai_oral_exam(req: OralExamRequest):
    """Generate spoken comprehension questions or evaluate user oral answers."""
    return await run_oral_exam(req)
