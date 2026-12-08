import csv
import io
import json
import re
from typing import List
import fitz  # PyMuPDF
from docx import Document as DocxDocument
from app.models.schemas import PronunciationRule

# Matches patterns like:
#   "PyMuPDF -> Pie Mew P D F"
#   "Kubernetes: Koo-ber-net-ees"
#   "WCAG = W CAG"
#   "| Term | Pronunciation |"
DELIM_RE = re.compile(r"^\s*(.+?)\s*(?:->|=>|→|=|:|\t|\|)\s*(.+?)\s*$")
PAREN_RE = re.compile(r"^\s*([A-Za-z0-9_.\-']+?)\s*[\(\[]([^()\[\]]{2,80})[\)\]]\s*$")


def apply_pronunciation_rules(text: str, rules: List[PronunciationRule]) -> str:
    """
    Apply user-defined regex or literal phonetic replacements prior to TTS synthesis.
    """
    result = text
    for rule in rules:
        if not rule.pattern:
            continue
        flags = 0 if rule.case_sensitive else re.IGNORECASE
        if rule.is_regex:
            try:
                result = re.sub(rule.pattern, rule.replacement, result, flags=flags)
            except re.error:
                continue
        else:
            escaped = re.escape(rule.pattern)
            result = re.sub(rf"\b{escaped}\b", rule.replacement, result, flags=flags)
    return result


def _extract_rules_from_lines(lines: List[str]) -> List[PronunciationRule]:
    rules: List[PronunciationRule] = []
    seen = set()

    for raw_line in lines:
        line = raw_line.strip().strip("|").strip()
        if not line or line.startswith("#") or set(line) <= {"-", "|", " ", ":"}:
            continue

        pattern = ""
        replacement = ""

        m_delim = DELIM_RE.match(line)
        if m_delim:
            pattern = m_delim.group(1).strip().strip('"').strip("'")
            replacement = m_delim.group(2).strip().strip("|").strip().strip('"').strip("'")
        else:
            m_paren = PAREN_RE.match(line)
            if m_paren:
                pattern = m_paren.group(1).strip()
                replacement = m_paren.group(2).strip()

        if not pattern or not replacement:
            continue
        # Skip header rows like "Word -> Pronunciation"
        if pattern.lower() in ("word", "term", "pattern", "acronym") and replacement.lower() in (
            "pronunciation",
            "phonetic",
            "replacement",
            "spoken",
            "spoken as",
        ):
            continue

        key = pattern.lower()
        if key not in seen:
            seen.add(key)
            rules.append(
                PronunciationRule(
                    pattern=pattern,
                    replacement=replacement,
                    is_regex=False,
                    case_sensitive=False,
                )
            )
    return rules


def parse_phonetic_rules_from_file(file_bytes: bytes, filename: str) -> List[PronunciationRule]:
    """
    Synthesize and extract phonetic pronunciation rules from .pdf, .docx, .csv, .json, .txt, or .md files.
    """
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "txt"

    if ext == "json":
        data = json.loads(file_bytes.decode("utf-8", errors="replace"))
        rules: List[PronunciationRule] = []
        if isinstance(data, list):
            for item in data:
                if isinstance(item, dict) and item.get("pattern") and item.get("replacement"):
                    rules.append(
                        PronunciationRule(
                            pattern=str(item["pattern"]).strip(),
                            replacement=str(item["replacement"]).strip(),
                            is_regex=bool(item.get("is_regex", False)),
                            case_sensitive=bool(item.get("case_sensitive", False)),
                        )
                    )
        elif isinstance(data, dict):
            for k, v in data.items():
                if str(k).strip() and str(v).strip():
                    rules.append(PronunciationRule(pattern=str(k).strip(), replacement=str(v).strip()))
        return rules

    if ext == "csv":
        text = file_bytes.decode("utf-8", errors="replace")
        reader = csv.reader(io.StringIO(text))
        lines = [f"{row[0].strip()} -> {row[1].strip()}" for row in reader if len(row) >= 2]
        return _extract_rules_from_lines(lines)

    if ext == "pdf":
        doc = fitz.open(stream=file_bytes, filetype="pdf")
        lines: List[str] = []
        for page in doc:
            lines.extend((page.get_text("text") or "").splitlines())
        return _extract_rules_from_lines(lines)

    if ext == "docx":
        docx_doc = DocxDocument(io.BytesIO(file_bytes))
        lines: List[str] = [p.text for p in docx_doc.paragraphs if p.text.strip()]
        for table in docx_doc.tables:
            for row in table.rows:
                cells = [c.text.strip() for c in row.cells if c.text.strip()]
                if len(cells) >= 2:
                    lines.append(f"{cells[0]} -> {cells[1]}")
        return _extract_rules_from_lines(lines)

    # .txt / .md fallback
    text = file_bytes.decode("utf-8", errors="replace")
    return _extract_rules_from_lines(text.splitlines())
