import io
import re
import uuid
from typing import Dict, List, Optional, Tuple
import fitz  # PyMuPDF
import httpx
from bs4 import BeautifulSoup
from docx import Document as DocxDocument
from ebooklib import epub, ITEM_DOCUMENT
from readability import Document as ReadabilityDocument

from app.models.schemas import BlockType, DocumentMetadata, ParsedDocument
from app.services.ocr_service import ocr_image_bytes
from app.services.text_cleaner import (
    clean_pages_and_merge_breaks,
    segment_into_chapters,
)

BULLET_RE = re.compile(r"^\s*(?:[-•*●▪]|\d+[.)])\s+")
MD_HEADING_RE = re.compile(r"^(#{1,3})\s+(.+)$")


def _classify_plain_lines(text: str, page_number: Optional[int] = None) -> List[Dict]:
    """Convert plain/markdown text into raw block dicts."""
    blocks: List[Dict] = []
    lines = text.splitlines()
    i = 0
    para_buf: List[str] = []

    def flush_para():
        if para_buf:
            joined = " ".join(p.strip() for p in para_buf if p.strip())
            if joined:
                blocks.append(
                    {"type": BlockType.PARAGRAPH, "text": joined, "page_number": page_number}
                )
            para_buf.clear()

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        # Fenced code block
        if stripped.startswith("```"):
            flush_para()
            code_lines = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            blocks.append(
                {
                    "type": BlockType.CODE,
                    "text": "\n".join(code_lines),
                    "page_number": page_number,
                }
            )
            i += 1
            continue

        # Markdown table block
        if "|" in stripped and stripped.startswith("|"):
            flush_para()
            table_lines = [stripped]
            i += 1
            while i < len(lines) and "|" in lines[i]:
                table_lines.append(lines[i].strip())
                i += 1
            blocks.append(
                {
                    "type": BlockType.TABLE,
                    "text": "\n".join(table_lines),
                    "page_number": page_number,
                }
            )
            continue

        if not stripped:
            flush_para()
            i += 1
            continue

        m_head = MD_HEADING_RE.match(stripped)
        if m_head:
            flush_para()
            blocks.append(
                {
                    "type": BlockType.HEADING,
                    "level": len(m_head.group(1)),
                    "text": m_head.group(2).strip(),
                    "page_number": page_number,
                }
            )
            i += 1
            continue

        if BULLET_RE.match(stripped):
            flush_para()
            clean_bullet = BULLET_RE.sub("", stripped)
            blocks.append(
                {
                    "type": BlockType.BULLET,
                    "text": clean_bullet,
                    "page_number": page_number,
                }
            )
            i += 1
            continue

        if stripped.startswith(">"):
            flush_para()
            blocks.append(
                {
                    "type": BlockType.QUOTE,
                    "text": stripped.lstrip(">").strip(),
                    "page_number": page_number,
                }
            )
            i += 1
            continue

        # Heuristic short ALL-CAPS or Title Case heading on its own line
        if (
            len(stripped) < 80
            and not stripped.endswith((".", ",", ";", "?", "!", '"', "”"))
            and (stripped.isupper() or re.match(r"^(?:Chapter|Section|Part)\s+\d+", stripped, re.I))
        ):
            flush_para()
            blocks.append(
                {
                    "type": BlockType.HEADING,
                    "level": 1,
                    "text": stripped,
                    "page_number": page_number,
                }
            )
            i += 1
            continue

        para_buf.append(stripped)
        i += 1

    flush_para()
    return blocks


