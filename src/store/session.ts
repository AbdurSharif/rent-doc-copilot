import { create } from "zustand";
import { persist } from "zustand/middleware";
import { MOCK_EXTRACTED, SCENARIOS, CHECKLISTS, DOCUMENT_MANIFEST } from "@/data/scenarios";
import type { MockField, ReadinessStatus, ComparisonEnum } from "@/data/scenarios";

export type FieldState =
  | "EXTRACTED_UNCONFIRMED" | "CONFIRMED" | "CORRECTED_CONFIRMED"
  | "LOW_CONFIDENCE_REVIEW_REQUIRED" | "UNCERTAIN" | "NOT_PRESENT"
  | "REJECTED_BY_RENTER" | "INVALID_SOURCE_BOX" | "REMOVED";

export interface ExtractedFieldRecord extends MockField {
  id: string;
  state: FieldState;
  correctedValue?: string | number;
  correctionNote?: string;
  correctionAt?: string;
  originalValue?: string | number;
}

export interface ConsentState {
  noEligibility: boolean;
  reviewInfo: boolean;
  syntheticOnly: boolean;
  nothingAutoSent: boolean;
  canDelete: boolean;
  acceptedAt?: string;
}

export interface SessionState {
  step: number;
  consent: ConsentState;
  loadedScenario: string | null;
  fields: Record<string, ExtractedFieldRecord>;
  fieldOrder: string[];
  packetExcluded: Record<string, boolean>;
  renterNotes: string;
  packetSections: string[];
  loadScenario: (hh: string) => void;
  setStep: (s: number) => void;
  updateConsent: (c: Partial<ConsentState>) => void;
  confirmField: (id: string) => void;
  correctField: (id: string, newVal: string | number, note?: string) => void;
  rejectField: (id: string) => void;
  markNotPresent: (id: string) => void;
  toggleDocumentExcluded: (docId: string) => void;
  setRenterNotes: (n: string) => void;
  reorderSections: (sections: string[]) => void;
  deleteSession: () => void;
}

const DEFAULT_SECTIONS = [
  "cover","notices","household","documents","income","threshold","comparison",
  "readiness","reasons","evidenceLedger","correctionLog","consentLog","disclaimer",
];

const emptyConsent: ConsentState = {
  noEligibility: false, reviewInfo: false, syntheticOnly: false,
  nothingAutoSent: false, canDelete: false,
};

function toRecord(hh: string): { fields: Record<string, ExtractedFieldRecord>; order: string[] } {
  const list = MOCK_EXTRACTED[hh] ?? [];
  const fields: Record<string, ExtractedFieldRecord> = {};
  const order: string[] = [];
  list.forEach((f, i) => {
    const id = `${hh}-${f.field_name}-${i}`;
    const state: FieldState = f.invalid ? "INVALID_SOURCE_BOX" : f.confidence === "low" ? "LOW_CONFIDENCE_REVIEW_REQUIRED" : "EXTRACTED_UNCONFIRMED";
    fields[id] = { ...f, id, state, originalValue: f.value };
    order.push(id);
  });
  return { fields, order };
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      step: 1, consent: emptyConsent, loadedScenario: null,
      fields: {}, fieldOrder: [], packetExcluded: {}, renterNotes: "",
      packetSections: DEFAULT_SECTIONS,
      setStep: (s) => set({ step: s }),
      updateConsent: (c) => set((st) => {
        const consent = { ...st.consent, ...c };
        const all = consent.noEligibility && consent.reviewInfo && consent.syntheticOnly && consent.nothingAutoSent && consent.canDelete;
        return { consent: { ...consent, acceptedAt: all ? new Date().toISOString() : consent.acceptedAt } };
      }),
      loadScenario: (hh) => {
        const { fields, order } = toRecord(hh);
        set({ loadedScenario: hh, fields, fieldOrder: order, packetExcluded: {} });
      },
      confirmField: (id) => set((st) => ({
        fields: { ...st.fields, [id]: { ...st.fields[id], state: "CONFIRMED" } },
      })),
      correctField: (id, newVal, note) => set((st) => ({
        fields: { ...st.fields, [id]: {
          ...st.fields[id], correctedValue: newVal, correctionNote: note,
          correctionAt: new Date().toISOString(), state: "CORRECTED_CONFIRMED",
        }},
      })),
      rejectField: (id) => set((st) => ({
        fields: { ...st.fields, [id]: { ...st.fields[id], state: "REJECTED_BY_RENTER" } },
      })),
      markNotPresent: (id) => set((st) => ({
        fields: { ...st.fields, [id]: { ...st.fields[id], state: "NOT_PRESENT" } },
      })),
      toggleDocumentExcluded: (docId) => set((st) => ({
        packetExcluded: { ...st.packetExcluded, [docId]: !st.packetExcluded[docId] },
      })),
      setRenterNotes: (n) => set({ renterNotes: n }),
      reorderSections: (sections) => set({ packetSections: sections }),
      deleteSession: () => {
        try { localStorage.removeItem("realdoor-session"); sessionStorage.clear(); } catch {}
        set({
          step: 1, consent: emptyConsent, loadedScenario: null,
          fields: {}, fieldOrder: [], packetExcluded: {}, renterNotes: "",
          packetSections: DEFAULT_SECTIONS,
        });
      },
    }),
    { name: "realdoor-session" },
  ),
);

/** Returns the effective value the renter has confirmed (or the extracted value if only confirmed as-is). */
export function usableValue(f: ExtractedFieldRecord): string | number | null {
  if (f.state === "CORRECTED_CONFIRMED") return f.correctedValue ?? f.value;
  if (f.state === "CONFIRMED") return f.value;
  return null;
}
export function isUsableDownstream(f: ExtractedFieldRecord): boolean {
  return f.state === "CONFIRMED" || f.state === "CORRECTED_CONFIRMED";
}

export function getScenario(hh: string) { return SCENARIOS.find((s) => s.household_id === hh) ?? null; }
export function getChecklist(hh: string) { return CHECKLISTS.find((c) => c.household_id === hh) ?? null; }
export function getDocsForHousehold(hh: string) {
  return DOCUMENT_MANIFEST.filter((d) => d.household_id === hh);
}

export type { ReadinessStatus, ComparisonEnum };
