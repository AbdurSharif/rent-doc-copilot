import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useSession, effectiveValue, isUsableDownstream } from "@/store/session";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/safety/Notice";
import { ReadinessBadge } from "./workflow.readiness";
import { Download, FileJson } from "lucide-react";
import jsPDF from "jspdf";

export const Route = createFileRoute("/workflow/packet")({
  head: () => ({
    meta: [
      { title: "Preview & Download Packet — RealDoor" },
      { name: "description", content: "Renter-controlled preview of backend evaluation results." },
    ],
  }),
  component: PacketPage,
});

function PacketPage() {
  const setStep = useSession((state) => state.setStep);
  const sessionId = useSession((state) => state.sessionId);
  const documents = useSession((state) => state.documents);
  const fields = useSession((state) => state.fields);
  const result = useSession((state) => state.evaluation);
  const packetExcluded = useSession((state) => state.packetExcluded);
  const toggleExcluded = useSession((state) => state.toggleDocumentExcluded);
  const notes = useSession((state) => state.renterNotes);
  const setNotes = useSession((state) => state.setRenterNotes);
  const [downloaded, setDownloaded] = useState<string | null>(null);
  useEffect(() => {
    setStep(6);
  }, [setStep]);

  if (!sessionId)
    return (
      <Notice tone="info" title="Start a session first">
        <Link to="/workflow/welcome" className="underline">
          Go to consent
        </Link>
      </Notice>
    );
  if (!result)
    return (
      <Notice tone="info" title="Backend evaluation required">
        <Link to="/workflow/profile" className="underline">
          Confirm the required fields
        </Link>{" "}
        before previewing a packet.
      </Notice>
    );

  const confirmedFields = Object.values(fields)
    .filter(isUsableDownstream)
    .map((field) => ({
      field: field.field_name,
      value: effectiveValue(field),
      original_value: field.extracted_value,
      status: field.status,
      document_id: field.document_id,
      page: field.page_number,
      bbox: field.bbox,
      evidence_text: field.evidence_text,
    }));
  const packet = {
    session_id: sessionId,
    generated_at: new Date().toISOString(),
    documents: documents.filter((document) => !packetExcluded[document.document_id]),
    confirmed_fields: confirmedFields,
    backend_evaluation: result,
    renter_notes: notes,
    disclaimer:
      "This packet organizes renter-confirmed information and frozen challenge rules for human review. It does not determine eligibility, approval, denial, priority, qualification, acceptance, property availability, vacancy, or waitlist status.",
  };

  const downloadJson = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `realdoor-${sessionId}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded("JSON evidence bundle downloaded.");
  };
  const downloadPdf = () => {
    const pdf = new jsPDF({ unit: "pt", format: "letter" });
    let y = 60;
    const line = (text: string, size = 11, bold = false) => {
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(size);
      for (const part of pdf.splitTextToSize(text, 480)) {
        if (y > 740) {
          pdf.addPage();
          y = 60;
        }
        pdf.text(part, 60, y);
        y += size + 4;
      }
    };
    line("RealDoor Readiness Packet", 20, true);
    line(`Session ${sessionId}`, 9);
    y += 8;
    line("Renter-confirmed fields", 14, true);
    confirmedFields.forEach((field) =>
      line(`• ${field.field}: ${String(field.value)} (${field.document_id}, p.${field.page})`, 10),
    );
    y += 6;
    line("Backend evaluation", 14, true);
    line(`Annualized household income: ${money(result.evaluation.annualized_income)}`);
    line(
      `Frozen threshold: ${result.evaluation.threshold == null ? "Unavailable" : money(result.evaluation.threshold)}`,
    );
    line(`Comparison: ${result.evaluation.comparison.replace(/_/g, " ")}`);
    line(`Readiness: ${result.evaluation.readiness_status}`, 12, true);
    result.evaluation.review_reasons.forEach((reason) => line(`• ${reason}`, 10));
    y += 6;
    if (notes) {
      line("Renter notes", 14, true);
      line(notes, 10);
      y += 6;
    }
    line("Disclaimer", 12, true);
    line(packet.disclaimer, 9);
    line(result.evaluation.decision_boundary, 9);
    pdf.save(`realdoor-${sessionId}.pdf`);
    setDownloaded("PDF readiness packet downloaded.");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-3xl font-serif">Preview &amp; download packet</h1>
          <p className="text-sm text-muted-foreground mt-1">
            The preview uses persisted backend evaluation results. Nothing is sent automatically.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={downloadJson}>
            <FileJson className="h-4 w-4 mr-1" aria-hidden />
            JSON
          </Button>
          <Button onClick={downloadPdf}>
            <Download className="h-4 w-4 mr-1" aria-hidden />
            PDF
          </Button>
        </div>
      </div>
      <Notice tone="safety" title="Before you download">
        You control this local download. Nothing is sent to a property, owner, housing provider,
        government agency, or other organization.
      </Notice>
      {downloaded && (
        <div aria-live="polite" className="text-sm text-accent-foreground">
          {downloaded}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="paper-card p-5 space-y-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Cover</div>
            <h2 className="font-serif text-2xl mt-1">RealDoor Readiness Packet</h2>
            <p className="text-xs text-muted-foreground">
              Backend profile version {result.profile_version}
            </p>
          </div>
          <ReadinessBadge status={result.evaluation.readiness_status} />
          <div className="text-sm">
            <Row k="Annualized income" v={money(result.evaluation.annualized_income)} />
            <Row
              k="Frozen threshold"
              v={
                result.evaluation.threshold == null
                  ? "Unavailable"
                  : money(result.evaluation.threshold)
              }
            />
            <Row k="Comparison" v={result.evaluation.comparison.replace(/_/g, " ")} />
          </div>
          <div>
            <Label
              htmlFor="renter-notes"
              className="text-xs uppercase tracking-widest text-muted-foreground"
            >
              Renter notes
            </Label>
            <Textarea
              id="renter-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="mt-1"
            />
          </div>
          <p className="text-xs text-muted-foreground">{result.evaluation.decision_boundary}</p>
        </section>
        <aside className="paper-card p-5 space-y-3">
          <h3 className="font-serif text-lg">Documents in packet</h3>
          <ul className="space-y-2 text-sm">
            {documents.map((document) => (
              <li key={document.document_id} className="flex items-start gap-2">
                <Checkbox
                  id={`inc-${document.document_id}`}
                  checked={!packetExcluded[document.document_id]}
                  onCheckedChange={() => toggleExcluded(document.document_id)}
                />
                <Label htmlFor={`inc-${document.document_id}`} className="text-sm leading-snug">
                  {document.original_filename} ·{" "}
                  {document.document_type?.replace(/_/g, " ") ?? "unclassified"}
                </Label>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-medium text-right">{v}</span>
    </div>
  );
}
function money(value: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Number(value));
}
