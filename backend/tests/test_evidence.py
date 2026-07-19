import unittest
import shutil
from pathlib import Path

from backend.extraction.evidence import (
    bbox_iou,
    box_is_valid,
    find_evidence_bbox,
    normalize_evidence,
)
from backend.extraction.pdf_reader import (
    PageData,
    Word,
    read_pdf,
)
from backend.tests.helpers import organizer_pack_path


PACK_ROOT = organizer_pack_path()
DOCUMENT_DIRECTORY = (
    PACK_ROOT
    / "synthetic_documents"
    / "documents"
)


class BasicEvidenceTests(unittest.TestCase):
    def test_normalize_currency(self):
        self.assertEqual(
            normalize_evidence("$2,166.00"),
            "216600",
        )

    def test_normalize_name(self):
        self.assertEqual(
            normalize_evidence("Mara North"),
            "maranorth",
        )

    def test_find_multiword_evidence(self):
        page = PageData(
            page=1,
            width=612,
            height=792,
            text="Mara North",
            method="text",
            words=[
                Word(
                    text="Mara",
                    page=1,
                    bbox=[40, 648, 67, 662],
                ),
                Word(
                    text="North",
                    page=1,
                    bbox=[69, 648, 94, 662],
                ),
            ],
        )

        self.assertEqual(
            find_evidence_bbox(page, "Mara North"),
            [40, 648, 94, 662],
        )

    def test_valid_box(self):
        self.assertTrue(
            box_is_valid(
                [40, 648, 94, 662],
                612,
                792,
            )
        )

    def test_out_of_bounds_box(self):
        self.assertFalse(
            box_is_valid(
                [40, 648, 700, 662],
                612,
                792,
            )
        )

    def test_iou_identical_boxes(self):
        box = [40, 648, 94, 662]
        self.assertEqual(bbox_iou(box, box), 1.0)


@unittest.skipUnless(
    DOCUMENT_DIRECTORY.exists(),
    f"Starter pack not found at {PACK_ROOT}",
)
class FixtureEvidenceTests(unittest.TestCase):
    def test_native_name_box(self):
        path = (
            DOCUMENT_DIRECTORY
            / "hh-001_d03_pay_stub.pdf"
        )

        page = read_pdf(path)[0]
        bbox = find_evidence_bbox(page, "Mara North")

        self.assertIsNotNone(bbox)
        self.assertTrue(
            box_is_valid(
                bbox,
                page.width,
                page.height,
            )
        )

    def test_native_gross_pay_box(self):
        path = (
            DOCUMENT_DIRECTORY
            / "hh-001_d03_pay_stub.pdf"
        )

        page = read_pdf(path)[0]
        bbox = find_evidence_bbox(page, "$2,166.00")

        self.assertIsNotNone(bbox)
        self.assertTrue(
            box_is_valid(
                bbox,
                page.width,
                page.height,
            )
        )

    @unittest.skipUnless(shutil.which("tesseract"), "Tesseract is not installed")
    def test_ocr_name_box(self):
        path = (
            DOCUMENT_DIRECTORY
            / "hh-001_d02_pay_stub.pdf"
        )

        page = read_pdf(path)[0]
        bbox = find_evidence_bbox(page, "Mara North")

        self.assertIsNotNone(bbox)
        self.assertTrue(
            box_is_valid(
                bbox,
                page.width,
                page.height,
            )
        )


if __name__ == "__main__":
    unittest.main()
