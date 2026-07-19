"""Configuration and immutable organizer-pack paths."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


class PackConfigurationError(RuntimeError):
    """Raised when the required organizer pack cannot be loaded."""


@dataclass(frozen=True, slots=True)
class PackPaths:
    """Validated paths to the read-only organizer-pack inputs."""

    root: Path
    rules: Path
    thresholds: Path
    qa_gold: Path


@dataclass(frozen=True, slots=True)
class RuntimePaths:
    """Project-local mutable storage, separated from the organizer pack."""

    root: Path
    sessions: Path
    database: Path


def load_pack_paths(pack_path: str | Path | None = None) -> PackPaths:
    """Resolve and validate the organizer pack without writing to it."""
    configured_path = str(pack_path) if pack_path is not None else os.getenv("REALDOOR_PACK_PATH")
    if not configured_path:
        raise PackConfigurationError(
            "REALDOOR_PACK_PATH is required. Set it to the absolute path of "
            "realdoor-hackathon-starter-pack."
        )

    root = Path(configured_path).expanduser()
    if not root.is_absolute():
        raise PackConfigurationError(
            "REALDOOR_PACK_PATH must be an absolute path; received: "
            f"{configured_path!r}."
        )
    if not root.is_dir():
        raise PackConfigurationError(
            "REALDOOR_PACK_PATH does not point to a readable organizer-pack directory: "
            f"{root}"
        )

    rules = root / "rules" / "rule_corpus.jsonl"
    thresholds = root / "data" / "mtsp_2026_boston_cambridge_quincy.csv"
    qa_gold = root / "evaluation" / "qa_gold.jsonl"
    missing = [str(path) for path in (rules, thresholds, qa_gold) if not path.is_file()]
    if missing:
        raise PackConfigurationError(
            "REALDOOR_PACK_PATH is not a valid organizer pack. Missing required file(s): "
            + ", ".join(missing)
        )
    return PackPaths(root=root, rules=rules, thresholds=thresholds, qa_gold=qa_gold)


def project_root() -> Path:
    """Return the repository root without depending on the working directory."""
    return Path(__file__).resolve().parents[2]


def load_runtime_paths(runtime_path: str | Path | None = None) -> RuntimePaths:
    """Resolve and create the mutable project-local runtime directories."""
    configured_path = str(runtime_path) if runtime_path is not None else os.getenv("REALDOOR_RUNTIME_PATH")
    root = Path(configured_path).expanduser() if configured_path else project_root() / ".runtime"
    if not root.is_absolute():
        raise RuntimeError(f"REALDOOR_RUNTIME_PATH must be an absolute path; received: {str(root)!r}.")
    root.mkdir(parents=True, exist_ok=True)
    sessions = root / "sessions"
    sessions.mkdir(parents=True, exist_ok=True)
    return RuntimePaths(root=root, sessions=sessions, database=root / "realdoor.sqlite3")


def load_max_upload_bytes(value: int | None = None) -> int:
    """Return a positive upload limit, defaulting to 10 MB."""
    raw_value = str(value) if value is not None else os.getenv("REALDOOR_MAX_UPLOAD_BYTES", "10485760")
    try:
        limit = int(raw_value)
    except ValueError as error:
        raise RuntimeError("REALDOOR_MAX_UPLOAD_BYTES must be a positive integer.") from error
    if limit <= 0:
        raise RuntimeError("REALDOOR_MAX_UPLOAD_BYTES must be a positive integer.")
    return limit


def load_allowed_origins(value: str | None = None) -> list[str]:
    """Load explicit local-development CORS origins without wildcard credentials."""
    raw_value = value if value is not None else os.getenv(
        "REALDOOR_ALLOWED_ORIGINS",
        "http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000,http://127.0.0.1:5173",
    )
    origins = [origin.strip() for origin in raw_value.split(",") if origin.strip()]
    if "*" in origins:
        raise RuntimeError("REALDOOR_ALLOWED_ORIGINS must not contain '*' when credentials are enabled.")
    return origins


def load_dev_reset_enabled(value: bool | None = None) -> bool:
    """Require an explicit opt-in before exposing destructive local reset."""
    if value is not None:
        return value
    return os.getenv("REALDOOR_ENABLE_DEV_RESET", "").strip().lower() == "true"


def validate_dev_reset_path(runtime: RuntimePaths, pack: PackPaths) -> None:
    """Refuse reset when the configured runtime root could affect valuable paths."""
    root = runtime.root.resolve()
    forbidden = {
        Path("/").resolve(),
        Path.home().resolve(),
        project_root().resolve(),
        pack.root.resolve(),
    }
    if (
        root in forbidden
        or root.name == "organizer-pack"
        or root.is_relative_to(pack.root.resolve())
    ):
        raise RuntimeError("REALDOOR_RUNTIME_PATH is not safe for development reset.")
    if not root.is_absolute():
        raise RuntimeError("REALDOOR_RUNTIME_PATH must be absolute for development reset.")
