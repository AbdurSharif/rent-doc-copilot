import type { StoredDocument } from "@/services/realdoor-api";
import type { ExtractedFieldRecord } from "@/store/session";

export interface DocumentReviewGroup {
  document: StoredDocument;
  fields: ExtractedFieldRecord[];
  reviewed: number;
  total: number;
  label: string;
}

export function fieldIsResolved(field: ExtractedFieldRecord): boolean {
  return field.status !== "unconfirmed";
}

export function reviewIsComplete(
  fields: Record<string, ExtractedFieldRecord>,
  order: string[],
): boolean {
  return (
    order.length > 0 && order.every((id) => Boolean(fields[id] && fieldIsResolved(fields[id])))
  );
}

export function reviewTargetForField(field: ExtractedFieldRecord) {
  return {
    documentId: field.document_id,
    fieldId: field.id,
    page: field.page_number,
  };
}

export function friendlyDocumentType(type: string | null): string | null {
  if (!type) return null;
  const labels: Record<string, string> = {
    application_summary: "Application summary",
    pay_stub: "Pay stub",
    employment_letter: "Employment verification letter",
    benefit_letter: "Benefit letter",
    gig_statement: "Income statement",
  };
  return labels[type] ?? type.replace(/_/g, " ");
}

export function fieldDate(fields: ExtractedFieldRecord[]): string | null {
  const preferred = ["pay_date", "document_date", "application_date", "statement_month"];
  for (const name of preferred) {
    const field = fields.find((candidate) => candidate.field_name === name);
    if (!field || field.status === "rejected") continue;
    const value = field.confirmed_value ?? field.extracted_value;
    if (typeof value === "string" && value.trim()) return value;
  }
  return null;
}

export function friendlyDocumentLabel(
  document: Pick<StoredDocument, "original_filename" | "document_type">,
  fields: ExtractedFieldRecord[] = [],
  knownDate?: string | null,
): string {
  const type = friendlyDocumentType(document.document_type);
  const date = knownDate ?? fieldDate(fields);
  if (!type) return document.original_filename;
  if (!date) return type;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T12:00:00`)
    : /^\d{4}-\d{2}$/.test(date)
      ? new Date(`${date}-01T12:00:00`)
      : null;
  if (!parsed || Number.isNaN(parsed.valueOf())) return type;
  const formatted = new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: /^\d{4}-\d{2}$/.test(date) ? undefined : "numeric",
    year: "numeric",
  }).format(parsed);
  return `${type} — ${formatted}`;
}

export function groupFieldsByDocument(
  documents: StoredDocument[],
  fields: Record<string, ExtractedFieldRecord>,
  order: string[],
): DocumentReviewGroup[] {
  return documents
    .map((document) => {
      const documentFields = order
        .map((id) => fields[id])
        .filter(
          (field): field is ExtractedFieldRecord => field?.document_id === document.document_id,
        );
      return {
        document,
        fields: documentFields,
        reviewed: documentFields.filter(fieldIsResolved).length,
        total: documentFields.length,
        label: friendlyDocumentLabel(document, documentFields),
      };
    })
    .filter((group) => group.total > 0);
}
