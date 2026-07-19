import { describe, expect, it } from "vitest";
import type { StoredDocument } from "@/services/realdoor-api";
import type { ExtractedFieldRecord } from "@/store/session";
import {
  friendlyDocumentLabel,
  groupFieldsByDocument,
  reviewIsComplete,
  reviewTargetForField,
} from "./review-presentation";

const documents: StoredDocument[] = [
  {
    document_id: "5a45a90f-0a10-4bf5-9080-000000000001",
    original_filename: "stub-one.pdf",
    document_type: "pay_stub",
    mime_type: "application/pdf",
    size_bytes: 10,
    sha256: "one",
    uploaded_at: "2026-07-19T00:00:00Z",
  },
  {
    document_id: "5a45a90f-0a10-4bf5-9080-000000000002",
    original_filename: "letter.pdf",
    document_type: "employment_letter",
    mime_type: "application/pdf",
    size_bytes: 10,
    sha256: "two",
    uploaded_at: "2026-07-19T00:00:00Z",
  },
];

function field(
  document: StoredDocument,
  fieldName: string,
  value: unknown,
  status: ExtractedFieldRecord["status"] = "unconfirmed",
): ExtractedFieldRecord {
  return {
    id: `${document.document_id}:${fieldName}`,
    document_id: document.document_id,
    document_name: document.original_filename,
    document_type: document.document_type,
    field_name: fieldName,
    extracted_value: value,
    confidence: 0.99,
    evidence_text: String(value),
    page_number: 1,
    bbox: [10, 10, 20, 20],
    bbox_units: "pdf_points_bottom_left_origin",
    page_size_points: [612, 792],
    status,
    confirmed_value: status === "confirmed" ? value : null,
    created_at: "2026-07-19T00:00:00Z",
    updated_at: "2026-07-19T00:00:00Z",
  };
}

describe("document review presentation", () => {
  it("groups fields separately and preserves persisted review status", () => {
    const values = [
      field(documents[0], "pay_date", "2026-06-26", "confirmed"),
      field(documents[0], "gross_pay", 2166),
      field(documents[1], "document_date", "2026-06-12", "rejected"),
    ];
    const fields = Object.fromEntries(values.map((value) => [value.id, value]));
    const groups = groupFieldsByDocument(
      documents,
      fields,
      values.map((value) => value.id),
    );
    expect(groups).toHaveLength(2);
    expect(groups[0].fields.map((value) => value.field_name)).toEqual(["pay_date", "gross_pay"]);
    expect(groups[0]).toMatchObject({ reviewed: 1, total: 2 });
    expect(groups[1]).toMatchObject({ reviewed: 1, total: 1 });
  });

  it("uses friendly dates and never makes a UUID the primary label", () => {
    const label = friendlyDocumentLabel(documents[0], [
      field(documents[0], "pay_date", "2026-06-26"),
    ]);
    expect(label).toBe("Pay stub — June 26, 2026");
    expect(label).not.toContain(documents[0].document_id);
  });

  it("targets the correct document and page when a field is selected", () => {
    const selected = field(documents[1], "weekly_hours", 40);
    selected.page_number = 3;
    expect(reviewTargetForField(selected)).toEqual({
      documentId: documents[1].document_id,
      fieldId: selected.id,
      page: 3,
    });
  });

  it("requires every field to be resolved before review is complete", () => {
    const accepted = field(documents[0], "gross_pay", 2166, "confirmed");
    const pending = field(documents[1], "weekly_hours", 40);
    const fields = { [accepted.id]: accepted, [pending.id]: pending };
    expect(reviewIsComplete(fields, [accepted.id, pending.id])).toBe(false);
    pending.status = "corrected";
    expect(reviewIsComplete(fields, [accepted.id, pending.id])).toBe(true);
  });
});
