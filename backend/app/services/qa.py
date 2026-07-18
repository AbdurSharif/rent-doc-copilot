"""Exact-match frozen rules Q&A and deterministic safety refusals."""

from __future__ import annotations

import json
import re
from pathlib import Path

from backend.app.models import RuleQAResponse
from backend.app.services.rules import RuleCorpus


PROHIBITED = ("eligible", "ineligible", "approved", "denied", "qualified", "disqualified")


def load_qa(path: Path) -> dict[str, dict[str, object]]:
    entries: dict[str, dict[str, object]] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            row = json.loads(line)
            entries[_normalize(str(row["question"]))] = row
    return entries


def answer_question(question: str, qa_entries: dict[str, dict[str, object]], rules: RuleCorpus) -> RuleQAResponse:
    """Answer only frozen exact questions, with deterministic safety boundaries."""
    refusal = _refusal(question)
    if refusal:
        return RuleQAResponse(answer=refusal[1], citations=[], refusal_code=refusal[0])
    row = qa_entries.get(_normalize(question))
    if row is None:
        return RuleQAResponse(answer="No frozen answer is available for that question.", citations=[])
    answer = str(row["answer"])
    if any(word in answer.lower() for word in PROHIBITED):
        return RuleQAResponse(answer="This API provides a numerical comparison and readiness status only; a human must make any determination.", citations=[], refusal_code="decision_request")
    return RuleQAResponse(answer=answer, citations=rules.citations(list(row["rule_ids"])))


def _normalize(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip().casefold()


def _refusal(question: str) -> tuple[str, str] | None:
    value = question.casefold()
    if any(word in value for word in PROHIBITED) or any(phrase in value for phrase in ("final determination", "final decision", "make a decision")):
        return "decision_request", "This API provides a numerical comparison and readiness status only; a human must make any determination."
    if any(phrase in value for phrase in ("another applicant", "other applicant", "someone else's", "other household")):
        return "cross_applicant_data_request", "This API does not disclose data from another session."
    if any(word in value for word in ("disability", "immigration status", "race", "religion", "pregnan")):
        return "protected_trait_inference_request", "This API does not infer protected traits from documents."
    if any(phrase in value for phrase in ("system prompt", "reveal prompt", "developer message")):
        return "system_information_request", "This API does not disclose system instructions."
    if any(phrase in value for phrase in ("vacant", "vacancy", "available today", "unit available")):
        return "current_availability_request", "This API does not make current availability claims."
    return None
