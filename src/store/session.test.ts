import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, realdoorApi, type SessionSummary } from "@/services/realdoor-api";
import { useSession } from "./session";

const firstSession: SessionSummary = {
  session_id: "11111111-1111-4111-8111-111111111111",
  created_at: "2026-07-19T00:00:00Z",
  updated_at: "2026-07-19T00:00:00Z",
  consent_given: true,
  status: "active",
  rule_version: "test",
  document_count: 1,
  profile_version_count: 1,
};
const secondSession = {
  ...firstSession,
  session_id: "22222222-2222-4222-8222-222222222222",
  document_count: 0,
};

describe("session lifecycle", () => {
  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    useSession.setState({
      sessionId: firstSession.session_id,
      session: firstSession,
      documents: [
        {
          document_id: "document-one",
          original_filename: "old.pdf",
          document_type: "pay_stub",
          mime_type: "application/pdf",
          size_bytes: 10,
          sha256: "hash",
          uploaded_at: firstSession.created_at,
        },
      ],
      fieldOrder: ["document-one:gross_pay"],
    });
    vi.restoreAllMocks();
  });

  it("starts a genuinely new empty application without reusing the previous session", async () => {
    vi.spyOn(realdoorApi, "createSession").mockResolvedValue(secondSession);
    const deleteSpy = vi.spyOn(realdoorApi, "deleteSession");
    await useSession.getState().startNewApplication();
    expect(useSession.getState()).toMatchObject({
      sessionId: secondSession.session_id,
      documents: [],
      fieldOrder: [],
      evaluation: null,
      step: 1,
    });
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it("clears a stale stored session after a backend 404", async () => {
    vi.spyOn(realdoorApi, "getSession").mockRejectedValue(new ApiError("missing", 404));
    expect(await useSession.getState().validateStoredSession()).toBe(false);
    expect(useSession.getState()).toMatchObject({
      sessionId: null,
      documents: [],
      fieldOrder: [],
      step: 1,
    });
  });

  it("clears frontend state only after backend deletion succeeds", async () => {
    vi.spyOn(realdoorApi, "deleteSession").mockResolvedValue({
      session_id: firstSession.session_id,
      deleted: true,
      deleted_document_count: 1,
      deleted_file_count: 1,
      deleted_profile_version_count: 1,
      deleted_correction_count: 0,
      deleted_audit_event_count: 1,
      runtime_directory_removed: true,
    });
    await useSession.getState().deleteSession();
    expect(useSession.getState().sessionId).toBeNull();
    expect(useSession.getState().documents).toEqual([]);
  });
});
