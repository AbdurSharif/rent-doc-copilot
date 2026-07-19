"""Deterministic evidence-readiness checks for the frozen simulation."""

from __future__ import annotations

from datetime import date, timedelta

from backend.app.models import DocumentInput, IncomeSourceInput, ReadinessStatus


SIMULATION_DATE = date(2026, 7, 18)
DOCUMENT_CURRENCY_DAYS = 60


def currency_cutoff() -> date:
    """Return the oldest current date under the challenge convention."""
    return SIMULATION_DATE - timedelta(days=DOCUMENT_CURRENCY_DAYS)


def is_current(document_date: date) -> bool:
    """A document dated exactly at the cutoff remains current."""
    return currency_cutoff() <= document_date <= SIMULATION_DATE


def _is_gig_source(source: IncomeSourceInput) -> bool:
    return "gig" in source.source_type.lower()


def collect_readiness_reasons(
    *,
    required_document_types: list[str],
    documents: list[DocumentInput],
    income_sources: list[IncomeSourceInput],
    calculation_reasons: list[str],
    no_frozen_threshold: bool,
) -> list[str]:
    """Collect every unresolved evidence condition without making a decision."""
    reasons = list(calculation_reasons)
    documents_by_type: dict[str, list[DocumentInput]] = {}
    for document in documents:
        documents_by_type.setdefault(document.document_type, []).append(document)

    for document_type in required_document_types:
        matching = documents_by_type.get(document_type, [])
        if not matching:
            if document_type == "gig_income_corroboration" and any(
                _is_gig_source(source) for source in income_sources
            ):
                reasons.append("GIG_INCOME_UNCORROBORATED")
            else:
                reasons.append("MISSING_REQUIRED_DOCUMENT")
            continue
        if not any(document.confirmed for document in matching):
            reasons.append("UNCONFIRMED_REQUIRED_DOCUMENT")
        dated_documents = [document for document in matching if document.document_date is not None]
        if not dated_documents:
            reasons.append("REQUIRED_DOCUMENT_DATE_MISSING")
        elif not any(is_current(document.document_date) for document in dated_documents if document.document_date):
            if document_type == "employment_letter":
                reasons.append("EMPLOYMENT_LETTER_EXPIRED")
            else:
                reasons.append("REQUIRED_DOCUMENT_EXPIRED")

    if any(_is_gig_source(source) and source.confirmed for source in income_sources):
        corroboration = documents_by_type.get("gig_income_corroboration", [])
        if not any(document.confirmed and document.document_date and is_current(document.document_date) for document in corroboration):
            reasons.append("GIG_INCOME_UNCORROBORATED")

    if no_frozen_threshold:
        reasons.append("NO_FROZEN_THRESHOLD")
    return list(dict.fromkeys(reasons))


def readiness_status(review_reasons: list[str]) -> ReadinessStatus:
    """Only a fully resolved evidence set is ready for human review."""
    return "READY_TO_REVIEW" if not review_reasons else "NEEDS_REVIEW"
