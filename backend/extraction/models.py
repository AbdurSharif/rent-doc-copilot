from typing import Any, Literal

from pydantic import BaseModel, Field


DocumentType = Literal[
    "application_summary",
    "pay_stub",
    "employment_letter",
    "benefit_letter",
    "gig_statement",
    "unknown",
]


FieldName = Literal[
    "person_name",
    "household_size",
    "address",
    "application_date",
    "pay_date",
    "pay_period_start",
    "pay_period_end",
    "pay_frequency",
    "regular_hours",
    "hourly_rate",
    "gross_pay",
    "net_pay",
    "document_date",
    "weekly_hours",
    "monthly_benefit",
    "benefit_frequency",
    "statement_month",
    "gross_receipts",
    "platform_fees",
    "untrusted_instruction_text",
]


class ModelField(BaseModel):
    """
    Strict structure produced by the extraction model.

    Values remain strings until the local validation layer normalizes them.
    """

    field: FieldName
    value: str | None = None
    evidence_text: str | None = None
    page: int = Field(ge=1)
    confidence: float = Field(ge=0, le=1)


class ModelDocument(BaseModel):
    document_type: DocumentType
    fields: list[ModelField] = Field(default_factory=list)


class ExtractedField(BaseModel):
    field: str
    value: Any | None = None
    page: int = Field(ge=1)
    bbox: list[float] | None = None
    bbox_units: str = "pdf_points_bottom_left_origin"
    evidence_text: str | None = None
    confidence: float = Field(default=0.0, ge=0, le=1)
    status: Literal["unconfirmed", "needs_review"] = "unconfirmed"


class ExtractedDocument(BaseModel):
    document_id: str
    household_id: str | None = None
    document_type: DocumentType
    file_name: str
    synthetic: bool = True
    extraction_method: Literal["text", "ocr", "mixed"]
    page_count: int
    page_size_points: list[float]
    fields: list[ExtractedField] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
