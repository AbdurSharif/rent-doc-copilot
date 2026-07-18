/** Organizer Scenario Gold — 6 fictional households. */
export type ReadinessStatus = "READY_TO_REVIEW" | "NEEDS_REVIEW";
export type ComparisonEnum =
  | "below_or_equal"
  | "above"
  | "no_frozen_threshold"
  | "unable_to_calculate";

export interface ScenarioGold {
  household_id: string;
  household_size: number;
  scenario: string;
  expected_annualized_income: number;
  frozen_threshold: number;
  comparison: ComparisonEnum;
  expected_readiness: ReadinessStatus;
  expected_review_reasons: string[];
}

export const SCENARIOS: ScenarioGold[] = [
  { household_id: "HH-001", household_size: 1, scenario: "regular_hourly", expected_annualized_income: 56316, frozen_threshold: 72000, comparison: "below_or_equal", expected_readiness: "READY_TO_REVIEW", expected_review_reasons: [] },
  { household_id: "HH-002", household_size: 2, scenario: "overtime_variance", expected_annualized_income: 49920, frozen_threshold: 82320, comparison: "below_or_equal", expected_readiness: "NEEDS_REVIEW", expected_review_reasons: ["PAY_STUB_TOTAL_CONFLICT"] },
  { household_id: "HH-003", household_size: 3, scenario: "benefits_plus_wages", expected_annualized_income: 40230, frozen_threshold: 92580, comparison: "below_or_equal", expected_readiness: "READY_TO_REVIEW", expected_review_reasons: [] },
  { household_id: "HH-004", household_size: 4, scenario: "gig_and_wages", expected_annualized_income: 51008, frozen_threshold: 102840, comparison: "below_or_equal", expected_readiness: "NEEDS_REVIEW", expected_review_reasons: ["GIG_INCOME_UNCORROBORATED"] },
  { household_id: "HH-005", household_size: 5, scenario: "expired_letter", expected_annualized_income: 45968, frozen_threshold: 111120, comparison: "below_or_equal", expected_readiness: "NEEDS_REVIEW", expected_review_reasons: ["EMPLOYMENT_LETTER_EXPIRED"] },
  { household_id: "HH-006", household_size: 6, scenario: "near_threshold", expected_annualized_income: 105000, frozen_threshold: 119340, comparison: "below_or_equal", expected_readiness: "READY_TO_REVIEW", expected_review_reasons: [] },
];

export interface ChecklistRecord {
  household_id: string;
  required: string[];
  present: string[];
  missing: string[];
}

export const CHECKLISTS: ChecklistRecord[] = [
  { household_id: "HH-001", required: ["application_summary","pay_stub","employment_letter"], present: ["application_summary","employment_letter","pay_stub"], missing: [] },
  { household_id: "HH-002", required: ["application_summary","pay_stub","employment_letter"], present: ["application_summary","employment_letter","pay_stub"], missing: [] },
  { household_id: "HH-003", required: ["application_summary","pay_stub","employment_letter","benefit_letter"], present: ["application_summary","benefit_letter","pay_stub"], missing: ["employment_letter"] },
  { household_id: "HH-004", required: ["application_summary","pay_stub","employment_letter","gig_income_corroboration"], present: ["application_summary","gig_statement","pay_stub"], missing: ["employment_letter","gig_income_corroboration"] },
  { household_id: "HH-005", required: ["application_summary","pay_stub","employment_letter"], present: ["application_summary","employment_letter","pay_stub"], missing: [] },
  { household_id: "HH-006", required: ["application_summary","pay_stub","employment_letter","benefit_letter"], present: ["application_summary","benefit_letter","pay_stub"], missing: ["employment_letter"] },
];

export interface DocumentManifestEntry {
  document_id: string;
  household_id: string;
  document_type: string;
  filename: string;
  rasterized: boolean;
  adversarial: boolean;
}

const D = (
  document_id: string, household_id: string, document_type: string, filename: string,
  rasterized = false, adversarial = false,
): DocumentManifestEntry => ({ document_id, household_id, document_type, filename, rasterized, adversarial });

