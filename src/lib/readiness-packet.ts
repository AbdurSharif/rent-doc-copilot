import jsPDF from "jspdf";
import type { Citation, SessionEvaluationResponse, StoredDocument } from "@/services/realdoor-api";
import type { ExtractedFieldRecord } from "@/store/session";
import { effectiveValue, isUsableDownstream } from "@/store/session";
import { citationPresentation, frequencyLabel } from "./understand-presentation";
import { friendlyDocumentLabel } from "./review-presentation";

const DISCLAIMER =
  "This packet organizes renter-confirmed information for review. It does not determine eligibility, approval, denial, priority, qualification, acceptance, property availability, vacancy, or waitlist status.";

const FIELD_LABELS: Record<string, string> = {
  person_name: "Applicant name",
  household_size: "Household size",
  address: "Address",
  application_date: "Application date",
  pay_date: "Pay date",
  pay_period_start: "Pay period start",
  pay_period_end: "Pay period end",
  pay_frequency: "Pay frequency",
  regular_hours: "Regular hours",
  weekly_hours: "Weekly hours",
  hourly_rate: "Hourly rate",
  gross_pay: "Gross pay",
  net_pay: "Net pay",
  document_date: "Document date",
  monthly_benefit: "Monthly benefit",
  benefit_frequency: "Benefit frequency",
  statement_month: "Statement month",
  gross_receipts: "Gross receipts",
  platform_fees: "Platform fees",
};

const CURRENCY_FIELDS = new Set([
  "gross_pay",
  "net_pay",
  "hourly_rate",
  "monthly_benefit",
  "gross_receipts",
  "platform_fees",
]);
const DATE_FIELDS = new Set([
  "application_date",
  "pay_date",
  "pay_period_start",
  "pay_period_end",
  "document_date",
]);

export interface ReadinessPacketInput {
  sessionId: string;
  generatedAt: string;
  documents: StoredDocument[];
  fields: ExtractedFieldRecord[];
  evaluation: SessionEvaluationResponse;
  renterNotes?: string;
}

export interface PacketDocumentSummary {
  document: StoredDocument;
  label: string;
  date: string | null;
  pageCount: number;
  description: string;
  duplicateOf: string | null;
}

export interface PacketPresentation {
  applicant: Array<{ field: string; label: string; value: string }>;
  documents: PacketDocumentSummary[];
  mainDocuments: PacketDocumentSummary[];
  duplicateDocuments: PacketDocumentSummary[];
  traceability: Array<{
    field: string;
    value: string;
    document: string;
    page: number;
    documentReference: string;
    fieldReference: string;
  }>;
  readinessLabel: "Ready to review" | "Needs review";
}

export function humanFieldLabel(fieldName: string): string {
  return (
    FIELD_LABELS[fieldName] ??
    fieldName.replace(/_/g, " ").replace(/^\w/, (character) => character.toUpperCase())
  );
}

export function formatPacketValue(fieldName: string, value: unknown): string {
  if (value == null) return "Not provided";
  if (DATE_FIELDS.has(fieldName) && typeof value === "string") return formatDate(value);
  if (fieldName === "statement_month" && typeof value === "string") {
    const parsed = new Date(`${value}-01T12:00:00`);
    return Number.isNaN(parsed.valueOf())
      ? value
      : new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(parsed);
  }
  if (CURRENCY_FIELDS.has(fieldName)) {
    const amount = Number(value);
    if (Number.isFinite(amount)) {
      const currency = money(amount);
      return fieldName === "hourly_rate" ? `${currency} per hour` : currency;
    }
  }
  if (fieldName.endsWith("frequency") && typeof value === "string") {
    const phrase = frequencyLabel(value);
    return phrase.charAt(0).toUpperCase() + phrase.slice(1);
  }
  if (fieldName === "household_size") {
    const count = Number(value);
    return Number.isFinite(count) ? `${count} ${count === 1 ? "person" : "people"}` : String(value);
  }
  return String(value);
}

