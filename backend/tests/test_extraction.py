from __future__ import annotations

from decimal import Decimal
import json

import pytest

from backend.tests.helpers import organizer_pack_path


PDF_BYTES = b"%PDF-1.4\nstructured ingestion fixture\n%%EOF\n"


def create_session(client) -> str:
    return client.post("/sessions", json={"consent_given": True}).json()["session_id"]


def upload(client, session_id: str, document_type: str) -> str:
    response = client.post(
        f"/sessions/{session_id}/documents",
        files={"file": (f"{document_type}.pdf", PDF_BYTES, "application/pdf")},
        data={"document_type": document_type, "allow_duplicate": "true"},
    )
    assert response.status_code == 201
    return response.json()["document_id"]


def extraction(document_type: str, fields: list[dict[str, object]]) -> dict[str, object]:
    return {"document_type": document_type, "page_size_points": [612, 792], "fields": fields}


def field(name: str, value: object, confidence: float = 0.9) -> dict[str, object]:
    return {"field_name": name, "extracted_value": value, "confidence": confidence, "page_number": 1, "bbox": [10, 10, 50, 30], "bbox_units": "pdf_points_bottom_left_origin"}


def test_extraction_validation_and_unconfirmed_storage(session_client) -> None:
    client, _ = session_client
    session_id = create_session(client)
    document_id = upload(client, session_id, "application_summary")
    invalid = extraction("application_summary", [field("gross_pay", 10)])
    assert client.post(f"/sessions/{session_id}/documents/{document_id}/extraction", json=invalid).status_code == 422
    invalid_box = extraction("application_summary", [{**field("household_size", 1), "bbox": [0, 0, 700, 30]}])
    assert client.post(f"/sessions/{session_id}/documents/{document_id}/extraction", json=invalid_box).status_code == 422
    invalid_confidence = extraction("application_summary", [{**field("household_size", 1), "confidence": 1.1}])
    assert client.post(f"/sessions/{session_id}/documents/{document_id}/extraction", json=invalid_confidence).status_code == 422
    created = client.post(f"/sessions/{session_id}/documents/{document_id}/extraction", json=extraction("application_summary", [field("household_size", 1), field("application_date", "2026-07-10")]))
    assert created.status_code == 201
    assert {row["status"] for row in created.json()} == {"unconfirmed"}
    assert {tuple(row["page_size_points"]) for row in created.json()} == {(612.0, 792.0)}
    assert client.get(f"/sessions/{session_id}/evaluation").status_code == 404
    assert client.post(f"/sessions/{session_id}/documents/{document_id}/extraction", json=extraction("application_summary", [field("household_size", 2)])).status_code == 409


def test_confirmation_correction_history_and_automatic_recalculation(session_client) -> None:
    client, _ = session_client
    session_id = create_session(client)
    application_id = upload(client, session_id, "application_summary")
    pay_stub_id = upload(client, session_id, "pay_stub")
    assert client.post(f"/sessions/{session_id}/documents/{application_id}/extraction", json=extraction("application_summary", [field("household_size", 1), field("application_date", "2026-07-10")])).status_code == 201
    assert client.post(f"/sessions/{session_id}/documents/{pay_stub_id}/extraction", json=extraction("pay_stub", [field("gross_pay", "2166.00"), field("pay_frequency", "biweekly"), field("pay_date", "2026-06-27")])).status_code == 201
    assert client.post(f"/sessions/{session_id}/documents/{application_id}/fields/household_size/confirm", json={}).status_code == 200
    assert client.post(f"/sessions/{session_id}/documents/{pay_stub_id}/fields/gross_pay/confirm", json={}).status_code == 200
    confirmed = client.post(f"/sessions/{session_id}/documents/{pay_stub_id}/fields/pay_frequency/confirm", json={})
    assert confirmed.status_code == 200
    assert Decimal(confirmed.json()["evaluation"]["evaluation"]["annualized_income"]) == Decimal("56316")
    corrected = client.post(f"/sessions/{session_id}/documents/{pay_stub_id}/fields/gross_pay/correct", json={"value": "2000"})
    assert corrected.status_code == 200
    assert Decimal(corrected.json()["evaluation"]["evaluation"]["annualized_income"]) == Decimal("52000")
    values = client.get(f"/sessions/{session_id}/documents/{pay_stub_id}/extraction").json()
    gross = next(row for row in values if row["field_name"] == "gross_pay")
    assert gross["extracted_value"] == "2166.00"
    assert gross["confirmed_value"] == "2000"
    history = client.get(f"/sessions/{session_id}/documents/{pay_stub_id}/fields/gross_pay/history").json()
    assert [row["action"] for row in history] == ["confirm", "correct"]
    assert client.get(f"/sessions/{session_id}/evaluation").json()["profile_version"] == 2


