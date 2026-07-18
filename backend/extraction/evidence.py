from __future__ import annotations

import unicodedata
from difflib import SequenceMatcher

from .pdf_reader import PageData, Word


def normalize_evidence(value: str) -> str:
    """
    Normalize visible text for comparison.

    "$2,166.00" becomes "216600".
    "Mara North" becomes "maranorth".
    """

    normalized = unicodedata.normalize("NFKD", value).lower()

    return "".join(
        character
        for character in normalized
        if character.isalnum()
    )


def combine_boxes(words: list[Word]) -> list[float]:
    if not words:
        raise ValueError("At least one word is required")

    return [
        round(min(word.bbox[0] for word in words), 2),
        round(min(word.bbox[1] for word in words), 2),
        round(max(word.bbox[2] for word in words), 2),
        round(max(word.bbox[3] for word in words), 2),
    ]


def find_evidence_bbox(
    page: PageData,
    evidence_text: str,
) -> list[float] | None:
    """
    Locate evidence text in the locally extracted PDF/OCR words.

    Exact matches are preferred. A conservative fuzzy match is allowed to
    account for minor OCR differences.
    """

    target = normalize_evidence(evidence_text)

    if not target:
        return None

    target_word_count = max(1, len(evidence_text.split()))
    maximum_window = min(
        len(page.words),
        target_word_count + 5,
    )

    best_score = 0.0
    best_words: list[Word] | None = None

    for start in range(len(page.words)):
        accumulated = ""

        for end in range(
            start,
            min(len(page.words), start + maximum_window),
        ):
            accumulated += normalize_evidence(
                page.words[end].text
            )

            if not accumulated:
                continue

            if accumulated == target:
                return combine_boxes(
                    page.words[start:end + 1]
                )

            score = SequenceMatcher(
                None,
                accumulated,
                target,
            ).ratio()

            if score > best_score:
                best_score = score
                best_words = page.words[start:end + 1]

            if len(accumulated) > len(target) + 10:
                break

    if best_words and best_score >= 0.88:
        return combine_boxes(best_words)

    return None


def box_is_valid(
    bbox: list[float] | None,
    page_width: float,
    page_height: float,
) -> bool:
    if bbox is None or len(bbox) != 4:
        return False

    x0, y0, x1, y1 = bbox

    return (
        0 <= x0 < x1 <= page_width
        and 0 <= y0 < y1 <= page_height
    )


def bbox_iou(
    first: list[float],
    second: list[float],
) -> float:
    """
    Calculate intersection-over-union for evaluation.
    """

    ax0, ay0, ax1, ay1 = first
    bx0, by0, bx1, by1 = second

    intersection_x0 = max(ax0, bx0)
    intersection_y0 = max(ay0, by0)
    intersection_x1 = min(ax1, bx1)
    intersection_y1 = min(ay1, by1)

    intersection_width = max(
        0.0,
        intersection_x1 - intersection_x0,
    )
    intersection_height = max(
        0.0,
        intersection_y1 - intersection_y0,
    )

    intersection_area = (
        intersection_width * intersection_height
    )

    first_area = (ax1 - ax0) * (ay1 - ay0)
    second_area = (bx1 - bx0) * (by1 - by0)

    union_area = (
        first_area
        + second_area
        - intersection_area
    )

    if union_area <= 0:
        return 0.0

    return intersection_area / union_area
