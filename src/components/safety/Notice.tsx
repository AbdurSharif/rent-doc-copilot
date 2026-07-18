import { AlertTriangle, Info, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

export function Notice({
  tone = "info", title, children,
}: { tone?: "info" | "warn" | "safety"; title: string; children?: ReactNode }) {
  const Icon = tone === "warn" ? AlertTriangle : tone === "safety" ? ShieldCheck : Info;
  const cls =
    tone === "warn" ? "bg-warn/40 border-warn text-warn-foreground"
    : tone === "safety" ? "bg-sand border-border"
    : "bg-secondary border-border";
  return (
    <div role="note" className={`rounded-lg border p-3 flex items-start gap-2 text-sm ${cls}`}>
      <Icon className="h-4 w-4 mt-0.5 shrink-0" aria-hidden />
      <div>
        <div className="font-medium">{title}</div>
        {children && <div className="mt-1 text-sm">{children}</div>}
      </div>
    </div>
  );
}

export function ProductPrinciple() {
  return (
    <blockquote className="sand-panel p-4 text-sm font-serif italic leading-relaxed">
      "The system extracts, explains, retrieves, calculates, and prepares.
      The renter confirms. A qualified human decides."
    </blockquote>
  );
}

export function DecisionBoundary() {
  return (
    <p className="text-xs text-muted-foreground">
      No eligibility determination is included. RealDoor cannot approve, deny, rank, or predict acceptance.
    </p>
  );
}

export function GeographyExplanation() {
  return (
    <Notice tone="info" title="Two different geographies apply">
      <p>
        <strong>Income thresholds</strong> use the Boston-Cambridge-Quincy, MA-NH HMFA (HUD Metropolitan Fair Market Rent Area). <strong>Property records</strong> in the Discover dataset use CBSA 14460, the Boston-Cambridge-Newton, MA-NH MSA. These are related but not interchangeable geographies.
      </p>
    </Notice>
  );
}

export function FixtureModeNotice() {
  return (
    <Notice tone="warn" title="Document fixture mode">
      The organizer PDF and gold source-box assets have not yet been connected. The prototype uses labeled placeholder previews and mock extractions. All integrations are replaceable through typed adapters.
    </Notice>
  );
}
