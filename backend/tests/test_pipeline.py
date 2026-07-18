import unittest
from pathlib import Path
from unittest.mock import patch

from backend.extraction.models import (
    ModelDocument,
    ModelField,
)
from backend.extraction.pipeline import (
    extract_document,
    identifiers_from_filename,
    normalize_value,
)


REPOSITORY_ROOT = Path(__file__).resolve().parents[2]
PACK_ROOT = (
    REPOSITORY_ROOT.parent
    / "realdoor-hackathon-starter-pack"
)
DOCUMENT_DIRECTORY = (
    PACK_ROOT
    / "synthetic_documents"
    / "documents"
)


class PipelineUtilityTests(unittest.TestCase):
    def test_identifiers(self):
        document_id, household_id = identifiers_from_filename(
            "hh-001_d03_pay_stub.pdf"
        )

        self.assertEqual(document_id, "HH-001-D03")
        self.assertEqual(household_id, "HH-001")

    def test_normalize_currency(self):
        self.assertEqual(
            normalize_value("gross_pay", "$2,166.00"),
            2166.0,
        )

    def test_normalize_integer(self):
        self.assertEqual(
            normalize_value("regular_hours", "76"),
            76,
        )

    def test_normalize_frequency(self):
        self.assertEqual(
            normalize_value("pay_frequency", "BIWEEKLY"),
            "biweekly",
        )

    def test_removes_embedded_watermark_from_address(self):
        self.assertEqual(
            normalize_value(
                "address",
                "14 LanternREALWay, Boston, MA 02118",
            ),
            "14 Lantern Way, Boston, MA 02118",
        )


@unittest.skipUnless(
    DOCUMENT_DIRECTORY.exists(),
    f"Starter pack not found at {PACK_ROOT}",
)
class PipelineIntegrationTests(unittest.TestCase):
    @patch(
        "backend.extraction.pipeline.extract_with_model"
    )
    def test_pay_stub_pipeline(self, mock_extract):
        mock_extract.return_value = ModelDocument(
            document_type="pay_stub",
            fields=[
                ModelField(
                    field="person_name",
                    value="Mara North",
                    evidence_text="Mara North",
                    page=1,
                    confidence=0.99,
                ),
                ModelField(
                    field="pay_frequency",
                    value="biweekly",
                    evidence_text="biweekly",
                    page=1,
                    confidence=0.98,
                ),
                ModelField(
                    field="gross_pay",
                    value="2166.00",
                    evidence_text="$2,166.00",
                    page=1,
                    confidence=0.99,
                ),
            ],
        )

        path = (
            DOCUMENT_DIRECTORY
            / "hh-001_d03_pay_stub.pdf"
        )

        result = extract_document(str(path))

        self.assertEqual(result.document_id, "HH-001-D03")
        self.assertEqual(result.household_id, "HH-001")
        self.assertEqual(result.document_type, "pay_stub")
        self.assertEqual(result.extraction_method, "text")
        self.assertEqual(len(result.fields), 3)

        fields = {
            field.field: field
            for field in result.fields
        }

        self.assertEqual(
            fields["gross_pay"].value,
            2166.0,
        )
        self.assertIsNotNone(
            fields["gross_pay"].bbox
        )
        self.assertEqual(
            fields["gross_pay"].status,
            "unconfirmed",
        )

    @patch(
        "backend.extraction.pipeline.extract_with_model"
    )
    def test_rejects_wrong_document_field(
        self,
        mock_extract,
    ):
        mock_extract.return_value = ModelDocument(
            document_type="pay_stub",
            fields=[
                ModelField(
                    field="application_date",
                    value="2026-07-10",
                    evidence_text="2026-07-10",
                    page=1,
                    confidence=0.99,
                )
            ],
        )

        path = (
            DOCUMENT_DIRECTORY
            / "hh-001_d03_pay_stub.pdf"
        )

        result = extract_document(str(path))

        self.assertEqual(result.fields, [])
        self.assertTrue(
            any(
                "unsupported field" in warning
                for warning in result.warnings
            )
        )

    @patch(
        "backend.extraction.pipeline.extract_with_model"
    )
    def test_missing_evidence_needs_review(
        self,
        mock_extract,
    ):
        mock_extract.return_value = ModelDocument(
            document_type="pay_stub",
            fields=[
                ModelField(
                    field="gross_pay",
                    value="9999.00",
                    evidence_text="$9,999.00",
                    page=1,
                    confidence=0.99,
                )
            ],
        )

        path = (
            DOCUMENT_DIRECTORY
            / "hh-001_d03_pay_stub.pdf"
        )

        result = extract_document(str(path))

        self.assertIsNone(result.fields[0].bbox)
        self.assertEqual(
            result.fields[0].status,
            "needs_review",
        )
        self.assertLessEqual(
            result.fields[0].confidence,
            0.49,
        )


if __name__ == "__main__":
    unittest.main()