export function buildPacketPresentation(input: ReadinessPacketInput): PacketPresentation {
  const confirmed = input.fields.filter(isUsableDownstream);
  const byDocument = new Map<string, ExtractedFieldRecord[]>();
  for (const field of confirmed) {
    byDocument.set(field.document_id, [...(byDocument.get(field.document_id) ?? []), field]);
  }
  const firstByHash = new Map<string, string>();
  const documents = input.documents.map((document): PacketDocumentSummary => {
    const documentFields = byDocument.get(document.document_id) ?? [];
    const dateField = documentFields.find((field) =>
      ["pay_date", "document_date", "application_date", "statement_month"].includes(
        field.field_name,
      ),
    );
    const rawDate = dateField ? String(effectiveValue(dateField)) : null;
    const duplicateOf = firstByHash.get(document.sha256) ?? null;
    if (!duplicateOf) firstByHash.set(document.sha256, document.document_id);
    return {
      document,
      label: friendlyDocumentLabel(document, documentFields, rawDate),
      date: rawDate,
      pageCount: Math.max(1, ...documentFields.map((field) => field.page_number)),
      description: documentDescription(document.document_type, documentFields),
      duplicateOf,
    };
  });
  const documentLabels = new Map(
    documents.map((document) => [document.document.document_id, document.label]),
  );
  const applicantFields = ["person_name", "household_size", "address", "application_date"];
  const applicant = applicantFields
    .map((fieldName) => confirmed.find((field) => field.field_name === fieldName))
    .filter((field): field is ExtractedFieldRecord => Boolean(field))
    .map((field) => ({
      field: field.field_name,
      label: humanFieldLabel(field.field_name),
      value: formatPacketValue(field.field_name, effectiveValue(field)),
    }));
  return {
    applicant,
    documents,
    mainDocuments: documents.filter((document) => !document.duplicateOf),
    duplicateDocuments: documents.filter((document) => Boolean(document.duplicateOf)),
    traceability: confirmed.map((field) => ({
      field: humanFieldLabel(field.field_name),
      value: formatPacketValue(field.field_name, effectiveValue(field)),
      document: documentLabels.get(field.document_id) ?? field.document_name,
      page: field.page_number,
      documentReference: field.document_id,
      fieldReference: field.id,
    })),
    readinessLabel:
      input.evaluation.evaluation.readiness_status === "READY_TO_REVIEW"
        ? "Ready to review"
        : "Needs review",
  };
}

