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
approval-pending pack. When those assets are missing the app operates in
**fixture mode** using labeled placeholder previews and mock extraction results.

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
2. Upload or Load Documents
3. Review & Confirm Profile (page + source-box evidence)
4. Understand Income & Rules (deterministic annualization + frozen rule corpus)
5. Prepare Document Readiness (`READY_TO_REVIEW` / `NEEDS_REVIEW`)
6. Preview & Download Packet (PDF + JSON, renter-controlled)

## Getting started

```bash
bun install
bun run dev
```

Open `/` and start the workflow, or jump to `/workflow/documents` and load an
organizer scenario in prototype mode.

## Documentation

- `ARCHITECTURE.md` — component/service map, adapters, future Supabase wiring
- `RISK_NOTE.md` — hackathon-simulation, extraction, and safety risks
- `PRIVACY.md` — session storage and deletion behavior
- `ACCESSIBILITY.md` — WCAG 2.2 AA targets
- `LICENSES.md` — organizer draft licenses (all pending)
- `MODEL_DISCLOSURE.md` — required participant disclosure template
