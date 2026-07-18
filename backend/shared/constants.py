"""Closed vocabularies for the RealDoor service boundary."""

from enum import Enum


class StringEnum(str, Enum):
    """An enum that serializes to its wire-format string value."""


class DocumentType(StringEnum):
    APPLICATION_SUMMARY = "application_summary"
    PAY_STUB = "pay_stub"
    EMPLOYMENT_LETTER = "employment_letter"
    BENEFIT_LETTER = "benefit_letter"
    GIG_STATEMENT = "gig_statement"
    GIG_INCOME_CORROBORATION = "gig_income_corroboration"


class FieldStatus(StringEnum):
    UNCONFIRMED = "unconfirmed"
    CONFIRMED = "confirmed"
    CORRECTED_CONFIRMED = "corrected_confirmed"
    UNCERTAIN = "uncertain"
    NOT_PRESENT = "not_present"
    INVALID_SOURCE_BOX = "invalid_source_box"
    REJECTED = "rejected"


class ExtractionStatus(StringEnum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    COMPLETED_WITH_WARNINGS = "completed_with_warnings"
    FAILED = "failed"


class PayFrequency(StringEnum):
    WEEKLY = "weekly"
    BIWEEKLY = "biweekly"
    SEMIMONTHLY = "semimonthly"
    MONTHLY = "monthly"
    ANNUALLY = "annually"
    IRREGULAR = "irregular"


class ThresholdComparisonType(StringEnum):
    BELOW_OR_EQUAL = "below_or_equal"
    ABOVE = "above"
    NO_FROZEN_THRESHOLD = "no_frozen_threshold"
    UNABLE_TO_CALCULATE = "unable_to_calculate"


class ReadinessStatus(StringEnum):
    READY_TO_REVIEW = "READY_TO_REVIEW"
    NEEDS_REVIEW = "NEEDS_REVIEW"
