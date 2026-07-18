import { Check, Circle, Lock } from "lucide-react";
import { useSession } from "@/store/session";
import { Link } from "@tanstack/react-router";

const STEPS = [
  { n: 1, label: "Welcome & Consent", to: "/workflow/welcome" },
  { n: 2, label: "Upload Documents", to: "/workflow/documents" },
  { n: 3, label: "Review & Confirm Profile", to: "/workflow/profile" },
  { n: 4, label: "Understand Income & Rules", to: "/workflow/understand" },
  { n: 5, label: "Prepare Document Readiness", to: "/workflow/readiness" },
  { n: 6, label: "Preview & Download Packet", to: "/workflow/packet" },
];

export function StepProgress() {
  const step = useSession((s) => s.step);
  const consentDone = useSession((s) => !!s.consent.acceptedAt);
  const sessionId = useSession((s) => s.sessionId);
  const fieldCount = useSession((s) => s.fieldOrder.length);

  const canAccess = (n: number) => {
    if (n === 1) return true;
    if (!consentDone || !sessionId) return false;
    if (n >= 3 && fieldCount === 0) return false;
    return true;
  };

  return (
    <nav aria-label="Workflow steps" className="paper-card p-4">
      <ol className="grid gap-2 sm:grid-cols-6">
        {STEPS.map((s) => {
          const status = s.n < step ? "done" : s.n === step ? "current" : "upcoming";
          const allowed = canAccess(s.n);
          const Icon = status === "done" ? Check : status === "current" ? Circle : allowed ? Circle : Lock;
          const inner = (
            <div className={`flex items-start gap-2 rounded-md p-2 border ${status === "current" ? "border-accent bg-sand" : "border-border"} ${!allowed ? "opacity-60" : ""}`}>
              <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${status === "done" ? "text-accent" : ""}`} aria-hidden />
              <div className="text-xs">
                <div className="font-medium">Step {s.n}</div>
                <div className="text-muted-foreground">{s.label}</div>
                <div className="sr-only">{status}</div>
              </div>
            </div>
          );
          return (
            <li key={s.n}>
              {allowed ? <Link to={s.to} className="no-underline">{inner}</Link> : <div aria-disabled>{inner}</div>}
            </li>
          );
        })}
      </ol>
      {!consentDone && (
        <p className="mt-3 text-xs text-muted-foreground">Complete consent in Step 1 to unlock the rest of the workflow.</p>
      )}
    </nav>
  );
}
