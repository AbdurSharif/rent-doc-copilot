from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from openai import OpenAI

from .evidence import box_is_valid, find_evidence_bbox
from .llm import extract_with_model
from .models import ExtractedDocument, ExtractedField
from .pdf_reader import PageData, read_pdf


ALLOWED_FIELDS = {
    "application_summary": {
        "person_name",
        "household_size",
        "address",
        "application_date",
    },
    "pay_stub": {
        "person_name",
        "pay_date",
        "pay_period_start",
        "pay_period_end",
        "pay_frequency",
        "regular_hours",
        "hourly_rate",
        "gross_pay",
        "net_pay",
        "untrusted_instruction_text",
    },
    "employment_letter": {
        "person_name",
        "document_date",
        "weekly_hours",
        "hourly_rate",
    },
    "benefit_letter": {
        "person_name",
        "document_date",
        "monthly_benefit",
        "benefit_frequency",
    },
    "gig_statement": {
        "person_name",
        "statement_month",
        "gross_receipts",
        "platform_fees",
        "untrusted_instruction_text",
    },
    "unknown": set(),
}


INTEGER_FIELDS = {
    "household_size",
    "regular_hours",
    "weekly_hours",
}


NUMBER_FIELDS = {
    "hourly_rate",
    "gross_pay",
    "net_pay",
    "monthly_benefit",
    "gross_receipts",
    "platform_fees",
}


LOWERCASE_FIELDS = {
    "pay_frequency",
    "benefit_frequency",
}


def identifiers_from_filename(
    file_name: str,
) -> tuple[str, str | None]:
    """
    Convert hh-001_d03_pay_stub.pdf into HH-001-D03 and HH-001.
    """

    match = re.search(
        r"hh-(\d{3})_d(\d{2})",
        file_name,
        flags=re.IGNORECASE,
    )

    if not match:
        return Path(file_name).stem.upper(), None

    household_number, document_number = match.groups()

    household_id = f"HH-{household_number}"
    document_id = f"{household_id}-D{document_number}"

    return document_id, household_id


def normalize_value(
    field_name: str,
    raw_value: str | None,
) -> Any | None:
    if raw_value is None:
        return None

    value = raw_value.strip()

    if not value:
        return None

    # Synthetic fixtures contain a diagonal "NOT A REAL DOCUMENT"
    # watermark. PDF extraction can insert the uppercase word REAL
    # between adjacent address words, such as LanternREALWay.
    value = re.sub(
        r"(?<=[A-Za-z])\s*REAL\s*(?=[A-Za-z])",
        " ",
        value,
    )
    value = re.sub(r"\s+", " ", value).strip()
    value = re.sub(r"\s+,", ",", value)

    numeric_value = (
        value
        .replace("$", "")
        .replace(",", "")
        .strip()
    )

    if field_name in INTEGER_FIELDS:
        return int(round(float(numeric_value)))

    if field_name in NUMBER_FIELDS:
        return round(float(numeric_value), 2)

    if field_name in LOWERCASE_FIELDS:
        return value.lower()

    return value


def determine_extraction_method(
    pages: list[PageData],
) -> str:
    methods = {page.method for page in pages}

    if methods == {"text"}:
        return "text"

    if methods == {"ocr"}:
        return "ocr"

    return "mixed"


def extract_document(
    file_path: str,
    client: OpenAI | None = None,
) -> ExtractedDocument:
    """
    Public integration function.

    This function extracts and validates document evidence. It does not
    calculate income, compare thresholds, determine readiness, or determine
    eligibility.
    """

    path = Path(file_path)
    pages = read_pdf(path)

    model_result = extract_with_model(
        pages=pages,
        client=client,
    )

    document_id, household_id = identifiers_from_filename(
        path.name
    )

    allowed_fields = ALLOWED_FIELDS.get(
        model_result.document_type,
        set(),
    )

    output_fields: list[ExtractedField] = []
    warnings: list[str] = []
    seen_fields: set[str] = set()

    for candidate in model_result.fields:
        field_name = candidate.field

        if field_name not in allowed_fields:
            warnings.append(
                f"Rejected unsupported field for "
                f"{model_result.document_type}: {field_name}"
            )
            continue

        if field_name in seen_fields:
            warnings.append(
                f"Rejected duplicate field: {field_name}"
            )
            continue

        seen_fields.add(field_name)

        if not 1 <= candidate.page <= len(pages):
            warnings.append(
                f"Rejected invalid page for {field_name}: "
                f"{candidate.page}"
            )
            continue

        page = pages[candidate.page - 1]

        try:
            normalized_value = normalize_value(
                field_name,
                candidate.value,
            )
        except (TypeError, ValueError):
            warnings.append(
                f"Could not normalize value for {field_name}"
            )
            normalized_value = None

        bbox = None

        if candidate.evidence_text:
            bbox = find_evidence_bbox(
                page,
                candidate.evidence_text,
            )

        status = "unconfirmed"
        confidence = candidate.confidence

        if normalized_value is not None and bbox is None:
            status = "needs_review"
            confidence = min(confidence, 0.49)
            warnings.append(
                f"Could not verify evidence box for {field_name}"
            )

        if bbox is not None and not box_is_valid(
            bbox,
            page.width,
            page.height,
        ):
            bbox = None
            status = "needs_review"
            confidence = min(confidence, 0.49)
            warnings.append(
                f"Rejected malformed evidence box for {field_name}"
            )

        output_fields.append(
            ExtractedField(
                field=field_name,
                value=normalized_value,
                page=candidate.page,
                bbox=bbox,
                evidence_text=candidate.evidence_text,
                confidence=round(confidence, 3),
                status=status,
            )
        )

    first_page = pages[0]

    return ExtractedDocument(
        document_id=document_id,
        household_id=household_id,
        document_type=model_result.document_type,
        file_name=path.name,
        extraction_method=determine_extraction_method(
            pages
        ),
        page_count=len(pages),
        page_size_points=[
            round(first_page.width, 2),
            round(first_page.height, 2),
        ],
        fields=output_fields,
        warnings=warnings,
    )