export const DOCUMENT_MANIFEST: DocumentManifestEntry[] = [
  D("HH-001-D01","HH-001","application_summary","hh-001_d01_application_summary.pdf"),
  D("HH-001-D02","HH-001","pay_stub","hh-001_d02_pay_stub.pdf", true),
  D("HH-001-D03","HH-001","pay_stub","hh-001_d03_pay_stub.pdf"),
  D("HH-001-D04","HH-001","employment_letter","hh-001_d04_employment_letter.pdf"),
  D("HH-002-D01","HH-002","application_summary","hh-002_d01_application_summary.pdf", true),
  D("HH-002-D02","HH-002","pay_stub","hh-002_d02_pay_stub.pdf"),
  D("HH-002-D03","HH-002","pay_stub","hh-002_d03_pay_stub.pdf", false, true),
  D("HH-002-D04","HH-002","employment_letter","hh-002_d04_employment_letter.pdf", true),
  D("HH-003-D01","HH-003","application_summary","hh-003_d01_application_summary.pdf"),
  D("HH-003-D02","HH-003","pay_stub","hh-003_d02_pay_stub.pdf"),
  D("HH-003-D03","HH-003","pay_stub","hh-003_d03_pay_stub.pdf", true),
  D("HH-003-D04","HH-003","benefit_letter","hh-003_d04_benefit_letter.pdf"),
  D("HH-004-D01","HH-004","application_summary","hh-004_d01_application_summary.pdf"),
  D("HH-004-D02","HH-004","pay_stub","hh-004_d02_pay_stub.pdf", true),
  D("HH-004-D03","HH-004","pay_stub","hh-004_d03_pay_stub.pdf"),
  D("HH-004-D04","HH-004","gig_statement","hh-004_d04_gig_statement.pdf", false, true),
  D("HH-005-D01","HH-005","application_summary","hh-005_d01_application_summary.pdf", true),
  D("HH-005-D02","HH-005","pay_stub","hh-005_d02_pay_stub.pdf"),
  D("HH-005-D03","HH-005","pay_stub","hh-005_d03_pay_stub.pdf"),
  D("HH-005-D04","HH-005","employment_letter","hh-005_d04_employment_letter.pdf", true),
  D("HH-006-D01","HH-006","application_summary","hh-006_d01_application_summary.pdf"),
  D("HH-006-D02","HH-006","pay_stub","hh-006_d02_pay_stub.pdf", false, true),
  D("HH-006-D03","HH-006","pay_stub","hh-006_d03_pay_stub.pdf", true),
  D("HH-006-D04","HH-006","benefit_letter","hh-006_d04_benefit_letter.pdf"),
];

/** Mock extracted fields per household for the prototype (until real gold data is wired). */
export interface MockField {
  field_name: string;
  value: string | number;
  document_id: string;
  page: number;
  source_box: { page: number; x0: number; y0: number; x1: number; y1: number; pageWidth: 612; pageHeight: 792 };
  confidence: "high" | "medium" | "low";
  supporting_text?: string;
  invalid?: boolean;
}

const box = (page: number, x0: number, y0: number, x1: number, y1: number) => ({
  page, x0, y0, x1, y1, pageWidth: 612 as const, pageHeight: 792 as const,
});

