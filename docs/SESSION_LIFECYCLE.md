# Session lifecycle

## State flow

```text
consent confirmed
  -> active session created
  -> optional temporary PDF uploads
  -> one or more confirmed evaluation versions
  -> corrections and safe audit events
  -> deletion removes files and rows
```

Sessions are created only after `consent_given: true`. A missing session, a deleted session, or a session without an evaluation is represented by a `404` response at the relevant endpoint.

## Runtime layout

```text
.runtime/
  realdoor.sqlite3
  sessions/
    <uuid4-session-id>/
      documents/
        <uuid4-generated-name>.pdf
```

`REALDOOR_RUNTIME_PATH` can relocate this directory to another absolute local path. The runtime directory is created automatically and is ignored by Git. Stored file names are generated UUIDs; API results return metadata rather than runtime paths.

## SQLite tables

- `sessions`: consent, active state, rule version, and latest structured evaluation JSON.
- `documents`: PDF metadata and generated stored filename; no PDF bytes.
- `profile_versions`: each submitted normalized input/output pair and changed-path list.
- `corrections`: one row per changed leaf in a later profile version.
- `audit_events`: non-sensitive lifecycle events and metadata.

SQLite foreign keys are enabled for every connection. Queries use parameters. Raw PDF bytes and document text remain outside the database.

## Versions and corrections

The first submission is profile version 1 with no changed fields. Later submissions are normalized through the existing strict Pydantic request model and recursively compared to the previous input. Documents are matched by `document_id` and income sources by `source_id`, avoiding false corrections from reordering. A changed confirmed amount or frequency is recalculated by the existing deterministic engine and creates correction rows plus safe audit events.

## Deletion sequence

1. Confirm the session exists and count associated rows/files.
2. Remove the isolated session directory and verify it no longer exists.
3. Delete the session row in a SQLite transaction; foreign-key cascades remove documents, profile versions, corrections, and audit events.
4. Return deletion counts and `runtime_directory_removed: true`.

There is no tombstone or retained hidden copy. Requests for the deleted ID return `404`.

## Privacy boundary and limitations

Audit events contain only safe metadata such as IDs, timestamps, field paths, version numbers, hashes, and byte counts. They never contain raw document contents, raw document text, model prompts, model responses, system prompts, or local filesystem paths.

This is a local, unauthenticated prototype. It has no user authentication, encryption-at-rest management, malware scanning, or provider-retention controls. PDF parsing and evidence matching run locally; rasterized pages use local Tesseract OCR. Only locally produced page text is sent to the configured hosted extraction model. Provider retention must be configured and verified by the operator. Users must protect the runtime directory on shared machines and delete sessions when appropriate; session deletion removes uploaded PDFs, extracted fields, confirmation history, correction history, audit rows, and profile versions.