async def parse_pdf_bytes(
    file_bytes: bytes,
    filename: str,
    progress_callback=None,
) -> ParsedDocument:
    doc = fitz.open(stream=file_bytes, filetype="pdf")
    total_pages = len(doc)
    raw_pages: List[str] = []
    ocr_used = False

    for idx, page in enumerate(doc, start=1):
        if progress_callback:
            await progress_callback(idx, total_pages, "Extracting text")
        text = page.get_text("text") or ""
        # If page has very little selectable text, attempt OCR fallback
        if len(text.strip()) < 40:
            if progress_callback:
                await progress_callback(idx, total_pages, "Running OCR")
            pix = page.get_pixmap(dpi=200)
            ocr_text = await ocr_image_bytes(pix.tobytes("png"))
            if ocr_text:
                text = ocr_text
                ocr_used = True
        raw_pages.append(text)

    cleaned_pages, noise_count = clean_pages_and_merge_breaks(raw_pages)
    raw_blocks: List[Dict] = []

    # Merge hyphenated words and incomplete sentences across page boundaries before tokenization
    for page_num, page_text in cleaned_pages:
        page_blocks = _classify_plain_lines(page_text, page_number=page_num)
        if (
            raw_blocks
            and page_blocks
            and raw_blocks[-1]["type"] == BlockType.PARAGRAPH
            and page_blocks[0]["type"] == BlockType.PARAGRAPH
        ):
            prev_text = raw_blocks[-1]["text"].rstrip()
            next_text = page_blocks[0]["text"].lstrip()
            if prev_text.endswith("-") and next_text and next_text[0].islower():
                raw_blocks[-1]["text"] = f"{prev_text[:-1]}{next_text}"
                page_blocks = page_blocks[1:]
            elif not prev_text.endswith((".", "!", "?", '"', "”", ":")):
                raw_blocks[-1]["text"] = f"{prev_text} {next_text}"
                page_blocks = page_blocks[1:]
        raw_blocks.extend(page_blocks)

    title = (doc.metadata or {}).get("title") or filename.rsplit(".", 1)[0]
    author = (doc.metadata or {}).get("author") or None
    chapters, word_count = segment_into_chapters(raw_blocks, default_title=title)

    return ParsedDocument(
        metadata=DocumentMetadata(
            id=f"doc-{uuid.uuid4().hex[:10]}",
            title=title,
            author=author,
            source_type="pdf",
            source_name=filename,
            page_count=len(doc),
            word_count=word_count,
            estimated_minutes=round(word_count / 160.0, 1),
            ocr_used=ocr_used,
            cleaned_noise_count=noise_count,
        ),
        chapters=chapters,
    )


def parse_docx_bytes(file_bytes: bytes, filename: str) -> ParsedDocument:
    docx_doc = DocxDocument(io.BytesIO(file_bytes))
    raw_blocks: List[Dict] = []

    for para in docx_doc.paragraphs:
        text = para.text.strip()
        if not text:
            continue
        style_name = (para.style.name or "").lower() if para.style else ""
        if "heading" in style_name or "title" in style_name:
            lvl = 1
            m = re.search(r"(\d+)", style_name)
            if m:
                lvl = min(3, int(m.group(1)))
            raw_blocks.append({"type": BlockType.HEADING, "level": lvl, "text": text})
        elif "list" in style_name or BULLET_RE.match(text):
            raw_blocks.append({"type": BlockType.BULLET, "text": BULLET_RE.sub("", text)})
        else:
            raw_blocks.append({"type": BlockType.PARAGRAPH, "text": text})

    for table in docx_doc.tables:
        rows_text = []
        for row in table.rows:
            cells = [c.text.strip().replace("\n", " ") for c in row.cells]
            rows_text.append(" | ".join(cells))
        if rows_text:
            raw_blocks.append({"type": BlockType.TABLE, "text": "\n".join(rows_text)})

    title = docx_doc.core_properties.title or filename.rsplit(".", 1)[0]
    author = docx_doc.core_properties.author or None
    chapters, word_count = segment_into_chapters(raw_blocks, default_title=title)

    return ParsedDocument(
        metadata=DocumentMetadata(
            id=f"doc-{uuid.uuid4().hex[:10]}",
            title=title,
            author=author,
            source_type="docx",
            source_name=filename,
            page_count=max(1, len(chapters)),
            word_count=word_count,
            estimated_minutes=round(word_count / 160.0, 1),
        ),
        chapters=chapters,
    )


def _html_to_blocks(html_content: str) -> List[Dict]:
    soup = BeautifulSoup(html_content, "html.parser")
    for tag in soup(["script", "style", "nav", "footer", "header", "aside"]):
        tag.decompose()

    blocks: List[Dict] = []
    for elem in soup.find_all(["h1", "h2", "h3", "p", "li", "pre", "table", "blockquote"]):
        text = elem.get_text(" ", strip=True)
        if not text:
            continue
        name = elem.name.lower()
        if name in ("h1", "h2", "h3"):
            blocks.append({"type": BlockType.HEADING, "level": int(name[1]), "text": text})
        elif name == "li":
            blocks.append({"type": BlockType.BULLET, "text": text})
        elif name == "pre":
            blocks.append({"type": BlockType.CODE, "text": elem.get_text("\n", strip=True)})
        elif name == "table":
            rows = []
            for tr in elem.find_all("tr"):
                cells = [td.get_text(" ", strip=True) for td in tr.find_all(["td", "th"])]
                if cells:
                    rows.append(" | ".join(cells))
            if rows:
                blocks.append({"type": BlockType.TABLE, "text": "\n".join(rows)})
        elif name == "blockquote":
            blocks.append({"type": BlockType.QUOTE, "text": text})
        else:
            blocks.append({"type": BlockType.PARAGRAPH, "text": text})
    return blocks


