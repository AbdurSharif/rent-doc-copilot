import json
from pathlib import Path
from unittest.mock import mock_open, patch

import pytest

from backend.app.services.rules import load_rule_corpus
from backend.tests.helpers import organizer_pack_path


PACK_PATH = organizer_pack_path()


def test_rule_corpus_preserves_required_citation_metadata() -> None:
    corpus = load_rule_corpus(PACK_PATH / "rules" / "rule_corpus.jsonl")
    citation = corpus.citation("HUD-MTSP-002")
    assert citation.authority == "official_hud"
    assert citation.effective_date.isoformat() == "2026-05-01"
    assert citation.source_locator == "PDF page 130"
    assert len(corpus.rules) == 11


def test_duplicate_rule_ids_are_rejected() -> None:
    record = {
        "rule_id": "DUP-1", "authority": "hackathon_simulation", "effective_date": "2026-07-18",
        "text": "First", "source_locator": "test",
    }
    content = json.dumps(record) + "\n" + json.dumps(record) + "\n"
    with patch.object(Path, "open", mock_open(read_data=content)):
        with pytest.raises(ValueError, match="Duplicate rule_id"):
            load_rule_corpus(Path("in-memory-rules.jsonl"))
