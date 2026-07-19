from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from backend.app.config import PackConfigurationError
from backend.app.main import create_app


def test_missing_pack_path_fails_at_startup(monkeypatch) -> None:
    monkeypatch.delenv("REALDOOR_PACK_PATH", raising=False)
    with pytest.raises(PackConfigurationError, match="REALDOOR_PACK_PATH is required"):
        with TestClient(create_app()):
            pass


def test_health_reports_loaded_pack_counts(client) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok", "pack_loaded": True, "rule_count": 11, "threshold_count": 8, "storage_ready": True,
    }


def test_evaluate_hh001_documented_response_shape(client, hh001_payload) -> None:
    response = client.post("/evaluate", json=hh001_payload)
    assert response.status_code == 200
    body = response.json()
    assert Decimal(body["annualized_income"]) == Decimal("56316")
    assert Decimal(body["threshold"]) == Decimal("72000")
    assert body["comparison"] == "below_or_equal"
    assert body["readiness_status"] == "READY_TO_REVIEW"
    assert body["review_reasons"] == []
    assert set(body) == {
        "annualized_income", "threshold", "comparison", "readiness_status", "review_reasons",
        "calculation_steps", "citations", "decision_boundary",
    }
    assert body["decision_boundary"] == "No eligibility determination is included."


def test_above_threshold_case(client, hh001_payload) -> None:
    hh001_payload["income_sources"][0]["amount"] = "3000"
    hh001_payload["income_sources"][0]["regular_hours"] = "100"
    hh001_payload["income_sources"][0]["hourly_rate"] = "30"
    hh001_payload["income_sources"][0]["stated_gross_pay"] = "3000"
    hh001_payload["income_sources"][1].update(hh001_payload["income_sources"][0])
    hh001_payload["income_sources"][1]["source_id"] = "wage-2"
    response = client.post("/evaluate", json=hh001_payload)
    assert response.status_code == 200
    assert response.json()["comparison"] == "above"


def test_household_size_nine_requires_review(client, hh001_payload) -> None:
    hh001_payload["household_size"] = 9
    response = client.post("/evaluate", json=hh001_payload)
    body = response.json()
    assert body["threshold"] is None
    assert body["comparison"] == "no_frozen_threshold"
    assert body["readiness_status"] == "NEEDS_REVIEW"
    assert "NO_FROZEN_THRESHOLD" in body["review_reasons"]


def test_api_response_has_no_prohibited_outcome_labels(client, hh001_payload) -> None:
    response = client.post("/evaluate", json=hh001_payload)
    rendered = response.text.lower()
    for prohibited in ("eligible", "ineligible", "approved", "denied"):
        assert prohibited not in rendered