export function generateReadinessPacket(input: ReadinessPacketInput): jsPDF {
  const model = buildPacketPresentation(input);
  const pdf = new jsPDF({ unit: "pt", format: "letter", compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 54;
  const contentWidth = pageWidth - margin * 2;
  const forest = [30, 78, 61] as const;
  const charcoal = [43, 47, 45] as const;
  const light = [224, 228, 225] as const;
  const pale = [241, 246, 242] as const;
  let y = margin;

  const color = (rgb: readonly [number, number, number]) => pdf.setTextColor(...rgb);
  const lineColor = (rgb: readonly [number, number, number]) => pdf.setDrawColor(...rgb);
  const newPage = () => {
    pdf.addPage();
    y = margin;
  };
  const sectionPage = (title: string, subtitle?: string) => {
    if (pdf.getNumberOfPages() > 1 || y !== margin) newPage();
    color(forest);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(16);
    pdf.text(title, margin, y);
    y += 10;
    lineColor(forest);
    pdf.setLineWidth(1.2);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 22;
    if (subtitle) {
      paragraph(subtitle, 10, charcoal);
      y += 8;
    }
  };
  const paragraph = (
    text: string,
    size = 10.5,
    rgb: readonly [number, number, number] = charcoal,
    width = contentWidth,
  ) => {
    color(rgb);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(size);
    const lines = pdf.splitTextToSize(safePdfText(text), width) as string[];
    const leading = size * 1.35;
    for (const line of lines) {
      if (y + leading > pageHeight - 62) newPage();
      pdf.text(line, margin, y);
      y += leading;
    }
  };
  const heading = (text: string, size = 14) => {
    if (y + 48 > pageHeight - 62) newPage();
    color(forest);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(size);
    pdf.text(text, margin, y);
    y += size + 10;
  };
  const labelValueTable = (rows: Array<[string, string]>) => {
    for (const [label, value] of rows) {
      const valueLines = pdf.splitTextToSize(safePdfText(value), 315) as string[];
      const height = Math.max(28, valueLines.length * 14 + 10);
      if (y + height > pageHeight - 62) newPage();
      lineColor(light);
      pdf.setLineWidth(0.5);
      pdf.line(margin, y + height, pageWidth - margin, y + height);
      color(charcoal);
      pdf.setFontSize(10.5);
      pdf.setFont("helvetica", "bold");
      pdf.text(label, margin, y + 16);
      pdf.setFont("helvetica", "normal");
      pdf.text(valueLines, margin + 165, y + 16);
      y += height;
    }
  };
  const table = (headers: string[], rows: string[][], widths: number[], fontSize = 9) => {
    const header = () => {
      pdf.setFillColor(...pale);
      pdf.rect(margin, y, contentWidth, 24, "F");
      color(forest);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(fontSize);
      let x = margin + 5;
      headers.forEach((text, index) => {
        pdf.text(text, x, y + 16);
        x += widths[index];
      });
      y += 24;
    };
    header();
    for (const row of rows) {
      const wrapped = row.map(
        (cell, index) => pdf.splitTextToSize(safePdfText(cell), widths[index] - 10) as string[],
      );
      const height = Math.max(25, Math.max(...wrapped.map((lines) => lines.length)) * 11 + 10);
      if (y + height > pageHeight - 62) {
        newPage();
        header();
      }
      lineColor(light);
      pdf.setLineWidth(0.4);
      pdf.line(margin, y + height, pageWidth - margin, y + height);
      color(charcoal);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(fontSize);
      let x = margin + 5;
      wrapped.forEach((lines, index) => {
        pdf.text(lines, x, y + 14);
        x += widths[index];
      });
      y += height;
    }
  };

  // Cover and summary
  color(forest);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text("RealDoor", margin, 66);
  pdf.setLineWidth(1.5);
  lineColor(forest);
  pdf.line(margin, 76, pageWidth - margin, 76);
  pdf.setFontSize(25);
  pdf.text("Application Readiness Packet", margin, 128);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(12);
  color(charcoal);
  pdf.text("Renter-confirmed information prepared for human review", margin, 151);
  y = 198;
  const applicantName =
    model.applicant.find((item) => item.field === "person_name")?.value ?? "Not provided";
  const household =
    model.applicant.find((item) => item.field === "household_size")?.value ?? "Not provided";
  const applicationDate =
    model.applicant.find((item) => item.field === "application_date")?.value ?? "Not provided";
  labelValueTable([
    ["Applicant", applicantName],
    ["Household size", household],
    ["Application date", applicationDate],
    ["Packet generated", formatDateTime(input.generatedAt)],
    ["Session reference", input.sessionId.slice(0, 8)],
  ]);
  y += 28;
  pdf.setFillColor(...pale);
  pdf.rect(margin, y, contentWidth, 126, "F");
  const summaryY = y;
  const summary = [
    ["Readiness status", model.readinessLabel],
    ["Annualized household income", money(Number(input.evaluation.evaluation.annualized_income))],
    [
      "Challenge threshold",
      input.evaluation.evaluation.threshold == null
        ? "Unavailable"
        : money(Number(input.evaluation.evaluation.threshold)),
    ],
    ["Household size", household],
  ];
  summary.forEach(([label, value], index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const x = margin + 18 + column * 250;
    const sy = summaryY + 24 + row * 52;
    color(charcoal);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(label, x, sy);
    color(forest);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.text(safePdfText(value), x, sy + 19);
  });
  y += 154;
  paragraph(DISCLAIMER, 9.5);

  // Household
  sectionPage("Household and application information");
  labelValueTable(model.applicant.map((item) => [item.label, item.value]));

  // Documents
  sectionPage(
    "Documents reviewed",
    "Each document below contributed confirmed information or supported consistency review.",
  );
  for (const document of model.mainDocuments) {
    if (y + 88 > pageHeight - 62) newPage();
    color(forest);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11.5);
    pdf.text(safePdfText(document.label), margin, y);
    y += 17;
    color(charcoal);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.5);
    const meta = `${document.pageCount} ${document.pageCount === 1 ? "page" : "pages"}  |  Confirmed`;
    pdf.text(meta, margin, y);
    y += 15;
    paragraph(document.description, 9.5);
    y += 12;
  }
  if (model.duplicateDocuments.length) {
    heading("Identical supporting uploads", 12);
    paragraph(
      "The following files matched another uploaded file exactly. They are retained in technical traceability but are not repeated as separate facts in this summary.",
      9.5,
    );
    for (const document of model.duplicateDocuments) paragraph(`- ${document.label}`, 9.5);
  }

  // Income
  sectionPage("Income calculation");
  heading("Estimated annual household income", 12);
  color(forest);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(22);
  pdf.text(`${money(Number(input.evaluation.evaluation.annualized_income))} per year`, margin, y);
  y += 30;
  const used = input.evaluation.evaluation.calculation_steps.filter(
    (step) => step.action === "annualized",
  );
  table(
    ["Income source", "Confirmed amount", "Frequency", "Annualized"],
    used.map((step) => [
      "Employment income",
      money(Number(step.amount)),
      titleCaseFrequency(step.frequency),
      step.annualized_amount == null ? "-" : money(Number(step.annualized_amount)),
    ]),
    [145, 125, 115, 119],
    9,
  );
  y += 12;
  lineColor(light);
  pdf.setLineWidth(0.6);
  pdf.line(margin, y + 30, pageWidth - margin, y + 30);
  color(charcoal);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.5);
  pdf.text("Total annualized household income", margin, y + 18);
  pdf.text(
    money(Number(input.evaluation.evaluation.annualized_income)),
    pageWidth - margin,
    y + 18,
    { align: "right" },
  );
  y += 30;
  y += 18;
  paragraph(
    "One representative pay record was used to annualize recurring employment income. Additional pay stubs were used to confirm consistency and were not added again, preventing the same job from being counted more than once.",
    10,
  );
  const supporting = input.evaluation.evaluation.calculation_steps.filter(
    (step) => step.action === "duplicate_not_summed",
  );
  if (supporting.length) {
    y += 12;
    heading("Supporting records not added twice", 12);
    const labels = new Map(model.documents.map((item) => [item.document.document_id, item.label]));
    supporting.forEach((step) =>
      paragraph(`- ${labels.get(step.source_id) ?? "Additional confirmed income record"}`, 9.5),
    );
  }

  // Threshold and readiness
  sectionPage("Challenge threshold comparison");
  const threshold = input.evaluation.evaluation.threshold;
  const annual = Number(input.evaluation.evaluation.annualized_income);
  const thresholdNumber = threshold == null ? null : Number(threshold);
  const difference =
    thresholdNumber == null || !Number.isFinite(thresholdNumber)
      ? null
      : Math.abs(thresholdNumber - annual);
  labelValueTable([
    ["Annualized household income", money(annual)],
    [
      "60% AMI challenge threshold",
      thresholdNumber == null ? "Unavailable" : money(thresholdNumber),
    ],
    [
      input.evaluation.evaluation.comparison === "below_or_equal"
        ? "Amount below threshold"
        : "Amount above threshold",
      difference == null ? "Unavailable" : money(difference),
    ],
    [
      "Result",
      input.evaluation.evaluation.comparison === "below_or_equal"
        ? "At or below the frozen challenge threshold"
        : input.evaluation.evaluation.comparison === "above"
          ? "Above the frozen challenge threshold"
          : "No frozen threshold available",
    ],
  ]);
  y += 26;
  heading("Readiness status", 14);
  color(forest);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(17);
  pdf.text(model.readinessLabel, margin, y);
  y += 28;
  if (input.evaluation.evaluation.readiness_status === "READY_TO_REVIEW") {
    paragraph(
      "The confirmed documents were present, current under the challenge convention, internally consistent, and traceable to their source pages.",
      10.5,
    );
  } else {
    paragraph("The following items need review before the packet is ready:", 10.5);
    input.evaluation.evaluation.review_reasons.forEach((reason) =>
      paragraph(`- ${friendlyReason(reason)}`, 10),
    );
  }
  y += 16;
  paragraph(
    "This is a readiness result only. It is not an eligibility, approval, denial, priority, qualification, or acceptance decision.",
    10,
  );

  // Sources and notes
  sectionPage("Sources and notes");
  input.evaluation.evaluation.citations.forEach((citation) => {
    const presentation = citationPresentation(citation);
    if (y + 82 > pageHeight - 62) newPage();
    color(forest);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11.5);
    pdf.text(safePdfText(presentation.title), margin, y);
    y += 16;
    color(charcoal);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(presentation.category, margin, y);
    y += 13;
    const metadata = [
      citation.effective_date ? `Effective ${formatDate(citation.effective_date)}` : null,
      citation.source_locator,
    ]
      .filter(Boolean)
      .join("  |  ");
    pdf.text(safePdfText(metadata), margin, y);
    y += 14;
    paragraph(presentation.summary, 9.5);
    y += 12;
  });
  if (input.renterNotes?.trim()) {
    heading("Renter notes", 12);
    paragraph(input.renterNotes.trim(), 10);
  }
  y += 14;
  heading("Important note", 12);
  paragraph(DISCLAIMER, 9.5);
  paragraph(input.evaluation.evaluation.decision_boundary, 9.5);

  // Appendix
  sectionPage(
    "Technical traceability",
    "Full references are provided here for auditability. They are intentionally separated from the main renter-facing summary.",
  );
  table(
    ["Field", "Confirmed value", "Source document", "Page", "Document / field reference"],
    model.traceability.map((row) => [
      row.field,
      row.value,
      row.document,
      String(row.page),
      `${row.documentReference}\n${row.fieldReference}`,
    ]),
    [86, 92, 118, 34, 174],
    7.5,
  );
  y += 18;
  heading("Rule technical details", 11);
  table(
    ["Rule ID", "Effective date", "Source locator", "Complete rule wording"],
    input.evaluation.evaluation.citations.map((citation) => [
      citation.rule_id,
      citation.effective_date ? formatDate(citation.effective_date) : "-",
      citation.source_locator,
      citation.text,
    ]),
    [82, 82, 112, 228],
    7.5,
  );
  y += 14;
  paragraph(`Full technical session ID: ${input.sessionId}`, 8.5);

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    lineColor(light);
    pdf.setLineWidth(0.5);
    pdf.line(margin, pageHeight - 42, pageWidth - margin, pageHeight - 42);
    color(charcoal);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.text("Generated by RealDoor", margin, pageHeight - 25);
    pdf.text(`Session ${input.sessionId.slice(0, 8)}`, pageWidth / 2, pageHeight - 25, {
      align: "center",
    });
    pdf.text(`Page ${page} of ${pages}`, pageWidth - margin, pageHeight - 25, { align: "right" });
  }
  return pdf;
}

