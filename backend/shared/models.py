"""Strict Pydantic wire contracts shared by RealDoor services."""

from datetime import date, datetime
from decimal import Decimal
from typing import Any, List, Literal, Optional

from pydantic import AnyHttpUrl, BaseModel, ConfigDict, Field, model_validator

from .constants import (
    DocumentType,
    ExtractionStatus,
    FieldStatus,
    PayFrequency,
    ReadinessStatus,
    ThresholdComparisonType,
)


class ContractModel(BaseModel):
    """Common behavior for all cross-service contracts."""

    model_config = ConfigDict(extra="forbid", strict=True, validate_assignment=True)


class SourceBox(ContractModel):
    x0: float = Field(allow_inf_nan=False)
    y0: float = Field(allow_inf_nan=False)
    x1: float = Field(allow_inf_nan=False)
    y1: float = Field(allow_inf_nan=False)
    page_width: float = Field(default=612.0, allow_inf_nan=False)
    page_height: float = Field(default=792.0, allow_inf_nan=False)

    @model_validator(mode="after")
    def validate_geometry(self) -> "SourceBox":
        if self.page_width <= 0 or self.page_height <= 0:
            raise ValueError("page dimensions must be positive")
        if self.x1 <= self.x0 or self.y1 <= self.y0:
            raise ValueError("source box must have x1 > x0 and y1 > y0")
        if (
            self.x0 < 0
            or self.y0 < 0
            or self.x1 > self.page_width
            or self.y1 > self.page_height
        ):
            raise ValueError("source box coordinates must be inside the page")
        return self


class ExtractedField(ContractModel):
    name: str
    value: Any
    data_type: str
    confidence: float = Field(ge=0.0, le=1.0)
    page: int = Field(ge=1)
    bbox: Optional[SourceBox]
    evidence_text: str
    status: FieldStatus
    warnings: List[str] = Field(default_factory=list)


class ExtractedDocument(ContractModel):
    document_id: str
    household_id: str
    document_type: DocumentType
    filename: str
    page_count: int = Field(ge=1)
    fields: List[ExtractedField] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    contains_untrusted_instruction: bool
    extraction_status: ExtractionStatus


class ConfirmedField(ContractModel):
    field_id: str
    document_id: str
    name: str
    confirmed_value: Any
    original_value: Any
    corrected: bool
    confirmed_at: datetime
    usable_downstream: bool


class IncomeSource(ContractModel):
    source_id: str
    source_type: str
    confirmed_amount: Decimal
    frequency: PayFrequency
    annualized_amount: Decimal
    formula: str
    supporting_field_ids: List[str] = Field(default_factory=list)


class ThresholdComparison(ContractModel):
    household_size: int = Field(ge=1)
    annualized_income: Decimal
    frozen_threshold: Optional[Decimal]
    comparison: ThresholdComparisonType
    rule_year: int = Field(ge=1)
    effective_date: date
    geography: str
    source_page: int = Field(ge=1)
    source_url: AnyHttpUrl
    eligibility_decision_made: Literal[False] = False


class ReadinessIssue(ContractModel):
    code: str
    message: str
    document_id: Optional[str] = None
    field_name: Optional[str] = None
    rule_ids: List[str] = Field(default_factory=list)


class ReadinessResult(ContractModel):
    status: ReadinessStatus
    issues: List[ReadinessIssue] = Field(default_factory=list)
    human_review_required: Literal[True] = True
    eligibility_decision_made: Literal[False] = False


class RuleCitation(ContractModel):
    rule_id: str
    authority: str
    source_url: AnyHttpUrl
    source_locator: str
    effective_date: date
    supporting_text: str


class RuleAnswer(ContractModel):
    question: str
    answer: str
    citations: List[RuleCitation] = Field(default_factory=list)
    supported: bool
    limitation: Optional[str] = None
