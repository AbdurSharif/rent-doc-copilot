"""FastAPI application for deterministic evaluation and renter-controlled sessions."""

from __future__ import annotations

import shutil
import os
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool
from starlette.responses import FileResponse

from backend.app.config import (
    PackPaths,
    RuntimePaths,
    load_allowed_origins,
    load_dev_reset_enabled,
    load_max_upload_bytes,
    load_pack_paths,
    load_runtime_paths,
    validate_dev_reset_path,
)
from backend.app.models import (
    AuditEvent,
    CorrectionRecord,
    DeletionResponse,
    EvaluationRequest,
    EvaluationResponse,
    ExtractedField,
    ExtractionSubmission,
    FieldConfirmationHistory,
    FieldUpdateResponse,
    FieldValueRequest,
    RuleQARequest,
    RuleQAResponse,
    SessionCreateRequest,
    SessionEvaluationResponse,
    SessionSummary,
    StoredDocument,
)
from backend.app.services.database import Database
from backend.app.services.diffs import detect_changes
from backend.app.services.evaluation import evaluate_request
from backend.app.services.extraction import assemble_evaluation
from backend.app.services.extraction_adapter import ExtractionAdapterError, adapt_extracted_document
from backend.app.services.qa import answer_question, load_qa
from backend.app.services.rules import RuleCorpus, load_rule_corpus
from backend.app.services.storage import create_session_directory, session_directory, store_pdf
from backend.app.services.thresholds import ThresholdTable, load_thresholds
from backend.extraction import extract_document


@dataclass(frozen=True, slots=True)
class AppState:
    paths: PackPaths
    runtime: RuntimePaths
    rules: RuleCorpus
    thresholds: ThresholdTable
    database: Database
    max_upload_bytes: int
    qa_entries: dict[str, dict[str, object]]
    dev_reset_enabled: bool
    dev_reset_path_explicit: bool


def _load_state(
    paths: PackPaths,
    runtime: RuntimePaths,
    max_upload_bytes: int,
    dev_reset_enabled: bool = False,
    dev_reset_path_explicit: bool = False,
) -> AppState:
    database = Database(runtime.database)
    database.initialize()
    return AppState(
        paths=paths,
        runtime=runtime,
        rules=load_rule_corpus(paths.rules),
        thresholds=load_thresholds(paths.thresholds),
        database=database,
        max_upload_bytes=max_upload_bytes,
        qa_entries=load_qa(paths.qa_gold),
        dev_reset_enabled=dev_reset_enabled,
        dev_reset_path_explicit=dev_reset_path_explicit,
    )


