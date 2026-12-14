import logging
import re
from typing import List
import httpx
from app.config import get_settings
from app.models.schemas import (
    AIAssistRequest,
    AIAssistResponse,
    OralExamRequest,
    OralExamResponse,
    PodcastLine,
    PodcastRequest,
    PodcastResponse,
)

logger = logging.getLogger(__name__)


def _local_extractive_summary(text: str, max_sentences: int = 3) -> str:
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s.strip()]
    if not sentences:
        return "No text provided to summarize."
    if len(sentences) <= max_sentences:
        return " ".join(sentences)
    middle = max(sentences[1:-1], key=len)
    return f"{sentences[0]} {middle} {sentences[-1]}"


def _local_explain_simply(text: str) -> str:
    words = text.split()
    summary = _local_extractive_summary(text, max_sentences=2)
    return (
        f"Plain-language breakdown ({len(words)} words): "
        f"In simple terms, this passage explains that {summary[0].lower() + summary[1:] if summary else ''}"
    )


def _local_qa(text: str, question: str) -> str:
    q_words = {w.lower().strip("?.,!") for w in question.split() if len(w) > 3}
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s.strip()]
    if not sentences:
        return "This passage does not contain enough context to answer."
    scored = sorted(
        sentences,
        key=lambda s: sum(1 for w in q_words if w in s.lower()),
        reverse=True,
    )
    best = " ".join(scored[:2])
    return f"Based on this paragraph: {best}"


def _local_two_host_debate(text: str) -> str:
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s.strip()]
    if not sentences:
        return text
    lines: List[str] = []
    for i, s in enumerate(sentences):
        if i % 2 == 0:
            lines.append(f'Host A: "{s}"')
        else:
            lines.append(f'Host B: "That is a key point. {s}"')
    return "\n".join(lines)


def _local_short_bullets(text: str) -> str:
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s.strip()]
    if len(sentences) <= 2:
        return text
    selected = [sentences[0], max(sentences[1:-1], key=len), sentences[-1]]
    return "Key takeaways: " + " ".join(f"Point {i+1}: {s}" for i, s in enumerate(selected))


async def run_ai_assist(req: AIAssistRequest) -> AIAssistResponse:
    settings = get_settings()

    prompt_map = {
        "summarize_chapter": (
            f"Summarize this chapter{f' ({req.context_title})' if req.context_title else ''} "
            "into 3-4 crisp, easy-to-review bullet points for a student:\n\n"
        ),
        "explain_simply": (
            "Explain the following passage in clear, everyday language at an 8th-grade reading level. "
            "Avoid jargon and keep it concise:\n\n"
        ),
        "summarize_table_or_code": (
            "Concisely describe what this table or code block shows in 1-2 spoken sentences "
            "suitable for audio narration:\n\n"
        ),
        "qa": (
            f"Answer the user's question concisely based ONLY on this passage.\n"
            f"Question: {req.question or 'What is the main point?'}\n\nPassage:\n"
        ),
        "two_host_debate": (
            "Convert the following passage into a crisp, natural two-host debate script. "
            "Format each line strictly as Host A: \"...\" or Host B: \"...\".\n\n"
        ),
        "short_bullets": (
            "Condense the following passage into 2-3 ultra-concise spoken bullet takeaways.\n\n"
        ),
    }
    instruction = prompt_map[req.action] + req.text[:8000]

    if settings.gemini_api_key:
        try:
            url = (
                "https://generativelanguage.googleapis.com/v1beta/models/"
                f"gemini-2.0-flash:generateContent?key={settings.gemini_api_key}"
            )
            payload = {"contents": [{"parts": [{"text": instruction}]}]}
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(url, json=payload)
                resp.raise_for_status()
                data = resp.json()
                candidates = data.get("candidates", [])
                if candidates:
                    parts = candidates[0].get("content", {}).get("parts", [])
                    if parts and "text" in parts[0]:
                        return AIAssistResponse(
                            action=req.action,
                            result=parts[0]["text"].strip(),
                            provider="gemini-2.0-flash",
                        )
        except Exception as exc:
            logger.warning("Gemini AI Assist failed, using local fallback: %s", exc)

    if req.action == "explain_simply":
        result = _local_explain_simply(req.text)
    elif req.action == "qa":
        result = _local_qa(req.text, req.question or "")
    elif req.action == "two_host_debate":
        result = _local_two_host_debate(req.text)
    elif req.action == "short_bullets":
        result = _local_short_bullets(req.text)
    else:
        result = _local_extractive_summary(req.text)

    return AIAssistResponse(
        action=req.action,
        result=result,
        provider="local-extractive-fallback",
    )


async def generate_podcast(req: PodcastRequest) -> PodcastResponse:
    res = await run_ai_assist(AIAssistRequest(action="two_host_debate", text=req.text))
    script: List[PodcastLine] = []
    for line in res.result.splitlines():
        clean = line.strip()
        if not clean:
            continue
        if clean.lower().startswith("host b:"):
            script.append(
                PodcastLine(
                    speaker="Host B",
                    voice_id="sofia-warm",
                    text=clean.split(":", 1)[1].strip().strip('"'),
                )
            )
        else:
            txt = clean.split(":", 1)[1].strip().strip('"') if ":" in clean else clean
            script.append(PodcastLine(speaker="Host A", voice_id="andrew-lecture", text=txt))
    return PodcastResponse(
        title=req.title or "Dual-Host AI Podcast",
        script=script,
        provider=res.provider,
    )


async def run_oral_exam(req: OralExamRequest) -> OralExamResponse:
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", req.passage.strip()) if s.strip()]
    focus = sentences[0] if sentences else req.passage[:160]
    question = req.question or f"In your own words, what is the key concept in: \"{focus[:110]}\"?"

    if not req.user_answer:
        return OralExamResponse(question=question)

    ans_words = {w.lower().strip(".,!?") for w in req.user_answer.split() if len(w) > 3}
    passage_words = {w.lower().strip(".,!?") for w in req.passage.split() if len(w) > 3}
    overlap = ans_words & passage_words
    if len(overlap) >= 2:
        feedback = f"Great explanation! You accurately referenced key concepts ({', '.join(sorted(overlap)[:4])})."
        hint = "Strong comprehension"
    else:
        feedback = f"Good attempt. Remember the passage highlights: {focus}"
        hint = "Review key terms"

    return OralExamResponse(question=question, feedback=feedback, score_hint=hint)
