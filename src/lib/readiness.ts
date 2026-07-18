import type { ReadinessStatus } from "@/data/scenarios";

export interface ReadinessIssue {
  reasonCode?: string;
  explanation: string;
  affectedDocumentId?: string;
  affectedField?: string;
  citation?: string;
  suggestedAction?: string;
  ruleId?: string;
}

export interface ReadinessResult {
  status: ReadinessStatus;
  reasons: ReadinessIssue[];
  humanReviewRequired: true;
  eligibilityDecisionMade: false;
}

export const REASON_LABELS: Record<string, string> = {
  PAY_STUB_TOTAL_CONFLICT: "Pay stub displayed gross total does not reconcile with listed pay components.",
  GIG_INCOME_UNCORROBORATED: "Gig income requires an independent corroborating document.",
  EMPLOYMENT_LETTER_EXPIRED: "Employment letter is outside the 60-day simulation currentness window.",
};

export function makeReadiness(
  status: ReadinessStatus, reasons: ReadinessIssue[] = [],
): ReadinessResult {
  return { status, reasons, humanReviewRequired: true, eligibilityDecisionMade: false };
}