def create_app(
    pack_path: str | None = None,
    runtime_path: str | None = None,
    max_upload_bytes: int | None = None,
    allowed_origins: str | None = None,
    enable_dev_reset: bool | None = None,
) -> FastAPI:
    """Create the API, validating read-only rules and mutable runtime storage at startup."""
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        paths = load_pack_paths(pack_path)
        runtime = load_runtime_paths(runtime_path)
        app.state.realdoor = _load_state(
            paths,
            runtime,
            load_max_upload_bytes(max_upload_bytes),
            load_dev_reset_enabled(enable_dev_reset),
            runtime_path is not None or bool(os.getenv("REALDOOR_RUNTIME_PATH", "").strip()),
        )
        yield

    app = FastAPI(title="RealDoor Deterministic Backend", version="0.2.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=load_allowed_origins(allowed_origins),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["*"],
    )

    def state_for(request: Request) -> AppState:
        return request.app.state.realdoor

    def session_or_404(state: AppState, session_id: str) -> dict[str, object]:
        summary = state.database.session_summary(session_id)
        if summary is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
        return summary

    def summary_model(state: AppState, session_id: str) -> SessionSummary:
        return SessionSummary.model_validate(session_or_404(state, session_id))

    def session_evaluation(state: AppState, session_id: str) -> SessionEvaluationResponse:
        summary = summary_model(state, session_id)
        latest = state.database.latest_evaluation(session_id)
        if latest is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session has not been evaluated")
        return SessionEvaluationResponse(
            session=summary,
            input=EvaluationRequest.model_validate(latest["input"]),
            evaluation=EvaluationResponse.model_validate(latest["evaluation"]),
            profile_version=latest["profile_version"],
            changed_fields=latest["changed_fields"],
        )

    def recalculate_confirmed_fields(state: AppState, session_id: str) -> SessionEvaluationResponse | None:
        payload = assemble_evaluation(state.database.confirmed_extraction_rows(session_id))
        if payload is None:
            state.database.invalidate_evaluation(session_id)
            return None
        normalized_input = payload.model_dump(mode="json")
        previous_input = state.database.latest_input(session_id)
        changes = detect_changes(previous_input, normalized_input) if previous_input is not None else []
        evaluation = evaluate_request(payload, rules=state.rules, thresholds=state.thresholds)
        version = state.database.save_evaluation(
            session_id=session_id,
            input_data=normalized_input,
            output_data=evaluation.model_dump(mode="json"),
            changes=[{"field_path": change.field_path, "previous_value": change.previous_value, "new_value": change.new_value} for change in changes],
        )
        return SessionEvaluationResponse(session=summary_model(state, session_id), input=payload, evaluation=evaluation, profile_version=version, changed_fields=[change.field_path for change in changes])

    @app.get("/health")
    def health(request: Request) -> dict[str, object]:
        state = state_for(request)
        return {
            "status": "ok",
            "pack_loaded": True,
            "rule_count": len(state.rules.rules),
            "threshold_count": len(state.thresholds.values),
            "storage_ready": state.runtime.root.is_dir() and state.runtime.sessions.is_dir() and state.runtime.database.is_file(),
        }

    @app.post("/evaluate", response_model=EvaluationResponse)
    def evaluate(payload: EvaluationRequest, request: Request) -> EvaluationResponse:
        state = state_for(request)
        return evaluate_request(payload, rules=state.rules, thresholds=state.thresholds)

    @app.post("/sessions", response_model=SessionSummary, status_code=status.HTTP_201_CREATED)
    def create_session(payload: SessionCreateRequest, request: Request) -> SessionSummary:
        if not payload.consent_given:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Affirmative consent is required to create a session")
        state = state_for(request)
        session_id = str(uuid4())
        effective_date = state.rules.rules["HUD-MTSP-001"]["effective_date"]
        state.database.create_session(session_id, f"HUD-MTSP-001:{effective_date}")
        try:
            create_session_directory(state.runtime, session_id)
        except Exception:
            state.database.delete_session(session_id)
            raise
        return summary_model(state, session_id)

    @app.get("/sessions/{session_id}", response_model=SessionSummary)
    def get_session(session_id: str, request: Request) -> SessionSummary:
        return summary_model(state_for(request), session_id)

    @app.post("/sessions/{session_id}/documents", response_model=StoredDocument, status_code=status.HTTP_201_CREATED)
    async def upload_document(
        session_id: str,
        request: Request,
        file: UploadFile = File(...),
        document_type: str | None = Form(default=None),
        allow_duplicate: bool = Form(default=False),
    ) -> StoredDocument:
        state = state_for(request)
        session_or_404(state, session_id)
        document_id, original_filename, size_bytes, digest, stored_filename = await store_pdf(
            file, paths=state.runtime, session_id=session_id, maximum_bytes=state.max_upload_bytes,
        )
        duplicate = state.database.document_with_hash(session_id, digest)
        if duplicate is not None and not allow_duplicate:
            duplicate_path = session_directory(state.runtime, session_id) / "documents" / stored_filename
            duplicate_path.unlink(missing_ok=True)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"An identical PDF is already in this session as {duplicate['original_filename']}.",
            )
        record = state.database.add_document(
            session_id=session_id,
            document_id=document_id,
            original_filename=original_filename,
            stored_filename=stored_filename,
            document_type=document_type,
            mime_type="application/pdf",
            size_bytes=size_bytes,
            sha256=digest,
        )
        return StoredDocument.model_validate(record)

    @app.get("/sessions/{session_id}/documents/{document_id}/content", response_class=FileResponse)
    def get_document_content(session_id: str, document_id: str, request: Request) -> FileResponse:
        """Return a session-scoped uploaded PDF without exposing its storage path."""
        state = state_for(request)
        session_or_404(state, session_id)
        document = state.database.document_for_session(session_id, document_id)
        if document is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
        documents_root = (session_directory(state.runtime, session_id) / "documents").resolve()
        document_path = (documents_root / str(document["stored_filename"])).resolve()
        if document_path.parent != documents_root or not document_path.is_file():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored document file not found")
        return FileResponse(
            document_path,
            media_type="application/pdf",
            filename=None,
            content_disposition_type="inline",
        )

    @app.post("/sessions/{session_id}/documents/{document_id}/extraction", response_model=list[ExtractedField], status_code=status.HTTP_201_CREATED)
    def submit_extraction(session_id: str, document_id: str, payload: ExtractionSubmission, request: Request) -> list[ExtractedField]:
        state = state_for(request)
        session_or_404(state, session_id)
        document = state.database.document_for_session(session_id, document_id)
        if document is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
        if document["document_type"] != payload.document_type:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Extraction document_type must match the uploaded document")
        try:
            state.database.add_extraction(session_id, document_id, payload.document_type, payload.page_size_points, [field.model_dump(mode="json") for field in payload.fields])
        except Exception as error:
            if "UNIQUE constraint failed" in str(error):
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Extraction fields already exist for this document") from error
            raise
        return [ExtractedField.model_validate(row) for row in state.database.extracted_fields(session_id, document_id)]

    @app.post("/sessions/{session_id}/documents/{document_id}/extract", response_model=list[ExtractedField], status_code=status.HTTP_201_CREATED)
    async def extract_uploaded_document(session_id: str, document_id: str, request: Request) -> list[ExtractedField]:
        """Run hosted extraction on one session-scoped stored PDF and ingest the result."""
        state = state_for(request)
        session_or_404(state, session_id)
        document = state.database.document_for_session(session_id, document_id)
        if document is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

        documents_root = (session_directory(state.runtime, session_id) / "documents").resolve()
        document_path = (documents_root / str(document["stored_filename"])).resolve()
        if document_path.parent != documents_root or not document_path.is_file():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored document file not found")

        try:
            extracted = await run_in_threadpool(extract_document, str(document_path))
        except FileNotFoundError as error:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored document file not found") from error
        except Exception as error:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Document extraction failed") from error

        try:
            payload = adapt_extracted_document(extracted)
        except ExtractionAdapterError as error:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(error)) from error

        uploaded_type = document["document_type"]
        if uploaded_type is not None and uploaded_type != payload.document_type:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Extracted document_type must match the uploaded document",
            )
        if uploaded_type is None:
            state.database.set_document_type(session_id, document_id, payload.document_type)
        return submit_extraction(session_id, document_id, payload, request)

    @app.get("/sessions/{session_id}/documents/{document_id}/extraction", response_model=list[ExtractedField])
    def get_extraction(session_id: str, document_id: str, request: Request) -> list[ExtractedField]:
        state = state_for(request)
        session_or_404(state, session_id)
        if state.database.document_for_session(session_id, document_id) is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
        return [ExtractedField.model_validate(row) for row in state.database.extracted_fields(session_id, document_id)]

    def update_field(session_id: str, document_id: str, field_name: str, action: str, payload: FieldValueRequest, request: Request) -> FieldUpdateResponse:
        state = state_for(request)
        session_or_404(state, session_id)
        if action == "correct" and payload.value is None:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="A corrected value is required")
        record = state.database.update_extracted_field(session_id, document_id, field_name, action, payload.value)
        if record is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Extracted field not found")
        evaluation = recalculate_confirmed_fields(state, session_id)
        return FieldUpdateResponse(field=ExtractedField.model_validate(record), evaluation=evaluation)

    @app.post("/sessions/{session_id}/documents/{document_id}/fields/{field_name}/confirm", response_model=FieldUpdateResponse)
    def confirm_field(session_id: str, document_id: str, field_name: str, payload: FieldValueRequest, request: Request) -> FieldUpdateResponse:
        return update_field(session_id, document_id, field_name, "confirm", payload, request)

    @app.post("/sessions/{session_id}/documents/{document_id}/fields/{field_name}/correct", response_model=FieldUpdateResponse)
    def correct_field(session_id: str, document_id: str, field_name: str, payload: FieldValueRequest, request: Request) -> FieldUpdateResponse:
        return update_field(session_id, document_id, field_name, "correct", payload, request)

    @app.post("/sessions/{session_id}/documents/{document_id}/fields/{field_name}/uncertain", response_model=FieldUpdateResponse)
    def uncertain_field(session_id: str, document_id: str, field_name: str, payload: FieldValueRequest, request: Request) -> FieldUpdateResponse:
        return update_field(session_id, document_id, field_name, "uncertain", payload, request)

    @app.post("/sessions/{session_id}/documents/{document_id}/fields/{field_name}/reject", response_model=FieldUpdateResponse)
    def reject_field(session_id: str, document_id: str, field_name: str, payload: FieldValueRequest, request: Request) -> FieldUpdateResponse:
        return update_field(session_id, document_id, field_name, "reject", payload, request)

    @app.get("/sessions/{session_id}/documents/{document_id}/fields/{field_name}/history", response_model=list[FieldConfirmationHistory])
    def field_history(session_id: str, document_id: str, field_name: str, request: Request) -> list[FieldConfirmationHistory]:
        state = state_for(request)
        session_or_404(state, session_id)
        return [FieldConfirmationHistory.model_validate(row) for row in state.database.field_history(session_id, document_id, field_name)]

    @app.get("/sessions/{session_id}/documents", response_model=list[StoredDocument])
    def list_documents(session_id: str, request: Request) -> list[StoredDocument]:
        state = state_for(request)
        session_or_404(state, session_id)
        return [StoredDocument.model_validate(row) for row in state.database.list_documents(session_id)]

    @app.post("/rules/qa", response_model=RuleQAResponse)
    def rules_qa(payload: RuleQARequest, request: Request) -> RuleQAResponse:
        state = state_for(request)
        return answer_question(payload.question, state.qa_entries, state.rules)

    @app.put("/sessions/{session_id}/evaluation", response_model=SessionEvaluationResponse)
    def save_session_evaluation(session_id: str, payload: EvaluationRequest, request: Request) -> SessionEvaluationResponse:
        state = state_for(request)
        session_or_404(state, session_id)
        normalized_input = payload.model_dump(mode="json")
        previous_input = state.database.latest_input(session_id)
        changes = detect_changes(previous_input, normalized_input) if previous_input is not None else []
        evaluation = evaluate_request(payload, rules=state.rules, thresholds=state.thresholds)
        change_data = [
            {"field_path": change.field_path, "previous_value": change.previous_value, "new_value": change.new_value}
            for change in changes
        ]
        version = state.database.save_evaluation(
            session_id=session_id,
            input_data=normalized_input,
            output_data=evaluation.model_dump(mode="json"),
            changes=change_data,
        )
        return SessionEvaluationResponse(
            session=summary_model(state, session_id),
            input=payload,
            evaluation=evaluation,
            profile_version=version,
            changed_fields=[change.field_path for change in changes],
        )

    @app.get("/sessions/{session_id}/evaluation", response_model=SessionEvaluationResponse)
    def get_session_evaluation(session_id: str, request: Request) -> SessionEvaluationResponse:
        return session_evaluation(state_for(request), session_id)

    @app.get("/sessions/{session_id}/corrections", response_model=list[CorrectionRecord])
    def get_corrections(session_id: str, request: Request) -> list[CorrectionRecord]:
        state = state_for(request)
        session_or_404(state, session_id)
        return [CorrectionRecord.model_validate(row) for row in state.database.corrections(session_id)]

    @app.get("/sessions/{session_id}/audit", response_model=list[AuditEvent])
    def get_audit_events(session_id: str, request: Request) -> list[AuditEvent]:
        state = state_for(request)
        session_or_404(state, session_id)
        return [AuditEvent.model_validate(row) for row in state.database.audit_events(session_id)]

    @app.delete("/sessions/{session_id}", response_model=DeletionResponse)
    def delete_session(session_id: str, request: Request) -> DeletionResponse:
        state = state_for(request)
        session_or_404(state, session_id)
        counts = state.database.deletion_counts(session_id)
        directory = session_directory(state.runtime, session_id)
        file_count = sum(1 for path in directory.rglob("*") if path.is_file()) if directory.exists() else 0
        if directory.exists():
            shutil.rmtree(directory)
        removed = not directory.exists()
        if not removed:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Session storage could not be removed")
        state.database.delete_session(session_id)
        return DeletionResponse(
            session_id=session_id,
            deleted=True,
            deleted_document_count=counts["documents"],
            deleted_file_count=file_count,
            deleted_profile_version_count=counts["profile_versions"],
            deleted_correction_count=counts["corrections"],
            deleted_audit_event_count=counts["audit_events"],
            runtime_directory_removed=removed,
        )

    @app.get("/dev/reset/status")
    def development_reset_status(request: Request) -> dict[str, bool]:
        return {"enabled": state_for(request).dev_reset_enabled}

    @app.delete("/dev/reset")
    def development_reset(request: Request) -> dict[str, object]:
        state = state_for(request)
        if not state.dev_reset_enabled:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
        if not state.dev_reset_path_explicit:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Development reset requires an explicit absolute REALDOOR_RUNTIME_PATH.",
            )
        try:
            validate_dev_reset_path(state.runtime, state.paths)
        except RuntimeError as error:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Development reset refused because the runtime path is unsafe.",
            ) from error
        removed_sessions = 0
        if state.runtime.sessions.exists():
            removed_sessions = sum(
                1 for path in state.runtime.sessions.iterdir() if path.is_dir()
            )
            shutil.rmtree(state.runtime.sessions)
        for known_file in (state.runtime.database,):
            known_file.unlink(missing_ok=True)
        state.runtime.sessions.mkdir(parents=True, exist_ok=True)
        state.database.initialize()
        return {"reset": True, "removed_session_count": removed_sessions}

    return app


app = create_app()
