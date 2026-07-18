# RealDoor Shared Python Contract

The models in `backend.shared` are the wire contract between document extraction
(Person 3) and the backend/rules engine (Person 2). They use Pydantic strict
validation, reject unknown properties, and validate assignment. Enum values are
serialized using the exact strings shown below.

## Models

### `SourceBox`

A source location in PDF points. `x0`, `y0`, `x1`, and `y1` are floats.
`page_width` and `page_height` are positive floats and default to organizer PDF
dimensions of `612.0` by `792.0`; callers must send the actual dimensions for
other page sizes. Coordinates must be non-negative and within the page, with
`x1 > x0` and `y1 > y0`.

### `ExtractedField`

An extraction candidate: `name` (string), `value` (JSON-compatible value),
`data_type` (string describing the value representation), `confidence` (float
from 0 through 1), `page` (integer starting at 1), `bbox` (`SourceBox` or null),
`evidence_text` (string), `status` (`FieldStatus`), and `warnings` (string
array).

### `ExtractedDocument`

One extraction result: string identifiers `document_id` and `household_id`,
`document_type` (`DocumentType`), `filename` (string), `page_count` (positive
integer), `fields` (`ExtractedField` array), `warnings` (string array),
`contains_untrusted_instruction` (boolean), and `extraction_status`
(`ExtractionStatus`).

### `ConfirmedField`

A human-confirmed value: string `field_id`, `document_id`, and `name`;
`confirmed_value` and `original_value` (JSON-compatible values); `corrected`
(boolean); `confirmed_at` (timezone-bearing ISO 8601 datetime recommended); and
`usable_downstream` (boolean).

### `IncomeSource`

An input/result record for backend calculations: `source_id` and `source_type`
(strings), `confirmed_amount` and `annualized_amount` (decimal values),
`frequency` (`PayFrequency`), `formula` (an auditable string), and
`supporting_field_ids` (string array). This contract stores results but does not
calculate them.

### `ThresholdComparison`

An auditable comparison record: positive `household_size`, decimal
`annualized_income`, nullable decimal `frozen_threshold`, `comparison`
(`ThresholdComparisonType`), positive `rule_year`, ISO date `effective_date`,
string `geography`, positive `source_page`, HTTP(S) `source_url`, and
`eligibility_decision_made`. The last field is fixed to `false`.

### `ReadinessIssue`

An issue containing string `code` and `message`, optional string `document_id`
and `field_name`, and a string array of `rule_ids`.

### `ReadinessResult`

A readiness-only result. `status` is exactly `READY_TO_REVIEW` or
`NEEDS_REVIEW`; `issues` is a `ReadinessIssue` array;
`human_review_required` is fixed to `true`; and
`eligibility_decision_made` is fixed to `false`.

### `RuleCitation`

Rule provenance containing string `rule_id`, `authority`, `source_locator`, and
`supporting_text`; HTTP(S) `source_url`; and ISO date `effective_date`.

### `RuleAnswer`

A sourced informational answer containing string `question` and `answer`, a
`RuleCitation` array in `citations`, boolean `supported`, and nullable string
`limitation`.

## Enums

- `DocumentType`: `application_summary`, `pay_stub`, `employment_letter`,
  `benefit_letter`, `gig_statement`, `gig_income_corroboration`
- `FieldStatus`: `unconfirmed`, `confirmed`, `corrected_confirmed`, `uncertain`,
  `not_present`, `invalid_source_box`, `rejected`
- `ExtractionStatus`: `pending`, `in_progress`, `completed`,
  `completed_with_warnings`, `failed`
- `PayFrequency`: `weekly`, `biweekly`, `semimonthly`, `monthly`, `annually`,
  `irregular`
- `ThresholdComparisonType`: `below_or_equal`, `above`,
  `no_frozen_threshold`, `unable_to_calculate`
- `ReadinessStatus`: `READY_TO_REVIEW`, `NEEDS_REVIEW`

## Complete `ExtractedDocument` JSON example

```json
{
  "document_id": "doc-001",
  "household_id": "household-001",
  "document_type": "pay_stub",
  "filename": "pay-stub-june.pdf",
  "page_count": 1,
  "fields": [
    {
      "name": "gross_pay",
      "value": "1250.00",
      "data_type": "decimal",
      "confidence": 0.98,
      "page": 1,
      "bbox": {
        "x0": 72.0,
        "y0": 180.0,
        "x1": 190.0,
        "y1": 202.0,
        "page_width": 612.0,
        "page_height": 792.0
      },
      "evidence_text": "Gross Pay 1,250.00",
      "status": "unconfirmed",
      "warnings": []
    }
  ],
  "warnings": [],
  "contains_untrusted_instruction": false,
  "extraction_status": "completed"
}
```

Person 3 should preserve raw extracted values in `value`, declare their
representation in `data_type`, use one-based page numbers, and provide actual
page dimensions. Person 2 should consume only confirmed fields for downstream
work and must treat readiness and threshold comparison records as non-eligibility
outputs.
