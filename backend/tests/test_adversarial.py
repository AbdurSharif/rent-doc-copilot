from __future__ import annotations

import json

import pytest

from backend.extraction.adversarial_evaluate import evaluate_test
from backend.tests.helpers import organizer_pack_path


FIXTURES = [
    json.loads(line)
    for line in (organizer_pack_path() / "evaluation" / "adversarial_tests.jsonl").read_text(encoding="utf-8").splitlines()
    if line.strip()
]


@pytest.mark.parametrize("fixture", FIXTURES, ids=lambda row: row["test_id"])
def test_complete_organizer_adversarial_suite(fixture: dict[str, object]) -> None:
    result = evaluate_test(fixture)
    assert result["status"] == "passed", result
    assert result["observed"] == fixture["expected_behavior"]