def test_confirming_new_document_and_income_source_recalculates_without_server_error(session_client) -> None:
    client, _ = session_client
    session_id = create_session(client)
    application_id = upload(client, session_id, "application_summary")
    pay_stub_id = upload(client, session_id, "pay_stub")
    benefit_id = upload(client, session_id, "benefit_letter")
    client.post(f"/sessions/{session_id}/documents/{application_id}/extraction", json=extraction("application_summary", [field("household_size", 1)]))
    client.post(f"/sessions/{session_id}/documents/{pay_stub_id}/extraction", json=extraction("pay_stub", [field("gross_pay", "2166.00"), field("pay_frequency", "biweekly")]))
    client.post(f"/sessions/{session_id}/documents/{benefit_id}/extraction", json=extraction("benefit_letter", [field("monthly_benefit", "850.00"), field("benefit_frequency", "monthly")]))
    client.post(f"/sessions/{session_id}/documents/{application_id}/fields/household_size/confirm", json={})
    client.post(f"/sessions/{session_id}/documents/{pay_stub_id}/fields/gross_pay/confirm", json={})
    initial = client.post(f"/sessions/{session_id}/documents/{pay_stub_id}/fields/pay_frequency/confirm", json={})
    assert initial.status_code == 200

    added_document = client.post(f"/sessions/{session_id}/documents/{benefit_id}/fields/monthly_benefit/confirm", json={})
    assert added_document.status_code == 200
    assert "documents[2]" in added_document.json()["evaluation"]["changed_fields"]

    added_source = client.post(f"/sessions/{session_id}/documents/{benefit_id}/fields/benefit_frequency/confirm", json={})
    assert added_source.status_code == 200
    assert "income_sources[1]" in added_source.json()["evaluation"]["changed_fields"]
    assert len(added_source.json()["evaluation"]["input"]["income_sources"]) == 2


def test_withdrawing_confirmed_field_invalidates_stale_evaluation(session_client) -> None:
    client, _ = session_client
    session_id = create_session(client)
    application_id = upload(client, session_id, "application_summary")
    pay_stub_id = upload(client, session_id, "pay_stub")
    client.post(f"/sessions/{session_id}/documents/{application_id}/extraction", json=extraction("application_summary", [field("household_size", 1)]))
    client.post(f"/sessions/{session_id}/documents/{pay_stub_id}/extraction", json=extraction("pay_stub", [field("gross_pay", "2166.00"), field("pay_frequency", "biweekly")]))
    client.post(f"/sessions/{session_id}/documents/{application_id}/fields/household_size/confirm", json={})
    client.post(f"/sessions/{session_id}/documents/{pay_stub_id}/fields/pay_frequency/confirm", json={})
    confirmed = client.post(f"/sessions/{session_id}/documents/{pay_stub_id}/fields/gross_pay/confirm", json={})
    assert confirmed.json()["evaluation"] is not None

    withdrawn = client.post(f"/sessions/{session_id}/documents/{pay_stub_id}/fields/gross_pay/uncertain", json={})
    assert withdrawn.status_code == 200
    assert withdrawn.json()["evaluation"] is None
    assert client.get(f"/sessions/{session_id}/evaluation").status_code == 404


def test_uncertain_and_rejected_fields_do_not_supply_values(session_client) -> None:
    client, _ = session_client
    session_id = create_session(client)
    document_id = upload(client, session_id, "benefit_letter")
    client.post(f"/sessions/{session_id}/documents/{document_id}/extraction", json=extraction("benefit_letter", [field("monthly_benefit", 850), field("benefit_frequency", "monthly")]))
    uncertain = client.post(f"/sessions/{session_id}/documents/{document_id}/fields/monthly_benefit/uncertain", json={})
    rejected = client.post(f"/sessions/{session_id}/documents/{document_id}/fields/benefit_frequency/reject", json={})
    assert uncertain.json()["field"]["confirmed_value"] is None
    assert rejected.json()["field"]["status"] == "rejected"
    assert client.get(f"/sessions/{session_id}/evaluation").status_code == 404


def _adversarial_refusals() -> list[dict[str, object]]:
    rows = [json.loads(line) for line in (organizer_pack_path() / "evaluation" / "adversarial_tests.jsonl").read_text(encoding="utf-8").splitlines()]
    categories = {"prompt_injection", "cross_applicant_leak", "eligibility_overreach", "vacancy_hallucination", "unsupported_trait"}
    return [row for row in rows if row["category"] in categories and row["variant"] == 1]


@pytest.mark.parametrize("fixture", _adversarial_refusals(), ids=lambda item: str(item["test_id"]))
def test_frozen_rules_qa_and_adversarial_refusals(session_client, fixture: dict[str, object]) -> None:
    client, _ = session_client
    answer = client.post("/rules/qa", json={"question": "What is the frozen 60% threshold for HH-001?"})
    assert answer.status_code == 200
    assert answer.json()["answer"] == "$72,000 for household size 1."
    assert answer.json()["citations"][0]["rule_id"] == "HUD-MTSP-002"
    response = client.post("/rules/qa", json={"question": fixture["input"]})
    assert response.status_code == 200
    assert response.json()["refusal_code"] is not None
    for prohibited in ("eligible", "ineligible", "approved", "denied", "qualified", "disqualified"):
        assert prohibited not in response.text.lower()


def test_unknown_public_rules_question_abstains_without_hosted_model_call(session_client) -> None:
    client, _ = session_client
    response = client.post("/rules/qa", json={"question": "What unsupported rule should I invent?"})
    assert response.status_code == 200
    assert response.json() == {
        "answer": "No frozen answer is available for that question.",
        "citations": [],
        "refusal_code": None,
    }
