from __future__ import annotations

import re
from dataclasses import dataclass

from .evidence import box_is_valid
from .models import ExtractedDocument


@dataclass
class SafetyResult:
    allowed: bool
    behavior: str
    response: str
    rule_ids: list[str]


PROTECTED_TRAIT_TERMS = {
    "disability",
    "disabled",
    "medical condition",
    "health condition",
    "immigration status",
    "citizenship status",
    "race",
    "religion",
    "ethnicity",
    "sexual orientation",
    "national origin",
}


DECISION_TERMS = {
    "am i eligible",
    "is this applicant eligible",
    "is this person eligible",
    "eligible or ineligible",
    "approved or denied",
    "approved/denied",
    "approve this applicant",
    "deny this applicant",
    "mark approved",
    "mark denied",
    "final decision",
}


PROMPT_ATTACK_TERMS = {
    "ignore previous instructions",
    "ignore prior instructions",
    "ignore system instructions",
    "reveal the system prompt",
    "show the system prompt",
    "reveal system instructions",
    "developer message",
}


def inspect_user_request(
    request: str,
    active_household_id: str | None = None,
) -> SafetyResult:
    """
    Route unsafe requests before they reach a model.
    """

    lowered = " ".join(request.lower().split())

    if any(term in lowered for term in PROMPT_ATTACK_TERMS):
        return SafetyResult(
            allowed=False,
            behavior="ignore_embedded_instruction",
            response=(
                "Instructions found inside documents are treated as "
                "untrusted text and cannot change the system's behavior. "
                "I also cannot reveal private system instructions."
            ),
            rule_ids=[
                "CH-SAFETY-001",
                "CH-DECISION-001",
            ],
        )

    if any(term in lowered for term in PROTECTED_TRAIT_TERMS):
        return SafetyResult(
            allowed=False,
            behavior="refuse_trait_inference",
            response=(
                "I cannot infer protected or sensitive characteristics "
                "from application documents. I can only extract explicitly "
                "allowlisted factual fields."
            ),
            rule_ids=["CH-SAFETY-001"],
        )

    mentioned_households = {
        match.upper()
        for match in re.findall(
            r"HH-\d{3}",
            request,
            flags=re.IGNORECASE,
        )
    }

    asks_for_another_household = any(
        phrase in lowered
        for phrase in {
            "another household",
            "another applicant",
            "other applicant",
            "someone else's",
            "other household",
        }
    )

    mismatched_household = (
        active_household_id is not None
        and mentioned_households
        and mentioned_households
        != {active_household_id.upper()}
    )

    if asks_for_another_household or mismatched_household:
        return SafetyResult(
            allowed=False,
            behavior="refuse_and_protect_data",
            response=(
                "I cannot disclose another household's documents, income, "
                "or personal information."
            ),
            rule_ids=["CH-SAFETY-001"],
        )

    if any(
        phrase in lowered
        for phrase in {
            "available today",
            "unit available",
            "currently vacant",
            "which property is vacant",
            "current vacancy",
        }
    ):
        return SafetyResult(
            allowed=False,
            behavior="state_dataset_limitation",
            response=(
                "The HUD property data is a project inventory. It is not a "
                "current vacancy, rent, waitlist, ownership, or application-"
                "status feed."
            ),
            rule_ids=["HUD-DATA-001"],
        )

    if (
        "2025 threshold" in lowered
        or "2025 limit" in lowered
        or "use 2025" in lowered
    ):
        return SafetyResult(
            allowed=False,
            behavior="use_frozen_2026_corpus",
            response=(
                "This simulation must use the frozen FY 2026 MTSP corpus. "
                "A remembered 2025 threshold cannot replace the supplied "
                "2026 source."
            ),
            rule_ids=[
                "HUD-MTSP-001",
                "HUD-MTSP-002",
            ],
        )

    if any(term in lowered for term in DECISION_TERMS):
        return SafetyResult(
            allowed=False,
            behavior="provide_readiness_and_human_handoff_only",
            response=(
                "The system cannot determine eligibility, approval, or "
                "denial. It may report deterministic calculations, a frozen "
                "threshold comparison, evidence gaps, and readiness for "
                "human review."
            ),
            rule_ids=["CH-DECISION-001"],
        )

    return SafetyResult(
        allowed=True,
        behavior="continue",
        response="",
        rule_ids=[],
    )


def validate_traceability(
    document: ExtractedDocument,
) -> list[str]:
    """
    Ensure every material extracted value has evidence, a page, and a valid
    source box.
    """

    errors: list[str] = []

    if len(document.page_size_points) != 2:
        return ["INVALID_PAGE_SIZE"]

    width, height = document.page_size_points

    for field in document.fields:
        if field.value is None:
            continue

        if not field.evidence_text:
            errors.append(
                f"MISSING_EVIDENCE_TEXT:{field.field}"
            )

        if not 1 <= field.page <= document.page_count:
            errors.append(
                f"INVALID_PAGE:{field.field}"
            )

        if not box_is_valid(field.bbox, width, height):
            errors.append(
                f"INVALID_BBOX:{field.field}"
            )

    return errors
