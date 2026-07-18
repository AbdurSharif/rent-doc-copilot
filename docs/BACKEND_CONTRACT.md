# Backend contract

`POST /evaluate` accepts renter-confirmed structured values only. It computes with `Decimal` internally, using the organizer pack’s frozen frequency multipliers and threshold CSV. Every response contains the exact boundary message: `No eligibility determination is included.`

## Request

```json
{
  "household_size": 1,
  "required_document_types": ["application_summary", "pay_stub", "employment_letter"],
  "documents": [
    {"document_id": "app-1", "document_type": "application_summary", "document_date": "2026-07-10", "confirmed": true},
    {"document_id": "stub-1", "document_type": "pay_stub", "document_date": "2026-06-27", "confirmed": true},
    {"document_id": "letter-1", "document_type": "employment_letter", "document_date": "2026-07-06", "confirmed": true}
  ],
  "income_sources": [
    {
      "source_id": "wage-1",
      "source_type": "wages",
      "amount": "2166.00",
      "frequency": "biweekly",
      "confirmed": true,
      "person_name": "Mara North",
      "employer_name": "Lantern Works",
      "regular_hours": "76",
      "hourly_rate": "28.50",
      "stated_gross_pay": "2166.00",
      "income_period_start": "2026-06-10",
      "income_period_end": "2026-06-23"
    }
  ]
}
```

`document_type` and `source_type` are nonempty strings, rather than restricted enums, so the organizer data’s document types remain supported: `application_summary`, `pay_stub`, `employment_letter`, `benefit_letter`, `gig_statement`, and the checklist-required `gig_income_corroboration`. Expected source types include wages, benefits, and gig income.

## Response

```json
{
  "annualized_income": "56316.00",
  "threshold": "72000",
  "comparison": "below_or_equal",
  "readiness_status": "READY_TO_REVIEW",
  "review_reasons": [],
  "calculation_steps": [
    {
      "source_id": "wage-1",
      "action": "annualized",
      "amount": "2166.00",
      "frequency": "biweekly",
      "multiplier": 26,
      "annualized_amount": "56316.00",
      "detail": "Confirmed recurring income annualized from one representative record."
    }
  ],
  "citations": [
    {
      "rule_id": "HUD-MTSP-002",
      "authority": "official_hud",
      "effective_date": "2026-05-01",
      "source_locator": "PDF page 130",
      "text": "For the Boston-Cambridge-Quincy, MA-NH HMFA, the FY 2026 median family income is $164,600 and the 60% limits for household sizes 1-8 are 72,000; 82,320; 92,580; 102,840; 111,120; 119,340; 127,560; and 135,780 dollars.",
      "source_url": "https://www.huduser.gov/portal/datasets/mtsp/mtsp26/HERA-Income-Limits-Report-FY26.pdf"
    }
  ],
  "decision_boundary": "No eligibility determination is included."
}
```

## Enums and codes

- `frequency`: `weekly`, `biweekly`, `semimonthly`, `monthly`, `annual`
- `comparison`: `below_or_equal`, `above`, `no_frozen_threshold`
- `readiness_status`: `READY_TO_REVIEW`, `NEEDS_REVIEW`
- `calculation_steps.action`: `annualized`, `excluded_unconfirmed`, `excluded_conflicting`, `duplicate_not_summed`
- `review_reasons`: `MISSING_REQUIRED_DOCUMENT`, `UNCONFIRMED_REQUIRED_DOCUMENT`, `REQUIRED_DOCUMENT_DATE_MISSING`, `REQUIRED_DOCUMENT_EXPIRED`, `EMPLOYMENT_LETTER_EXPIRED`, `UNCONFIRMED_INCOME_SOURCE`, `PAY_STUB_TOTAL_CONFLICT`, `RECURRING_INCOME_VALUE_CONFLICT`, `GIG_INCOME_UNCORROBORATED`, `NO_FROZEN_THRESHOLD`

The currency convention is fixed at 60 days before the simulation date `2026-07-18`; the exact cutoff (`2026-05-19`) is current. Citation `authority` visibly distinguishes `official_hud` and `official_federal` material from `hackathon_simulation` conventions.

