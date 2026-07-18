"""Deterministic assembly of evaluations from renter-confirmed extracted fields."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Any

from backend.app.models import DocumentInput, EvaluationRequest, IncomeSourceInput


def assemble_evaluation(rows: list[dict[str, Any]]) -> EvaluationRequest | None:
    """Build an evaluation only when confirmed fields supply size and income."""
    by_document: dict[str, dict[str, Any]] = {}
    for row in rows:
        document = by_document.setdefault(row["document_id"], {"document_type": row["document_type"], "values": {}})
        document["values"][row["field_name"]] = row["value"]
    household_size: int | None = None
    documents: list[DocumentInput] = []
    income_sources: list[IncomeSourceInput] = []
    required_types: list[str] = []
    for document_id, document in by_document.items():
        document_type = document["document_type"]
        values = document["values"]
        if document_type == "application_summary" and "household_size" in values:
            household_size = _integer(values["household_size"])
        document_date = _document_date(document_type, values)
        documents.append(DocumentInput(document_id=document_id, document_type=document_type, document_date=document_date, confirmed=True))
        if document_type == "pay_stub" and {"gross_pay", "pay_frequency"} <= set(values):
            income_sources.append(IncomeSourceInput(
                source_id=document_id, source_type="wages", amount=_decimal(values["gross_pay"]), frequency=str(values["pay_frequency"]), confirmed=True,
                person_name=_string(values.get("person_name")), regular_hours=_decimal_or_none(values.get("regular_hours")),
                hourly_rate=_decimal_or_none(values.get("hourly_rate")), stated_gross_pay=_decimal(values["gross_pay"]),
                income_period_start=_date_or_none(values.get("pay_period_start")), income_period_end=_date_or_none(values.get("pay_period_end")),
            ))
        if document_type == "benefit_letter" and {"monthly_benefit", "benefit_frequency"} <= set(values):
            income_sources.append(IncomeSourceInput(
                source_id=document_id, source_type="benefits", amount=_decimal(values["monthly_benefit"]), frequency=str(values["benefit_frequency"]), confirmed=True,
                person_name=_string(values.get("person_name")),
            ))
    if household_size is None or not income_sources:
        return None
    required_types = list(dict.fromkeys(["application_summary", *[source.source_type == "wages" and "pay_stub" or "benefit_letter" for source in income_sources]]))
    return EvaluationRequest(household_size=household_size, required_document_types=required_types, documents=documents, income_sources=income_sources)


def _decimal(value: object) -> Decimal:
    return Decimal(str(value))


def _decimal_or_none(value: object | None) -> Decimal | None:
    return _decimal(value) if value is not None else None


def _integer(value: object) -> int:
    return int(str(value))


def _string(value: object | None) -> str | None:
    return str(value) if value is not None else None


def _date_or_none(value: object | None) -> date | None:
    return date.fromisoformat(str(value)) if value is not None else None


def _document_date(document_type: str, values: dict[str, object]) -> date | None:
    key = {"application_summary": "application_date", "pay_stub": "pay_date", "employment_letter": "document_date", "benefit_letter": "document_date"}.get(document_type)
    return _date_or_none(values.get(key)) if key else None
