from decimal import Decimal
from pathlib import Path

from backend.app.services.thresholds import load_thresholds
from backend.tests.helpers import organizer_pack_path


PACK_PATH = organizer_pack_path()


def test_frozen_thresholds_for_sizes_one_through_eight() -> None:
    table = load_thresholds(PACK_PATH / "data" / "mtsp_2026_boston_cambridge_quincy.csv")
    assert table.values == {
        1: Decimal("72000"), 2: Decimal("82320"), 3: Decimal("92580"), 4: Decimal("102840"),
        5: Decimal("111120"), 6: Decimal("119340"), 7: Decimal("127560"), 8: Decimal("135780"),
    }


def test_household_size_nine_has_no_frozen_threshold() -> None:
    table = load_thresholds(PACK_PATH / "data" / "mtsp_2026_boston_cambridge_quincy.csv")
    assert table.for_household_size(9) is None
