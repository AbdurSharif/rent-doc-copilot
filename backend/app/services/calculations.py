"""Decimal-only recurring-income calculations."""

from __future__ import annotations

from collections import defaultdict
from decimal import Decimal

from backend.app.models import CalculationStep, Comparison, IncomeSourceInput


FREQUENCY_MULTIPLIERS: dict[str, int] = {
    "weekly": 52,
    "biweekly": 26,
    "semimonthly": 24,
    "monthly": 12,
    "annual": 1,
}
PAY_STUB_TOLERANCE = Decimal("0.01")


def annualize(amount: Decimal, frequency: str) -> Decimal:
    """Annualize a non-negative amount using a frozen pack multiplier."""
    try:
        multiplier = FREQUENCY_MULTIPLIERS[frequency]
    except KeyError as error:
        raise ValueError(f"Unsupported frequency: {frequency}") from error
    if amount < 0:
        raise ValueError("Amount must be non-negative")
    return amount * Decimal(multiplier)


def compare_to_threshold(annualized_income: Decimal, threshold: Decimal | None) -> Comparison:
    """Return the frozen comparison label without a program determination."""
    if annualized_income < 0:
        raise ValueError("annualized_income must be non-negative")
    if threshold is None:
        return "no_frozen_threshold"
    if threshold < 0:
        raise ValueError("threshold must be non-negative")
    return "below_or_equal" if annualized_income <= threshold else "above"


def pay_stub_has_conflict(source: IncomeSourceInput) -> bool:
    """Check stated gross against regular hours times rate within one cent."""
    if (
        source.regular_hours is None
        or source.hourly_rate is None
        or source.stated_gross_pay is None
    ):
        return False
    expected = source.regular_hours * source.hourly_rate
    return abs(expected - source.stated_gross_pay) > PAY_STUB_TOLERANCE


def _recurring_group_key(source: IncomeSourceInput) -> tuple[str, str, str, str]:
    """Group multiple stubs that document the same recurring source."""
    return (
        source.source_type.strip().lower(),
        (source.person_name or "").strip().lower(),
        (source.employer_name or "").strip().lower(),
        source.frequency,
    )


def calculate_household_income(
    sources: list[IncomeSourceInput],
) -> tuple[Decimal, list[CalculationStep], list[str]]:
    """Annualize confirmed recurring sources once per documented relationship.

    Repeated pay stubs with the same reconciled amount are evidence for one
    recurring income source. A conflicting pay stub is never substituted for
    its stated amount; it is excluded and surfaced for review.
    """
    steps: list[CalculationStep] = []
    reasons: list[str] = []
    groups: dict[tuple[str, str, str, str], list[IncomeSourceInput]] = defaultdict(list)

    for source in sources:
        if not source.confirmed:
            reasons.append("UNCONFIRMED_INCOME_SOURCE")
            steps.append(
                CalculationStep(
                    source_id=source.source_id,
                    action="excluded_unconfirmed",
                    amount=source.amount,
                    frequency=source.frequency,
                    detail="Excluded because renter confirmation is required before calculation.",
                )
            )
            continue
        groups[_recurring_group_key(source)].append(source)

    annualized_total = Decimal("0")
    for group in groups.values():
        reconciled: list[IncomeSourceInput] = []
        for source in group:
            if pay_stub_has_conflict(source):
                reasons.append("PAY_STUB_TOTAL_CONFLICT")
                steps.append(
                    CalculationStep(
                        source_id=source.source_id,
                        action="excluded_conflicting",
                        amount=source.amount,
                        frequency=source.frequency,
                        detail="Stated gross pay does not match regular_hours × hourly_rate within $0.01.",
                    )
                )
            else:
                reconciled.append(source)

        if not reconciled:
            continue

        amounts = {source.amount for source in reconciled}
        if len(amounts) > 1:
            reasons.append("RECURRING_INCOME_VALUE_CONFLICT")
            for source in reconciled:
                steps.append(
                    CalculationStep(
                        source_id=source.source_id,
                        action="excluded_conflicting",
                        amount=source.amount,
                        frequency=source.frequency,
                        detail="Multiple confirmed values conflict for the same recurring income source.",
                    )
                )
            continue

        representative = reconciled[0]
        annualized = annualize(representative.amount, representative.frequency)
        annualized_total += annualized
        steps.append(
            CalculationStep(
                source_id=representative.source_id,
                action="annualized",
                amount=representative.amount,
                frequency=representative.frequency,
                multiplier=FREQUENCY_MULTIPLIERS[representative.frequency],
                annualized_amount=annualized,
                detail="Confirmed recurring income annualized from one representative record.",
            )
        )
        for duplicate in reconciled[1:]:
            steps.append(
                CalculationStep(
                    source_id=duplicate.source_id,
                    action="duplicate_not_summed",
                    amount=duplicate.amount,
                    frequency=duplicate.frequency,
                    detail="Additional pay stub for the same recurring income source; not summed again.",
                )
            )
    return annualized_total, steps, list(dict.fromkeys(reasons))
