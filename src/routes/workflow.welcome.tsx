import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useSession } from "@/store/session";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Notice, ProductPrinciple } from "@/components/safety/Notice";
import { ArrowRight, Loader2 } from "lucide-react";

export const Route = createFileRoute("/workflow/welcome")({
  head: () => ({ meta: [{ title: "Welcome & Consent — RealDoor" }, { name: "description", content: "Consent to use the RealDoor research prototype under frozen hackathon rules." }] }),
  component: WelcomePage,
});

const CONSENT_ITEMS = [
  { key: "noEligibility", label: "I understand that RealDoor does not determine eligibility or approval." },
  { key: "reviewInfo", label: "I understand that I must review and confirm extracted information." },
  { key: "syntheticOnly", label: "I understand that this prototype uses synthetic documents only." },
  { key: "nothingAutoSent", label: "I understand that nothing is sent automatically." },
  { key: "canDelete", label: "I understand that I can delete the session." },
] as const;

function WelcomePage() {
  const consent = useSession((s) => s.consent);
  const updateConsent = useSession((s) => s.updateConsent);
  const setStep = useSession((s) => s.setStep);
  const startSession = useSession((s) => s.startSession);
  const creatingSession = useSession((s) => s.creatingSession);
  const error = useSession((s) => s.operationError);
  const nav = useNavigate();
  useEffect(() => setStep(1), [setStep]);
  const allChecked = CONSENT_ITEMS.every((i) => consent[i.key]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      <div className="space-y-4">
        <h1 className="text-3xl font-serif">Welcome</h1>
        <ProductPrinciple />
        <div className="paper-card p-5 space-y-3 text-sm">
          <p>This is a research prototype for the Hack-Nation RealDoor challenge. The simulation is frozen to July 18, 2026.</p>
          <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
            <li>Only organizer-provided synthetic documents should be used.</li>
            <li>PDF text is processed by the configured extraction provider; provider retention is controlled by the server operator's account settings.</li>
            <li>Document contents are treated as untrusted; embedded instructions are ignored.</li>
            <li>Only information you confirm is reused downstream.</li>
            <li>Nothing is sent automatically. You can preview, correct, export, or delete.</li>
            <li>A qualified human makes final decisions. The organizer pack is currently marked draft.</li>
          </ul>
        </div>
        <fieldset className="paper-card p-5 space-y-3">
          <legend className="font-serif text-lg px-1">Required acknowledgements</legend>
          {CONSENT_ITEMS.map((item) => (
            <div key={item.key} className="flex items-start gap-3">
              <Checkbox
                id={item.key} checked={consent[item.key]}
                onCheckedChange={(v) => updateConsent({ [item.key]: v === true })}
              />
              <Label htmlFor={item.key} className="text-sm leading-relaxed">{item.label}</Label>
            </div>
          ))}
        </fieldset>
        {error && <Notice tone="warn" title="Session could not start">{error}</Notice>}
        <div className="flex justify-end">
          <Button size="lg" disabled={!allChecked || creatingSession} onClick={async () => {
            try {
              await startSession();
              setStep(2);
              nav({ to: "/workflow/documents" });
            } catch { /* The store exposes a safe error message. */ }
          }}>
            {creatingSession ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
            {creatingSession ? "Starting session…" : "Start"}<ArrowRight className="ml-2 h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>
      <aside className="space-y-3">
        <Notice tone="warn" title="Draft organizer pack">
          The organizer pack is currently marked draft and requires organizer approval before external distribution.
        </Notice>
        <Notice tone="safety" title="Your privacy">
          Uploaded PDFs and session records are stored by the configured backend until you use Delete session. The browser stores only the session ID and display state.
        </Notice>
      </aside>
    </div>
  );
}
