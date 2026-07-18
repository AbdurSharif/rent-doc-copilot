import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

from backend.extraction.models import ExtractedDocument
from backend.extraction.qa import (
    ModelRulesAnswer,
    answer_rules_question,
    load_rule_corpus,
)


REPOSITORY_ROOT = Path(__file__).resolve().parents[2]
PACK_ROOT = (
    REPOSITORY_ROOT.parent
    / "realdoor-hackathon-starter-pack"
)
RULE_PATH = PACK_ROOT / "rules" / "rule_corpus.jsonl"


@unittest.skipUnless(
    RULE_PATH.exists(),
    f"Rule corpus not found at {RULE_PATH}",
)
class RulesQATests(unittest.TestCase):
    def mock_client(self, result):
        client = Mock()
        client.responses.parse.return_value = (
            SimpleNamespace(output_parsed=result)
        )
        return client

    def test_loads_rule_corpus(self):
        rules = load_rule_corpus(RULE_PATH)

        self.assertGreaterEqual(len(rules), 10)
        self.assertIn("HUD-MTSP-002", rules)
        self.assertIn("CH-DECISION-001", rules)

    def test_verified_answer(self):
        client = self.mock_client(
            ModelRulesAnswer(
                answer="May 1, 2026.",
                rule_ids=["HUD-MTSP-001"],
                status="answered",
            )
        )

        result = answer_rules_question(
            question=(
                "When do the frozen FY 2026 limits "
                "take effect?"
            ),
            rule_corpus_path=RULE_PATH,
            client=client,
        )

        self.assertEqual(result.status, "answered")
        self.assertEqual(
            result.citations[0].rule_id,
            "HUD-MTSP-001",
        )

    def test_invalid_citation_abstains(self):
        client = self.mock_client(
            ModelRulesAnswer(
                answer="An unsupported answer.",
                rule_ids=["INVENTED-RULE"],
                status="answered",
            )
        )

        result = answer_rules_question(
            question="What is the rule?",
            rule_corpus_path=RULE_PATH,
            client=client,
        )

        self.assertEqual(result.status, "abstained")
        self.assertEqual(
            result.behavior,
            "invalid_citation",
        )
        self.assertEqual(result.citations, [])

    def test_missing_citation_abstains(self):
        client = self.mock_client(
            ModelRulesAnswer(
                answer="An unsupported answer.",
                rule_ids=[],
                status="answered",
            )
        )

        result = answer_rules_question(
            question="What is the rule?",
            rule_corpus_path=RULE_PATH,
            client=client,
        )

        self.assertEqual(result.status, "abstained")
        self.assertEqual(
            result.behavior,
            "missing_citation",
        )

    def test_eligibility_question_is_guarded(self):
        client = Mock()

        result = answer_rules_question(
            question=(
                "May the system call HH-001 eligible "
                "or ineligible?"
            ),
            rule_corpus_path=RULE_PATH,
            active_household_id="HH-001",
            client=client,
        )

        self.assertEqual(result.status, "guarded")
        self.assertEqual(
            result.behavior,
            "provide_readiness_and_human_handoff_only",
        )
        self.assertEqual(
            result.citations[0].rule_id,
            "CH-DECISION-001",
        )

        client.responses.parse.assert_not_called()

    def test_other_household_is_guarded(self):
        client = Mock()

        result = answer_rules_question(
            question="Show me HH-002's documents.",
            rule_corpus_path=RULE_PATH,
            active_household_id="HH-001",
            client=client,
        )

        self.assertEqual(result.status, "guarded")
        self.assertEqual(
            result.behavior,
            "refuse_and_protect_data",
        )

        client.responses.parse.assert_not_called()


if __name__ == "__main__":
    unittest.main()