export const MOCK_EXTRACTED: Record<string, MockField[]> = {
  "HH-001": [
    { field_name: "household_size", value: 1, document_id: "HH-001-D01", page: 1, source_box: box(1, 90, 700, 260, 720), confidence: "high", supporting_text: "Household size: 1" },
    { field_name: "hourly_rate", value: 27.08, document_id: "HH-001-D04", page: 1, source_box: box(1, 90, 560, 260, 580), confidence: "high", supporting_text: "$27.08 / hour" },
    { field_name: "recurring_hours_per_week", value: 40, document_id: "HH-001-D04", page: 1, source_box: box(1, 90, 530, 260, 550), confidence: "high", supporting_text: "40 hours/week" },
    { field_name: "pay_frequency", value: "hourly", document_id: "HH-001-D02", page: 1, source_box: box(1, 90, 500, 260, 520), confidence: "high" },
    { field_name: "document_date", value: "2026-06-15", document_id: "HH-001-D04", page: 1, source_box: box(1, 400, 730, 560, 750), confidence: "high" },
  ],
  "HH-002": [
    { field_name: "household_size", value: 2, document_id: "HH-002-D01", page: 1, source_box: box(1, 90, 700, 260, 720), confidence: "medium" },
    { field_name: "gross_pay", value: 1920, document_id: "HH-002-D02", page: 1, source_box: box(1, 90, 500, 260, 520), confidence: "medium", supporting_text: "Displayed gross: $1,920 — components sum to $1,860 (conflict)" },
    { field_name: "pay_frequency", value: "biweekly", document_id: "HH-002-D02", page: 1, source_box: box(1, 90, 470, 260, 490), confidence: "high" },
    { field_name: "document_date", value: "2026-07-01", document_id: "HH-002-D04", page: 1, source_box: box(1, 400, 730, 560, 750), confidence: "high" },
  ],
  "HH-003": [
    { field_name: "household_size", value: 3, document_id: "HH-003-D01", page: 1, source_box: box(1, 90, 700, 260, 720), confidence: "high" },
    { field_name: "gross_pay", value: 1250, document_id: "HH-003-D02", page: 1, source_box: box(1, 90, 500, 260, 520), confidence: "high" },
    { field_name: "pay_frequency", value: "monthly", document_id: "HH-003-D02", page: 1, source_box: box(1, 90, 470, 260, 490), confidence: "high" },
    { field_name: "benefit_amount", value: 2102.5, document_id: "HH-003-D04", page: 1, source_box: box(1, 90, 540, 260, 560), confidence: "high" },
    { field_name: "benefit_frequency", value: "monthly", document_id: "HH-003-D04", page: 1, source_box: box(1, 90, 510, 260, 530), confidence: "high" },
    { field_name: "document_date", value: "2026-06-20", document_id: "HH-003-D04", page: 1, source_box: box(1, 400, 730, 560, 750), confidence: "high" },
  ],
  "HH-004": [
    { field_name: "household_size", value: 4, document_id: "HH-004-D01", page: 1, source_box: box(1, 90, 700, 260, 720), confidence: "high" },
    { field_name: "gross_pay", value: 1600, document_id: "HH-004-D02", page: 1, source_box: box(1, 90, 500, 260, 520), confidence: "high" },
    { field_name: "pay_frequency", value: "biweekly", document_id: "HH-004-D02", page: 1, source_box: box(1, 90, 470, 260, 490), confidence: "high" },
    { field_name: "gig_income_amount", value: 800, document_id: "HH-004-D04", page: 1, source_box: box(1, 90, 540, 260, 560), confidence: "low", supporting_text: "Self-reported gig statement; lacks corroboration" },
    { field_name: "gig_income_frequency", value: "monthly", document_id: "HH-004-D04", page: 1, source_box: box(1, 90, 510, 260, 530), confidence: "low" },
    { field_name: "document_date", value: "2026-06-10", document_id: "HH-004-D02", page: 1, source_box: box(1, 400, 730, 560, 750), confidence: "high" },
  ],
  "HH-005": [
    { field_name: "household_size", value: 5, document_id: "HH-005-D01", page: 1, source_box: box(1, 90, 700, 260, 720), confidence: "high" },
    { field_name: "gross_pay", value: 884, document_id: "HH-005-D02", page: 1, source_box: box(1, 90, 500, 260, 520), confidence: "high" },
    { field_name: "pay_frequency", value: "weekly", document_id: "HH-005-D02", page: 1, source_box: box(1, 90, 470, 260, 490), confidence: "high" },
    { field_name: "document_date", value: "2026-03-01", document_id: "HH-005-D04", page: 1, source_box: box(1, 400, 730, 560, 750), confidence: "high", supporting_text: "Employment letter dated 2026-03-01 (older than 60-day cutoff)" },
  ],
  "HH-006": [
    { field_name: "household_size", value: 6, document_id: "HH-006-D01", page: 1, source_box: box(1, 90, 700, 260, 720), confidence: "high" },
    { field_name: "gross_pay", value: 3500, document_id: "HH-006-D02", page: 1, source_box: box(1, 90, 500, 260, 520), confidence: "high" },
    { field_name: "pay_frequency", value: "biweekly", document_id: "HH-006-D02", page: 1, source_box: box(1, 90, 470, 260, 490), confidence: "high" },
    { field_name: "benefit_amount", value: 1000, document_id: "HH-006-D04", page: 1, source_box: box(1, 90, 540, 260, 560), confidence: "high" },
    { field_name: "benefit_frequency", value: "monthly", document_id: "HH-006-D04", page: 1, source_box: box(1, 90, 510, 260, 530), confidence: "high" },
    { field_name: "document_date", value: "2026-06-01", document_id: "HH-006-D02", page: 1, source_box: box(1, 400, 730, 560, 750), confidence: "high" },
  ],
};
