import re
import uuid
from collections import Counter
from typing import Dict, List, Optional, Tuple
from app.models.schemas import (
    BlockType,
    Chapter,
    ContentBlock,
    NonProseAction,
    Sentence,
    WordToken,
)

# Patterns for structural noise: page numbers, common watermarks, footnote markers
PAGE_NUMBER_RE = re.compile(
    r"^\s*(?:page\s*\d+(?:\s*of\s*\d+)?|\d+\s*/\s*\d+|[-–—]?\s*\d{1,4}\s*[-–—]?)\s*$",
    re.IGNORECASE,
)
WATERMARK_RE = re.compile(
    r"^\s*(?:confidential|draft|do not distribute|internal use only|watermark|copyright\s*©.*all rights reserved)\s*$",
    re.IGNORECASE,
)
FOOTNOTE_MARKER_RE = re.compile(r"(?<=[a-zA-Z.,;!?\"”])\s*\[(\d{1,3})\]|\b(\w+)\^(\d{1,3})\b")
SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?\"”])\s+(?=[A-Z0-9\"“‘'(])")
DIALOGUE_QUOTE_RE = re.compile(r'(["“][^"”]{2,}["”])')


def detect_running_headers_footers(pages_lines: List[List[str]]) -> Tuple[set, set]:
    """
    Identify repeated top/bottom lines across >=30% of pages (when >=3 pages)
    to strip running headers and footers automatically.
    """
    if len(pages_lines) < 2:
        return set(), set()

    top_counter: Counter = Counter()
    bottom_counter: Counter = Counter()

    for lines in pages_lines:
        clean = [ln.strip() for ln in lines if ln.strip()]
        if not clean:
            continue
        for ln in clean[:2]:
            normalized = re.sub(r"\d+", "#", ln.lower())
            top_counter[normalized] += 1
        for ln in clean[-2:]:
            normalized = re.sub(r"\d+", "#", ln.lower())
            bottom_counter[normalized] += 1

    threshold = 2 if len(pages_lines) == 2 else max(2, int(len(pages_lines) * 0.35))
    headers = {k for k, v in top_counter.items() if v >= threshold}
    footers = {k for k, v in bottom_counter.items() if v >= threshold}
    return headers, footers


def clean_pages_and_merge_breaks(pages_text: List[str]) -> Tuple[List[Tuple[int, str]], int]:
    """
    Strip running headers, footers, page numbers, watermarks, and inline footnote markers.
    Returns list of (page_number, cleaned_text) and count of removed noise lines.
    """
    pages_lines = [p.splitlines() for p in pages_text]
    running_headers, running_footers = detect_running_headers_footers(pages_lines)
    noise_count = 0
    cleaned_pages: List[Tuple[int, str]] = []

    for page_idx, lines in enumerate(pages_lines, start=1):
        kept: List[str] = []
        non_empty_indices = [i for i, l in enumerate(lines) if l.strip()]
        first_two = set(non_empty_indices[:2])
        last_two = set(non_empty_indices[-2:])

        for i, line in enumerate(lines):
            stripped = line.strip()
            if not stripped:
                kept.append("")
                continue

            normalized = re.sub(r"\d+", "#", stripped.lower())

            if PAGE_NUMBER_RE.match(stripped):
                noise_count += 1
                continue
            if WATERMARK_RE.match(stripped):
                noise_count += 1
                continue
            if i in first_two and normalized in running_headers:
                noise_count += 1
                continue
            if i in last_two and normalized in running_footers:
                noise_count += 1
                continue

            # Remove inline footnote markers like [12]
            cleaned_line = FOOTNOTE_MARKER_RE.sub(
                lambda m: f" {m.group(2)}" if m.group(2) else "", stripped
            )
            kept.append(cleaned_line)

        page_body = "\n".join(kept).strip()
        # De-hyphenate words broken across line breaks
        page_body = re.sub(r"(\w+)-\n(\w+)", r"\1\2", page_body)
        if page_body:
            cleaned_pages.append((page_idx, page_body))

    return cleaned_pages, noise_count


