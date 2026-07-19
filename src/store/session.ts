import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  ApiError,
  errorMessage,
  realdoorApi,
  type ExtractedField,
  type FieldStatus,
  type SessionEvaluationResponse,
  type SessionSummary,
  type StoredDocument,
} from "@/services/realdoor-api";

export interface ExtractedFieldRecord extends ExtractedField {
  id: string;
  document_id: string;
  document_name: string;
  document_type: string | null;
}

export interface ConsentState {
  noEligibility: boolean;
  reviewInfo: boolean;
  syntheticOnly: boolean;
  nothingAutoSent: boolean;
  canDelete: boolean;
  acceptedAt?: string;
}

type DocumentProgress = "uploaded" | "extracting" | "extracted" | "failed";

interface SessionState {
  step: number;
  consent: ConsentState;
  sessionId: string | null;
  session: SessionSummary | null;
  documents: StoredDocument[];
  documentProgress: Record<string, DocumentProgress>;
  fields: Record<string, ExtractedFieldRecord>;
  fieldOrder: string[];
  evaluation: SessionEvaluationResponse | null;
  operationError: string | null;
  creatingSession: boolean;
  uploading: boolean;
  activeFieldId: string | null;
  packetExcluded: Record<string, boolean>;
  renterNotes: string;
  setStep: (step: number) => void;
  updateConsent: (consent: Partial<ConsentState>) => void;
  startSession: () => Promise<void>;
  uploadAndExtract: (files: File[], allowDuplicate?: boolean) => Promise<void>;
  refresh: () => Promise<void>;
  validateStoredSession: () => Promise<boolean>;
  startNewApplication: () => Promise<void>;
  resetLocalTestData: () => Promise<number>;
  confirmField: (id: string) => Promise<void>;
  correctField: (id: string, value: string | number) => Promise<void>;
  markUncertain: (id: string) => Promise<void>;
  rejectField: (id: string) => Promise<void>;
  deleteSession: () => Promise<void>;
  clearError: () => void;
  toggleDocumentExcluded: (documentId: string) => void;
  setRenterNotes: (notes: string) => void;
}

const emptyConsent: ConsentState = {
  noEligibility: false,
  reviewInfo: false,
  syntheticOnly: false,
  nothingAutoSent: false,
  canDelete: false,
};

const cleanState = {
  step: 1,
  consent: emptyConsent,
  sessionId: null,
  session: null,
  documents: [],
  documentProgress: {},
  fields: {},
  fieldOrder: [],
  evaluation: null,
  operationError: null,
  creatingSession: false,
  uploading: false,
  activeFieldId: null,
  packetExcluded: {},
  renterNotes: "",
};

function fieldId(documentId: string, fieldName: string) {
  return `${documentId}:${fieldName}`;
}

function removeStoredSession() {
  try {
    localStorage.removeItem("realdoor-session");
    sessionStorage.removeItem("realdoor-session");
  } catch {
    /* Browser storage can be unavailable during SSR. */
  }
}

function recordsFor(document: StoredDocument, fields: ExtractedField[]) {
  return fields.map((field): ExtractedFieldRecord => ({
    ...field,
    id: fieldId(document.document_id, field.field_name),
    document_id: document.document_id,
    document_name: document.original_filename,
    document_type: document.document_type,
  }));
}

