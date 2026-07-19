import { describe, expect, it } from "vitest";
import type { Citation, EvaluationResponse, StoredDocument } from "@/services/realdoor-api";
import {
  calculationStatusLabel,
  citationPresentation,
  documentLabelForSource,
} from "./understand-presentation";

const document: StoredDocument = {
  document_id: "5a45a90f-0a10-4bf5-9080-000000000001",
  original_filename: "pay.pdf",
  document_type: "pay_stub",
  mime_type: "application/pdf",
  size_bytes: 10,
  sha256: "one",
  uploaded_at: "2026-07-19T00:00:00Z",
};

describe("income and rules presentation", () => {
  it("describes duplicate records as supporting evidence without changing backend totals", () => {
    const evaluation = {
      annualized_income: "56316",
      calculation_steps: [
        {
          source_id: document.document_id,
          action: "annualized",
          amount: "2166",
          frequency: "biweekly",
          multiplier: 26,
          annualized_amount: "56316",
          detail: "backend detail",
        },
        {
          source_id: "second",
          action: "duplicate_not_summed",
          amount: "2166",
          frequency: "biweekly",
          multiplier: null,
          annualized_amount: null,
          detail: "backend detail",
        },
      ],
    } as Pick<EvaluationResponse, "annualized_income" | "calculation_steps">;
    expect(calculationStatusLabel(evaluation.calculation_steps[0].action)).toBe(
      "Used in income calculation",
    );
    expect(calculationStatusLabel(evaluation.calculation_steps[1].action)).toBe(
      "Supporting record — not added twice",
    );
    expect(evaluation.annualized_income).toBe("56316");
    expect(evaluation.calculation_steps[1].annualized_amount).toBeNull();
  });

  it("uses a friendly document label instead of a source UUID", () => {
    const label = documentLabelForSource(document.document_id, [document], {
      household_size: 1,
      required_document_types: [],
      income_sources: [],
      documents: [
        {
          document_id: document.document_id,
          document_type: "pay_stub",
          document_date: "2026-06-26",
          confirmed: true,
        },
      ],
    });
    expect(label).toBe("Pay stub — June 26, 2026");
    expect(label).not.toContain(document.document_id);
  });

  it("keeps source metadata while presenting friendly source names", () => {
    const citation: Citation = {
      rule_id: "HUD-MTSP-002",
      authority: "official",
      effective_date: "2026-05-01",
      source_locator: "PDF page 130",
      text: "Full frozen rule text",
      source_url: "https://example.test/hud.pdf",
    };
    expect(citationPresentation(citation)).toMatchObject({
      title: "HUD FY 2026 Income Limits",
      category: "Official HUD source",
    });
    expect(citation).toMatchObject({
      rule_id: "HUD-MTSP-002",
      effective_date: "2026-05-01",
      source_locator: "PDF page 130",
      source_url: "https://example.test/hud.pdf",
    });
  });

  it("does not turn calculation statuses into outcome claims", () => {
    const labels = [
      calculationStatusLabel("annualized"),
      calculationStatusLabel("duplicate_not_summed"),
    ].join(" ");
    expect(labels).not.toMatch(/\b(eligible|ineligible|approved|denied|accepted|priority)\b/i);
  });
});
