import { AlertTriangle, Info, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

export function Notice({
  tone = "info", title, children,
}: { tone?: "info" | "warn" | "safety"; title: string; children?: ReactNode }) {
  const Icon = tone === "warn" ? AlertTriangle : tone === "safety" ? ShieldCheck : Info;
  const cls =
    tone === "warn"
      ? "bg-[color:var(--warn)]/10 border-[color:var(--warn)]/40 text-foreground"
      : tone === "safety"
      ? "bg-[color:var(--mint)]/50 border-[color:var(--sage)]/60 text-foreground"
      : "bg-muted border-border text-foreground";
  const iconCls =
    tone === "warn"
      ? "text-[color:var(--warn-foreground)]"
      : tone === "safety"
      ? "text-[color:var(--forest)]"
      : "text-muted-foreground";
  return (
    <div role="note" className={`rounded-md border p-3 flex items-start gap-2.5 text-[13px] ${cls}`}>
      <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${iconCls}`} aria-hidden />
      <div>
        <div className="font-medium text-[13px]">{title}</div>
        {children && <div className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{children}</div>}
      </div>
    </div>
  );
}

export function ProductPrinciple() {
  return (
    <blockquote
      className="rounded-md border p-3.5 text-[13px] leading-relaxed"
      style={{ borderColor: "var(--sage)", background: "color-mix(in oklab, var(--mint) 45%, transparent)" }}
    >
      <span className="text-foreground">
        The system extracts, explains, retrieves, calculates, and prepares.
        The renter confirms. A qualified human decides.
      </span>
    </blockquote>
  );
}

export function DecisionBoundary() {
  return (
    <p className="text-[12px] text-muted-foreground">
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
