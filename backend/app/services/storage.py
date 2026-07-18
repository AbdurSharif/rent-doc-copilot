"""Safe project-local temporary PDF storage."""

from __future__ import annotations

from hashlib import sha256
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile, status

from backend.app.config import RuntimePaths


CHUNK_SIZE = 64 * 1024


def session_directory(paths: RuntimePaths, session_id: str) -> Path:
    """Return a UUID-validated path that cannot traverse the runtime root."""
    try:
        normalized = str(UUID(session_id))
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found") from error
    if normalized != session_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    return paths.sessions / normalized


def create_session_directory(paths: RuntimePaths, session_id: str) -> Path:
    """Create the isolated runtime directory for an already-created session."""
    directory = session_directory(paths, session_id)
    (directory / "documents").mkdir(parents=True, exist_ok=False)
    return directory


async def store_pdf(
    upload: UploadFile,
    *,
    paths: RuntimePaths,
    session_id: str,
    maximum_bytes: int,
) -> tuple[str, str, int, str, str]:
    """Stream one validated PDF to a generated filename and return safe metadata."""
    original_filename = Path(upload.filename or "").name
    if not original_filename or Path(original_filename).suffix.lower() != ".pdf":
        raise HTTPException(status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="Only PDF files are accepted")
    if upload.content_type != "application/pdf":
        raise HTTPException(status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="PDF MIME type is required")

    document_id = str(uuid4())
    stored_filename = f"{uuid4()}.pdf"
    documents_directory = session_directory(paths, session_id) / "documents"
    target = documents_directory / stored_filename
    digest = sha256()
    total = 0
    try:
        with target.open("xb") as handle:
            while chunk := await upload.read(CHUNK_SIZE):
                total += len(chunk)
                if total > maximum_bytes:
                    raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail="File exceeds upload size limit")
                digest.update(chunk)
                handle.write(chunk)
    except Exception:
        target.unlink(missing_ok=True)
        raise
    finally:
        await upload.close()

    if total == 0:
        target.unlink(missing_ok=True)
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Empty files are not accepted")
    return document_id, original_filename, total, digest.hexdigest(), stored_filename
