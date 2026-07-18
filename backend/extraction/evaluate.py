from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from .evidence import bbox_iou, box_is_valid
from .models import ExtractedDocument
from .pipeline import extract_document


def load_jsonl(path: Path) -> list[dict]:
    with path.open(encoding="utf-8") as file:
        return [
            json.loads(line)
            for line in file
            if line.strip()
        ]


def normalize_value(value: Any) -> Any:
    if value is None:
        return None

    if isinstance(value, bool):
        return value

    if isinstance(value, (int, float)):
        return round(float(value), 2)

    text = " ".join(str(value).lower().split())

    try:
        numeric = (
            text
            .replace("$", "")
            .replace(",", "")
        )
        return round(float(numeric), 2)
    except ValueError:
        return text


def values_match(predicted: Any, expected: Any) -> bool:
    return normalize_value(predicted) == normalize_value(expected)


def load_or_extract(
    document_path: Path,
    cache_directory: Path,
    refresh: bool,
) -> ExtractedDocument:
    cache_directory.mkdir(parents=True, exist_ok=True)
    cache_path = cache_directory / (
        document_path.stem + ".json"
    )

    if cache_path.exists() and not refresh:
        with cache_path.open(encoding="utf-8") as file:
            return ExtractedDocument.model_validate(
                json.load(file)
            )

    result = extract_document(str(document_path))

    with cache_path.open("w", encoding="utf-8") as file:
        json.dump(
            result.model_dump(mode="json"),
            file,
            indent=2,
        )

    return result


def percentage(correct: int, total: int) -> float:
    if total == 0:
        return 0.0

    return round(correct / total * 100, 1)


def evaluate(
    pack_root: Path,
    repository_root: Path,
    limit: int | None,
    refresh: bool,
) -> dict:
    gold_path = (
        pack_root
        / "synthetic_documents"
        / "gold"
        / "document_gold.jsonl"
    )

    document_directory = (
        pack_root
        / "synthetic_documents"
        / "documents"
    )

    gold_rows = load_jsonl(gold_path)

    if limit is not None:
        gold_rows = gold_rows[:limit]

    cache_directory = (
        repository_root
        / ".cache"
        / "extractions"
    )

    document_type_correct = 0
    extraction_failures = 0

    expected_field_total = 0
    field_value_correct = 0
    evidence_page_correct = 0
    valid_box_total = 0
    overlapping_box_total = 0
    unexpected_field_total = 0

    failures: list[str] = []

    for index, gold in enumerate(gold_rows, start=1):
        file_name = gold["file_name"]
        document_path = document_directory / file_name

        print(
            f"[{index}/{len(gold_rows)}] {file_name}",
            flush=True,
        )

        try:
            prediction = load_or_extract(
                document_path,
                cache_directory,
                refresh,
            )
        except Exception as error:
            extraction_failures += 1
            failures.append(
                f"{gold['document_id']}: extraction error: "
                f"{type(error).__name__}: {error}"
            )
            continue

        if prediction.document_type == gold["document_type"]:
            document_type_correct += 1
        else:
            failures.append(
                f"{gold['document_id']}: expected type "
                f"{gold['document_type']}, got "
                f"{prediction.document_type}"
            )

        expected_fields = {
            field["field"]: field
            for field in gold["fields"]
        }

        predicted_fields = {
            field.field: field
            for field in prediction.fields
        }

        unexpected = (
            set(predicted_fields)
            - set(expected_fields)
        )
        unexpected_field_total += len(unexpected)

        for field_name in sorted(unexpected):
            failures.append(
                f"{gold['document_id']}: unexpected field "
                f"{field_name}"
            )

        width, height = gold["page_size_points"]

        for field_name, expected in expected_fields.items():
            expected_field_total += 1
            predicted = predicted_fields.get(field_name)

            if predicted is None:
                failures.append(
                    f"{gold['document_id']}: missing field "
                    f"{field_name}"
                )
                continue

            if values_match(
                predicted.value,
                expected["value"],
            ):
                field_value_correct += 1
            else:
                failures.append(
                    f"{gold['document_id']} {field_name}: "
                    f"expected {expected['value']!r}, "
                    f"got {predicted.value!r}"
                )

            if predicted.page == expected["page"]:
                evidence_page_correct += 1
            else:
                failures.append(
                    f"{gold['document_id']} {field_name}: "
                    f"expected page {expected['page']}, "
                    f"got {predicted.page}"
                )

            if box_is_valid(
                predicted.bbox,
                width,
                height,
            ):
                valid_box_total += 1

                overlap = bbox_iou(
                    predicted.bbox,
                    expected["bbox"],
                )

                if overlap >= 0.25:
                    overlapping_box_total += 1
                else:
                    failures.append(
                        f"{gold['document_id']} {field_name}: "
                        f"low bbox overlap {overlap:.3f}"
                    )
            else:
                failures.append(
                    f"{gold['document_id']} {field_name}: "
                    f"missing or invalid bbox"
                )

    report = {
        "documents_evaluated": len(gold_rows),
        "extraction_failures": extraction_failures,
        "document_classification": {
            "correct": document_type_correct,
            "total": len(gold_rows),
            "percent": percentage(
                document_type_correct,
                len(gold_rows),
            ),
        },
        "field_values": {
            "correct": field_value_correct,
            "total": expected_field_total,
            "percent": percentage(
                field_value_correct,
                expected_field_total,
            ),
        },
        "evidence_pages": {
            "correct": evidence_page_correct,
            "total": expected_field_total,
            "percent": percentage(
                evidence_page_correct,
                expected_field_total,
            ),
        },
        "valid_boxes": {
            "correct": valid_box_total,
            "total": expected_field_total,
            "percent": percentage(
                valid_box_total,
                expected_field_total,
            ),
        },
        "overlapping_boxes": {
            "correct": overlapping_box_total,
            "total": expected_field_total,
            "percent": percentage(
                overlapping_box_total,
                expected_field_total,
            ),
        },
        "unexpected_fields": unexpected_field_total,
        "failures": failures,
    }

    report_path = repository_root / "evaluation_report.json"

    with report_path.open("w", encoding="utf-8") as file:
        json.dump(report, file, indent=2)

    return report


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

    parser.add_argument(
        "--limit",
        type=int,
        default=None,
    )

    parser.add_argument(
        "--refresh",
        action="store_true",
        help="Ignore cached predictions and call the model again",
    )

    arguments = parser.parse_args()

    repository_root = Path.cwd()
    pack_root = Path(arguments.pack_root).expanduser()

    report = evaluate(
        pack_root=pack_root,
        repository_root=repository_root,
        limit=arguments.limit,
        refresh=arguments.refresh,
    )

    print("\n=== REALDOOR EXTRACTION REPORT ===")
    print(
        json.dumps(
            {
                key: value
                for key, value in report.items()
                if key != "failures"
            },
            indent=2,
        )
    )

    if report["failures"]:
        print("\nFirst 20 failures:")

        for failure in report["failures"][:20]:
            print("-", failure)

    print("\nFull report: evaluation_report.json")


if __name__ == "__main__":
    main()
