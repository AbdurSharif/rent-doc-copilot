import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useSession, getScenario, getChecklist, getDocsForHousehold } from "@/store/session";
import { useEngine } from "@/services/engine";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/safety/Notice";
import { ReadinessBadge } from "./workflow.readiness";
import { CHALLENGE } from "@/config/challenge";
import { COMPARISON_LABEL } from "@/lib/annualization";
import { usd } from "@/lib/formatting";
import { Download, FileJson } from "lucide-react";
import jsPDF from "jspdf";

export const Route = createFileRoute("/workflow/packet")({
  head: () => ({ meta: [{ title: "Preview & Download Packet — RealDoor" }, { name: "description", content: "Renter-controlled preview and download of the readiness packet." }] }),
  component: PacketPage,
});

function PacketPage() {
  const setStep = useSession((s) => s.setStep);
  useEffect(() => setStep(6), [setStep]);
  const scenario = useSession((s) => s.loadedScenario);
  const fields = useSession((s) => s.fields);
  const packetExcluded = useSession((s) => s.packetExcluded);
  const toggleExcluded = useSession((s) => s.toggleDocumentExcluded);
  const notes = useSession((s) => s.renterNotes);
  const setNotes = useSession((s) => s.setRenterNotes);
  const [downloaded, setDownloaded] = useState<string | null>(null);
  const { calculation, comparison, readiness, householdSize } = useEngine();

  if (!scenario) return <Notice tone="info" title="Load a scenario first"><Link to="/workflow/documents" className="underline">Go to documents</Link></Notice>;

  const scen = getScenario(scenario);
  const checklist = getChecklist(scenario);
  const docs = getDocsForHousehold(scenario);
  const gold = scen?.expected_readiness ?? "NEEDS_REVIEW";

  const packet = {
    challengeConfigurationVersion: CHALLENGE,
    generatedAt: new Date().toISOString(),
    household: { id: scenario, size: householdSize, scenario: scen?.scenario },
    documents: docs.filter((d) => !packetExcluded[d.document_id]).map((d) => ({
      document_id: d.document_id, document_type: d.document_type, filename: d.filename, rasterized: d.rasterized,
    })),
    confirmedFields: Object.values(fields)
      .filter((f) => f.state === "CONFIRMED" || f.state === "CORRECTED_CONFIRMED")
      .map((f) => ({
        field: f.field_name, value: f.state === "CORRECTED_CONFIRMED" ? f.correctedValue : f.value,
        originalValue: f.state === "CORRECTED_CONFIRMED" ? f.value : undefined,
        state: f.state, documentId: f.document_id, page: f.page, sourceBox: f.source_box,
        correctionNote: f.correctionNote, correctionAt: f.correctionAt,
      })),
    calculation, comparison, readiness,
    checklist,
    renterNotes: notes,
    disclaimer: "This packet organizes renter-confirmed information and frozen challenge rules for human review. It does not determine eligibility, approval, denial, priority, qualification, acceptance, vacancy, or waitlist status.",
  };

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `realdoor-${scenario}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded("JSON evidence bundle downloaded.");
  };

  const downloadPdf = () => {
    const doc = new jsPDF({ unit: "pt", format: "letter" });
    let y = 60;
    const line = (txt: string, size = 11, bold = false) => {
      doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(size);
      const lines = doc.splitTextToSize(txt, 480);
      lines.forEach((l: string) => { if (y > 740) { doc.addPage(); y = 60; } doc.text(l, 60, y); y += size + 4; });
    };
    line("RealDoor Readiness Packet", 20, true);
    line(`Research prototype · organizer pack status: ${CHALLENGE.packStatus}`, 9);
    y += 6;
    line(`Household ${packet.household.id} · Size ${packet.household.size} · Scenario ${packet.household.scenario}`, 12, true);
    line(`Generated ${new Date(packet.generatedAt).toLocaleString()}`, 9);
    y += 10;
    line("Confirmed fields", 14, true);
    packet.confirmedFields.forEach((f) => line(`• ${f.field}: ${f.value}  (${f.documentId} p.${f.page})`, 10));
    y += 6;
    line("Income calculation", 14, true);
    calculation?.steps.forEach((s) => line(`${s.label}: ${s.formula} → ${usd(s.subtotal)}`, 10));
    line(`Total annualized: ${calculation ? usd(calculation.totalAnnualized) : "—"}`, 11, true);
    y += 6;
    line("Frozen threshold comparison", 14, true);
    line(`Rule year ${CHALLENGE.thresholdRuleYear} · Effective ${CHALLENGE.thresholdEffectiveDate} · ${CHALLENGE.thresholdGeography} · source p.${CHALLENGE.thresholdSourcePage}`, 9);
    if (comparison) {
      line(`Threshold: ${comparison.threshold != null ? usd(comparison.threshold) : "—"}`, 11);
      line(COMPARISON_LABEL[comparison.comparison], 11);
      line("This is a numerical comparison only. It is not an eligibility, qualification, approval, or acceptance decision.", 9);
    }
    y += 6;
    line("Readiness", 14, true);
    line(gold, 12, true);
    readiness?.reasons.forEach((r) => line(`- ${r.reasonCode ?? "issue"}: ${r.explanation}`, 10));
    y += 6;
    if (notes) { line("Renter notes", 14, true); line(notes, 10); y += 6; }
    line("Disclaimer", 12, true);
    line(packet.disclaimer, 9);
    line("Nothing has been sent to a property, owner, housing provider, government agency, or other organization.", 9);
    doc.save(`realdoor-${scenario}.pdf`);
    setDownloaded("PDF readiness packet downloaded.");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <div>
          <h1 className="text-3xl font-serif">Preview &amp; download packet</h1>
          <p className="text-sm text-muted-foreground mt-1">You control what's included. Nothing is sent anywhere automatically.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={downloadJson}><FileJson className="h-4 w-4 mr-1" aria-hidden />JSON</Button>
          <Button onClick={downloadPdf}><Download className="h-4 w-4 mr-1" aria-hidden />PDF</Button>
        </div>
      </div>

      <Notice tone="safety" title="Before you download">
        You are downloading a renter-controlled readiness packet. Nothing has been sent to a property, owner, housing provider, government agency, or other organization.
      </Notice>

      {downloaded && <div aria-live="polite" className="text-sm text-accent-foreground">{downloaded}</div>}

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="paper-card p-5 space-y-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Cover</div>
            <h2 className="font-serif text-2xl mt-1">RealDoor Readiness Packet</h2>
            <p className="text-xs text-muted-foreground">Research prototype · {CHALLENGE.packStatus}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <Row k="Household" v={scenario} />
            <Row k="Size" v={householdSize ?? "—"} />
            <Row k="Challenge date" v={CHALLENGE.challengeDate} />
            <Row k="Rule year" v={CHALLENGE.thresholdRuleYear} />
          </div>
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">Readiness</div>
            <ReadinessBadge status={gold} />
          </div>
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">Income summary</div>
            {calculation ? (
              <div className="text-sm">
                Total annualized <strong>{usd(calculation.totalAnnualized)}</strong>. Threshold <strong>{comparison?.threshold != null ? usd(comparison.threshold) : "—"}</strong>.
                <div className="text-muted-foreground">{comparison ? COMPARISON_LABEL[comparison.comparison] : ""}</div>
              </div>
            ) : <div className="text-sm text-muted-foreground">No confirmed income yet.</div>}
          </div>
          <div>
            <Label htmlFor="renter-notes" className="text-xs uppercase tracking-widest text-muted-foreground">Renter notes</Label>
            <Textarea id="renter-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything you'd like a reviewer to know…" className="mt-1" />
          </div>
        </section>

        <aside className="paper-card p-5 space-y-3">
          <h3 className="font-serif text-lg">Documents in packet</h3>
          <ul className="space-y-2 text-sm">
            {docs.map((d) => (
              <li key={d.document_id} className="flex items-start gap-2">
                <Checkbox
                  id={`inc-${d.document_id}`}
                  checked={!packetExcluded[d.document_id]}
                  onCheckedChange={() => toggleExcluded(d.document_id)}
                />
                <Label htmlFor={`inc-${d.document_id}`} className="text-sm leading-snug">
                  {d.document_id} · {d.document_type.replace(/_/g, " ")}
                </Label>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Unchecked documents are excluded from the downloaded packet.</p>
        </aside>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div><div className="text-xs text-muted-foreground">{k}</div><div className="font-medium">{v}</div></div>;
}
