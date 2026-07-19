# Architecture

## Frontend

TanStack Start (React 19 + Vite) provides the six-step renter workflow. The
existing shadcn/Radix components and visual tokens remain in place.

- `src/routes/workflow.*.tsx` renders consent, upload/extraction, field review,
  evaluation and rules Q&A, readiness, and the existing renter-controlled
  packet preview.
- `src/services/realdoor-api.ts` is the typed HTTP boundary. It reads
  `VITE_API_BASE_URL` with a development fallback of `http://localhost:8000`,
  builds multipart uploads, parses FastAPI validation errors, and never handles
  server credentials.
- `src/store/session.ts` coordinates asynchronous API actions with Zustand. Its
  persisted browser state contains the session ID and safe response metadata,
  never PDF bytes, an OpenAI key, prompts, or model responses.
- `src/components/layout/` and `src/components/safety/` retain navigation,
  destructive-action confirmation, accessibility, and decision-boundary text.

The browser formats server values for display but does not annualize income,
look up thresholds, determine currentness, detect conflicts, or invent
readiness. The legacy fixture data and developer evaluation routes remain
isolated from the renter workflow.

## Backend

FastAPI owns consented sessions, temporary PDF storage, extraction, confirmation
history, deterministic evaluation, frozen-rules Q&A, audit metadata, and
deletion. `backend/app/main.py` exposes the wire routes and
`backend/app/models.py` is the response/request source of truth.

The backend reads the external organizer pack through `REALDOOR_PACK_PATH` and
writes mutable session data only under `REALDOOR_RUNTIME_PATH`. CORS uses the
environment-driven `REALDOOR_ALLOWED_ORIGINS` allowlist. The OpenAI key and
model selection are server-only settings.

## Data flow

1. Affirmative consent creates a backend session.
2. The browser uploads each PDF as multipart form data and invokes its scoped
   extraction trigger.
3. Extraction candidates return unconfirmed with evidence text, page, bounding
   box, confidence, and status.
4. Confirm/correct/uncertain/reject actions persist server-side. The backend
   recalculates or invalidates its evaluation so withdrawn values cannot leave a
   stale result visible.
5. The frontend renders the backend's calculation steps, threshold comparison,
   citations, readiness status, and review reasons.
6. Session deletion removes backend files/rows before clearing browser state.

## Security and safety boundaries

- Document text is untrusted data; extraction output is allowlisted and evidence
  coordinates are verified before persistence.
- Only confirmed and corrected values enter deterministic evaluation.
- Rules Q&A is public but restricted to the frozen corpus and deterministic
  refusals/abstentions.
- RealDoor does not determine eligibility, approval, denial, priority,
  qualification, acceptance, or property availability.
- No local filesystem paths, raw document text, prompts, full model responses,
  or secrets belong in API responses or audit logs.
