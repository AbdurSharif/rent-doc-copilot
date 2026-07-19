import { useSession } from "@/store/session";

/** Compatibility hook for legacy developer views. All values are backend responses. */
export function useEngine() {
  const result = useSession((state) => state.evaluation);
  return {
    calculation: result?.evaluation ?? null,
    comparison: result?.evaluation ?? null,
    readiness: result?.evaluation ?? null,
    issues: result?.evaluation.review_reasons ?? [],
    householdSize: result?.input.household_size ?? null,
  };
}

export const RECONCILIATION_TOLERANCE = 0;
