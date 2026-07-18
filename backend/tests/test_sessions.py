from __future__ import annotations

from hashlib import sha256
from uuid import UUID

import pytest


PDF_BYTES = b"%PDF-1.4\nminimal safe fixture\n%%EOF\n"


def create_session(client) -> str:
    response = client.post("/sessions", json={"consent_given": True})
    assert response.status_code == 201
    return response.json()["session_id"]


def simple_payload(hh001_payload: dict[str, object]) -> dict[str, object]:
    payload = {**hh001_payload}
    payload["income_sources"] = [dict(hh001_payload["income_sources"][0])]
    return payload


def test_session_creation_consent_and_audit(session_client) -> None:
    client, _ = session_client
    session_id = create_session(client)
    parsed = UUID(session_id)
    assert parsed.version == 4
    summary = client.get(f"/sessions/{session_id}").json()
    assert summary["consent_given"] is True
    assert summary["status"] == "active"
    assert summary["rule_version"] == "HUD-MTSP-001:2026-05-01"
    events = client.get(f"/sessions/{session_id}/audit").json()
    assert [event["event_type"] for event in events] == ["session_created", "consent_recorded"]


def test_session_creation_requires_affirmative_consent(session_client) -> None:
    client, _ = session_client
    response = client.post("/sessions", json={"consent_given": False})
    assert response.status_code == 422


def test_pdf_upload_metadata_hash_and_safe_storage(session_client) -> None:
    client, runtime = session_client
    session_id = create_session(client)
    response = client.post(
        f"/sessions/{session_id}/documents",
        files={"file": ("../../income.pdf", PDF_BYTES, "application/pdf")},
        data={"document_type": "pay_stub"},
    )
    assert response.status_code == 201
    document = response.json()
    assert document["original_filename"] == "income.pdf"
    assert document["sha256"] == sha256(PDF_BYTES).hexdigest()
    assert document["size_bytes"] == len(PDF_BYTES)
    assert "stored_filename" not in document
    assert str(runtime) not in response.text
    stored = list((runtime / "sessions" / session_id / "documents").glob("*.pdf"))
    assert len(stored) == 1
    assert stored[0].name != "income.pdf"
    assert stored[0].parent.resolve().is_relative_to((runtime / "sessions" / session_id).resolve())
    listed = client.get(f"/sessions/{session_id}/documents")
    assert listed.status_code == 200
    assert listed.json() == [document]


@pytest.mark.parametrize(
    ("filename", "mime_type"),
    [("income.txt", "text/plain"), ("income.pdf", "text/plain")],
)
def test_non_pdf_upload_fails(session_client, filename: str, mime_type: str) -> None:
    client, _ = session_client
    session_id = create_session(client)
    response = client.post(f"/sessions/{session_id}/documents", files={"file": (filename, PDF_BYTES, mime_type)})
    assert response.status_code == 415


def test_empty_and_oversized_pdfs_fail(session_client, tiny_upload_client) -> None:
    client, _ = session_client
    session_id = create_session(client)
    empty = client.post(f"/sessions/{session_id}/documents", files={"file": ("empty.pdf", b"", "application/pdf")})
    assert empty.status_code == 422
    tiny_client, _ = tiny_upload_client
    tiny_session = create_session(tiny_client)
    oversized = tiny_client.post(f"/sessions/{tiny_session}/documents", files={"file": ("large.pdf", PDF_BYTES, "application/pdf")})
    assert oversized.status_code == 413


