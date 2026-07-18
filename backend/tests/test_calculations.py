from decimal import Decimal

import pytest
from pydantic import ValidationError

from backend.app.models import IncomeSourceInput
from backend.app.services.calculations import annualize, calculate_household_income, compare_to_threshold


def source(**overrides: object) -> IncomeSourceInput:
    values: dict[str, object] = {
        "source_id": "wage-1",
        "source_type": "wages",
        "amount": "2166.00",
        "frequency": "biweekly",
        "confirmed": True,
        "person_name": "Mara North",
        "employer_name": "Lantern Works",
        "regular_hours": "76",
        "hourly_rate": "28.50",
        "stated_gross_pay": "2166.00",
    }
    values.update(overrides)
    return IncomeSourceInput.model_validate(values)


@pytest.mark.parametrize(
    ("frequency", "multiplier"),
    [("weekly", 52), ("biweekly", 26), ("semimonthly", 24), ("monthly", 12), ("annual", 1)],
)
def test_frozen_annualization_multipliers(frequency: str, multiplier: int) -> None:
    assert annualize(Decimal("1"), frequency) == Decimal(multiplier)


def test_hh001_income_is_annualized_once_for_duplicate_stubs() -> None:
    total, steps, reasons = calculate_household_income([source(), source(source_id="wage-2")])
    assert total == Decimal("56316.00")
    assert reasons == []
    assert {step.action for step in steps} == {"annualized", "duplicate_not_summed"}


def test_hh002_conflicting_stub_is_flagged_without_replacing_stated_value() -> None:
    total, _, reasons = calculate_household_income(
        [
            source(source_id="bad", amount="1395", frequency="weekly", regular_hours="40", hourly_rate="24", stated_gross_pay="1395"),
            source(source_id="good", amount="960", frequency="weekly", regular_hours="40", hourly_rate="24", stated_gross_pay="960"),
        ]
    )
    assert total == Decimal("49920")
    assert reasons == ["PAY_STUB_TOTAL_CONFLICT"]


def test_unconfirmed_income_is_excluded() -> None:
    total, steps, reasons = calculate_household_income([source(confirmed=False)])
    assert total == Decimal("0")
    assert reasons == ["UNCONFIRMED_INCOME_SOURCE"]
    assert steps[0].action == "excluded_unconfirmed"


def test_exact_threshold_equality_is_below_or_equal() -> None:
    assert compare_to_threshold(Decimal("72000"), Decimal("72000")) == "below_or_equal"


def test_above_threshold_comparison() -> None:
    assert compare_to_threshold(Decimal("72000.01"), Decimal("72000")) == "above"


def test_unknown_frequency_fails_validation() -> None:
    with pytest.raises(ValidationError):
        source(frequency="fortnight-ish")


def test_negative_money_fails_validation() -> None:
    with pytest.raises(ValidationError):
        source(amount="-0.01")
