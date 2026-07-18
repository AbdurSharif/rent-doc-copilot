# Architecture

## Frontend

TanStack Start (React 19 + Vite) with file-based routing.

- `src/routes/` — 6-step workflow (`workflow.*.tsx`), sources, discover, dev evaluation, deletion success.
- `src/components/layout/` — `AppShell`, `StepProgress`.
- `src/components/safety/` — `Notice`, `ProductPrinciple`, `GeographyExplanation`, `FixtureModeNotice`.
- `src/store/session.ts` — Zustand session store (persisted to `localStorage` under key `realdoor-session`). Never stores raw file bytes.
- `src/services/engine.ts` — orchestrates deterministic calculation, threshold lookup, and readiness reasoning from confirmed fields.

## Frozen configuration

- `src/config/challenge.ts` — challenge constants and the MTSP FY 2026 table for Boston-Cambridge-Quincy HMFA (household sizes 1–8, 60% + 50% values).
- `src/data/ruleCorpus.ts` — 11-record frozen rule corpus with authority labels.
- `src/data/scenarios.ts` — organizer Scenario Gold, checklist records, document manifest, and mock extraction fixtures.

## Adapter layer

The prototype embeds the organizer values directly. When PDFs and gold data
arrive, `scripts/normalize-organizer-pack.ts` will read the workbook and emit:

```
src/generated/documentManifest.json
src/generated/licenseManifest.json
src/generated/scenarioGold.json
src/generated/packOverview.json
```

Runtime CSV, JSONL, and JSON files load through typed adapters in
`src/adapters/`. Nothing branches on household IDs; the engine calculates from
confirmed fields. Hidden tests may change names and values while retaining the
schemas.

## Deterministic engines

- `src/lib/annualization.ts` — explicit-frequency multipliers, no LLM math.
- `src/lib/currentness.ts` — date-fns comparison against 2026-05-19.
- `src/lib/evidenceValidation.ts` — Zod schema for 612 × 792 source boxes.
- `src/lib/readiness.ts` — `READY_TO_REVIEW` / `NEEDS_REVIEW` shapes and reason-code labels.

## Server-side (future)

Server-side extraction, rule answering, and packet generation will run in
Supabase Edge Functions:

- `extract-document` — one synthetic PDF at a time; contents are untrusted; returns strict JSON with page + source-box evidence; deletes temporary uploads.
- `answer-rule-question` — restricted to the frozen rule corpus; no general knowledge fallbacks.
- `generate-packet` — server-side PDF generation for the deterministic packet.

No OpenAI calls run in the browser. API keys are never exposed. The frontend
uses organizer gold when available and mock structured responses otherwise.

## Session privacy

- Only metadata and normalized/confirmed values persist to `localStorage`.
- Delete Session removes local state, revokes object URLs, clears session storage, and routes to the deletion success screen.

## Evaluation harness

`/dev/evaluation` and `/dev/adversarial` compare the engine output against
organizer gold Q&A and adversarial fixtures. Weights (35/25/20/10/10) are used
only for developer scoring — never as a renter score.

## Security boundaries

- Document text is treated as untrusted data.
- Embedded instructions cannot alter the rule corpus, threshold table, field allowlist, or challenge date.
- Housing-decision requests trigger a canned refusal (see `answerFromCorpus` in `workflow.understand.tsx`).
- Cross-household leakage is prevented because the store scopes fields to the currently loaded household.
