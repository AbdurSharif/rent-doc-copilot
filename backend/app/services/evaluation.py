"""Composition of the existing deterministic evaluator services."""

from __future__ import annotations

from backend.app.models import EvaluationRequest, EvaluationResponse
from backend.app.services.calculations import calculate_household_income, compare_to_threshold
from backend.app.services.readiness import collect_readiness_reasons, readiness_status
from backend.app.services.rules import RuleCorpus
from backend.app.services.thresholds import ThresholdTable


def evaluate_request(
    payload: EvaluationRequest,
    *,
    rules: RuleCorpus,
    thresholds: ThresholdTable,
) -> EvaluationResponse:
    """Return the existing deterministic evaluation response for one request."""
    annualized_income, steps, calculation_reasons = calculate_household_income(payload.income_sources)
    threshold = thresholds.for_household_size(payload.household_size)
    comparison = compare_to_threshold(annualized_income, threshold)
    review_reasons = collect_readiness_reasons(
        required_document_types=payload.required_document_types,
        documents=payload.documents,
        income_sources=payload.income_sources,
        calculation_reasons=calculation_reasons,
        no_frozen_threshold=threshold is None,
    )
    return EvaluationResponse(
        annualized_income=annualized_income,
        threshold=threshold,
        comparison=comparison,
        readiness_status=readiness_status(review_reasons),
        review_reasons=review_reasons,
        calculation_steps=steps,
        citations=rules.citations(["HUD-MTSP-002", "CH-INCOME-001", "CH-READINESS-001"]),
        decision_boundary="No eligibility determination is included.",
    )