def tokenize_sentence(sentence_text: str, sentence_id: str, word_counter: List[int]) -> Sentence:
    """
    Tokenize a sentence into WordTokens and detect whether it contains quoted dialogue.
    """
    has_dialogue = bool(DIALOGUE_QUOTE_RE.search(sentence_text))
    raw_tokens = sentence_text.split()
    words: List[WordToken] = []
    in_quote = False

    for tok in raw_tokens:
        if tok.startswith(('"', "“")):
            in_quote = True
        idx = word_counter[0]
        word_counter[0] += 1
        words.append(
            WordToken(
                id=f"w-{idx}",
                text=tok,
                index=idx,
                is_dialogue=in_quote or ('"' in tok or "“" in tok or "”" in tok),
            )
        )
        if tok.endswith(('"', "”", '".', '",', '"!', '"?', '”.', '”,', '”!', '”?')):
            in_quote = False

    return Sentence(
        id=sentence_id,
        text=sentence_text,
        words=words,
        is_dialogue=has_dialogue,
        speaker="character" if has_dialogue else "narrator",
    )


def summarize_non_prose_locally(block_type: BlockType, raw_text: str) -> str:
    lines = [l.strip() for l in raw_text.splitlines() if l.strip()]
    if block_type == BlockType.TABLE:
        return f"Data table with {len(lines)} rows. First row: {lines[0][:100] if lines else 'empty'}."
    if block_type == BlockType.CODE:
        return f"Source code snippet ({len(lines)} lines) starting with: {lines[0][:80] if lines else 'code'}."
    return raw_text[:160]


def segment_into_chapters(
    raw_blocks: List[Dict],
    default_title: str = "Chapter 1",
) -> Tuple[List[Chapter], int]:
    """
    Convert raw parsed blocks into structured Chapters -> ContentBlocks -> Sentences -> WordTokens.
    raw_blocks items: {type: BlockType, text: str, level?: int, page_number?: int}
    """
    chapters: List[Chapter] = []
    current_chapter = Chapter(
        id=f"ch-{uuid.uuid4().hex[:8]}",
        title=default_title,
        index=0,
        blocks=[],
    )
    word_counter = [0]

    for blk in raw_blocks:
        btype: BlockType = blk.get("type", BlockType.PARAGRAPH)
        text: str = blk.get("text", "").strip()
        if not text:
            continue
        level: int = blk.get("level", 0)
        page_num: Optional[int] = blk.get("page_number")

        # Start a new chapter on top-level headings if current chapter already has content
        if btype == BlockType.HEADING and level <= 2 and current_chapter.blocks:
            chapters.append(current_chapter)
            current_chapter = Chapter(
                id=f"ch-{uuid.uuid4().hex[:8]}",
                title=text[:120],
                index=len(chapters),
                blocks=[],
            )

        block_id = f"blk-{uuid.uuid4().hex[:8]}"
        sentences: List[Sentence] = []
        summary_text: Optional[str] = None
        non_prose_action = NonProseAction.READ

        if btype in (BlockType.TABLE, BlockType.CODE):
            non_prose_action = NonProseAction.SUMMARIZE
            summary_text = summarize_non_prose_locally(btype, text)
            sentences.append(
                tokenize_sentence(summary_text, f"sent-{uuid.uuid4().hex[:8]}", word_counter)
            )
        else:
            raw_sents = SENTENCE_SPLIT_RE.split(text)
            for s in raw_sents:
                s_clean = s.strip()
                if s_clean:
                    sentences.append(
                        tokenize_sentence(s_clean, f"sent-{uuid.uuid4().hex[:8]}", word_counter)
                    )

        current_chapter.blocks.append(
            ContentBlock(
                id=block_id,
                type=btype,
                level=level,
                raw_text=text,
                sentences=sentences,
                non_prose_action=non_prose_action,
                summary_text=summary_text,
                page_number=page_num,
            )
        )

    if current_chapter.blocks or not chapters:
        chapters.append(current_chapter)

    return chapters, word_counter[0]
