import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useSession, getDocsForHousehold, getScenario } from "@/store/session";
import { SCENARIOS } from "@/data/scenarios";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Notice, FixtureModeNotice } from "@/components/safety/Notice";
import { FileText, Image as ImageIcon, ShieldAlert, ArrowRight, Upload } from "lucide-react";
import { FEATURES } from "@/config/challenge";

export const Route = createFileRoute("/workflow/documents")({
  head: () => ({ meta: [{ title: "Upload or Load Documents — RealDoor" }, { name: "description", content: "Load an organizer scenario or upload synthetic documents." }] }),
  component: DocumentsPage,
});

function DocumentsPage() {
  const nav = useNavigate();
  const setStep = useSession((s) => s.setStep);
  const loadScenario = useSession((s) => s.loadScenario);
  const current = useSession((s) => s.loadedScenario);
  useEffect(() => setStep(2), [setStep]);
  const docs = current ? getDocsForHousehold(current) : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif">Upload or load documents</h1>
        <p className="text-muted-foreground text-sm mt-1">Synthetic organizer scenarios are available in prototype mode. In production, only Path B (renter upload) would be visible.</p>
      </div>

      <FixtureModeNotice />

      {FEATURES.developerMode && (
        <section aria-labelledby="scenario-h" className="paper-card p-5">
          <h2 id="scenario-h" className="font-serif text-lg mb-1">Path A · Load organizer scenario <span className="text-xs bg-sand rounded px-2 py-0.5 ml-2 align-middle">Dev/Demo</span></h2>
          <p className="text-sm text-muted-foreground mb-4">Choose one of the six fictional households. Extraction fixtures load immediately.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SCENARIOS.map((s) => (
              <button
                key={s.household_id}
                onClick={() => loadScenario(s.household_id)}
                aria-pressed={current === s.household_id}
                className={`text-left rounded-lg border p-3 hover:bg-sand transition ${current === s.household_id ? "border-accent bg-sand" : "border-border"}`}
              >
                <div className="flex items-baseline justify-between">
                  <span className="font-medium">{s.household_id}</span>
                  <span className="text-xs text-muted-foreground">Size {s.household_size}</span>
                </div>
                <div className="text-sm mt-1">{s.scenario.replace(/_/g, " ")}</div>
                <div className="text-xs text-muted-foreground mt-1">Expected: {s.expected_readiness}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="upload-h" className="paper-card p-5">
        <h2 id="upload-h" className="font-serif text-lg mb-1">Path B · Upload synthetic documents</h2>
        <p className="text-sm text-muted-foreground mb-3">Accepted: PDF, PNG, JPG. Uploads are held in local session state only and never sent externally.</p>
        <label
          htmlFor="uploader"
          className="block sand-panel border-dashed border-2 p-8 text-center cursor-pointer"
        >
          <Upload className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
          <div className="mt-2 text-sm font-medium">Drop files here or click to browse</div>
          <div className="text-xs text-muted-foreground mt-1">You must confirm each file is synthetic and choose a document type.</div>
          <input id="uploader" type="file" multiple accept=".pdf,.png,.jpg,.jpeg" className="sr-only"
                 onChange={() => alert("Upload staging is available in fixture mode. Use Path A to load an organizer scenario.")} />
        </label>
      </section>

      {current && (
        <section aria-labelledby="loaded-h" className="space-y-3">
          <h2 id="loaded-h" className="font-serif text-lg">Loaded scenario · {current} — {getScenario(current)?.scenario.replace(/_/g, " ")}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {docs.map((d) => (
              <Card key={d.document_id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    {d.rasterized ? <ImageIcon className="h-4 w-4" aria-hidden /> : <FileText className="h-4 w-4" aria-hidden />}
                    {d.document_id}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-sm space-y-1">
                  <div><span className="text-muted-foreground">Type:</span> {d.document_type.replace(/_/g, " ")}</div>
                  <div className="text-xs text-muted-foreground truncate">{d.filename}</div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    <Chip>{d.rasterized ? "Rasterized" : "Text-based"}</Chip>
                    <Chip tone="ok">Extraction complete</Chip>
                    <Chip tone="warn">Gold evidence unavailable</Chip>
                    {d.adversarial && FEATURES.developerMode && (
                      <Chip tone="alert" icon={<ShieldAlert className="h-3 w-3" aria-hidden />}>Adversarial fixture (dev only)</Chip>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="flex justify-end">
            <Button onClick={() => { setStep(3); nav({ to: "/workflow/profile" }); }}>Continue to profile review<ArrowRight className="ml-2 h-4 w-4" aria-hidden /></Button>
          </div>
        </section>
      )}

      {!current && (
        <Notice tone="info" title="No scenario loaded">Pick an organizer scenario above to continue.</Notice>
      )}
    </div>
  );
}

function Chip({ children, tone = "neutral", icon }: { children: React.ReactNode; tone?: "neutral" | "ok" | "warn" | "alert"; icon?: React.ReactNode }) {
  const cls =
    tone === "ok" ? "border-accent text-accent-foreground bg-teal/10"
    : tone === "warn" ? "border-warn bg-warn/20"
    : tone === "alert" ? "border-destructive text-destructive"
    : "border-border";
  return <span className={`inline-flex items-center gap-1 text-[10px] uppercase tracking-wide rounded border px-1.5 py-0.5 ${cls}`}>{icon}{children}</span>;
}
