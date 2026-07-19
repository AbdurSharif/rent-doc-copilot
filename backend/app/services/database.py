"""Small parameterized SQLite persistence layer for renter-controlled sessions."""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _json(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


class Database:
    """SQLite store with short-lived connections and foreign-key enforcement."""

    def __init__(self, path: Path) -> None:
        self.path = path

    def initialize(self) -> None:
        with self._connection() as connection:
            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    id TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    consent_given INTEGER NOT NULL CHECK (consent_given IN (0, 1)),
                    status TEXT NOT NULL,
                    rule_version TEXT NOT NULL,
                    latest_input_json TEXT,
                    latest_output_json TEXT
                );
                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                    original_filename TEXT NOT NULL,
                    stored_filename TEXT NOT NULL,
                    document_type TEXT,
                    mime_type TEXT NOT NULL,
                    size_bytes INTEGER NOT NULL,
                    sha256 TEXT NOT NULL,
                    uploaded_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS profile_versions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                    version_number INTEGER NOT NULL,
                    submitted_at TEXT NOT NULL,
                    input_json TEXT NOT NULL,
                    output_json TEXT NOT NULL,
                    changed_fields_json TEXT NOT NULL DEFAULT '[]',
                    UNIQUE(session_id, version_number)
                );
                CREATE TABLE IF NOT EXISTS corrections (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                    profile_version INTEGER NOT NULL,
                    field_path TEXT NOT NULL,
                    previous_value_json TEXT,
                    new_value_json TEXT,
                    corrected_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS audit_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                    event_type TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    metadata_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS extracted_fields (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
                    document_type TEXT NOT NULL,
                    field_name TEXT NOT NULL,
                    extracted_value_json TEXT NOT NULL,
                    evidence_text TEXT,
                    confidence REAL NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
                    page_number INTEGER NOT NULL CHECK (page_number >= 1),
                    bbox_json TEXT NOT NULL,
                    bbox_units TEXT NOT NULL,
                    page_size_json TEXT NOT NULL,
                    status TEXT NOT NULL,
                    confirmed_value_json TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    UNIQUE(document_id, field_name)
                );
                CREATE TABLE IF NOT EXISTS field_confirmation_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    field_id INTEGER NOT NULL REFERENCES extracted_fields(id) ON DELETE CASCADE,
                    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                    action TEXT NOT NULL,
                    previous_status TEXT NOT NULL,
                    previous_value_json TEXT,
                    new_value_json TEXT,
                    created_at TEXT NOT NULL
                );
                """
            )
            columns = {
                row["name"]
                for row in connection.execute("PRAGMA table_info(extracted_fields)").fetchall()
            }
            if "evidence_text" not in columns:
                connection.execute("ALTER TABLE extracted_fields ADD COLUMN evidence_text TEXT")

    @contextmanager
    def _connection(self) -> Iterator[sqlite3.Connection]:
        connection = sqlite3.connect(self.path)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        try:
            yield connection
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()

    def create_session(self, session_id: str, rule_version: str) -> None:
        now = utc_now()
        with self._connection() as connection:
            connection.execute(
                "INSERT INTO sessions (id, created_at, updated_at, consent_given, status, rule_version) VALUES (?, ?, ?, ?, ?, ?)",
                (session_id, now, now, 1, "active", rule_version),
            )
            self._insert_audit(connection, session_id, "session_created", {})
            self._insert_audit(connection, session_id, "consent_recorded", {"consent_given": True})

    def session_summary(self, session_id: str) -> dict[str, Any] | None:
        with self._connection() as connection:
            row = connection.execute(
                """
                SELECT s.id AS session_id, s.created_at, s.updated_at, s.consent_given, s.status, s.rule_version,
                       (SELECT COUNT(*) FROM documents d WHERE d.session_id = s.id) AS document_count,
                       (SELECT COUNT(*) FROM profile_versions p WHERE p.session_id = s.id) AS profile_version_count
                FROM sessions s WHERE s.id = ?
                """,
                (session_id,),
            ).fetchone()
        return dict(row) if row else None

    def add_document(
        self, *, session_id: str, document_id: str, original_filename: str, stored_filename: str,
        document_type: str | None, mime_type: str, size_bytes: int, sha256: str,
    ) -> dict[str, Any]:
        uploaded_at = utc_now()
        with self._connection() as connection:
            connection.execute(
                """INSERT INTO documents (id, session_id, original_filename, stored_filename, document_type, mime_type, size_bytes, sha256, uploaded_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (document_id, session_id, original_filename, stored_filename, document_type, mime_type, size_bytes, sha256, uploaded_at),
            )
            connection.execute("UPDATE sessions SET updated_at = ? WHERE id = ?", (uploaded_at, session_id))
            self._insert_audit(connection, session_id, "document_uploaded", {
                "document_id": document_id, "document_type": document_type, "size_bytes": size_bytes, "sha256": sha256,
            })
        return {
            "document_id": document_id, "original_filename": original_filename, "document_type": document_type,
            "mime_type": mime_type, "size_bytes": size_bytes, "sha256": sha256, "uploaded_at": uploaded_at,
        }

    def list_documents(self, session_id: str) -> list[dict[str, Any]]:
        with self._connection() as connection:
            rows = connection.execute(
                "SELECT id, original_filename, document_type, mime_type, size_bytes, sha256, uploaded_at FROM documents WHERE session_id = ? ORDER BY uploaded_at, id",
                (session_id,),
            ).fetchall()
        return [
            {"document_id": row["id"], "original_filename": row["original_filename"], "document_type": row["document_type"],
             "mime_type": row["mime_type"], "size_bytes": row["size_bytes"], "sha256": row["sha256"], "uploaded_at": row["uploaded_at"]}
            for row in rows
        ]

    def document_with_hash(self, session_id: str, sha256: str) -> dict[str, Any] | None:
        with self._connection() as connection:
            row = connection.execute(
                "SELECT id, original_filename FROM documents WHERE session_id = ? AND sha256 = ? ORDER BY uploaded_at LIMIT 1",
                (session_id, sha256),
            ).fetchone()
        return (
            {"document_id": row["id"], "original_filename": row["original_filename"]}
            if row
            else None
        )

    def document_for_session(self, session_id: str, document_id: str) -> dict[str, Any] | None:
        with self._connection() as connection:
            row = connection.execute(
                "SELECT id, document_type, stored_filename FROM documents WHERE session_id = ? AND id = ?", (session_id, document_id),
            ).fetchone()
        return dict(row) if row else None

    def set_document_type(self, session_id: str, document_id: str, document_type: str) -> bool:
        """Persist a model classification only when upload metadata omitted it."""
        now = utc_now()
        with self._connection() as connection:
            cursor = connection.execute(
                "UPDATE documents SET document_type = ? WHERE session_id = ? AND id = ? AND document_type IS NULL",
                (document_type, session_id, document_id),
            )
            if cursor.rowcount:
                connection.execute("UPDATE sessions SET updated_at = ? WHERE id = ?", (now, session_id))
        return bool(cursor.rowcount)

    def add_extraction(self, session_id: str, document_id: str, document_type: str, page_size: tuple[float, float], fields: list[dict[str, Any]]) -> None:
        now = utc_now()
        with self._connection() as connection:
            for field in fields:
                connection.execute(
                    """INSERT INTO extracted_fields (session_id, document_id, document_type, field_name, extracted_value_json, evidence_text, confidence, page_number, bbox_json, bbox_units, page_size_json, status, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (session_id, document_id, document_type, field["field_name"], _json(field["extracted_value"]), field.get("evidence_text"), field["confidence"], field["page_number"], _json(field["bbox"]), field["bbox_units"], _json(page_size), "unconfirmed", now, now),
                )
            connection.execute("UPDATE sessions SET updated_at = ? WHERE id = ?", (now, session_id))
            self._insert_audit(connection, session_id, "extraction_submitted", {"document_id": document_id, "document_type": document_type, "field_count": len(fields)})

    def extracted_fields(self, session_id: str, document_id: str) -> list[dict[str, Any]]:
        with self._connection() as connection:
            rows = connection.execute(
                """SELECT field_name, extracted_value_json, evidence_text, confidence, page_number, bbox_json, bbox_units, page_size_json, status, confirmed_value_json, created_at, updated_at
                   FROM extracted_fields WHERE session_id = ? AND document_id = ? ORDER BY id""", (session_id, document_id),
            ).fetchall()
        return [self._field_row(row) for row in rows]

    def update_extracted_field(self, session_id: str, document_id: str, field_name: str, action: str, value: object | None) -> dict[str, Any] | None:
        status_for_action = {"confirm": "confirmed", "correct": "corrected", "uncertain": "uncertain", "reject": "rejected"}
        new_status = status_for_action[action]
        now = utc_now()
        with self._connection() as connection:
            row = connection.execute(
                "SELECT * FROM extracted_fields WHERE session_id = ? AND document_id = ? AND field_name = ?", (session_id, document_id, field_name),
            ).fetchone()
            if not row:
                return None
            previous_value = json.loads(row["confirmed_value_json"]) if row["confirmed_value_json"] else None
            new_value = json.loads(row["extracted_value_json"]) if action == "confirm" else value
            if action in {"uncertain", "reject"}:
                new_value = None
            connection.execute(
                "UPDATE extracted_fields SET status = ?, confirmed_value_json = ?, updated_at = ? WHERE id = ?",
                (new_status, _json(new_value) if new_value is not None else None, now, row["id"]),
            )
            connection.execute(
                """INSERT INTO field_confirmation_history (field_id, session_id, action, previous_status, previous_value_json, new_value_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (row["id"], session_id, action, row["status"], _json(previous_value) if previous_value is not None else None, _json(new_value) if new_value is not None else None, now),
            )
            connection.execute("UPDATE sessions SET updated_at = ? WHERE id = ?", (now, session_id))
            self._insert_audit(connection, session_id, f"field_{new_status}", {"document_id": document_id, "field_name": field_name})
            updated = connection.execute("SELECT * FROM extracted_fields WHERE id = ?", (row["id"],)).fetchone()
        return self._field_row(updated)

    def field_history(self, session_id: str, document_id: str, field_name: str) -> list[dict[str, Any]]:
        with self._connection() as connection:
            rows = connection.execute(
                """SELECT h.action, h.previous_status, h.previous_value_json, h.new_value_json, h.created_at
                   FROM field_confirmation_history h JOIN extracted_fields f ON f.id = h.field_id
                   WHERE h.session_id = ? AND f.document_id = ? AND f.field_name = ? ORDER BY h.id""",
                (session_id, document_id, field_name),
            ).fetchall()
        return [{"action": row["action"], "previous_status": row["previous_status"], "previous_value": json.loads(row["previous_value_json"]) if row["previous_value_json"] else None, "new_value": json.loads(row["new_value_json"]) if row["new_value_json"] else None, "created_at": row["created_at"]} for row in rows]

    def confirmed_extraction_rows(self, session_id: str) -> list[dict[str, Any]]:
        with self._connection() as connection:
            rows = connection.execute(
                """SELECT f.document_id, f.document_type, f.field_name, f.confirmed_value_json
                   FROM extracted_fields f WHERE f.session_id = ? AND f.status IN ('confirmed', 'corrected')""", (session_id,),
            ).fetchall()
        return [{"document_id": row["document_id"], "document_type": row["document_type"], "field_name": row["field_name"], "value": json.loads(row["confirmed_value_json"])} for row in rows]

    @staticmethod
    def _field_row(row: sqlite3.Row) -> dict[str, Any]:
        bbox = json.loads(row["bbox_json"]) if row["bbox_json"] else None
        page_size = json.loads(row["page_size_json"]) if row["page_size_json"] else None
        return {"field_name": row["field_name"], "extracted_value": json.loads(row["extracted_value_json"]), "evidence_text": row["evidence_text"], "confidence": row["confidence"], "page_number": row["page_number"], "bbox": tuple(bbox) if bbox else None, "bbox_units": row["bbox_units"], "page_size_points": tuple(page_size) if page_size else None, "status": row["status"], "confirmed_value": json.loads(row["confirmed_value_json"]) if row["confirmed_value_json"] else None, "created_at": row["created_at"], "updated_at": row["updated_at"]}

    def latest_input(self, session_id: str) -> dict[str, Any] | None:
        with self._connection() as connection:
            row = connection.execute("SELECT latest_input_json FROM sessions WHERE id = ?", (session_id,)).fetchone()
        return json.loads(row["latest_input_json"]) if row and row["latest_input_json"] else None

    def save_evaluation(
        self, *, session_id: str, input_data: dict[str, Any], output_data: dict[str, Any], changes: list[dict[str, object]],
    ) -> int:
        submitted_at = utc_now()
        with self._connection() as connection:
            row = connection.execute("SELECT COUNT(*) AS count FROM profile_versions WHERE session_id = ?", (session_id,)).fetchone()
            version = int(row["count"]) + 1
            connection.execute(
                """INSERT INTO profile_versions (session_id, version_number, submitted_at, input_json, output_json, changed_fields_json)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (session_id, version, submitted_at, _json(input_data), _json(output_data), _json([change["field_path"] for change in changes])),
            )
            connection.execute(
                "UPDATE sessions SET updated_at = ?, latest_input_json = ?, latest_output_json = ? WHERE id = ?",
                (submitted_at, _json(input_data), _json(output_data), session_id),
            )
            if version == 1:
                self._insert_audit(connection, session_id, "evaluation_submitted", {"profile_version": version})
            else:
                for change in changes:
                    connection.execute(
                        """INSERT INTO corrections (session_id, profile_version, field_path, previous_value_json, new_value_json, corrected_at)
                           VALUES (?, ?, ?, ?, ?, ?)""",
                        (session_id, version, change["field_path"], _json(change["previous_value"]), _json(change["new_value"]), submitted_at),
                    )
                    self._insert_audit(connection, session_id, "field_corrected", {"field_path": change["field_path"], "profile_version": version})
                self._insert_audit(connection, session_id, "evaluation_recalculated", {"profile_version": version, "changed_field_count": len(changes)})
        return version

    def latest_evaluation(self, session_id: str) -> dict[str, Any] | None:
        with self._connection() as connection:
            session = connection.execute("SELECT latest_output_json FROM sessions WHERE id = ?", (session_id,)).fetchone()
            if not session or session["latest_output_json"] is None:
                return None
            row = connection.execute(
                "SELECT version_number, input_json, output_json, changed_fields_json FROM profile_versions WHERE session_id = ? ORDER BY version_number DESC LIMIT 1",
                (session_id,),
            ).fetchone()
        if not row:
            return None
        return {"profile_version": row["version_number"], "input": json.loads(row["input_json"]), "evaluation": json.loads(row["output_json"]), "changed_fields": json.loads(row["changed_fields_json"])}

    def invalidate_evaluation(self, session_id: str) -> None:
        """Mark the latest result unavailable while preserving its audit/version history."""
        with self._connection() as connection:
            connection.execute(
                "UPDATE sessions SET updated_at = ?, latest_input_json = NULL, latest_output_json = NULL WHERE id = ?",
                (utc_now(), session_id),
            )

    def corrections(self, session_id: str) -> list[dict[str, Any]]:
        with self._connection() as connection:
            rows = connection.execute(
                "SELECT profile_version, field_path, previous_value_json, new_value_json, corrected_at FROM corrections WHERE session_id = ? ORDER BY id",
                (session_id,),
            ).fetchall()
        return [{"profile_version": row["profile_version"], "field_path": row["field_path"], "previous_value": json.loads(row["previous_value_json"]), "new_value": json.loads(row["new_value_json"]), "corrected_at": row["corrected_at"]} for row in rows]

    def audit_events(self, session_id: str) -> list[dict[str, Any]]:
        with self._connection() as connection:
            rows = connection.execute(
                "SELECT event_type, created_at, metadata_json FROM audit_events WHERE session_id = ? ORDER BY id", (session_id,),
            ).fetchall()
        return [{"event_type": row["event_type"], "created_at": row["created_at"], "metadata": json.loads(row["metadata_json"])} for row in rows]

    def deletion_counts(self, session_id: str) -> dict[str, int]:
        with self._connection() as connection:
            return {name: int(connection.execute(f"SELECT COUNT(*) FROM {table} WHERE session_id = ?", (session_id,)).fetchone()[0]) for name, table in {
                "documents": "documents", "profile_versions": "profile_versions", "corrections": "corrections", "audit_events": "audit_events"}.items()}

    def delete_session(self, session_id: str) -> None:
        with self._connection() as connection:
            connection.execute("DELETE FROM sessions WHERE id = ?", (session_id,))

    @staticmethod
    def _insert_audit(connection: sqlite3.Connection, session_id: str, event_type: str, metadata: dict[str, object]) -> None:
        connection.execute(
            "INSERT INTO audit_events (session_id, event_type, created_at, metadata_json) VALUES (?, ?, ?, ?)",
            (session_id, event_type, utc_now(), _json(metadata)),
        )
