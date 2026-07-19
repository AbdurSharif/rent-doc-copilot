import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useSession } from "@/store/session";
import { Notice } from "@/components/safety/Notice";
import { REASON_LABELS } from "@/lib/readiness";
import { Button } from "@/components/ui/button";
import { AlertCircle, ArrowRight, CheckCircle2, FileText } from "lucide-react";

export const Route = createFileRoute("/workflow/readiness")({
  head: () => ({
    meta: [
      { title: "Prepare Document Readiness — RealDoor" },
      {
        name: "description",
        content: "Backend readiness result and review reasons. Never an applicant score.",
      },
    ],
  }),
  component: ReadinessPage,
});

function ReadinessPage() {
  const nav = useNavigate();
  const setStep = useSession((state) => state.setStep);
  const sessionId = useSession((state) => state.sessionId);
  const documents = useSession((state) => state.documents);
  const result = useSession((state) => state.evaluation);
  const error = useSession((state) => state.operationError);
  const refresh = useSession((state) => state.refresh);
  useEffect(() => {
    setStep(5);
  }, [setStep]);
  useEffect(() => {
    if (sessionId) refresh().catch(() => undefined);
  }, [sessionId, refresh]);

  if (!sessionId)
    return (
      <Notice tone="info" title="Start a session first">
        <Link to="/workflow/welcome" className="underline">
          Go to consent
        </Link>
      </Notice>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-3xl font-serif">Prepare Document Readiness</h1>
          <p className="text-sm text-muted-foreground mt-1">
            The backend checklist and readiness result are shown separately. They are never combined
            into an applicant score.
          </p>
        </div>
        <Button
          disabled={!result}
          onClick={() => {
            setStep(6);
            nav({ to: "/workflow/packet" });
          }}
        >
          Preview packet
          <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
        </Button>
      </div>
      {error && (
        <Notice tone="warn" title="Readiness could not be refreshed">
          {error}
        </Notice>
      )}
      {!result && (
        <Notice tone="info" title="Evaluation not available">
          The backend has not produced a readiness result. Confirm or correct household size and
          supported income fields on the Review step, then return here.
        </Notice>
      )}
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="paper-card p-5">
          <h2 className="font-serif text-xl mb-3">Session documents</h2>
          {documents.length ? (
            <ul className="text-sm divide-y divide-border">
              {documents.map((document) => (
                <li key={document.document_id} className="py-2 flex items-center gap-3">
                  <FileText className="h-5 w-5 text-accent" aria-hidden />
                  <div className="flex-1">
                    <div className="font-medium">
                      {document.document_type?.replace(/_/g, " ") ?? "Unclassified document"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {document.original_filename}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No documents uploaded.</p>
          )}
          {result && (
            <div className="mt-4">
              <h3 className="text-xs uppercase tracking-widest text-muted-foreground">
                Backend-required document types
              </h3>
              <ul className="mt-2 text-sm list-disc pl-5">
                {result.input.required_document_types.map((type) => (
                  <li key={type}>{type.replace(/_/g, " ")}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
        <section className="paper-card p-5">
          <h2 className="font-serif text-xl mb-3">Evidence-readiness result</h2>
          {result ? (
            <>
              <ReadinessBadge status={result.evaluation.readiness_status} />
              <p className="text-sm mt-3 text-muted-foreground">
                {result.evaluation.readiness_status === "READY_TO_REVIEW"
                  ? "This means the evidence is ready for a qualified person to review."
                  : "Unresolved document or evidence issues require attention. This does not mean the renter is ineligible."}
              </p>
              {result.evaluation.review_reasons.length > 0 && (
                <div className="mt-4 space-y-3">
                  <h3 className="text-sm uppercase tracking-widest text-muted-foreground">
                    Backend review reasons
                  </h3>
                  {result.evaluation.review_reasons.map((reason) => (
                    <div key={reason} className="sand-panel p-3 text-sm">
                      <div className="font-mono text-xs">{reason}</div>
                      <div className="mt-1">
                        {REASON_LABELS[reason] ?? reason.replace(/_/g, " ").toLowerCase()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground mt-4">
                {result.evaluation.decision_boundary}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              No backend readiness status is available yet.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

export function ReadinessBadge({ status }: { status: "READY_TO_REVIEW" | "NEEDS_REVIEW" }) {
  const ready = status === "READY_TO_REVIEW";
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 ${ready ? "border-accent bg-teal/10" : "border-warn bg-warn/20"}`}
    >
      {ready ? (
        <CheckCircle2 className="h-5 w-5 text-accent" aria-hidden />
      ) : (
        <AlertCircle className="h-5 w-5 text-warn-foreground" aria-hidden />
      )}
      <div>
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Readiness</div>
        <div className="font-mono text-sm">{status}</div>
      </div>
    </div>
  );
}
