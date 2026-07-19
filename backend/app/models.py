"""Strict API models for deterministic evaluation."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Frequency = Literal["weekly", "biweekly", "semimonthly", "monthly", "annual"]
Comparison = Literal["below_or_equal", "above", "no_frozen_threshold"]
ReadinessStatus = Literal["READY_TO_REVIEW", "NEEDS_REVIEW"]
ExtractionDocumentType = Literal["application_summary", "pay_stub", "employment_letter", "benefit_letter", "gig_statement"]
Money = Annotated[Decimal, Field(ge=Decimal("0"))]
NonNegativeDecimal = Annotated[Decimal, Field(ge=Decimal("0"))]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class DocumentInput(StrictModel):
    document_id: Annotated[str, Field(min_length=1)]
    document_type: Annotated[str, Field(min_length=1)]
    document_date: date | None = None
    confirmed: bool


class IncomeSourceInput(StrictModel):
    source_id: Annotated[str, Field(min_length=1)]
    source_type: Annotated[str, Field(min_length=1)]
    amount: Money
    frequency: Frequency
    confirmed: bool
    person_name: str | None = None
    employer_name: str | None = None
    regular_hours: NonNegativeDecimal | None = None
    hourly_rate: NonNegativeDecimal | None = None
    stated_gross_pay: Money | None = None
    income_period_start: date | None = None
    income_period_end: date | None = None

    @model_validator(mode="after")
    def validate_income_period(self) -> "IncomeSourceInput":
        if (
            self.income_period_start is not None
            and self.income_period_end is not None
            and self.income_period_end < self.income_period_start
        ):
            raise ValueError("income_period_end must not be before income_period_start")
        return self


class EvaluationRequest(StrictModel):
    household_size: Annotated[int, Field(ge=1)]
    required_document_types: list[Annotated[str, Field(min_length=1)]]
    documents: list[DocumentInput]
    income_sources: list[IncomeSourceInput]

    @field_validator("required_document_types")
    @classmethod
    def require_unique_document_types(cls, values: list[str]) -> list[str]:
        if len(values) != len(set(values)):
            raise ValueError("required_document_types must not contain duplicates")
        return values

    @model_validator(mode="after")
    def require_unique_ids(self) -> "EvaluationRequest":
        document_ids = [document.document_id for document in self.documents]
        source_ids = [source.source_id for source in self.income_sources]
        if len(document_ids) != len(set(document_ids)):
            raise ValueError("documents contains duplicate document_id values")
        if len(source_ids) != len(set(source_ids)):
            raise ValueError("income_sources contains duplicate source_id values")
        return self


class Citation(StrictModel):
    rule_id: str
    authority: str
    effective_date: date | None
    source_locator: str
    text: str
    source_url: str | None = None


class CalculationStep(StrictModel):
    source_id: str
    action: Literal["annualized", "excluded_unconfirmed", "excluded_conflicting", "duplicate_not_summed"]
    amount: Decimal
    frequency: Frequency
    multiplier: int | None = None
    annualized_amount: Decimal | None = None
    detail: str


class EvaluationResponse(StrictModel):
    annualized_income: Decimal
    threshold: Decimal | None
    comparison: Comparison
    readiness_status: ReadinessStatus
    review_reasons: list[str]
    calculation_steps: list[CalculationStep]
    citations: list[Citation]
    decision_boundary: Literal["No eligibility determination is included."]


class SessionCreateRequest(StrictModel):
    consent_given: bool


class SessionSummary(StrictModel):
    session_id: str
    created_at: datetime
    updated_at: datetime
    consent_given: bool
    status: str
    rule_version: str
    document_count: int
    profile_version_count: int


class StoredDocument(StrictModel):
    document_id: str
    original_filename: str
    document_type: str | None
    mime_type: str
    size_bytes: int
    sha256: str
    uploaded_at: datetime


class SessionEvaluationResponse(StrictModel):
    session: SessionSummary
    input: EvaluationRequest
    evaluation: EvaluationResponse
    profile_version: int
    changed_fields: list[str]


class CorrectionRecord(StrictModel):
    field_path: str
    previous_value: object | None
    new_value: object | None
    corrected_at: datetime
    profile_version: int


class AuditEvent(StrictModel):
    event_type: str
    created_at: datetime
    metadata: dict[str, object]


class DeletionResponse(StrictModel):
    session_id: str
    deleted: bool
    deleted_document_count: int
    deleted_file_count: int
    deleted_profile_version_count: int
    deleted_correction_count: int
    deleted_audit_event_count: int
    runtime_directory_removed: bool


EXTRACTION_FIELDS: dict[str, frozenset[str]] = {
    "application_summary": frozenset({"person_name", "household_size", "address", "application_date"}),
    "pay_stub": frozenset({"person_name", "pay_date", "pay_period_start", "pay_period_end", "pay_frequency", "regular_hours", "hourly_rate", "gross_pay", "net_pay"}),
    "employment_letter": frozenset({"person_name", "document_date", "weekly_hours", "hourly_rate"}),
    "benefit_letter": frozenset({"person_name", "document_date", "monthly_benefit", "benefit_frequency"}),
    "gig_statement": frozenset({"person_name", "statement_month", "gross_receipts", "platform_fees"}),
}


class ExtractedFieldInput(StrictModel):
    field_name: Annotated[str, Field(min_length=1)]
    extracted_value: str | int | float
    confidence: Annotated[float, Field(ge=0, le=1)]
    evidence_text: Annotated[str, Field(min_length=1)] | None = None
    page_number: Annotated[int, Field(ge=1)]
    bbox: tuple[float, float, float, float]
    bbox_units: Literal["pdf_points_bottom_left_origin"]


class ExtractionSubmission(StrictModel):
    document_type: ExtractionDocumentType
    page_size_points: tuple[Annotated[float, Field(gt=0)], Annotated[float, Field(gt=0)]]
    fields: Annotated[list[ExtractedFieldInput], Field(min_length=1)]

    @model_validator(mode="after")
    def validate_fields_and_boxes(self) -> "ExtractionSubmission":
        names = [field.field_name for field in self.fields]
        if len(names) != len(set(names)):
            raise ValueError("fields must not contain duplicate field_name values")
        unsupported = set(names) - EXTRACTION_FIELDS[self.document_type]
        if unsupported:
            raise ValueError(f"Fields are not allowed for {self.document_type}: {', '.join(sorted(unsupported))}")
        width, height = self.page_size_points
        if (width, height) != (612, 792):
            raise ValueError("page_size_points must match the organizer-pack 612 by 792 coordinate space")
        for field in self.fields:
            if field.page_number != 1:
                raise ValueError("page_number must be 1 for the organizer-pack single-page coordinate convention")
            x1, y1, x2, y2 = field.bbox
            if not (0 <= x1 < x2 <= width and 0 <= y1 < y2 <= height):
                raise ValueError(f"bbox is outside the page for field {field.field_name}")
        return self


class ExtractedField(StrictModel):
    field_name: str
    extracted_value: object
    confidence: float
    evidence_text: str | None
    page_number: int
    bbox: tuple[float, float, float, float] | None
    bbox_units: str
    page_size_points: tuple[float, float] | None = None
    status: Literal["unconfirmed", "confirmed", "corrected", "uncertain", "rejected"]
    confirmed_value: object | None
    created_at: datetime
    updated_at: datetime


class FieldValueRequest(StrictModel):
    value: str | int | float | None = None


class FieldUpdateResponse(StrictModel):
    field: ExtractedField
    evaluation: SessionEvaluationResponse | None = None


class FieldConfirmationHistory(StrictModel):
    action: str
    previous_status: str
    previous_value: object | None
    new_value: object | None
    created_at: datetime


class RuleQARequest(StrictModel):
    question: Annotated[str, Field(min_length=1)]


class RuleQAResponse(StrictModel):
    answer: str
    citations: list[Citation]
    refusal_code: str | None = None