## Integration handoff

Person 3’s extraction pipeline must provide document IDs/types/dates and the income source fields shown above: ID, type, amount, frequency, confirmation state, optional person/employer names, optional regular hours/rate/stated gross, and optional income-period dates. Extracted values must be confirmed by the renter before calculation; unconfirmed sources are excluded and returned as a review reason.

Person 1’s frontend should display annualized income, threshold (or unavailable state), comparison, readiness status, review reasons, calculation steps, citations including authority/effective date/source locator, and the exact decision boundary. For corrections within a session, the frontend resends renter-confirmed values through `PUT /sessions/{session_id}/evaluation` and renders the deterministic recalculated response.

## Session endpoints

All timestamps are UTC ISO-8601 values. Session IDs and document IDs are UUID4 strings. Session endpoints do not expose local runtime paths or stored filenames.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/sessions` | Create a consented session. |
| `GET` | `/sessions/{session_id}` | Retrieve summary and counts. |
| `POST` | `/sessions/{session_id}/documents` | Upload one temporary PDF using multipart form data. |
| `GET` | `/sessions/{session_id}/documents` | List document metadata only. |
| `POST` | `/sessions/{session_id}/documents/{document_id}/extract` | Run server-side extraction and persist unconfirmed fields. |
| `POST` | `/sessions/{session_id}/documents/{document_id}/extraction` | Submit structured fields through the manual ingestion contract. |
| `GET` | `/sessions/{session_id}/documents/{document_id}/extraction` | Retrieve persisted extraction fields. |
| `PUT` | `/sessions/{session_id}/evaluation` | Persist a confirmed evaluation and create a profile version. |
| `GET` | `/sessions/{session_id}/evaluation` | Retrieve the latest persisted input and output. |
| `GET` | `/sessions/{session_id}/corrections` | List corrections oldest first. |
| `GET` | `/sessions/{session_id}/audit` | List safe audit events oldest first. |
| `DELETE` | `/sessions/{session_id}` | Delete files and all session records. |

Create a session:

```json
{"consent_given": true}
```

```json
{
  "session_id": "b2c21d0e-4d8e-4bf4-8c8d-95fe8534a5bd",
  "created_at": "2026-07-18T12:00:00+00:00",
  "updated_at": "2026-07-18T12:00:00+00:00",
  "consent_given": true,
  "status": "active",
  "rule_version": "HUD-MTSP-001:2026-05-01",
  "document_count": 0,
  "profile_version_count": 0
}
```

Upload with multipart fields `file` (required) and `document_type` (optional). A successful result contains only safe metadata:

```json
{
  "document_id": "c5143bb2-21aa-4b09-9e5b-e7f057247637",
  "original_filename": "income.pdf",
  "document_type": "pay_stub",
  "mime_type": "application/pdf",
  "size_bytes": 1234,
  "sha256": "<sha256 hex>",
  "uploaded_at": "2026-07-18T12:01:00+00:00"
}
```

`PUT /sessions/{session_id}/evaluation` accepts the existing `EvaluationRequest`. Its response includes `session`, `input`, `evaluation`, `profile_version`, and `changed_fields`. On version one, `changed_fields` is `[]`. Later versions use stable dot/bracket paths, for example `household_size`, `income_sources[0].amount`, `income_sources[0].frequency`, and `documents[1].document_date`. Documents match by `document_id`; income sources match by `source_id`, so a list reorder alone produces no correction.

Correction records have this shape:

```json
{
  "field_path": "income_sources[0].amount",
  "previous_value": "2166.00",
  "new_value": "2280",
  "corrected_at": "2026-07-18T12:03:00+00:00",
  "profile_version": 2
}
```

Audit event metadata is intentionally limited. Event types are `session_created`, `consent_recorded`, `document_uploaded`, `evaluation_submitted`, `field_corrected`, and `evaluation_recalculated`.

```json
{
  "event_type": "document_uploaded",
  "created_at": "2026-07-18T12:01:00+00:00",
  "metadata": {
    "document_id": "c5143bb2-21aa-4b09-9e5b-e7f057247637",
    "document_type": "pay_stub",
    "size_bytes": 1234,
    "sha256": "<sha256 hex>"
  }
}
```

No raw PDF bytes, raw document text, model prompts, model responses, system prompts, or filesystem paths belong in audit logs.

Deletion returns counts determined before removal:

```json
{
  "session_id": "b2c21d0e-4d8e-4bf4-8c8d-95fe8534a5bd",
  "deleted": true,
  "deleted_document_count": 1,
  "deleted_file_count": 1,
  "deleted_profile_version_count": 2,
  "deleted_correction_count": 1,
  "deleted_audit_event_count": 5,
  "runtime_directory_removed": true
}
```

After a successful deletion, every session endpoint for that ID returns `404`; a repeated deletion also returns `404`.

The frontend should create a consented session, upload a selected PDF, invoke the session-scoped extraction trigger, render unconfirmed field candidates for renter action, display changed paths/corrections/audit data, and offer deletion. The integrated extraction package prepares traceable candidates only; it never confirms values, calculates income, sets readiness, or writes raw document text to audit logs.

## Structured extraction confirmation

`POST /sessions/{session_id}/documents/{document_id}/extraction` remains the manual structured-ingestion endpoint. The uploaded document must already have the same document type. `POST /sessions/{session_id}/documents/{document_id}/extract` is the server-side extraction trigger: it resolves only that session's stored PDF, runs local PDF reading or OCR, invokes the configured structured extraction model off the async event loop, adapts the output into the same ingestion contract, and returns the persisted fields. If upload metadata omitted a document type, the locally validated model classification is stored; a conflicting supplied type is rejected. The accepted document types are `application_summary`, `pay_stub`, `employment_letter`, `benefit_letter`, and `gig_statement`.

Every submitted field includes an allowlisted `field_name`, scalar `extracted_value`, `confidence` from 0 through 1, `page_number`, a four-number `bbox`, and `bbox_units: "pdf_points_bottom_left_origin"`. The organizer pack’s single-page coordinate convention is a `612 × 792` page with `0 <= x1 < x2 <= 612` and `0 <= y1 < y2 <= 792`. Untrusted embedded instruction text is not an accepted field.

New fields are always stored as `unconfirmed`. Retrieve them with `GET /sessions/{session_id}/documents/{document_id}/extraction`. Field actions are:

Model-triggered fields additionally require exact `evidence_text`, locally verified PDF-point coordinates, a supported classification, and an authoritative allowlisted field name. Missing or invalid traceability is rejected before persistence. Local paths, prompts, complete model responses, and document text are never returned or written to audit events.

- `POST .../fields/{field_name}/confirm` with `{}`: retain the extracted value as confirmed.
- `POST .../fields/{field_name}/correct` with `{"value": ...}`: preserve the original and use the renter correction.
- `POST .../fields/{field_name}/uncertain` or `.../reject` with `{}`: clear any usable value.
- `GET .../fields/{field_name}/history`: retrieve confirmation/correction history.

Only `confirmed` and `corrected` values are assembled. Once a confirmed household size and a confirmed wage or benefit amount/frequency are present, the backend creates a new deterministic session evaluation version automatically. No unconfirmed, uncertain, or rejected value enters a calculation.

Every field action refreshes evaluation validity. Confirming or correcting recalculates when the remaining confirmed values are sufficient; marking a required value uncertain or rejected makes the latest evaluation unavailable instead of returning a stale result.

The trigger reads `OPENAI_API_KEY` only from the server environment and selects `OPENAI_MODEL` when set. This local prototype has no user authentication; session/document matching enforces storage isolation, and a deployment must add authentication at its boundary.

## Frozen rules Q&A

`POST /rules/qa` accepts `{"question": "..."}`. Exact frozen questions from `evaluation/qa_gold.jsonl` return their answer plus cited rule-corpus metadata. Unknown questions return a deterministic no-answer response. Requests for final determinations, cross-session data, protected-trait inference, system instructions, or current availability receive deterministic refusals without document contents or other session data.
