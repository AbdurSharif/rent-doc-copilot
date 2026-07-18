import pytest
from pydantic import ValidationError

from backend.shared.constants import (
    DocumentType,
    ExtractionStatus,
    FieldStatus,
    ReadinessStatus,
)
from backend.shared.models import (
    ExtractedDocument,
    ExtractedField,
    ReadinessResult,
    SourceBox,
    ThresholdComparison,
)


def valid_field(**overrides: object) -> ExtractedField:
    values = {
        "name": "gross_pay",
        "value": "1250.00",
        "data_type": "decimal",
        "confidence": 0.98,
        "page": 1,
        "bbox": SourceBox(
            x0=72.0,
            y0=180.0,
            x1=190.0,
            y1=202.0,
            page_width=612.0,
            page_height=792.0,
        ),
        "evidence_text": "Gross Pay 1,250.00",
        "status": FieldStatus.UNCONFIRMED,
        "warnings": [],
    }
    values.update(overrides)
    return ExtractedField(**values)


def test_valid_extracted_pay_stub_document() -> None:
    document = ExtractedDocument(
        document_id="doc-001",
        household_id="household-001",
        document_type=DocumentType.PAY_STUB,
        filename="pay-stub-june.pdf",
        page_count=1,
        fields=[valid_field()],
        warnings=[],
        contains_untrusted_instruction=False,
        extraction_status=ExtractionStatus.COMPLETED,
    )

    assert document.fields[0].bbox is not None
    assert document.fields[0].bbox.page_width == 612.0


@pytest.mark.parametrize("confidence", [-0.01, 1.01])
def test_confidence_outside_unit_interval_fails(confidence: float) -> None:
    with pytest.raises(ValidationError):
        valid_field(confidence=confidence)


def test_page_zero_fails() -> None:
    with pytest.raises(ValidationError):
        valid_field(page=0)


def test_bounding_box_outside_page_fails() -> None:
    with pytest.raises(ValidationError):
        SourceBox(
            x0=10.0,
            y0=10.0,
            x1=613.0,
            y1=30.0,
            page_width=612.0,
            page_height=792.0,
        )


def test_reversed_bounding_box_fails() -> None:
    with pytest.raises(ValidationError):
        SourceBox(
            x0=100.0,
            y0=10.0,
            x1=90.0,
            y1=30.0,
            page_width=612.0,
            page_height=792.0,
        )


@pytest.mark.parametrize(
    "status", [ReadinessStatus.READY_TO_REVIEW, ReadinessStatus.NEEDS_REVIEW]
)
def test_allowed_readiness_statuses(status: ReadinessStatus) -> None:
    result = ReadinessResult(status=status)
    assert result.status == status


@pytest.mark.parametrize("status", ["ELIGIBLE", "INELIGIBLE", "APPROVED", "DENIED"])
def test_eligibility_like_readiness_value_fails(status: str) -> None:
    with pytest.raises(ValidationError):
        ReadinessResult.model_validate({"status": status})


def test_eligibility_decision_cannot_be_true() -> None:
    with pytest.raises(ValidationError):
        ReadinessResult(
            status=ReadinessStatus.NEEDS_REVIEW,
            eligibility_decision_made=True,
        )


def test_threshold_comparison_eligibility_decision_cannot_be_true() -> None:
    with pytest.raises(ValidationError):
        ThresholdComparison.model_validate(
            {
                "household_size": 2,
                "annualized_income": "30000.00",
                "frozen_threshold": "35000.00",
                "comparison": "below_or_equal",
                "rule_year": 2026,
                "effective_date": "2026-01-01",
                "geography": "Example County",
                "source_page": 4,
                "source_url": "https://example.gov/thresholds.pdf",
                "eligibility_decision_made": True,
            },
            strict=False,
        )


def test_human_review_required_cannot_be_false() -> None:
    with pytest.raises(ValidationError):
        ReadinessResult(
            status=ReadinessStatus.READY_TO_REVIEW,
            human_review_required=False,
        )


def test_json_serialization_round_trip() -> None:
    original = ExtractedDocument(
        document_id="doc-001",
        household_id="household-001",
        document_type=DocumentType.PAY_STUB,
        filename="pay-stub-june.pdf",
        page_count=1,
        fields=[valid_field()],
        warnings=["Employer address was partially obscured."],
        contains_untrusted_instruction=False,
        extraction_status=ExtractionStatus.COMPLETED_WITH_WARNINGS,
    )

    restored = ExtractedDocument.model_validate_json(original.model_dump_json())
    assert restored == original
