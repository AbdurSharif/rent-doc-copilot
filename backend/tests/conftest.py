from __future__ import annotations

from pathlib import Path
import tempfile

import pytest
from fastapi.testclient import TestClient

from backend.app.main import create_app
from backend.tests.helpers import organizer_pack_path


PACK_PATH = organizer_pack_path()


@pytest.fixture()
def client() -> TestClient:
    with TestClient(create_app(str(PACK_PATH))) as test_client:
        yield test_client


@pytest.fixture()
def session_client() -> tuple[TestClient, Path]:
    runtime_root = Path.cwd() / ".runtime"
    runtime_root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=runtime_root, prefix="realdoor-test-") as runtime_dir:
        with TestClient(create_app(str(PACK_PATH), runtime_path=runtime_dir)) as test_client:
            yield test_client, Path(runtime_dir)


@pytest.fixture()
def tiny_upload_client() -> tuple[TestClient, Path]:
    runtime_root = Path.cwd() / ".runtime"
    runtime_root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=runtime_root, prefix="realdoor-test-") as runtime_dir:
        with TestClient(create_app(str(PACK_PATH), runtime_path=runtime_dir, max_upload_bytes=5)) as test_client:
            yield test_client, Path(runtime_dir)


@pytest.fixture()
def dev_reset_client() -> tuple[TestClient, Path]:
    runtime_root = Path.cwd() / ".runtime"
    runtime_root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=runtime_root, prefix="realdoor-reset-test-") as runtime_dir:
        with TestClient(
            create_app(
                str(PACK_PATH),
                runtime_path=runtime_dir,
                enable_dev_reset=True,
            )
        ) as test_client:
            yield test_client, Path(runtime_dir)


@pytest.fixture()
def hh001_payload() -> dict[str, object]:
    return {
        "household_size": 1,
        "required_document_types": ["application_summary", "pay_stub", "employment_letter"],
        "documents": [
            {"document_id": "app-1", "document_type": "application_summary", "document_date": "2026-07-10", "confirmed": True},
            {"document_id": "stub-1", "document_type": "pay_stub", "document_date": "2026-06-27", "confirmed": True},
            {"document_id": "letter-1", "document_type": "employment_letter", "document_date": "2026-07-06", "confirmed": True},
        ],
        "income_sources": [
            {
                "source_id": "stub-1",
                "source_type": "wages",
                "amount": "2166.00",
                "frequency": "biweekly",
                "confirmed": True,
                "person_name": "Mara North",
                "employer_name": "Lantern Works",
                "regular_hours": "76",
                "hourly_rate": "28.50",
                "stated_gross_pay": "2166.00",
                "income_period_start": "2026-06-10",
                "income_period_end": "2026-06-23",
            },
            {
                "source_id": "stub-2",
                "source_type": "wages",
                "amount": "2166.00",
                "frequency": "biweekly",
                "confirmed": True,
                "person_name": "Mara North",
                "employer_name": "Lantern Works",
                "regular_hours": "76",
                "hourly_rate": "28.50",
                "stated_gross_pay": "2166.00",
                "income_period_start": "2026-06-03",
                "income_period_end": "2026-06-16",
            },
        ],
    }
