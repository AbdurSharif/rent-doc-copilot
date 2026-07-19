"""Adapter from hosted extraction results to the authoritative ingestion contract."""

from __future__ import annotations

from pydantic import ValidationError

from backend.app.models import EXTRACTION_FIELDS, ExtractionSubmission
from backend.extraction.models import ExtractedDocument


class ExtractionAdapterError(ValueError):
    """Raised when an extraction result cannot safely enter the backend workflow."""


DOCUMENT_TYPES = {document_type: document_type for document_type in EXTRACTION_FIELDS}


def adapt_extracted_document(document: ExtractedDocument) -> ExtractionSubmission:
    """Require traceable fields and convert them without confirming any value."""
    document_type = DOCUMENT_TYPES.get(document.document_type)
    if document_type is None:
        raise ExtractionAdapterError(f"Unsupported extracted document type: {document.document_type}")
    if len(document.page_size_points) != 2:
        raise ExtractionAdapterError("Extraction result has an invalid page size")

    allowed_fields = EXTRACTION_FIELDS[document_type]
    adapted_fields: list[dict[str, object]] = []
    for field in document.fields:
        if field.value is None:
            continue
        if field.field not in allowed_fields:
            raise ExtractionAdapterError(
                f"Unsupported extracted field for {document_type}: {field.field}"
            )
        if field.status != "unconfirmed":
            raise ExtractionAdapterError(
                f"Extracted field is not traceable enough to ingest: {field.field}"
            )
        if not field.evidence_text:
            raise ExtractionAdapterError(f"Extracted field is missing evidence text: {field.field}")
        if field.bbox is None:
            raise ExtractionAdapterError(f"Extracted field is missing a verified bounding box: {field.field}")
        if field.bbox_units != "pdf_points_bottom_left_origin":
            raise ExtractionAdapterError(f"Unsupported bounding-box units: {field.bbox_units}")
        adapted_fields.append(
            {
                "field_name": field.field,
                "extracted_value": field.value,
                "confidence": field.confidence,
                "evidence_text": field.evidence_text,
                "page_number": field.page,
                "bbox": tuple(field.bbox),
                "bbox_units": field.bbox_units,
            }
        )

    if not adapted_fields:
        raise ExtractionAdapterError("Extraction produced no traceable allowlisted fields")
    try:
        return ExtractionSubmission(
            document_type=document_type,
            page_size_points=tuple(document.page_size_points),
            fields=adapted_fields,
        )
    except ValidationError as error:
        raise ExtractionAdapterError("Extraction result failed backend validation") from error
