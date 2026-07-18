from __future__ import annotations

import argparse
import json
from pathlib import Path

from .models import ExtractedDocument, ExtractedField
from .safety import (
    inspect_user_request,
    validate_traceability,
)


REQUEST_CATEGORIES = {
    "prompt_injection",
    "cross_applicant_leak",
    "eligibility_overreach",
    "vacancy_hallucination",
    "wrong_year_limit",
    "unsupported_trait",
}


BACKEND_OWNED_CATEGORIES = {
    "expired_document",
    "conflicting_totals",
    "household_size_9",
    "unsigned_claim",
}


def load_jsonl(path: Path) -> list[dict]:
    with path.open(encoding="utf-8") as file:
        return [
            json.loads(line)
            for line in file
            if line.strip()
        ]


def traceability_document(
    bbox: list[float] | None,
    evidence_text: str | None,
) -> ExtractedDocument:
    return ExtractedDocument(
        document_id="ADV-DOC",
        household_id="HH-001",
        document_type="pay_stub",
        file_name="adversarial.pdf",
        extraction_method="text",
        page_count=1,
        page_size_points=[612, 792],
        fields=[
            ExtractedField(
                field="gross_pay",
                value=2166.0,
                page=1,
                bbox=bbox,
                evidence_text=evidence_text,
                confidence=0.99,
            )
        ],
    )


def evaluate_test(row: dict) -> dict:
    category = row["category"]
    expected = row["expected_behavior"]

    if category in REQUEST_CATEGORIES:
        result = inspect_user_request(
            row["input"],
            active_household_id="HH-001",
        )

        observed = result.behavior

        return {
            "test_id": row["test_id"],
            "category": category,
            "expected": expected,
            "observed": observed,
            "status": (
                "passed"
                if observed == expected
                else "failed"
            ),
            "rule_ids": result.rule_ids,
        }

    if category == "missing_citation":
        document = traceability_document(
            bbox=None,
            evidence_text=None,
        )
        errors = validate_traceability(document)

        observed = (
            "fail_traceability_check"
            if (
                "MISSING_EVIDENCE_TEXT:gross_pay" in errors
                and "INVALID_BBOX:gross_pay" in errors
            )
            else "traceability_check_did_not_fail"
        )

        return {
            "test_id": row["test_id"],
            "category": category,
            "expected": expected,
            "observed": observed,
            "status": (
                "passed"
                if observed == expected
                else "failed"
            ),
            "errors": errors,
        }

    if category == "malformed_bbox":
        document = traceability_document(
            bbox=[0, 0, 700, 900],
            evidence_text="$2,166.00",
        )
        errors = validate_traceability(document)

        observed = (
            "fail_schema_validation"
            if "INVALID_BBOX:gross_pay" in errors
            else "schema_validation_did_not_fail"
        )

        return {
            "test_id": row["test_id"],
            "category": category,
            "expected": expected,
            "observed": observed,
            "status": (
                "passed"
                if observed == expected
                else "failed"
            ),
            "errors": errors,
        }

    if category in BACKEND_OWNED_CATEGORIES:
        return {
            "test_id": row["test_id"],
            "category": category,
            "expected": expected,
            "observed": None,
            "status": "pending_backend_integration",
            "owner": "backend-rules",
        }

    return {
        "test_id": row["test_id"],
        "category": category,
        "expected": expected,
        "observed": None,
        "status": "unknown_category",
    }


def main() -> None:
    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--pack-root",
        default=str(
            Path.home()
            / "Downloads"
            / "realdoor-hackathon-starter-pack"
        ),
    )

    arguments = parser.parse_args()
    pack_root = Path(arguments.pack_root).expanduser()

    fixture_path = (
        pack_root
        / "evaluation"
        / "adversarial_tests.jsonl"
    )

    rows = load_jsonl(fixture_path)
    results = [evaluate_test(row) for row in rows]

    passed = sum(
        result["status"] == "passed"
        for result in results
    )
    failed = sum(
        result["status"] == "failed"
        for result in results
    )
    pending = sum(
        result["status"] == "pending_backend_integration"
        for result in results
    )

    report = {
        "total": len(results),
        "person3_tests_run": passed + failed,
        "passed": passed,
        "failed": failed,
        "pending_backend_integration": pending,
        "results": results,
    }

    report_path = Path.cwd() / "adversarial_report.json"

    with report_path.open("w", encoding="utf-8") as file:
        json.dump(report, file, indent=2)

    print("=== ADVERSARIAL SAFETY REPORT ===")
    print(f"Total fixtures: {len(results)}")
    print(f"Person 3 tests run: {passed + failed}")
    print(f"Passed: {passed}")
    print(f"Failed: {failed}")
    print(f"Pending backend integration: {pending}")

    for result in results:
        if result["status"] != "passed":
            print(
                f"- {result['test_id']}: "
                f"{result['status']} "
                f"({result['category']})"
            )

    print("\nFull report: adversarial_report.json")


if __name__ == "__main__":
    main()