export const useSession = create<SessionState>()(
  persist(
    (set, get) => {
      const actOnField = async (
        id: string,
        action: "confirm" | "correct" | "uncertain" | "reject",
        value?: string | number,
      ) => {
        const { sessionId, fields } = get();
        const field = fields[id];
        if (!sessionId || !field) return;
        set({ activeFieldId: id, operationError: null });
        try {
          const result = await realdoorApi.updateField(
            sessionId,
            field.document_id,
            field.field_name,
            action,
            value,
          );
          const document = get().documents.find((item) => item.document_id === field.document_id);
          const persistedFields = document
            ? recordsFor(document, await realdoorApi.getExtraction(sessionId, field.document_id))
            : [{ ...field, ...result.field }];
          set((state) => ({
            fields: {
              ...state.fields,
              ...Object.fromEntries(persistedFields.map((persisted) => [persisted.id, persisted])),
            },
            evaluation: result.evaluation,
            session: result.evaluation?.session ?? state.session,
            activeFieldId: null,
          }));
          if (!result.evaluation) {
            try {
              const evaluation = await realdoorApi.getEvaluation(sessionId);
              set({ evaluation, session: evaluation.session });
            } catch (error) {
              if (error instanceof ApiError && error.status === 404) set({ evaluation: null });
              else throw error;
            }
          }
        } catch (error) {
          set({ activeFieldId: null, operationError: errorMessage(error) });
          throw error;
        }
      };

      return {
        ...cleanState,
        setStep: (step) => set({ step }),
        updateConsent: (next) =>
          set((state) => {
            const consent = { ...state.consent, ...next };
            const complete =
              consent.noEligibility &&
              consent.reviewInfo &&
              consent.syntheticOnly &&
              consent.nothingAutoSent &&
              consent.canDelete;
            return {
              consent: {
                ...consent,
                acceptedAt: complete ? (consent.acceptedAt ?? new Date().toISOString()) : undefined,
              },
            };
          }),
        startSession: async () => {
          set({ creatingSession: true, operationError: null });
          try {
            const currentId = get().sessionId;
            const session = currentId
              ? await realdoorApi.getSession(currentId)
              : await realdoorApi.createSession();
            set({ sessionId: session.session_id, session, creatingSession: false });
          } catch (error) {
            let failure = error;
            if (get().sessionId && error instanceof ApiError && error.status === 404) {
              try {
                const session = await realdoorApi.createSession();
                set({ sessionId: session.session_id, session, creatingSession: false });
                return;
              } catch (replacementError) {
                failure = replacementError;
              }
            }
            set({ creatingSession: false, operationError: errorMessage(failure) });
            throw failure;
          }
        },
        uploadAndExtract: async (files, allowDuplicate = false) => {
          const sessionId = get().sessionId;
          if (!sessionId) throw new Error("Start a consented session before uploading documents.");
          set({ uploading: true, operationError: null });
          try {
            for (const file of files) {
              const document = await realdoorApi.uploadDocument(sessionId, file, allowDuplicate);
              set((state) => ({
                documents: [
                  ...state.documents.filter((item) => item.document_id !== document.document_id),
                  document,
                ],
                documentProgress: {
                  ...state.documentProgress,
                  [document.document_id]: "extracting",
                },
              }));
              try {
                const extraction = await realdoorApi.extractDocument(
                  sessionId,
                  document.document_id,
                );
                const refreshedDocuments = await realdoorApi.listDocuments(sessionId);
                const currentDocument =
                  refreshedDocuments.find((item) => item.document_id === document.document_id) ??
                  document;
                const records = recordsFor(currentDocument, extraction);
                set((state) => {
                  const fields = { ...state.fields };
                  const order = state.fieldOrder.filter(
                    (id) => fields[id]?.document_id !== document.document_id,
                  );
                  Object.keys(fields).forEach((id) => {
                    if (fields[id].document_id === document.document_id) delete fields[id];
                  });
                  records.forEach((record) => {
                    fields[record.id] = record;
                    order.push(record.id);
                  });
                  return {
                    documents: refreshedDocuments,
                    fields,
                    fieldOrder: order,
                    documentProgress: {
                      ...state.documentProgress,
                      [document.document_id]: "extracted",
                    },
                  };
                });
              } catch (error) {
                set((state) => ({
                  documentProgress: { ...state.documentProgress, [document.document_id]: "failed" },
                }));
                throw error;
              }
            }
            const session = await realdoorApi.getSession(sessionId);
            set({ session, uploading: false });
          } catch (error) {
            set({ uploading: false, operationError: errorMessage(error) });
            throw error;
          }
        },
        refresh: async () => {
          const sessionId = get().sessionId;
          if (!sessionId) return;
          set({ operationError: null });
          try {
            const [session, documents] = await Promise.all([
              realdoorApi.getSession(sessionId),
              realdoorApi.listDocuments(sessionId),
            ]);
            const extractionSets = await Promise.all(
              documents.map(async (document) => {
                try {
                  return recordsFor(
                    document,
                    await realdoorApi.getExtraction(sessionId, document.document_id),
                  );
                } catch (error) {
                  if (error instanceof ApiError && error.status === 404) return [];
                  throw error;
                }
              }),
            );
            const records = extractionSets.flat();
            let evaluation: SessionEvaluationResponse | null = null;
            try {
              evaluation = await realdoorApi.getEvaluation(sessionId);
            } catch (error) {
              if (!(error instanceof ApiError && error.status === 404)) throw error;
            }
            set({
              session,
              documents,
              fields: Object.fromEntries(records.map((field) => [field.id, field])),
              fieldOrder: records.map((field) => field.id),
              evaluation,
              documentProgress: Object.fromEntries(
                documents.map((document) => [
                  document.document_id,
                  records.some((field) => field.document_id === document.document_id)
                    ? "extracted"
                    : "uploaded",
                ]),
              ),
            });
          } catch (error) {
            if (error instanceof ApiError && error.status === 404) {
              removeStoredSession();
              set({ ...cleanState, consent: { ...emptyConsent } });
              return;
            }
            set({ operationError: errorMessage(error) });
            throw error;
          }
        },
        validateStoredSession: async () => {
          const sessionId = get().sessionId;
          if (!sessionId) return false;
          try {
            await realdoorApi.getSession(sessionId);
            return true;
          } catch (error) {
            if (error instanceof ApiError && error.status === 404) {
              removeStoredSession();
              set({ ...cleanState, consent: { ...emptyConsent } });
              return false;
            }
            set({ operationError: errorMessage(error) });
            throw error;
          }
        },
        startNewApplication: async () => {
          set({ creatingSession: true, operationError: null });
          removeStoredSession();
          try {
            const session = await realdoorApi.createSession();
            set({
              ...cleanState,
              sessionId: session.session_id,
              session,
              creatingSession: false,
              consent: { ...emptyConsent },
            });
          } catch (error) {
            set({
              ...cleanState,
              creatingSession: false,
              operationError: errorMessage(error),
              consent: { ...emptyConsent },
            });
            throw error;
          }
        },
        resetLocalTestData: async () => {
          set({ operationError: null });
          try {
            const result = await realdoorApi.resetDevelopmentData();
            removeStoredSession();
            set({ ...cleanState, consent: { ...emptyConsent } });
            return result.removed_session_count;
          } catch (error) {
            set({ operationError: errorMessage(error) });
            throw error;
          }
        },
        confirmField: (id) => actOnField(id, "confirm"),
        correctField: (id, value) => actOnField(id, "correct", value),
        markUncertain: (id) => actOnField(id, "uncertain"),
        rejectField: (id) => actOnField(id, "reject"),
        deleteSession: async () => {
          const sessionId = get().sessionId;
          if (sessionId) {
            try {
              await realdoorApi.deleteSession(sessionId);
            } catch (error) {
              set({ operationError: errorMessage(error) });
              throw error;
            }
          }
          removeStoredSession();
          set({ ...cleanState, consent: { ...emptyConsent } });
        },
        clearError: () => set({ operationError: null }),
        toggleDocumentExcluded: (documentId) =>
          set((state) => ({
            packetExcluded: {
              ...state.packetExcluded,
              [documentId]: !state.packetExcluded[documentId],
            },
          })),
        setRenterNotes: (renterNotes) => set({ renterNotes }),
      };
    },
    {
      name: "realdoor-session",
      partialize: (state) => ({
        step: state.step,
        consent: state.consent,
        sessionId: state.sessionId,
        session: state.session,
        documents: state.documents,
        documentProgress: state.documentProgress,
        fields: state.fields,
        fieldOrder: state.fieldOrder,
        evaluation: state.evaluation,
        packetExcluded: state.packetExcluded,
        renterNotes: state.renterNotes,
      }),
      version: 2,
      migrate: () => cleanState,
    },
  ),
);

export function effectiveValue(field: ExtractedFieldRecord): unknown {
  return field.status === "corrected" ? field.confirmed_value : field.extracted_value;
}

export function isUsableDownstream(field: ExtractedFieldRecord): boolean {
  return field.status === "confirmed" || field.status === "corrected";
}

export type { FieldStatus };