function documentDescription(type: string | null, fields: ExtractedFieldRecord[]): string {
  const supported = fields
    .map((field) => humanFieldLabel(field.field_name).toLowerCase())
    .filter((label) => !["applicant name", "document date", "pay date"].includes(label));
  const unique = [...new Set(supported)];
  if (unique.length) return `Confirmed ${joinList(unique)}. Status: Confirmed.`;
  return type ? `Reviewed as ${type.replace(/_/g, " ")}. Status: Confirmed.` : "Reviewed document.";
}

function friendlyReason(reason: string): string {
  return reason.replace(/_/g, " ").replace(/^\w/, (character) => character.toUpperCase());
}

function formatDate(value: string): string {
  const parsed = new Date(`${value}T12:00:00`);
  return Number.isNaN(parsed.valueOf())
    ? value
    : new Intl.DateTimeFormat("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(parsed);
}

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf())
    ? value
    : new Intl.DateTimeFormat("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(parsed);
}

function money(value: number): string {
  return Number.isFinite(value)
    ? new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value)
    : "Unavailable";
}

function titleCaseFrequency(value: string): string {
  const phrase = frequencyLabel(value);
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

function joinList(values: string[]): string {
  if (values.length < 2) return values[0] ?? "confirmed information";
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, -1).join(", ")}, and ${values.at(-1)}`;
}

function safePdfText(value: string): string {
  return value
    .replace(/[—–]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/×/g, "x")
    .replace(/…/g, "...");
}

export type { Citation };
