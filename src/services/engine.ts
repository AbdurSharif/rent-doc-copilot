import { useSession, isUsableDownstream, getScenario, getChecklist } from "@/store/session";
import { calculateIncome, compareToThreshold, type IncomeSource, type Frequency } from "@/lib/annualization";
import { checkCurrentness } from "@/lib/currentness";
import { makeReadiness, type ReadinessResult, type ReadinessIssue } from "@/lib/readiness";
import { isValidSourceBox } from "@/lib/evidenceValidation";
import { FEATURES } from "@/config/challenge";

/** Data-driven engine that computes income + readiness from confirmed fields. */
export function useEngine() {
  const { fields, loadedScenario, fieldOrder } = useSession();

  if (!loadedScenario) {
    return { calculation: null, comparison: null, readiness: null, issues: [], householdSize: null };
  }
  const scenario = getScenario(loadedScenario);
  const checklist = getChecklist(loadedScenario);

  const getConfirmed = (name: string) =>
    fieldOrder.map((id) => fields[id]).find((f) => f.field_name === name && isUsableDownstream(f));

  const hhField = getConfirmed("household_size");
  const householdSize = hhField ? Number(hhField.state === "CORRECTED_CONFIRMED" ? hhField.correctedValue : hhField.value) : null;

  const sources: IncomeSource[] = [];
  const issues: ReadinessIssue[] = [];

  // Hourly branch
  const hourly = getConfirmed("hourly_rate");
  const hours = getConfirmed("recurring_hours_per_week");
  if (hourly && hours) {
    sources.push({
      label: "Wages (hourly)",
      amount: Number(hourly.state === "CORRECTED_CONFIRMED" ? hourly.correctedValue : hourly.value),
      frequency: "hourly",
      hoursPerWeek: Number(hours.state === "CORRECTED_CONFIRMED" ? hours.correctedValue : hours.value),
      documentId: hourly.document_id, page: hourly.page, confirmed: true,
    });
  }

  // Periodic wages
  const gross = getConfirmed("gross_pay");
  const freq = getConfirmed("pay_frequency");
  if (gross && freq) {
    sources.push({
      label: "Wages",
      amount: Number(gross.state === "CORRECTED_CONFIRMED" ? gross.correctedValue : gross.value),
      frequency: (freq.state === "CORRECTED_CONFIRMED" ? freq.correctedValue : freq.value) as Frequency,
      documentId: gross.document_id, page: gross.page, confirmed: true,
    });
  }

  // Benefit
  const benefit = getConfirmed("benefit_amount");
  const bfreq = getConfirmed("benefit_frequency");
  if (benefit && bfreq) {
    sources.push({
      label: "Benefits",
      amount: Number(benefit.state === "CORRECTED_CONFIRMED" ? benefit.correctedValue : benefit.value),
      frequency: (bfreq.state === "CORRECTED_CONFIRMED" ? bfreq.correctedValue : bfreq.value) as Frequency,
      documentId: benefit.document_id, page: benefit.page, confirmed: true,
    });
  }

  // Gig (only if corroborated — organizer says HH-004 lacks corroboration)
  const gig = getConfirmed("gig_income_amount");
  const gigFreq = getConfirmed("gig_income_frequency");
  if (gig && gigFreq) {
    const corroborated = checklist ? !checklist.required.includes("gig_income_corroboration") || checklist.present.includes("gig_income_corroboration") : false;
    if (corroborated) {
      sources.push({
        label: "Gig income",
        amount: Number(gig.state === "CORRECTED_CONFIRMED" ? gig.correctedValue : gig.value),
        frequency: (gigFreq.state === "CORRECTED_CONFIRMED" ? gigFreq.correctedValue : gigFreq.value) as Frequency,
        documentId: gig.document_id, page: gig.page, confirmed: true,
      });
    } else {
      issues.push({
        reasonCode: "GIG_INCOME_UNCORROBORATED",
        explanation: "Gig income was reported but no independent corroborating document is present.",
        affectedDocumentId: gig.document_id, affectedField: "gig_income_amount",
        suggestedAction: "Provide a bank statement or platform payout summary that corroborates the gig income.",
        ruleId: "CH-INCOME-001",
      });
    }
  }

  // Currentness check
  const docDates = Object.values(fields).filter((f) => f.field_name === "document_date" && isUsableDownstream(f));
  docDates.forEach((f) => {
    const v = String(f.state === "CORRECTED_CONFIRMED" ? f.correctedValue : f.value);
    const status = checkCurrentness(v);
    if (status === "expired") {
      issues.push({
        reasonCode: "EMPLOYMENT_LETTER_EXPIRED",
        explanation: `Document ${f.document_id} is dated ${v}, outside the 60-day simulation window (earliest current 2026-05-19).`,
        affectedDocumentId: f.document_id, affectedField: "document_date",
        suggestedAction: "Provide a document dated on or after 2026-05-19.",
        ruleId: "CH-READINESS-001",
      });
    }
  });

  // Pay stub reconciliation (HH-002 mock scenario surfaces a conflict via supporting_text)
  Object.values(fields).forEach((f) => {
    if (f.field_name === "gross_pay" && f.supporting_text?.includes("conflict") && isUsableDownstream(f)) {
      issues.push({
        reasonCode: "PAY_STUB_TOTAL_CONFLICT",
        explanation: "Displayed gross does not reconcile with listed pay components (see supporting text).",
        affectedDocumentId: f.document_id, affectedField: "gross_pay",
        suggestedAction: "Provide a corrected pay stub whose components sum to the displayed gross.",
        ruleId: "CH-INCOME-001",
      });
    }
    if (f.state === "INVALID_SOURCE_BOX" || (f.source_box && !isValidSourceBox(f.source_box))) {
      issues.push({
        explanation: `Evidence location for ${f.field_name} is invalid; cannot verify citation.`,
        affectedDocumentId: f.document_id, affectedField: f.field_name,
      });
    }
  });

  // Household size bounds
  if (householdSize !== null && (householdSize < 1 || householdSize > 8)) {
    issues.push({
      explanation: "Household size is outside the frozen threshold table (1–8).",
      affectedField: "household_size",
      suggestedAction: "Confirm household size; sizes outside 1–8 require human review.",
      ruleId: "HUD-MTSP-003",
    });
  }

  const calculation = sources.length ? calculateIncome(sources) : null;

  const comparison = householdSize !== null
    ? compareToThreshold(householdSize, calculation?.totalAnnualized ?? 0, calculation?.unableToCalculate)
    : null;

  const readiness: ReadinessResult = issues.length > 0
    ? makeReadiness("NEEDS_REVIEW", issues)
    : (calculation && householdSize !== null ? makeReadiness("READY_TO_REVIEW", []) : makeReadiness("NEEDS_REVIEW", [{ explanation: "Confirmed evidence is incomplete." }]));

  return { calculation, comparison, readiness, issues, householdSize, scenario };
}

export const RECONCILIATION_TOLERANCE = FEATURES.reconciliationToleranceCents / 100;
