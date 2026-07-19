"""Test-only configuration helpers without committed local paths."""

from __future__ import annotations

import os
from pathlib import Path


def organizer_pack_path() -> Path:
    """Use the environment or the ignored local .env used by this workspace."""
    configured = os.getenv("REALDOOR_PACK_PATH")
    if configured:
        return Path(configured)
    env_file = Path(__file__).resolve().parents[2] / ".env"
    if env_file.is_file():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            if line.startswith("REALDOOR_PACK_PATH="):
                return Path(line.partition("=")[2])
    raise RuntimeError("Set REALDOOR_PACK_PATH before running tests.")
