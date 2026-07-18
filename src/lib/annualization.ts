import { MTSP_2026, CHALLENGE } from "@/config/challenge";
import type { ComparisonEnum } from "@/data/scenarios";

export type Frequency = "hourly" | "weekly" | "biweekly" | "semimonthly" | "monthly" | "annual";

export interface IncomeSource {
  label: string;
  amount: number;
  frequency: Frequency;
  hoursPerWeek?: number;
  documentId: string;
  page: number;
  confirmed: boolean;
}

export interface CalculationStep {
  label: string;
  formula: string;
  subtotal: number;
  documentId: string;
  page: number;
}

export interface IncomeCalculation {
  sources: IncomeSource[];
  steps: CalculationStep[];
  totalAnnualized: number;
  computedAt: string;
  unableToCalculate?: string;
}

const MULTIPLIER: Record<Exclude<Frequency, "hourly">, number> = {
  weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12, annual: 1,
};

export function annualize(source: IncomeSource): CalculationStep {
  if (source.frequency === "hourly") {
    const hours = source.hoursPerWeek ?? 0;
    const subtotal = round2(source.amount * hours * 52);
    return {
      label: source.label,
      formula: `$${source.amount.toFixed(2)}/hr × ${hours} hrs/wk × 52 = $${subtotal.toLocaleString()}`,
      subtotal, documentId: source.documentId, page: source.page,
    };
  }
  const mult = MULTIPLIER[source.frequency];
  const subtotal = round2(source.amount * mult);
  return {
    label: source.label,
    formula: `$${source.amount.toLocaleString()} × ${mult} (${source.frequency}) = $${subtotal.toLocaleString()}`,
    subtotal, documentId: source.documentId, page: source.page,
  };
}

export function calculateIncome(sources: IncomeSource[]): IncomeCalculation {
  const confirmed = sources.filter((s) => s.confirmed);
  if (confirmed.length === 0) {
    return {
      sources, steps: [], totalAnnualized: 0, computedAt: new Date().toISOString(),
      unableToCalculate: "No confirmed income sources with cited evidence.",
    };
  }
  const steps = confirmed.map(annualize);
  const totalAnnualized = round2(steps.reduce((a, s) => a + s.subtotal, 0));
  return { sources, steps, totalAnnualized, computedAt: new Date().toISOString() };
}

function round2(n: number) { return Math.round(n * 100) / 100; }

export interface ThresholdComparison {
  householdSize: number;
  annualizedIncome: number;
  threshold: number | null;
  comparison: ComparisonEnum;
  ruleYear: number;
  effectiveDate: string;
  hudArea: string;
  sourcePage: number;
  sourceUrl: string;
  eligibilityDecisionMade: false;
}

export function compareToThreshold(
  householdSize: number, annualizedIncome: number, unableReason?: string,
): ThresholdComparison {
  const base = {
    householdSize, annualizedIncome, ruleYear: CHALLENGE.thresholdRuleYear,
    effectiveDate: CHALLENGE.thresholdEffectiveDate, hudArea: CHALLENGE.thresholdGeography,
    sourcePage: CHALLENGE.thresholdSourcePage, sourceUrl: CHALLENGE.thresholdSourceUrl,
    eligibilityDecisionMade: false as const,
  };
  if (unableReason) return { ...base, threshold: null, comparison: "unable_to_calculate" };
  const row = MTSP_2026[householdSize];
  if (!row) return { ...base, threshold: null, comparison: "no_frozen_threshold" };
  return {
    ...base, threshold: row.ami60,
    comparison: annualizedIncome <= row.ami60 ? "below_or_equal" : "above",
  };
}

export const COMPARISON_LABEL: Record<ComparisonEnum, string> = {
  below_or_equal: "The calculated amount is less than or equal to the frozen threshold.",
  above: "The calculated amount is greater than the frozen threshold.",
  no_frozen_threshold: "No frozen threshold is supplied for this household size.",
  unable_to_calculate: "The calculation cannot be completed from confirmed evidence.",
};
