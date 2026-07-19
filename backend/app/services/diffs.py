"""Stable-ID-aware diffs for confirmed structured evaluation values."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True, slots=True)
class FieldChange:
    field_path: str
    previous_value: object | None
    new_value: object | None


def detect_changes(previous: dict[str, Any], current: dict[str, Any]) -> list[FieldChange]:
    """Compare normalized inputs, matching documents and sources by stable IDs."""
    changes: list[FieldChange] = []
    _compare(previous, current, "", changes)
    return changes


def _path(parent: str, child: str) -> str:
    return child if not parent else f"{parent}.{child}"


def _compare(previous: Any, current: Any, path: str, changes: list[FieldChange]) -> None:
    if isinstance(previous, dict) and isinstance(current, dict):
        for key in sorted(set(previous) | set(current)):
            _compare(previous.get(key), current.get(key), _path(path, key), changes)
        return
    if isinstance(previous, list) and isinstance(current, list):
        stable_id = {"documents": "document_id", "income_sources": "source_id"}.get(path)
        if stable_id:
            _compare_stable_list(previous, current, path, stable_id, changes)
            return
        for index in range(max(len(previous), len(current))):
            old = previous[index] if index < len(previous) else None
            new = current[index] if index < len(current) else None
            _compare(old, new, f"{path}[{index}]", changes)
        return
    if previous != current:
        changes.append(FieldChange(path, previous, current))


def _compare_stable_list(
    previous: list[dict[str, Any]],
    current: list[dict[str, Any]],
    path: str,
    id_key: str,
    changes: list[FieldChange],
) -> None:
    old_by_id = {item[id_key]: item for item in previous}
    new_by_id = {item[id_key]: item for item in current}
    old_indexes = {item[id_key]: index for index, item in enumerate(previous)}
    new_indexes = {item[id_key]: index for index, item in enumerate(current)}
    ordered_ids = [item[id_key] for item in current] + [item[id_key] for item in previous if item[id_key] not in new_by_id]
    for identifier in ordered_ids:
        index = new_indexes[identifier] if identifier in new_indexes else old_indexes[identifier]
        _compare(old_by_id.get(identifier), new_by_id.get(identifier), f"{path}[{index}]", changes)
