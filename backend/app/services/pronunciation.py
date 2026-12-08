import re
from typing import List
from app.models.schemas import PronunciationRule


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
