from datetime import date

from backend.app.models import DocumentInput, IncomeSourceInput
from backend.app.services.readiness import collect_readiness_reasons, currency_cutoff, is_current, readiness_status


def document(document_type: str, document_date: date | None) -> DocumentInput:
    return DocumentInput(document_id=document_type, document_type=document_type, document_date=document_date, confirmed=True)


def test_hh005_employment_letter_is_expired() -> None:
    reasons = collect_readiness_reasons(
        required_document_types=["employment_letter"],
        documents=[document("employment_letter", date(2026, 4, 14))],
        income_sources=[], calculation_reasons=[], no_frozen_threshold=False,
    )
    assert reasons == ["EMPLOYMENT_LETTER_EXPIRED"]


def test_exact_sixty_day_cutoff_is_current() -> None:
    assert currency_cutoff() == date(2026, 5, 19)
    assert is_current(currency_cutoff())


def test_one_day_before_cutoff_is_expired() -> None:
    assert not is_current(date(2026, 5, 18))


def test_missing_required_document_needs_review() -> None:
    reasons = collect_readiness_reasons(
        required_document_types=["employment_letter"], documents=[], income_sources=[],
        calculation_reasons=[], no_frozen_threshold=False,
    )
    assert "MISSING_REQUIRED_DOCUMENT" in reasons
    assert readiness_status(reasons) == "NEEDS_REVIEW"


def test_gig_income_without_current_corroboration_is_flagged() -> None:
    gig = IncomeSourceInput(source_id="gig", source_type="gig_income", amount="1200", frequency="monthly", confirmed=True)
    reasons = collect_readiness_reasons(
        required_document_types=["gig_income_corroboration"], documents=[], income_sources=[gig],
        calculation_reasons=[], no_frozen_threshold=False,
    )
    assert reasons == ["GIG_INCOME_UNCORROBORATED"]
