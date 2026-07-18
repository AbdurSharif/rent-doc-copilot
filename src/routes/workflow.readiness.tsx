import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useSession, getChecklist, getDocsForHousehold, getScenario } from "@/store/session";
import { useEngine } from "@/services/engine";
import { Notice } from "@/components/safety/Notice";
import { REASON_LABELS } from "@/lib/readiness";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle, Circle, ArrowRight, XCircle } from "lucide-react";

export const Route = createFileRoute("/workflow/readiness")({
  head: () => ({ meta: [{ title: "Prepare Document Readiness — RealDoor" }, { name: "description", content: "Checklist and readiness result. Never combined into an applicant score." }] }),
  component: ReadinessPage,
});

function ReadinessPage() {
  const nav = useNavigate();
  const setStep = useSession((s) => s.setStep);
  const scenario = useSession((s) => s.loadedScenario);
  useEffect(() => setStep(5), [setStep]);
  const { readiness } = useEngine();

  if (!scenario) return <Notice tone="info" title="Load a scenario first"><Link to="/workflow/documents" className="underline">Go to documents</Link></Notice>;

  const checklist = getChecklist(scenario);
  const scen = getScenario(scenario);
  const docs = getDocsForHousehold(scenario);
  const gold = scen?.expected_readiness ?? "NEEDS_REVIEW";

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <div>
          <h1 className="text-3xl font-serif">Prepare document readiness</h1>
          <p className="text-sm text-muted-foreground mt-1">Checklist and readiness result are shown separately—they are not combined into an applicant score.</p>
        </div>
        <Button onClick={() => { setStep(6); nav({ to: "/workflow/packet" }); }}>
          Preview packet<ArrowRight className="ml-2 h-4 w-4" aria-hidden />
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="paper-card p-5">
          <h2 className="font-serif text-xl mb-3">Document checklist</h2>
          {checklist ? (
            <ul className="text-sm divide-y divide-border">
              {checklist.required.map((dt) => {
                const present = checklist.present.includes(dt);
                const doc = docs.find((d) => d.document_type === dt);
                return (
                  <li key={dt} className="py-2 flex items-center gap-3">
                    {present ? (
                      <CheckCircle2 className="h-5 w-5 text-accent" aria-label="Present" />
                    ) : (
                      <AlertCircle className="h-5 w-5 text-warn-foreground" aria-label="Missing" />
                    )}
                    <div className="flex-1">
                      <div className="font-medium">{dt.replace(/_/g, " ")}</div>
                      <div className="text-xs text-muted-foreground">
                        {present ? doc?.document_id ?? "Present via alternate document type" : "Missing"}
                      </div>
                    </div>
                    <span className={`text-[10px] uppercase tracking-widest ${present ? "text-accent-foreground" : "text-warn-foreground"}`}>
                      {present ? "Present" : "Missing"}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No checklist available.</p>}
        </section>

        <section className="paper-card p-5">
          <h2 className="font-serif text-xl mb-3">Evidence-readiness result</h2>
          <ReadinessBadge status={gold} />
          <p className="text-sm mt-3 text-muted-foreground">
            {gold === "READY_TO_REVIEW"
              ? "This status only means the packet is ready for a qualified person to review."
              : "NEEDS_REVIEW means unresolved document or evidence issues require attention. It does not mean the renter is ineligible."}
          </p>

          {readiness && readiness.reasons.length > 0 && (
            <div className="mt-4 space-y-3">
              <h3 className="text-sm uppercase tracking-widest text-muted-foreground">Reasons</h3>
              {readiness.reasons.map((r, i) => (
                <div key={i} className="sand-panel p-3 text-sm">
                  {r.reasonCode && (
                    <div className="flex items-baseline justify-between">
                      <span className="font-mono text-xs">{r.reasonCode}</span>
                      {r.ruleId && <span className="text-[10px] text-muted-foreground">rule {r.ruleId}</span>}
                    </div>
                  )}
                  <div className="mt-1">{r.reasonCode ? REASON_LABELS[r.reasonCode] ?? r.explanation : r.explanation}</div>
                  {r.affectedDocumentId && <div className="text-xs text-muted-foreground mt-1">Affected: {r.affectedDocumentId}{r.affectedField ? ` · ${r.affectedField}` : ""}</div>}
                  {r.suggestedAction && <div className="text-xs mt-1"><strong>Suggested action:</strong> {r.suggestedAction}</div>}
                </div>
              ))}
            </div>
          )}

          <p className="text-xs text-muted-foreground mt-4">No eligibility determination is included.</p>
        </section>
      </div>
    </div>
  );
}

export function ReadinessBadge({ status }: { status: "READY_TO_REVIEW" | "NEEDS_REVIEW" }) {
  const ok = status === "READY_TO_REVIEW";
  return (
    <div className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 ${ok ? "border-accent bg-teal/10" : "border-warn bg-warn/20"}`}>
      {ok ? <CheckCircle2 className="h-5 w-5 text-accent" aria-hidden /> : <AlertCircle className="h-5 w-5 text-warn-foreground" aria-hidden />}
      <div>
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Readiness</div>
        <div className="font-mono text-sm">{status}</div>
      </div>
    </div>
  );
}
