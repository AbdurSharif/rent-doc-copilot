import { Check, Lock } from "lucide-react";
import { useSession } from "@/store/session";
import { Link } from "@tanstack/react-router";

const STEPS = [
  { n: 1, label: "Welcome", to: "/workflow/welcome" },
  { n: 2, label: "Upload", to: "/workflow/documents" },
  { n: 3, label: "Review", to: "/workflow/profile" },
  { n: 4, label: "Understand", to: "/workflow/understand" },
  { n: 5, label: "Readiness", to: "/workflow/readiness" },
  { n: 6, label: "Packet", to: "/workflow/packet" },
];

export function StepProgress() {
  const step = useSession((s) => s.step);
  const consentDone = useSession((s) => !!s.consent.acceptedAt);
  const scenario = useSession((s) => s.loadedScenario);

  const canAccess = (n: number) => {
    if (n === 1) return true;
    if (!consentDone) return false;
    if (n >= 3 && !scenario) return false;
    return true;
  };

  return (
    <nav aria-label="Workflow progress" className="paper-card overflow-x-auto px-4 py-3">
      <ol className="flex w-max min-w-full items-center justify-center gap-1 sm:gap-2">
        {STEPS.map((s, i) => {
          const status: "done" | "current" | "upcoming" =
            s.n < step ? "done" : s.n === step ? "current" : "upcoming";
          const allowed = canAccess(s.n);

          const dotStyle =
            status === "current"
              ? { background: "var(--forest)", color: "#fff", borderColor: "var(--forest)" }
              : status === "done"
              ? { background: "var(--mint)", color: "var(--forest)", borderColor: "var(--sage)" }
              : { background: "var(--card)", color: "var(--muted-foreground)", borderColor: "var(--border)" };

          const labelCls =
            status === "current"
              ? "text-foreground font-medium"
              : status === "done"
              ? "text-foreground"
              : "text-muted-foreground";

          const inner = (
            <div className="flex items-center gap-2 py-1 px-1.5 rounded-md">
              <span
                aria-hidden
                className="h-6 w-6 shrink-0 grid place-items-center rounded-full border text-[11px] font-medium transition-colors"
                style={dotStyle}
              >
                {status === "done" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : !allowed && status !== "current" ? (
                  <Lock className="h-3 w-3" />
                ) : (
                  s.n
                )}
              </span>
              <span className={`text-[13px] whitespace-nowrap ${labelCls}`}>{s.label}</span>
            </div>
          );

          return (
            <li key={s.n} className="flex items-center gap-1 sm:gap-2">
              {allowed ? (
                <Link
                  to={s.to}
                  aria-current={status === "current" ? "step" : undefined}
                  className="no-underline rounded-md hover:bg-muted"
                >
                  {inner}
                </Link>
              ) : (
                <div aria-disabled className="opacity-60 cursor-not-allowed">{inner}</div>
              )}
              {i < STEPS.length - 1 && (
                <span
                  aria-hidden
                  className="h-px w-4 sm:w-6 shrink-0"
                  style={{
                    background: s.n < step ? "var(--sage)" : "var(--border)",
                  }}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
