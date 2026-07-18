import re
import unittest
from pathlib import Path

from backend.extraction.pdf_reader import read_pdf


REPOSITORY_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PACK_ROOT = (
    REPOSITORY_ROOT.parent
    / "realdoor-hackathon-starter-pack"
)
DOCUMENT_DIRECTORY = (
    DEFAULT_PACK_ROOT
    / "synthetic_documents"
    / "documents"
)


@unittest.skipUnless(
    DOCUMENT_DIRECTORY.exists(),
    f"Starter pack not found at {DEFAULT_PACK_ROOT}",
)
class PDFReaderTests(unittest.TestCase):
    def test_text_native_pay_stub(self):
        path = DOCUMENT_DIRECTORY / "hh-001_d03_pay_stub.pdf"

        pages = read_pdf(path)

        self.assertEqual(len(pages), 1)
        self.assertEqual(pages[0].method, "text")
        self.assertIn("Mara North", pages[0].text)
        self.assertIn("2,166.00", pages[0].text)
        self.assertGreater(len(pages[0].words), 5)
        self.assertAlmostEqual(pages[0].width, 612, delta=1)
        self.assertAlmostEqual(pages[0].height, 792, delta=1)

    def test_rasterized_pay_stub_uses_ocr(self):
        path = DOCUMENT_DIRECTORY / "hh-001_d02_pay_stub.pdf"

        pages = read_pdf(path)

        normalized_text = re.sub(
            r"[^a-z0-9]",
            "",
            pages[0].text.lower(),
        )

        self.assertEqual(len(pages), 1)
        self.assertEqual(pages[0].method, "ocr")
        self.assertIn("maranorth", normalized_text)
        self.assertIn("216600", normalized_text)
        self.assertGreater(len(pages[0].words), 5)

    def test_missing_file(self):
        with self.assertRaises(FileNotFoundError):
            read_pdf(DOCUMENT_DIRECTORY / "missing.pdf")


if __name__ == "__main__":
    unittest.main()
