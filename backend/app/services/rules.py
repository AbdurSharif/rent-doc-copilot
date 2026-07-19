"""Read-only loading of organizer rule citations."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from backend.app.models import Citation


@dataclass(frozen=True, slots=True)
class RuleCorpus:
    rules: dict[str, dict[str, object]]

    def citation(self, rule_id: str) -> Citation:
        """Return one exact citation from the frozen rule corpus."""
        try:
            rule = self.rules[rule_id]
        except KeyError as error:
            raise KeyError(f"Unknown organizer rule_id: {rule_id}") from error
        effective_date = rule["effective_date"]
        return Citation(
            rule_id=str(rule["rule_id"]),
            authority=str(rule["authority"]),
            effective_date=date.fromisoformat(str(effective_date)) if effective_date else None,
            source_locator=str(rule["source_locator"]),
            text=str(rule["text"]),
            source_url=str(rule["source_url"]) if rule.get("source_url") else None,
        )

    def citations(self, rule_ids: list[str]) -> list[Citation]:
        return [self.citation(rule_id) for rule_id in dict.fromkeys(rule_ids)]


def load_rule_corpus(path: str | Path) -> RuleCorpus:
    """Load JSONL rules keyed by unique rule_id while preserving metadata."""
    rules: dict[str, dict[str, object]] = {}
    with Path(path).open(encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, start=1):
            if not line.strip():
                continue
            row = json.loads(line)
            required = {"rule_id", "authority", "effective_date", "source_locator", "text"}
            missing = required - set(row)
            if missing:
                raise ValueError(
                    f"Rule corpus line {line_number} is missing fields: {', '.join(sorted(missing))}"
                )
            rule_id = row["rule_id"]
            if not isinstance(rule_id, str) or not rule_id:
                raise ValueError(f"Rule corpus line {line_number} has an invalid rule_id")
            if rule_id in rules:
                raise ValueError(f"Duplicate rule_id: {rule_id}")
            rules[rule_id] = row
    return RuleCorpus(rules=rules)
