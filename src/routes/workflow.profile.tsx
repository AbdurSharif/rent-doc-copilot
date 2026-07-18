import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useSession, getDocsForHousehold, type ExtractedFieldRecord } from "@/store/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Notice } from "@/components/safety/Notice";
import { Check, Edit3, X, HelpCircle, ArrowRight, FileText } from "lucide-react";

export const Route = createFileRoute("/workflow/profile")({
  head: () => ({ meta: [{ title: "Review & Confirm Profile — RealDoor" }, { name: "description", content: "Review extracted fields with page and source-box evidence, then confirm or correct them." }] }),
  component: ProfilePage,
});

function ProfilePage() {
  const nav = useNavigate();
  const setStep = useSession((s) => s.setStep);
  const scenario = useSession((s) => s.loadedScenario);
  const fields = useSession((s) => s.fields);
  const order = useSession((s) => s.fieldOrder);
  useEffect(() => setStep(3), [setStep]);

  const [selectedId, setSelectedId] = useState<string | null>(order[0] ?? null);
  useEffect(() => { if (!selectedId && order[0]) setSelectedId(order[0]); }, [order, selectedId]);

  if (!scenario) {
    return <Notice tone="info" title="Load a scenario first"><Link to="/workflow/documents" className="underline">Go to documents</Link></Notice>;
  }

  const selected = selectedId ? fields[selectedId] : null;

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <div>
          <h1 className="text-3xl font-serif">Review &amp; confirm profile</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Select a field to see its source page and source-box. Confirm, correct, or mark as not present.
          </p>
        </div>
        <Button onClick={() => { setStep(4); nav({ to: "/workflow/understand" }); }}>
          Continue<ArrowRight className="ml-2 h-4 w-4" aria-hidden />
        </Button>
      </div>

      <Notice tone="info" title="What is extraction confidence?">
        Extraction confidence describes how certain the system is that it read the document correctly. It does not describe renter credibility, eligibility, or application quality.
      </Notice>

      <div className="hidden md:grid gap-4 md:grid-cols-[1.15fr_1fr]">
        <DocumentViewer selected={selected} />
        <FieldList fields={fields} order={order} selectedId={selectedId} onSelect={setSelectedId} />
      </div>

      <div className="md:hidden">
        <Tabs defaultValue="fields">
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="doc">Document</TabsTrigger>
            <TabsTrigger value="fields">Fields</TabsTrigger>
          </TabsList>
          <TabsContent value="doc"><DocumentViewer selected={selected} /></TabsContent>
          <TabsContent value="fields"><FieldList fields={fields} order={order} selectedId={selectedId} onSelect={setSelectedId} /></TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function DocumentViewer({ selected }: { selected: ExtractedFieldRecord | null }) {
  const scenario = useSession((s) => s.loadedScenario);
  const docs = scenario ? getDocsForHousehold(scenario) : [];
  const doc = selected ? docs.find((d) => d.document_id === selected.document_id) : docs[0];
  const box = selected?.source_box;
  const pageWidth = 612, pageHeight = 792;
  const displayWidth = 460;
  const scale = displayWidth / pageWidth;
  const displayHeight = pageHeight * scale;

  return (
    <div className="paper-card p-4">
      <div className="text-xs text-muted-foreground mb-2 flex items-center gap-2">
        <FileText className="h-3.5 w-3.5" aria-hidden />
        {doc?.document_id} · {doc?.document_type.replace(/_/g, " ")} · page {selected?.page ?? 1}
      </div>
      <div className="relative mx-auto" style={{ width: displayWidth, height: displayHeight }}>
        <div className="absolute inset-0 sand-panel grid place-items-center text-center px-6">
          <div>
            <div className="uppercase text-[10px] tracking-widest text-muted-foreground">SYNTHETIC — NOT A REAL DOCUMENT</div>
            <div className="font-serif text-lg mt-2">{doc?.document_type.replace(/_/g, " ")}</div>
            <div className="text-xs text-muted-foreground mt-1">Placeholder preview · PDF fixture pending organizer delivery</div>
            {selected?.supporting_text && (
              <div className="mt-4 text-xs bg-card border border-border rounded p-2 max-w-xs mx-auto">
                <div className="text-muted-foreground uppercase text-[9px] tracking-widest">Supporting text</div>
                <div className="mt-1">{selected.supporting_text}</div>
              </div>
            )}
          </div>
        </div>
        {box && (
          <div
            aria-label={`Source box for ${selected?.field_name}, page ${box.page}`}
            className="absolute border-2 border-accent bg-accent/10 pointer-events-none"
            style={{
              left: box.x0 * scale,
              // PDF coords: y grows up from bottom. Convert to top-based.
              top: (pageHeight - box.y1) * scale,
              width: (box.x1 - box.x0) * scale,
              height: (box.y1 - box.y0) * scale,
            }}
          />
        )}
      </div>
      <p className="text-xs text-muted-foreground mt-2">Source-box coordinates use PDF points on a 612 × 792 page. Malformed boxes fail schema validation and mark the field as needing review.</p>
    </div>
  );
}

function FieldList({
  fields, order, selectedId, onSelect,
}: {
  fields: Record<string, ExtractedFieldRecord>;
  order: string[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div aria-live="polite" className="space-y-2 max-h-[70vh] overflow-auto pr-1">
      {order.map((id) => (
        <FieldCard key={id} field={fields[id]} selected={id === selectedId} onSelect={() => onSelect(id)} />
      ))}
    </div>
  );
}

function FieldCard({ field, selected, onSelect }: { field: ExtractedFieldRecord; selected: boolean; onSelect: () => void }) {
  const confirm = useSession((s) => s.confirmField);
  const reject = useSession((s) => s.rejectField);
  const markNotPresent = useSession((s) => s.markNotPresent);
  const [editOpen, setEditOpen] = useState(false);

  const stateLabel = STATE_LABEL[field.state];
  return (
    <article className={`paper-card p-3 ${selected ? "ring-2 ring-accent" : ""}`}>
      <button onClick={onSelect} className="w-full text-left" aria-label={`Select field ${field.field_name}`}>
        <div className="flex items-baseline justify-between">
          <span className="font-medium text-sm">{field.field_name.replace(/_/g, " ")}</span>
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{field.confidence} conf.</span>
        </div>
        <div className="text-sm mt-0.5">
          {field.state === "CORRECTED_CONFIRMED" ? (
            <>
              <span className="line-through text-muted-foreground">{String(field.value)}</span>{" "}
              <span className="font-medium">{String(field.correctedValue)}</span>
            </>
          ) : (
            <span className={field.state === "REJECTED_BY_RENTER" ? "line-through text-muted-foreground" : ""}>{String(field.value)}</span>
          )}
        </div>
        <div className="text-xs text-muted-foreground mt-1">
          {field.document_id} · page {field.page}
        </div>
        <div className={`text-[10px] uppercase tracking-widest mt-1 ${STATE_TONE[field.state]}`}>{stateLabel}</div>
      </button>
      <div className="flex flex-wrap gap-1 mt-2">
        <Button size="sm" variant="outline" onClick={() => confirm(field.id)}>
          <Check className="h-3 w-3 mr-1" aria-hidden />Confirm
        </Button>
        <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
          <Edit3 className="h-3 w-3 mr-1" aria-hidden />Correct
        </Button>
        <Button size="sm" variant="ghost" onClick={() => reject(field.id)} aria-label="Cannot confirm">
          <X className="h-3 w-3 mr-1" aria-hidden />Can't confirm
        </Button>
        <Button size="sm" variant="ghost" onClick={() => markNotPresent(field.id)}>
          <HelpCircle className="h-3 w-3 mr-1" aria-hidden />Not present
        </Button>
      </div>
      <CorrectionDialog open={editOpen} onOpenChange={setEditOpen} field={field} />
    </article>
  );
}

const STATE_LABEL: Record<ExtractedFieldRecord["state"], string> = {
  EXTRACTED_UNCONFIRMED: "Extracted, awaiting confirmation",
  CONFIRMED: "Confirmed",
  CORRECTED_CONFIRMED: "Corrected & confirmed",
  LOW_CONFIDENCE_REVIEW_REQUIRED: "Low confidence — review required",
  UNCERTAIN: "Uncertain",
  NOT_PRESENT: "Marked not present",
  REJECTED_BY_RENTER: "Rejected by renter",
  INVALID_SOURCE_BOX: "Invalid source box",
  REMOVED: "Removed",
};
const STATE_TONE: Record<ExtractedFieldRecord["state"], string> = {
  EXTRACTED_UNCONFIRMED: "text-muted-foreground",
  CONFIRMED: "text-accent-foreground",
  CORRECTED_CONFIRMED: "text-accent-foreground",
  LOW_CONFIDENCE_REVIEW_REQUIRED: "text-warn-foreground",
  UNCERTAIN: "text-warn-foreground",
  NOT_PRESENT: "text-muted-foreground",
  REJECTED_BY_RENTER: "text-destructive",
  INVALID_SOURCE_BOX: "text-destructive",
  REMOVED: "text-muted-foreground",
};

function CorrectionDialog({ open, onOpenChange, field }: { open: boolean; onOpenChange: (b: boolean) => void; field: ExtractedFieldRecord }) {
  const correct = useSession((s) => s.correctField);
  const [val, setVal] = useState<string>(String(field.correctedValue ?? field.value));
  const [note, setNote] = useState<string>(field.correctionNote ?? "");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Correct “{field.field_name.replace(/_/g, " ")}”</DialogTitle>
          <DialogDescription>The original extracted value is preserved. Corrected values recompute downstream calculations and readiness.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="grid gap-1"><Label>Extracted value</Label><Input readOnly value={String(field.value)} /></div>
          <div className="grid gap-1"><Label htmlFor="cv">Corrected value</Label><Input id="cv" value={val} onChange={(e) => setVal(e.target.value)} /></div>
          <div className="grid gap-1"><Label htmlFor="cn">Correction note (optional)</Label><Textarea id="cn" value={note} onChange={(e) => setNote(e.target.value)} /></div>
          <div className="text-xs text-muted-foreground">
            Source evidence: {field.document_id}, page {field.page}. Timestamp will be recorded on save.
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => { const parsed = /^-?\d+(\.\d+)?$/.test(val) ? Number(val) : val; correct(field.id, parsed, note); onOpenChange(false); }}>
            Confirm correction
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
