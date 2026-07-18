"""Frozen 60% AMI threshold loading."""

from __future__ import annotations

import csv
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path


REQUIRED_THRESHOLD_COLUMNS = frozenset(
    {
        "fiscal_year",
        "effective_date",
        "hud_area",
        "median_family_income",
        "household_size",
        "income_limit_50_percent",
        "income_limit_60_percent",
        "core_challenge_threshold",
        "source_pdf_page",
        "source_url",
    }
)


@dataclass(frozen=True, slots=True)
class ThresholdTable:
    values: dict[int, Decimal]

    def for_household_size(self, household_size: int) -> Decimal | None:
        """Return no value where the frozen table supplies none."""
        return self.values.get(household_size)


def load_thresholds(path: str | Path) -> ThresholdTable:
    """Load the organizer CSV and reject changed/ambiguous frozen data."""
    with Path(path).open(encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        columns = set(reader.fieldnames or [])
        missing = REQUIRED_THRESHOLD_COLUMNS - columns
        if missing:
            raise ValueError("Threshold CSV is missing required columns: " + ", ".join(sorted(missing)))
        values: dict[int, Decimal] = {}
        for row in reader:
            size = int(row["household_size"])
            if size in values:
                raise ValueError(f"Duplicate household_size in threshold CSV: {size}")
            threshold = Decimal(row["core_challenge_threshold"])
            if threshold < 0:
                raise ValueError(f"Negative threshold for household size {size}")
            values[size] = threshold
    if not values:
        raise ValueError("Threshold CSV has no data rows")
    return ThresholdTable(values=values)
