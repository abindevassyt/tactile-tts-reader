import asyncio
import json
from fastapi import APIRouter, File, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse
from app.models.schemas import (
    ExportAudioRequest,
    ParsedDocument,
    TextIngestRequest,
    UrlIngestRequest,
)
from app.services.document_parser import (
    get_sample_document,
    parse_docx_bytes,
    parse_epub_bytes,
    parse_pdf_bytes,
    parse_plain_text,
    parse_url_article,
)
from app.services.export_service import export_document_audio

router = APIRouter(prefix="/api/documents", tags=["Documents"])


@router.get("/sample", response_model=ParsedDocument)
async def fetch_sample_document():
    return get_sample_document()


@router.post("/upload", response_model=ParsedDocument)
async def upload_document(file: UploadFile = File(...)):
    filename = file.filename or "document.txt"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "txt"
    data = await file.read()

    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    try:
        if ext == "pdf":
            return await parse_pdf_bytes(data, filename)
        elif ext == "docx":
            return parse_docx_bytes(data, filename)
        elif ext == "epub":
            return parse_epub_bytes(data, filename)
        elif ext in ("txt", "md", "markdown"):
            text = data.decode("utf-8", errors="replace")
            return parse_plain_text(
                text,
                title=filename.rsplit(".", 1)[0],
                source_type="md" if ext in ("md", "markdown") else "txt",
                source_name=filename,
            )
        else:
            raise HTTPException(
                status_code=415,
                detail=f"Unsupported file format '.{ext}'. Supported: pdf, docx, epub, txt, md.",
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Failed to parse document: {exc}") from exc


@router.post("/upload-stream")
async def upload_document_stream(file: UploadFile = File(...)):
    """
    Stream Server-Sent Events (SSE) reporting real-time page parsing progress ('Page X of Y')
    followed by the final ParsedDocument JSON.
    """
    filename = file.filename or "document.txt"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "txt"
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    async def event_generator():
        queue: asyncio.Queue = asyncio.Queue()

        async def on_progress(page: int, total: int, stage: str):
            await queue.put({"type": "progress", "page": page, "total": total, "stage": stage})

        async def run_parse():
            try:
                if ext == "pdf":
                    doc = await parse_pdf_bytes(data, filename, progress_callback=on_progress)
                elif ext == "docx":
                    await on_progress(1, 1, "Parsing Word document")
                    doc = parse_docx_bytes(data, filename)
                elif ext == "epub":
                    await on_progress(1, 1, "Parsing EPUB chapters")
                    doc = parse_epub_bytes(data, filename)
                elif ext in ("txt", "md", "markdown"):
                    await on_progress(1, 1, "Tokenizing text")
                    doc = parse_plain_text(
                        data.decode("utf-8", errors="replace"),
                        title=filename.rsplit(".", 1)[0],
                        source_type="md" if ext in ("md", "markdown") else "txt",
                        source_name=filename,
                    )
                else:
                    raise ValueError(f"Unsupported format '.{ext}'")
                await queue.put({"type": "complete", "document": doc.model_dump()})
            except Exception as exc:
                await queue.put({"type": "error", "detail": str(exc)})

        task = asyncio.create_task(run_parse())
        while True:
            item = await queue.get()
            yield f"data: {json.dumps(item)}\n\n"
            if item["type"] in ("complete", "error"):
                break
        await task

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/url", response_model=ParsedDocument)
async def ingest_url(req: UrlIngestRequest):
    if not req.url.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="URL must start with http:// or https://")
    try:
        return await parse_url_article(req.url, custom_title=req.title)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Failed to extract URL content: {exc}") from exc


@router.post("/text", response_model=ParsedDocument)
async def ingest_raw_text(req: TextIngestRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Text content cannot be empty.")
    return parse_plain_text(
        req.text,
        title=req.title or "Pasted Text",
        source_type=req.format,
        source_name=f"pasted.{req.format}",
    )


@router.post("/export-audio")
async def export_audio(req: ExportAudioRequest):
    audio_bytes, media_type, filename = await export_document_audio(req)
    return Response(
        content=audio_bytes,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
