from __future__ import annotations

from backend.app.services.diffs import FieldChange, detect_changes


def test_new_item_in_current_stable_list_uses_its_current_index() -> None:
    previous = {"documents": [{"document_id": "doc-1", "document_type": "pay_stub"}]}
    added = {"document_id": "doc-2", "document_type": "benefit_letter"}
    current = {"documents": [*previous["documents"], added]}

    assert detect_changes(previous, current) == [
        FieldChange(field_path="documents[1]", previous_value=None, new_value=added),
    ]
