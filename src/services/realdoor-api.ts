const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();

export const API_BASE_URL = (configuredBaseUrl || "http://localhost:8000").replace(/\/$/, "");

export type FieldStatus = "unconfirmed" | "confirmed" | "corrected" | "uncertain" | "rejected";
export type ReadinessStatus = "READY_TO_REVIEW" | "NEEDS_REVIEW";

export interface SessionSummary {
  session_id: string;
  created_at: string;
  updated_at: string;
  consent_given: boolean;
  status: string;
  rule_version: string;
  document_count: number;
  profile_version_count: number;
}

export interface StoredDocument {
  document_id: string;
  original_filename: string;
  document_type: string | null;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  uploaded_at: string;
}

export interface ExtractedField {
  field_name: string;
  extracted_value: unknown;
  confidence: number;
  evidence_text: string | null;
  page_number: number;
  bbox: [number, number, number, number] | null;
  bbox_units: string;
  page_size_points?: [number, number] | null;
  warnings?: string[];
  status: FieldStatus;
  confirmed_value: unknown | null;
  created_at: string;
  updated_at: string;
}

export interface Citation {
  rule_id: string;
  authority: string;
  effective_date: string | null;
  source_locator: string;
  text: string;
  source_url: string | null;
}

export interface EvaluationResponse {
  annualized_income: string;
  threshold: string | null;
  comparison: "below_or_equal" | "above" | "no_frozen_threshold";
  readiness_status: ReadinessStatus;
  review_reasons: string[];
  calculation_steps: Array<{
    source_id: string;
    action: "annualized" | "excluded_unconfirmed" | "excluded_conflicting" | "duplicate_not_summed";
    amount: string;
    frequency: string;
    multiplier: number | null;
    annualized_amount: string | null;
    detail: string;
  }>;
  citations: Citation[];
  decision_boundary: string;
}

export interface SessionEvaluationResponse {
  session: SessionSummary;
  input: {
    household_size: number;
    required_document_types: string[];
    documents: Array<{
      document_id: string;
      document_type: string;
      document_date: string | null;
      confirmed: boolean;
    }>;
    income_sources: Array<Record<string, unknown>>;
  };
  evaluation: EvaluationResponse;
  profile_version: number;
  changed_fields: string[];
}

export interface FieldUpdateResponse {
  field: ExtractedField;
  evaluation: SessionEvaluationResponse | null;
}

export interface RuleQAResponse {
  answer: string;
  citations: Citation[];
  refusal_code: string | null;
}

export interface DeletionResponse {
  session_id: string;
  deleted: boolean;
  deleted_document_count: number;
  deleted_file_count: number;
  deleted_profile_version_count: number;
  deleted_correction_count: number;
  deleted_audit_event_count: number;
  runtime_directory_removed: boolean;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function safeMessage(status: number, body: unknown): string {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) =>
          item && typeof item === "object" && "msg" in item ? String(item.msg) : null,
        )
        .filter(Boolean);
      if (messages.length) return messages.join("; ");
    }
  }
  return `The server returned an error (${status}).`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers:
        init?.body instanceof FormData
          ? init.headers
          : { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError(
      `RealDoor could not reach the backend at ${API_BASE_URL}. Make sure the API is running and the frontend origin is allowed.`,
    );
  }

  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    let message = safeMessage(response.status, body);
    if (response.status === 502 && message === "Document extraction failed") {
      message =
        "Document extraction could not run. Check the server's OpenAI configuration and, for scanned PDFs, its OCR/Tesseract installation.";
    }
    throw new ApiError(message, response.status);
  }
  return response.json() as Promise<T>;
}

async function requestBlob(path: string): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`);
  } catch {
    throw new ApiError(`RealDoor could not reach the backend at ${API_BASE_URL}.`);
  }
  if (!response.ok)
    throw new ApiError(`The document could not be opened (${response.status}).`, response.status);
  return response.blob();
}

const segment = (value: string) => encodeURIComponent(value);

export const realdoorApi = {
  createSession: () =>
    request<SessionSummary>("/sessions", {
      method: "POST",
      body: JSON.stringify({ consent_given: true }),
    }),
  getSession: (sessionId: string) => request<SessionSummary>(`/sessions/${segment(sessionId)}`),
  listDocuments: (sessionId: string) =>
    request<StoredDocument[]>(`/sessions/${segment(sessionId)}/documents`),
  uploadDocument: (sessionId: string, file: File, allowDuplicate = false) => {
    const form = new FormData();
    form.append("file", file);
    form.append("allow_duplicate", String(allowDuplicate));
    return request<StoredDocument>(`/sessions/${segment(sessionId)}/documents`, {
      method: "POST",
      body: form,
    });
  },
  extractDocument: (sessionId: string, documentId: string) =>
    request<ExtractedField[]>(
      `/sessions/${segment(sessionId)}/documents/${segment(documentId)}/extract`,
      { method: "POST" },
    ),
  getExtraction: (sessionId: string, documentId: string) =>
    request<ExtractedField[]>(
      `/sessions/${segment(sessionId)}/documents/${segment(documentId)}/extraction`,
    ),
  getDocumentContent: (sessionId: string, documentId: string) =>
    requestBlob(`/sessions/${segment(sessionId)}/documents/${segment(documentId)}/content`),
  documentContentUrl: (sessionId: string, documentId: string) =>
    `${API_BASE_URL}/sessions/${segment(sessionId)}/documents/${segment(documentId)}/content`,
  updateField: (
    sessionId: string,
    documentId: string,
    fieldName: string,
    action: "confirm" | "correct" | "uncertain" | "reject",
    value?: string | number,
  ) =>
    request<FieldUpdateResponse>(
      `/sessions/${segment(sessionId)}/documents/${segment(documentId)}/fields/${segment(fieldName)}/${action}`,
      { method: "POST", body: JSON.stringify({ value: value ?? null }) },
    ),
  getEvaluation: (sessionId: string) =>
    request<SessionEvaluationResponse>(`/sessions/${segment(sessionId)}/evaluation`),
  askRules: (question: string) =>
    request<RuleQAResponse>("/rules/qa", { method: "POST", body: JSON.stringify({ question }) }),
  deleteSession: (sessionId: string) =>
    request<DeletionResponse>(`/sessions/${segment(sessionId)}`, { method: "DELETE" }),
  getDevelopmentResetStatus: () => request<{ enabled: boolean }>("/dev/reset/status"),
  resetDevelopmentData: () =>
    request<{ reset: boolean; removed_session_count: number }>("/dev/reset", {
      method: "DELETE",
    }),
};

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}