def test_evaluation_versions_corrections_and_stable_ids(session_client, hh001_payload) -> None:
    client, _ = session_client
    session_id = create_session(client)
    payload = simple_payload(hh001_payload)
    first = client.put(f"/sessions/{session_id}/evaluation", json=payload)
    assert first.status_code == 200
    assert first.json()["profile_version"] == 1
    assert first.json()["changed_fields"] == []
    identical = client.put(f"/sessions/{session_id}/evaluation", json=payload)
    assert identical.json()["profile_version"] == 2
    assert identical.json()["changed_fields"] == []
    assert client.get(f"/sessions/{session_id}/corrections").json() == []

    changed = simple_payload(hh001_payload)
    source = changed["income_sources"][0]
    source.update({"amount": "2280", "regular_hours": "80", "hourly_rate": "28.50", "stated_gross_pay": "2280"})
    third = client.put(f"/sessions/{session_id}/evaluation", json=changed)
    assert third.status_code == 200
    assert "income_sources[0].stated_gross_pay" in third.json()["changed_fields"]
    assert third.json()["evaluation"]["annualized_income"] != first.json()["evaluation"]["annualized_income"]

    frequency_changed = simple_payload(changed)
    frequency_changed["income_sources"][0]["frequency"] = "weekly"
    fourth = client.put(f"/sessions/{session_id}/evaluation", json=frequency_changed)
    assert "income_sources[0].frequency" in fourth.json()["changed_fields"]
    assert fourth.json()["evaluation"]["annualized_income"] != third.json()["evaluation"]["annualized_income"]
    audit_types = [event["event_type"] for event in client.get(f"/sessions/{session_id}/audit").json()]
    assert "evaluation_submitted" in audit_types
    assert "field_corrected" in audit_types
    assert "evaluation_recalculated" in audit_types

    reordered = simple_payload(frequency_changed)
    reordered["documents"] = list(reversed(reordered["documents"]))
    no_false_changes = client.put(f"/sessions/{session_id}/evaluation", json=reordered)
    assert no_false_changes.json()["changed_fields"] == []
    latest = client.get(f"/sessions/{session_id}/evaluation")
    assert latest.status_code == 200
    assert latest.json()["profile_version"] == 5
    corrections = client.get(f"/sessions/{session_id}/corrections").json()
    assert any(record["field_path"] == "income_sources[0].amount" for record in corrections)


def test_income_sources_match_by_id_when_reordered(session_client, hh001_payload) -> None:
    client, _ = session_client
    session_id = create_session(client)
    first = hh001_payload
    client.put(f"/sessions/{session_id}/evaluation", json=first)
    reordered = {**hh001_payload, "income_sources": list(reversed(hh001_payload["income_sources"]))}
    response = client.put(f"/sessions/{session_id}/evaluation", json=reordered)
    assert response.status_code == 200
    assert response.json()["changed_fields"] == []


def test_audit_is_safe_and_session_deletion_is_verifiable(session_client, hh001_payload) -> None:
    client, runtime = session_client
    session_id = create_session(client)
    client.post(f"/sessions/{session_id}/documents", files={"file": ("proof.pdf", PDF_BYTES, "application/pdf")})
    payload = simple_payload(hh001_payload)
    first = client.put(f"/sessions/{session_id}/evaluation", json=payload)
    corrected = simple_payload(payload)
    corrected["income_sources"][0].update({"amount": "2280", "regular_hours": "80", "hourly_rate": "28.50", "stated_gross_pay": "2280"})
    recalculated = client.put(f"/sessions/{session_id}/evaluation", json=corrected)
    assert recalculated.json()["evaluation"]["annualized_income"] != first.json()["evaluation"]["annualized_income"]
    assert client.get(f"/sessions/{session_id}/corrections").json()
    audit = client.get(f"/sessions/{session_id}/audit")
    assert audit.status_code == 200
    rendered = audit.text.lower()
    assert PDF_BYTES.decode("latin-1").lower() not in rendered
    assert str(runtime).lower() not in rendered
    assert "document_uploaded" in rendered
    session_dir = runtime / "sessions" / session_id
    deletion = client.delete(f"/sessions/{session_id}")
    assert deletion.status_code == 200
    body = deletion.json()
    assert body["deleted_document_count"] == 1
    assert body["deleted_file_count"] == 1
    assert body["deleted_profile_version_count"] == 2
    assert body["runtime_directory_removed"] is True
    assert not session_dir.exists()
    for endpoint in ("", "/documents", "/evaluation", "/corrections", "/audit"):
        assert client.get(f"/sessions/{session_id}{endpoint}").status_code == 404
    assert client.delete(f"/sessions/{session_id}").status_code == 404


def test_sessions_are_isolated_and_api_has_no_outcome_labels(session_client, hh001_payload) -> None:
    client, _ = session_client
    first, second = create_session(client), create_session(client)
    client.put(f"/sessions/{first}/evaluation", json=simple_payload(hh001_payload))
    assert client.get(f"/sessions/{second}/evaluation").status_code == 404
    response = client.put(f"/sessions/{second}/evaluation", json=simple_payload(hh001_payload))
    rendered = response.text.lower()
    for prohibited in ("eligible", "ineligible", "approved", "denied", "qualified", "disqualified"):
        assert prohibited not in rendered
