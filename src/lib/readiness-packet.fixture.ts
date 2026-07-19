import type { SessionEvaluationResponse, StoredDocument } from "@/services/realdoor-api";
import type { ExtractedFieldRecord } from "@/store/session";
import type { ReadinessPacketInput } from "./readiness-packet";

const sessionId = "c7d9424c-1111-4222-8333-0123456789ab";

const documents: StoredDocument[] = [
  document(
    "app-1111-1111-1111-111111111111",
    "hh-001_application.pdf",
    "application_summary",
    "app",
  ),
  document("stub-2222-2222-2222-222222222222", "hh-001_pay_2026-06-27.pdf", "pay_stub", "stub1"),
  document("stub-3333-3333-3333-333333333333", "hh-001_pay_2026-06-20.pdf", "pay_stub", "stub2"),
  document(
    "letter-4444-4444-4444-444444444444",
    "hh-001_employment.pdf",
    "employment_letter",
    "letter",
  ),
];

const fields: ExtractedFieldRecord[] = [
  field(documents[0], "person_name", "Mara North"),
  field(documents[0], "household_size", 1),
  field(documents[0], "address", "14 Lantern Way, Boston, MA 02118"),
  field(documents[0], "application_date", "2026-07-10"),
  field(documents[1], "person_name", "Mara North"),
  field(documents[1], "pay_date", "2026-06-27"),
  field(documents[1], "pay_period_start", "2026-06-10"),
  field(documents[1], "pay_period_end", "2026-06-23"),
  field(documents[1], "pay_frequency", "biweekly"),
  field(documents[1], "regular_hours", 76),
  field(documents[1], "hourly_rate", "28.50"),
  field(documents[1], "gross_pay", "2166.00"),
  field(documents[1], "net_pay", "1689.48"),
  field(documents[2], "person_name", "Mara North"),
  field(documents[2], "pay_date", "2026-06-20"),
  field(documents[2], "pay_period_start", "2026-06-03"),
  field(documents[2], "pay_period_end", "2026-06-16"),
  field(documents[2], "pay_frequency", "biweekly"),
  field(documents[2], "regular_hours", 76),
  field(documents[2], "hourly_rate", "28.50"),
  field(documents[2], "gross_pay", "2166.00"),
  field(documents[2], "net_pay", "1689.48"),
  field(documents[3], "person_name", "Mara North"),
  field(documents[3], "document_date", "2026-07-06"),
  field(documents[3], "weekly_hours", 38),
  field(documents[3], "hourly_rate", "28.50"),
];

const evaluation: SessionEvaluationResponse = {
  session: {
    session_id: sessionId,
    created_at: "2026-07-19T12:00:00Z",
    updated_at: "2026-07-19T12:30:00Z",
    consent_given: true,
    status: "active",
    rule_version: "HUD-MTSP-001:2026-05-01",
    document_count: 4,
    profile_version_count: 1,
  },
  input: {
    household_size: 1,
    required_document_types: ["application_summary", "pay_stub", "employment_letter"],
    documents: documents.map((item, index) => ({
      document_id: item.document_id,
      document_type: item.document_type ?? "document",
      document_date: ["2026-07-10", "2026-06-27", "2026-06-20", "2026-07-06"][index],
      confirmed: true,
    })),
    income_sources: [],
  },
  evaluation: {
    annualized_income: "56316",
    threshold: "72000",
    comparison: "below_or_equal",
    readiness_status: "READY_TO_REVIEW",
    review_reasons: [],
    calculation_steps: [
      {
        source_id: documents[1].document_id,
        action: "annualized",
        amount: "2166.00",
        frequency: "biweekly",
        multiplier: 26,
        annualized_amount: "56316",
        detail: "Representative recurring income record.",
      },
      {
        source_id: documents[2].document_id,
        action: "duplicate_not_summed",
        amount: "2166.00",
        frequency: "biweekly",
        multiplier: null,
        annualized_amount: null,
        detail: "Additional pay stub for the same recurring income source.",
      },
    ],
    citations: [
      {
        rule_id: "HUD-MTSP-002",
        authority: "official",
        effective_date: "2026-05-01",
        source_locator: "PDF page 130",
        text: "FY 2026 income limit source wording retained for technical review.",
        source_url: "https://www.huduser.gov/portal/datasets/mtsp.html",
      },
      {
        rule_id: "CH-INCOME-001",
        authority: "hackathon_simulation",
        effective_date: "2026-07-18",
        source_locator: "Frozen challenge convention",
        text: "Annualize confirmed recurring income and do not add duplicate records twice.",
        source_url: null,
      },
      {
        rule_id: "CH-READINESS-001",
        authority: "hackathon_simulation",
        effective_date: "2026-07-18",
        source_locator: "Frozen challenge convention",
        text: "Readiness requires present, current, consistent, and traceable evidence.",
        source_url: null,
      },
    ],
    decision_boundary: "A qualified human reviewer makes any final program determination.",
  },
  profile_version: 1,
  changed_fields: [],
};

export function hh001PacketFixture(): ReadinessPacketInput {
  return {
    sessionId,
    generatedAt: "2026-07-19T12:45:00Z",
    documents,
    fields,
    evaluation,
    renterNotes: "Please review the confirmed recurring employment income.",
  };
}

function document(
  document_id: string,
  original_filename: string,
  document_type: string,
  sha256: string,
): StoredDocument {
  return {
    document_id,
    original_filename,
    document_type,
    mime_type: "application/pdf",
    size_bytes: 2048,
    sha256,
    uploaded_at: "2026-07-19T12:10:00Z",
  };
}

function field(
  documentValue: StoredDocument,
  field_name: string,
  extracted_value: unknown,
): ExtractedFieldRecord {
  return {
    id: `${documentValue.document_id}:${field_name}`,
    document_id: documentValue.document_id,
    document_name: documentValue.original_filename,
    document_type: documentValue.document_type,
    field_name,
    extracted_value,
    confidence: 0.99,
    evidence_text: String(extracted_value),
    page_number: 1,
    bbox: [40, 500, 180, 520],
    bbox_units: "pdf_points_bottom_left_origin",
    page_size_points: [612, 792],
    status: "confirmed",
    confirmed_value: extracted_value,
    created_at: "2026-07-19T12:20:00Z",
    updated_at: "2026-07-19T12:30:00Z",
  };
}
