from __future__ import annotations

import io
from dataclasses import dataclass
from pathlib import Path

import fitz
import pytesseract
from PIL import Image
from pytesseract import Output


@dataclass
class Word:
    text: str
    page: int
    bbox: list[float]


@dataclass
class PageData:
    page: int
    width: float
    height: float
    text: str
    words: list[Word]
    method: str


def _read_native_page(
    page: fitz.Page,
    page_number: int,
) -> PageData:
    """
    Extract text and words from a text-native PDF page.

    PyMuPDF returns top-left-origin coordinates. RealDoor requires PDF points
    using a bottom-left origin, so the Y coordinates are converted here.
    """

    width = float(page.rect.width)
    height = float(page.rect.height)

    extracted_words = page.get_text("words", sort=True)
    words: list[Word] = []

    for item in extracted_words:
        x0, top_y0, x1, top_y1, text = item[:5]

        bottom_y0 = height - float(top_y1)
        bottom_y1 = height - float(top_y0)

        words.append(
            Word(
                text=str(text),
                page=page_number,
                bbox=[
                    round(float(x0), 2),
                    round(bottom_y0, 2),
                    round(float(x1), 2),
                    round(bottom_y1, 2),
                ],
            )
        )

    return PageData(
        page=page_number,
        width=width,
        height=height,
        text=page.get_text("text", sort=True),
        words=words,
        method="text",
    )


def _read_ocr_page(
    page: fitz.Page,
    page_number: int,
    render_scale: float = 2.0,
) -> PageData:
    """
    Render a rasterized page and perform local OCR with Tesseract.

    Tesseract pixel coordinates are converted to PDF-point coordinates with
    a bottom-left origin.
    """

    width = float(page.rect.width)
    height = float(page.rect.height)

    matrix = fitz.Matrix(render_scale, render_scale)
    pixmap = page.get_pixmap(matrix=matrix, alpha=False)
    image = Image.open(io.BytesIO(pixmap.tobytes("png")))

    data = pytesseract.image_to_data(
        image,
        output_type=Output.DICT,
        config="--psm 11",
    )

    words: list[Word] = []
    text_parts: list[str] = []

    for index, raw_text in enumerate(data["text"]):
        text = raw_text.strip()

        try:
            confidence = float(data["conf"][index])
        except (TypeError, ValueError):
            confidence = -1

        if not text or confidence < 20:
            continue

        pixel_x = float(data["left"][index])
        pixel_y = float(data["top"][index])
        pixel_width = float(data["width"][index])
        pixel_height = float(data["height"][index])

        x0 = pixel_x / render_scale
        x1 = (pixel_x + pixel_width) / render_scale

        top_y0 = pixel_y / render_scale
        top_y1 = (pixel_y + pixel_height) / render_scale

        bottom_y0 = height - top_y1
        bottom_y1 = height - top_y0

        words.append(
            Word(
                text=text,
                page=page_number,
                bbox=[
                    round(x0, 2),
                    round(bottom_y0, 2),
                    round(x1, 2),
                    round(bottom_y1, 2),
                ],
            )
        )

        text_parts.append(text)

    return PageData(
        page=page_number,
        width=width,
        height=height,
        text=" ".join(text_parts),
        words=words,
        method="ocr",
    )


def read_pdf(file_path: str | Path) -> list[PageData]:
    """
    Read a PDF, automatically choosing native extraction or OCR per page.
    """

    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(path)

    if path.suffix.lower() != ".pdf":
        raise ValueError("Only PDF files are supported")

    if path.stat().st_size > 20 * 1024 * 1024:
        raise ValueError("PDF exceeds the 20 MB safety limit")

    document = fitz.open(path)

    if document.is_encrypted:
        document.close()
        raise ValueError("Encrypted PDFs are not supported")

    if len(document) == 0:
        document.close()
        raise ValueError("PDF has no pages")

    if len(document) > 25:
        document.close()
        raise ValueError("PDF exceeds the 25-page safety limit")

    pages: list[PageData] = []

    try:
        for page_number, page in enumerate(document, start=1):
            native_page = _read_native_page(page, page_number)

            meaningful_characters = sum(
                character.isalnum()
                for character in native_page.text
            )

            if meaningful_characters >= 30 and len(native_page.words) >= 5:
                pages.append(native_page)
            else:
                pages.append(_read_ocr_page(page, page_number))
    finally:
        document.close()

    return pages


def format_pages_for_model(pages: list[PageData]) -> str:
    return "\n\n".join(
        f"[PAGE {page.page}]\n{page.text}"
        for page in pages
    )
