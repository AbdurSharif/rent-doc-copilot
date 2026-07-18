# RealDoor — Application-Readiness Copilot

Renter-controlled affordable-housing application-readiness copilot built for the
Hack-Nation RealDoor challenge (frozen 2026-07-18).

**Product principle**

> "The system extracts, explains, retrieves, calculates, and prepares.
> The renter confirms.
> A qualified human decides."

## Boundary

RealDoor is assistive, not adjudicative. It never determines eligibility,
approval, denial, priority, acceptance, or property availability. It emits only
`READY_TO_REVIEW` or `NEEDS_REVIEW` for human review.

## Organizer pack status

**DRAFT — organizer approval required before external distribution.**

The organizer PDFs, gold source-boxes, and license manifest ship in a separate
approval-pending pack. They remain external to this repository and are loaded
read-only by the backend through `REALDOOR_PACK_PATH`.

## Frozen configuration

- Challenge date: `2026-07-18`
- Threshold rule year: `2026`
- Threshold effective date: `2026-05-01`
- Threshold geography: Boston-Cambridge-Quincy, MA-NH HMFA (source p. 130)
- Property dataset geography: CBSA 14460 Boston-Cambridge-Newton MSA
- Currentness window: 60 days (earliest current date `2026-05-19`)

Income thresholds and property records use different geographies; the UI
surfaces this via the `GeographyExplanation` component.

## Six-step workflow

1. Welcome & Consent
2. Upload PDF Documents
3. Review & Confirm Profile (page + source-box evidence)
4. Understand Income & Rules (deterministic annualization + frozen rule corpus)
5. Prepare Document Readiness (`READY_TO_REVIEW` / `NEEDS_REVIEW`)
6. Preview & Download Packet (PDF + JSON, renter-controlled)

## Getting started

The frontend requires Node.js and npm. From the repository root:

```powershell
npm install
npm run dev
```

The Vite app uses `VITE_API_BASE_URL` and falls back to
`http://localhost:8000` for local development. Open the URL printed by Vite and
start at `/workflow/welcome` so the backend can record affirmative consent.

## Backend

The deterministic Python backend is the rules-and-math foundation for RealDoor.
It reads the organizer pack without copying it, annualizes renter-confirmed
recurring income with `Decimal`, compares it with the frozen 60% AMI table,
checks evidence readiness, and returns source citations. It does not make
eligibility determinations; every evaluation includes `No eligibility
determination is included.`

Use Python 3.11 or newer to create a project-local environment and install the
backend dependencies:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
Copy-Item .env.example .env
```

Set `REALDOOR_PACK_PATH` in `.env` to the path of the organizer pack.
It must contain `rules/rule_corpus.jsonl` and
`data/mtsp_2026_boston_cambridge_quincy.csv`. The organizer pack remains
external reference data and is never copied into this repository.

Server-side document extraction uses OpenAI structured responses. Set
`OPENAI_API_KEY` only in the ignored `.env` or process environment and select
the model with `OPENAI_MODEL` (default `gpt-4.1-mini`). Rasterized PDFs also
require a local Tesseract installation. PyMuPDF reading, Tesseract OCR,
evidence matching, PDF-coordinate verification, ingestion validation,
confirmation state, calculations, and readiness remain local. The hosted model
receives the page text produced locally; it does not receive local file paths.
Provider retention is an operator/account configuration and is not configured
or asserted by this repository.

Run the API locally:

```powershell
$env:REALDOOR_PACK_PATH = (Get-Content .env | ForEach-Object { if ($_ -like 'REALDOOR_PACK_PATH=*') { $_.Substring('REALDOOR_PACK_PATH='.Length) } })
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload
```

For a typical local setup, keep the API on `http://localhost:8000` and Vite on
`http://localhost:5173`. `REALDOOR_ALLOWED_ORIGINS` is a comma-separated backend
allowlist; set it to the exact deployed frontend origins in production. Never
place `OPENAI_API_KEY` in a `VITE_` variable.

Run backend tests:

```powershell
.\.venv\Scripts\python.exe -m pytest
```

Normal tests mock hosted model responses and make no paid calls. The optional
live extraction evaluation requires an explicitly configured API key and writes
only ignored cache/report files:

```powershell
.\.venv\Scripts\python.exe -m backend.extraction.evaluate --pack-root <organizer-pack-path>
.\.venv\Scripts\python.exe -m backend.extraction.adversarial_evaluate --pack-root <organizer-pack-path>
```

Run the organizer tests unchanged from the organizer-pack root:

```powershell
python -B -m unittest discover -s starter/tests -v
```

Sessions are renter-controlled local records. With affirmative consent, the
backend stores session metadata in `.runtime/realdoor.sqlite3` and uploaded PDF
bytes only under `.runtime/sessions/<session-id>/documents/`. Deleting a
session removes both its directory and associated SQLite rows. See
[the backend contract](docs/BACKEND_CONTRACT.md) and
[the session lifecycle](docs/SESSION_LIFECYCLE.md) for API details, including
structured, page-cited extraction candidates that renters must confirm or
correct before evaluation.

## Documentation

- `ARCHITECTURE.md` — frontend/backend component and data-flow map
- `RISK_NOTE.md` — hackathon-simulation, extraction, and safety risks
- `PRIVACY.md` — session storage and deletion behavior
- `ACCESSIBILITY.md` — WCAG 2.2 AA targets
- `LICENSES.md` — organizer draft licenses (all pending)
- `MODEL_DISCLOSURE.md` — required participant disclosure template
