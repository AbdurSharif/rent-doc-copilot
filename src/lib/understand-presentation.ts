import type {
  Citation,
  EvaluationResponse,
  SessionEvaluationResponse,
  StoredDocument,
} from "@/services/realdoor-api";
import { friendlyDocumentLabel } from "./review-presentation";

export function documentLabelForSource(
  sourceId: string,
  documents: StoredDocument[],
  evaluationInput?: SessionEvaluationResponse["input"],
): string {
  const document = documents.find((candidate) => candidate.document_id === sourceId);
  const inputDocument = evaluationInput?.documents.find(
    (candidate) => candidate.document_id === sourceId,
  );
  return document
    ? friendlyDocumentLabel(document, [], inputDocument?.document_date)
    : "Confirmed income document";
}

export function calculationStatusLabel(
  action: EvaluationResponse["calculation_steps"][number]["action"],
) {
  const labels = {
    annualized: "Used in income calculation",
    duplicate_not_summed: "Supporting record — not added twice",
    excluded_unconfirmed: "Not included — confirmation needed",
    excluded_conflicting: "Not included — values need review",
  };
  return labels[action];
}

export function frequencyLabel(frequency: string): string {
  const labels: Record<string, string> = {
    weekly: "every week",
    biweekly: "every two weeks",
    semimonthly: "twice a month",
    monthly: "every month",
    annually: "per year",
    yearly: "per year",
    hourly: "per hour",
  };
  return labels[frequency.toLowerCase()] ?? frequency.replace(/_/g, " ");
}

export function citationPresentation(citation: Citation) {
  const known: Record<string, { title: string; summary: string }> = {
    "HUD-MTSP-001": {
      title: "HUD FY 2026 Income Limits",
      summary:
        "Provides the FY 2026 income limit used for the selected household size and Boston-Cambridge-Quincy area.",
    },
    "HUD-MTSP-002": {
      title: "HUD FY 2026 Income Limits",
      summary:
        "Provides the FY 2026 60% income limit for the selected household size and Boston-Cambridge-Quincy area.",
    },
    "CH-INCOME-001": {
      title: "Challenge income-calculation convention",
      summary:
        "Explains how confirmed recurring income is annualized and how duplicate records avoid double-counting.",
    },
    "CH-READINESS-001": {
      title: "Challenge readiness-review convention",
      summary:
        "Explains how document completeness, currentness, consistency, and source evidence are reviewed separately.",
    },
  };
  const fallback = {
    title: citation.authority === "official" ? "Official source" : "Challenge rule",
    summary: "Provides a cited rule used in this calculation or explanation.",
  };
  return {
    ...(known[citation.rule_id] ?? fallback),
    category:
      citation.authority === "official" || citation.authority.toLowerCase().includes("hud")
        ? "Official HUD source"
        : "Hackathon simulation rule",
  };
}

export function thresholdDifference(annualized: string, threshold: string | null): number | null {
  if (threshold == null) return null;
  const income = Number(annualized);
  const limit = Number(threshold);
  return Number.isFinite(income) && Number.isFinite(limit) ? Math.abs(limit - income) : null;
}
