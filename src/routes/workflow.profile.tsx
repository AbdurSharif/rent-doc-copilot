import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useSession, effectiveValue, type ExtractedFieldRecord } from "@/store/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Notice } from "@/components/safety/Notice";
import { ArrowRight, Check, Edit3, FileText, HelpCircle, Loader2, X } from "lucide-react";

export const Route = createFileRoute("/workflow/profile")({
  head: () => ({
    meta: [
      { title: "Review & Confirm Profile — RealDoor" },
      {
        name: "description",
        content: "Review extracted fields and source evidence, then confirm or correct them.",
      },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const nav = useNavigate();
  const setStep = useSession((state) => state.setStep);
  const sessionId = useSession((state) => state.sessionId);
  const fields = useSession((state) => state.fields);
  const order = useSession((state) => state.fieldOrder);
  const error = useSession((state) => state.operationError);
  const refresh = useSession((state) => state.refresh);
  const [selectedId, setSelectedId] = useState<string | null>(order[0] ?? null);

  useEffect(() => {
    setStep(3);
  }, [setStep]);
  useEffect(() => {
    if (sessionId) refresh().catch(() => undefined);
  }, [sessionId, refresh]);
  useEffect(() => {
    if (!selectedId || !fields[selectedId]) setSelectedId(order[0] ?? null);
  }, [fields, order, selectedId]);

  if (!sessionId || order.length === 0) {
    return (
      <Notice tone="info" title="Extract documents first">
        <Link to="/workflow/documents" className="underline">
          Go to documents
        </Link>
      </Notice>
    );
  }

  const selected = selectedId ? fields[selectedId] : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-3xl font-serif">Review &amp; confirm profile</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Select a field to inspect its evidence. Confirm, correct, mark uncertain, or reject it.
          </p>
        </div>
        <Button
          onClick={() => {
            setStep(4);
            nav({ to: "/workflow/understand" });
          }}
        >
          Continue
          <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
        </Button>
      </div>

      <Notice tone="info" title="What is extraction confidence?">
        Confidence estimates how certain the extraction system is that it read the document
        correctly. It does not describe renter credibility, eligibility, or application quality.
      </Notice>
      {error && (
        <Notice tone="warn" title="Field update failed">
          {error}
        </Notice>
      )}

      <div className="hidden md:grid gap-4 md:grid-cols-[1.15fr_1fr]">
        <EvidenceViewer selected={selected} />
        <FieldList fields={fields} order={order} selectedId={selectedId} onSelect={setSelectedId} />
      </div>
      <div className="md:hidden">
        <Tabs defaultValue="fields">
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="evidence">Evidence</TabsTrigger>
            <TabsTrigger value="fields">Fields</TabsTrigger>
          </TabsList>
          <TabsContent value="evidence">
            <EvidenceViewer selected={selected} />
          </TabsContent>
          <TabsContent value="fields">
            <FieldList
              fields={fields}
              order={order}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function EvidenceViewer({ selected }: { selected: ExtractedFieldRecord | null }) {
  const pageWidth = 612;
  const pageHeight = 792;
  const displayWidth = 460;
  const scale = displayWidth / pageWidth;
  if (!selected)
    return (
      <div className="paper-card p-5 text-sm text-muted-foreground">
        Select a field to view evidence.
      </div>
    );
  const [x0, y0, x1, y1] = selected.bbox;
  return (
    <div className="paper-card p-4">
      <div className="text-xs text-muted-foreground mb-2 flex items-center gap-2">
        <FileText className="h-3.5 w-3.5" aria-hidden />
        {selected.document_name} · {selected.document_type?.replace(/_/g, " ") ?? "document"} · page{" "}
        {selected.page_number}
      </div>
      <div
        className="relative mx-auto max-w-full overflow-hidden"
        style={{ width: displayWidth, height: pageHeight * scale }}
      >
        <div className="absolute inset-0 sand-panel grid place-items-center text-center px-6">
          <div>
            <div className="uppercase text-[10px] tracking-widest text-muted-foreground">
              Source evidence
            </div>
            <div className="font-serif text-lg mt-2">{selected.field_name.replace(/_/g, " ")}</div>
            <div className="mt-4 text-sm bg-card border border-border rounded p-3 max-w-xs mx-auto">
              {selected.evidence_text ?? "No evidence text was returned."}
            </div>
          </div>
        </div>
        <div
          aria-label={`Bounding box for ${selected.field_name}`}
          className="absolute border-2 border-accent bg-accent/10 pointer-events-none"
          style={{
            left: x0 * scale,
            top: (pageHeight - y1) * scale,
            width: (x1 - x0) * scale,
            height: (y1 - y0) * scale,
          }}
        />
      </div>
      <p className="text-xs text-muted-foreground mt-2">
        Bounding box: [{selected.bbox.join(", ")}] · {selected.bbox_units}. The backend verified
        this evidence before persistence.
      </p>
    </div>
  );
}

function FieldList({
  fields,
  order,
  selectedId,
  onSelect,
}: {
  fields: Record<string, ExtractedFieldRecord>;
  order: string[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div aria-live="polite" className="space-y-2 max-h-[70vh] overflow-auto pr-1">
      {order.map((id) => (
        <FieldCard
          key={id}
          field={fields[id]}
          selected={id === selectedId}
          onSelect={() => onSelect(id)}
        />
      ))}
    </div>
  );
}

function FieldCard({
  field,
  selected,
  onSelect,
}: {
  field: ExtractedFieldRecord;
  selected: boolean;
  onSelect: () => void;
}) {
  const confirm = useSession((state) => state.confirmField);
  const uncertain = useSession((state) => state.markUncertain);
  const reject = useSession((state) => state.rejectField);
  const activeId = useSession((state) => state.activeFieldId);
  const [editOpen, setEditOpen] = useState(false);
  const busy = activeId === field.id;
  const value = effectiveValue(field);

  return (
    <article className={`paper-card p-3 ${selected ? "ring-2 ring-accent" : ""}`}>
      <button
        onClick={onSelect}
        className="w-full text-left"
        aria-label={`Select field ${field.field_name}`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-medium text-sm">{field.field_name.replace(/_/g, " ")}</span>
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
            {Math.round(field.confidence * 100)}% confidence
          </span>
        </div>
        <div className="text-sm mt-0.5">
          {field.status === "corrected" && (
            <>
              <span className="line-through text-muted-foreground">
                {String(field.extracted_value)}
              </span>{" "}
            </>
          )}
          <span
            className={
              field.status === "rejected" ? "line-through text-muted-foreground" : "font-medium"
            }
          >
            {String(value)}
          </span>
        </div>
        <div className="text-xs text-muted-foreground mt-1">
          {field.document_name} · page {field.page_number}
        </div>
        <div className={`text-[10px] uppercase tracking-widest mt-1 ${STATUS_TONE[field.status]}`}>
          {STATUS_LABEL[field.status]}
        </div>
      </button>
      <div className="flex flex-wrap gap-1 mt-2">
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => confirm(field.id).catch(() => undefined)}
        >
          {busy ? (
            <Loader2 className="h-3 w-3 mr-1 animate-spin" aria-hidden />
          ) : (
            <Check className="h-3 w-3 mr-1" aria-hidden />
          )}
          Confirm
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditOpen(true)}>
          <Edit3 className="h-3 w-3 mr-1" aria-hidden />
          Correct
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => uncertain(field.id).catch(() => undefined)}
        >
          <HelpCircle className="h-3 w-3 mr-1" aria-hidden />
          Uncertain
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => reject(field.id).catch(() => undefined)}
        >
          <X className="h-3 w-3 mr-1" aria-hidden />
          Reject
        </Button>
      </div>
      <CorrectionDialog open={editOpen} onOpenChange={setEditOpen} field={field} />
    </article>
  );
}

const STATUS_LABEL: Record<ExtractedFieldRecord["status"], string> = {
  unconfirmed: "Unconfirmed",
  confirmed: "Confirmed",
  corrected: "Corrected & confirmed",
  uncertain: "Uncertain",
  rejected: "Rejected",
};
const STATUS_TONE: Record<ExtractedFieldRecord["status"], string> = {
  unconfirmed: "text-muted-foreground",
  confirmed: "text-accent-foreground",
  corrected: "text-accent-foreground",
  uncertain: "text-warn-foreground",
  rejected: "text-destructive",
};

function CorrectionDialog({
  open,
  onOpenChange,
  field,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  field: ExtractedFieldRecord;
}) {
  const correct = useSession((state) => state.correctField);
  const activeId = useSession((state) => state.activeFieldId);
  const [value, setValue] = useState(String(field.confirmed_value ?? field.extracted_value));
  const busy = activeId === field.id;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Correct “{field.field_name.replace(/_/g, " ")}”</DialogTitle>
          <DialogDescription>
            The backend preserves the original value and recalculates from the corrected value when
            enough confirmed information exists.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="grid gap-1">
            <Label>Extracted value</Label>
            <Input readOnly value={String(field.extracted_value)} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor={`correction-${field.id}`}>Corrected value</Label>
            <Input
              id={`correction-${field.id}`}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </div>
          <div className="text-xs text-muted-foreground">
            Evidence: {field.document_name}, page {field.page_number}.
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!value.trim() || busy}
            onClick={async () => {
              const parsed = /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value;
              try {
                await correct(field.id, parsed);
                onOpenChange(false);
              } catch {
                /* Store error is visible on the page. */
              }
            }}
          >
            {busy && <Loader2 className="h-4 w-4 mr-1 animate-spin" aria-hidden />}Save correction
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