def parse_epub_bytes(file_bytes: bytes, filename: str) -> ParsedDocument:
    book = epub.read_epub(io.BytesIO(file_bytes))
    title_meta = book.get_metadata("DC", "title")
    author_meta = book.get_metadata("DC", "creator")
    title = title_meta[0][0] if title_meta else filename.rsplit(".", 1)[0]
    author = author_meta[0][0] if author_meta else None

    raw_blocks: List[Dict] = []
    for item in book.get_items_of_type(ITEM_DOCUMENT):
        html = item.get_content().decode("utf-8", errors="ignore")
        raw_blocks.extend(_html_to_blocks(html))

    chapters, word_count = segment_into_chapters(raw_blocks, default_title=title)
    return ParsedDocument(
        metadata=DocumentMetadata(
            id=f"doc-{uuid.uuid4().hex[:10]}",
            title=title,
            author=author,
            source_type="epub",
            source_name=filename,
            page_count=max(1, len(chapters)),
            word_count=word_count,
            estimated_minutes=round(word_count / 160.0, 1),
        ),
        chapters=chapters,
    )


def parse_plain_text(text: str, title: str, source_type: str = "txt", source_name: str = "text.txt") -> ParsedDocument:
    raw_blocks = _classify_plain_lines(text)
    chapters, word_count = segment_into_chapters(raw_blocks, default_title=title)
    return ParsedDocument(
        metadata=DocumentMetadata(
            id=f"doc-{uuid.uuid4().hex[:10]}",
            title=title,
            source_type=source_type,  # type: ignore
            source_name=source_name,
            page_count=max(1, len(chapters)),
            word_count=word_count,
            estimated_minutes=round(word_count / 160.0, 1),
        ),
        chapters=chapters,
    )


async def parse_url_article(url: str, custom_title: Optional[str] = None) -> ParsedDocument:
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
        )
    }
    async with httpx.AsyncClient(follow_redirects=True, timeout=20.0) as client:
        resp = await client.get(url, headers=headers)
        resp.raise_for_status()
        html = resp.text

    readable = ReadabilityDocument(html)
    title = custom_title or readable.short_title() or url
    summary_html = readable.summary()
    raw_blocks = _html_to_blocks(summary_html)
    chapters, word_count = segment_into_chapters(raw_blocks, default_title=title)

    return ParsedDocument(
        metadata=DocumentMetadata(
            id=f"doc-{uuid.uuid4().hex[:10]}",
            title=title,
            source_type="url",
            source_name=url,
            page_count=max(1, len(chapters)),
            word_count=word_count,
            estimated_minutes=round(word_count / 160.0, 1),
        ),
        chapters=chapters,
    )


def get_sample_document() -> ParsedDocument:
    sample_md = """# The Architecture of Calm Attention

Welcome to Tactile Reader, a multipurpose text-to-speech studio designed for deep comprehension, expressive storytelling, and neurodivergent comfort. Notice how the active word is highlighted in Warm Amber while the surrounding sentence gently guides your eyes.

## Chapter 1: Why Context-Aware Audio Matters

Traditional screen readers flatten every document into a single robotic cadence. Whether you are reviewing a dense RFC specification, studying neurobiology, or reading late-night fiction, monotonic speech causes rapid cognitive fatigue.

- Study Mode introduces crisp neural articulation, 800ms pauses after headings, and 400ms pauses after bullet items.
- Storytelling Mode detects quoted dialogue and shifts vocal character automatically.
- Friendly Mode delivers a warm, conversational pace ideal for essays and morning briefings.

## Chapter 2: A Dialogue in the Observatory

"Are you sure the neural prosody engine can distinguish spoken dialogue from narration in real time?" Maya asked, leaning over the spectrogram monitor.

"Watch the waveform," replied Dr. Aris. "Every quotation mark triggers a distinct speaker profile, while the custom lexicon ensures terms like Kubernetes, PyMuPDF, and WCAG are pronounced effortlessly."

| Mode | Primary Voice | Pacing Strategy |
| Study / Lecture | Crisp Neural | 800ms heading pause + chime |
| Storytelling | Expressive Neural | Dynamic dialogue casting |
| Friendly / Casual | Warm Conversational | Natural article cadence |

```python
def apply_pronunciation(text: str, rules: list) -> str:
    for rule in rules:
        text = text.replace(rule.pattern, rule.replacement)
    return text
```
"""
    doc = parse_plain_text(
        sample_md,
        title="The Architecture of Calm Attention",
        source_type="sample",
        source_name="sample-guide.md",
    )
    doc.metadata.author = "Tactile Reader Studio"
    return doc
