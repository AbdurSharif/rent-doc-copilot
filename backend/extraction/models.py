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
