import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { useSession, effectiveValue, type ExtractedFieldRecord } from "@/store/session";
import { realdoorApi } from "@/services/realdoor-api";
import { isValidSourceBox, pdfBoxToPercentStyle } from "@/lib/pdf-evidence";
import {
  fieldIsResolved,
  groupFieldsByDocument,
  reviewIsComplete,
  reviewTargetForField,
  type DocumentReviewGroup,
} from "@/lib/review-presentation";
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
import {
  ArrowRight,
  Check,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  HelpCircle,
  Loader2,
  Minus,
  Plus,
  X,
} from "lucide-react";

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
  const documents = useSession((state) => state.documents);
  const error = useSession((state) => state.operationError);
  const refresh = useSession((state) => state.refresh);
  const confirmField = useSession((state) => state.confirmField);
  const activeFieldId = useSession((state) => state.activeFieldId);
  const [selectedId, setSelectedId] = useState<string | null>(order[0] ?? null);
  const [mobileTab, setMobileTab] = useState("fields");
  const [confirmingScope, setConfirmingScope] = useState<"all" | string | null>(null);
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(
    selectedId ? fields[selectedId]?.document_id : null,
  );
  const [documentPages, setDocumentPages] = useState<Record<string, number>>({});
  const groups = useMemo(
    () => groupFieldsByDocument(documents, fields, order),
    [documents, fields, order],
  );

  useEffect(() => {
    setStep(3);
  }, [setStep]);
  useEffect(() => {
    if (sessionId) refresh().catch(() => undefined);
  }, [sessionId, refresh]);
  useEffect(() => {
    if (!selectedId || !fields[selectedId]) setSelectedId(order[0] ?? null);
  }, [fields, order, selectedId]);
  useEffect(() => {
    if (!groups.length) return;
    if (
      !activeDocumentId ||
      !groups.some((group) => group.document.document_id === activeDocumentId)
    ) {
      setActiveDocumentId(groups[0].document.document_id);
    }
  }, [activeDocumentId, groups]);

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
  const activeGroup =
    groups.find((group) => group.document.document_id === activeDocumentId) ?? groups[0];
  const reviewedCount = order.filter((id) => fields[id] && fieldIsResolved(fields[id])).length;
  const reviewComplete = reviewIsComplete(fields, order);
  const unconfirmedIds = order.filter((id) => fields[id]?.status === "unconfirmed");
  const batchConfirming = confirmingScope !== null;
  const confirmFields = async (ids: string[], scope: "all" | string) => {
    if (batchConfirming || activeFieldId) return;
    const pendingIds = ids.filter((id) => fields[id]?.status === "unconfirmed");
    if (!pendingIds.length) return;
    setConfirmingScope(scope);
    try {
      for (const id of pendingIds) {
        await confirmField(id);
      }
    } catch {
      /* The existing store error is rendered below. */
    } finally {
      setConfirmingScope(null);
    }
  };
  const selectField = (id: string) => {
    const field = fields[id];
    if (!field) return;
    const target = reviewTargetForField(field);
    setActiveDocumentId(target.documentId);
    setSelectedId(target.fieldId);
    setDocumentPages((pages) => ({ ...pages, [target.documentId]: target.page }));
    setMobileTab("evidence");
  };
  const selectDocument = (group: DocumentReviewGroup) => {
    setActiveDocumentId(group.document.document_id);
    const current = selectedId ? fields[selectedId] : null;
    const next =
      current?.document_id === group.document.document_id ? current : (group.fields[0] ?? null);
    if (next) {
      setSelectedId(next.id);
      setDocumentPages((pages) => ({
        ...pages,
        [group.document.document_id]: pages[group.document.document_id] ?? next.page_number,
      }));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-3xl font-serif">Review &amp; Confirm Profile</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Select a field to inspect its evidence. Confirm, correct, mark uncertain, or reject it.
          </p>
        </div>
        <Button
          disabled={!reviewComplete}
          onClick={() => {
            setStep(4);
            nav({ to: "/workflow/understand" });
          }}
        >
          Continue
          <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
        </Button>
      </div>
      {!reviewComplete && (
        <p className="text-xs text-muted-foreground">
          Review every field before continuing. Accept, correct, mark uncertain, or reject each
          extracted value.
        </p>
      )}
      <div className="paper-card p-4" aria-live="polite" aria-busy={batchConfirming}>
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <strong className="text-sm">Overall review progress</strong>
          <div className="flex w-full flex-col items-start gap-3 sm:w-auto sm:items-end">
            <span className="text-sm">
              {reviewedCount} of {order.length} required fields reviewed across {groups.length}{" "}
              {groups.length === 1 ? "document" : "documents"}.
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              aria-label="Confirm all remaining fields"
              disabled={!unconfirmedIds.length || batchConfirming || Boolean(activeFieldId)}
              onClick={() => void confirmFields(unconfirmedIds, "all")}
            >
              {confirmingScope === "all" && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              )}
              Confirm all remaining fields
            </Button>
          </div>
        </div>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={order.length}
          aria-valuenow={reviewedCount}
        >
          <div
            className="h-full bg-emerald-500 transition-all"
            style={{ width: `${order.length ? (reviewedCount / order.length) * 100 : 0}%` }}
          />
        </div>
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

      <DocumentSelector
        groups={groups}
        activeDocumentId={activeDocumentId}
        onSelect={selectDocument}
        className="hidden md:block"
      />

      <div className="grid gap-4 md:grid-cols-[1.15fr_1fr]">
        <EvidenceViewer
          selected={selected}
          fields={fields}
          order={activeGroup.fields.map((field) => field.id)}
          currentPage={
            documentPages[activeGroup.document.document_id] ?? selected?.page_number ?? 1
          }
          onPageChange={(page) =>
            setDocumentPages((pages) => ({
              ...pages,
              [activeGroup.document.document_id]: page,
            }))
          }
          onSelect={selectField}
        />
        <DocumentSelector
          groups={groups}
          activeDocumentId={activeDocumentId}
          onSelect={selectDocument}
          className="md:hidden"
        />
        <div>
          <div className="mb-3 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-serif text-xl">{activeGroup.label}</h2>
              <p className="text-xs text-muted-foreground">
                {activeGroup.reviewed} of {activeGroup.total} fields reviewed
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              aria-label={`Confirm all fields in ${activeGroup.label}`}
              disabled={
                !activeGroup.fields.some((field) => field.status === "unconfirmed") ||
                batchConfirming ||
                Boolean(activeFieldId)
              }
              onClick={() =>
                void confirmFields(
                  activeGroup.fields.map((field) => field.id),
                  activeGroup.document.document_id,
                )
              }
            >
              {confirmingScope === activeGroup.document.document_id && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              )}
              Confirm all fields
            </Button>
          </div>
          <div className="md:hidden mb-2">
            <Tabs value={mobileTab} onValueChange={setMobileTab}>
              <TabsList className="grid grid-cols-2 w-full">
                <TabsTrigger value="evidence">Document</TabsTrigger>
                <TabsTrigger value="fields">Fields</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <div className={mobileTab === "evidence" ? "hidden md:block" : "block"}>
            <FieldList
              fields={fields}
              order={activeGroup.fields.map((field) => field.id)}
              selectedId={selectedId}
              onSelect={selectField}
              actionsDisabled={batchConfirming}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function DocumentSelector({
  groups,
  activeDocumentId,
  onSelect,
  className = "",
}: {
  groups: DocumentReviewGroup[];
  activeDocumentId: string | null;
  onSelect: (group: DocumentReviewGroup) => void;
  className?: string;
}) {
  return (
    <section className={className} aria-label="Uploaded documents">
      <h2 className="font-serif text-xl mb-2">Uploaded documents</h2>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {groups.map((group) => {
          const complete = group.reviewed === group.total;
          const attention = group.fields.some((field) =>
            ["uncertain", "rejected"].includes(field.status),
          );
          return (
            <button
              key={group.document.document_id}
              type="button"
              aria-pressed={activeDocumentId === group.document.document_id}
              onClick={() => onSelect(group)}
              className={`paper-card p-3 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-ring ${
                activeDocumentId === group.document.document_id ? "ring-2 ring-accent" : ""
              }`}
            >
              <span className="block font-medium text-sm">{group.label}</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                {group.document.original_filename}
              </span>
              <span className="mt-2 flex items-center gap-1 text-xs">
                {complete ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden /> Review complete
                  </>
                ) : attention ? (
                  <>
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden /> Needs attention ·{" "}
                    {group.reviewed} of {group.total}
                  </>
                ) : (
                  <>
                    <FileText className="h-3.5 w-3.5" aria-hidden /> {group.reviewed} of{" "}
                    {group.total} fields reviewed
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function EvidenceViewer({
  selected,
  fields,
  order,
  currentPage,
  onPageChange,
  onSelect,
}: {
  selected: ExtractedFieldRecord | null;
  fields: Record<string, ExtractedFieldRecord>;
  order: string[];
  currentPage: number;
  onPageChange: (page: number) => void;
  onSelect: (id: string) => void;
}) {
  const sessionId = useSession((state) => state.sessionId);
  if (!selected)
    return (
      <div className="paper-card p-5 text-sm text-muted-foreground">
        Select a field to view evidence.
      </div>
    );
  const documentFields = order
    .map((id) => fields[id])
    .filter((field) => field.document_id === selected.document_id);
  const pageSize = selected.page_size_points ?? null;
  const sourceAvailable =
    !selected.warnings?.includes("invalid_source_box") && isValidSourceBox(selected.bbox, pageSize);
  return (
    <div className="paper-card p-4">
      <div className="text-xs text-muted-foreground mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <FileText className="h-3.5 w-3.5" aria-hidden />
          {selected.document_name} · {selected.document_type?.replace(/_/g, " ") ?? "document"} ·
          page {selected.page_number}
        </span>
        {sessionId && (
          <Button variant="outline" size="sm" asChild>
            <a
              href={realdoorApi.documentContentUrl(sessionId, selected.document_id)}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink className="h-3.5 w-3.5 mr-1" aria-hidden />
              Open document
            </a>
          </Button>
        )}
      </div>
      {!sourceAvailable && (
        <Notice tone="warn" title="Source location unavailable">
          {selected.document_name}
          {selected.page_number ? `, page ${selected.page_number}` : ""}. No highlight is drawn
          because the backend did not provide a valid source box and page dimensions.
        </Notice>
      )}
      {sessionId && (
        <PdfDocumentViewer
          key={selected.document_id}
          sessionId={sessionId}
          documentId={selected.document_id}
          documentName={selected.document_name}
          fields={documentFields}
          selectedId={selected.id}
          currentPage={currentPage}
          onPageChange={onPageChange}
          onSelect={onSelect}
        />
      )}
      {sourceAvailable && (
        <p className="text-xs text-muted-foreground mt-2">
          Source box: [{selected.bbox?.join(", ")}] · {selected.bbox_units}. Page size:{" "}
          {pageSize?.join(" × ")} points.
        </p>
      )}
    </div>
  );
}

function PdfDocumentViewer({
  sessionId,
  documentId,
  documentName,
  fields,
  selectedId,
  currentPage,
  onPageChange,
  onSelect,
}: {
  sessionId: string;
  documentId: string;
  documentName: string;
  fields: ExtractedFieldRecord[];
  selectedId: string;
  currentPage: number;
  onPageChange: (page: number) => void;
  onSelect: (id: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef(new Map<number, HTMLCanvasElement>());
  const highlightRefs = useRef(new Map<string, HTMLButtonElement>());
  const [pdfData, setPdfData] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [hostWidth, setHostWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailure(null);
    realdoorApi
      .getDocumentContent(sessionId, documentId)
      .then((blob) => blob.arrayBuffer())
      .then((buffer) => {
        if (!cancelled) setPdfData(new Uint8Array(buffer));
      })
      .catch((error) => {
        if (!cancelled) {
          setFailure(error instanceof Error ? error.message : "The PDF could not be loaded.");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, sessionId]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(([entry]) => setHostWidth(entry.contentRect.width));
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!pdfData || hostWidth <= 0) return;
    let cancelled = false;
    const renderTasks: RenderTask[] = [];
    let pdf: PDFDocumentProxy | null = null;
    void (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        pdf = await pdfjs.getDocument({ data: pdfData.slice() }).promise;
        if (cancelled) return;
        setPageCount(pdf.numPages);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNumber);
          const natural = page.getViewport({ scale: 1 });
          const scale = (Math.max(280, hostWidth - 24) / natural.width) * zoom;
          const viewport = page.getViewport({ scale });
          const canvas = canvasRefs.current.get(pageNumber);
          if (!canvas) continue;
          const ratio = window.devicePixelRatio || 1;
          canvas.width = Math.floor(viewport.width * ratio);
          canvas.height = Math.floor(viewport.height * ratio);
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;
          const context = canvas.getContext("2d");
          if (!context) continue;
          const task = page.render({
            canvas,
            canvasContext: context,
            viewport,
            transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
          });
          renderTasks.push(task);
          await task.promise;
        }
        if (!cancelled) setLoading(false);
      } catch (error) {
        if (!cancelled && (error as { name?: string }).name !== "RenderingCancelledException") {
          setFailure(error instanceof Error ? error.message : "The PDF could not be rendered.");
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
      renderTasks.forEach((task) => task.cancel());
      pdf?.destroy();
    };
  }, [currentPage, hostWidth, pdfData, zoom]);

  useEffect(() => {
    if (loading) return;
    highlightRefs.current.get(selectedId)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [loading, selectedId, zoom]);

  useEffect(() => {
    if (pageCount > 0 && currentPage > pageCount) onPageChange(pageCount);
  }, [currentPage, onPageChange, pageCount]);

  const pages = useMemo(
    () => (pageCount ? [Math.min(currentPage, pageCount)] : []),
    [currentPage, pageCount],
  );

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1" aria-label="PDF page controls">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
          >
            Previous
          </Button>
          <span className="px-2 text-xs" aria-live="polite">
            Page {pageCount ? Math.min(currentPage, pageCount) : currentPage} of {pageCount || "…"}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!pageCount || currentPage >= pageCount}
            onClick={() => onPageChange(currentPage + 1)}
          >
            Next
          </Button>
        </div>
        <div className="flex items-center gap-1" aria-label="PDF zoom controls">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Zoom out"
            disabled={zoom <= 0.6}
            onClick={() => setZoom((value) => Math.max(0.6, value - 0.2))}
          >
            <Minus className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <span className="w-12 text-center text-xs">{Math.round(zoom * 100)}%</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Zoom in"
            disabled={zoom >= 2}
            onClick={() => setZoom((value) => Math.min(2, value + 0.2))}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </div>
      </div>
      <div
        ref={hostRef}
        className="relative max-h-[70vh] min-h-80 overflow-auto rounded border bg-muted/30 p-3"
        aria-label={`PDF preview of ${documentName}`}
      >
        {loading && !failure && (
          <div className="absolute inset-0 z-20 grid place-items-center bg-background/70">
            <span className="flex items-center gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading PDF…
            </span>
          </div>
        )}
        {failure && (
          <Notice tone="warn" title="Inline PDF preview failed">
            {failure} Use Open document above to view the uploaded file.
          </Notice>
        )}
        {!failure &&
          pages.map((pageNumber) => (
            <div
              key={pageNumber}
              className="relative mx-auto mb-3 w-fit overflow-hidden bg-white shadow"
            >
              <canvas
                ref={(element) => {
                  if (element) canvasRefs.current.set(pageNumber, element);
                  else canvasRefs.current.delete(pageNumber);
                }}
                className="block"
              />
              <div className="absolute inset-0">
                {fields
                  .filter(
                    (field) =>
                      field.page_number === pageNumber &&
                      !field.warnings?.includes("invalid_source_box") &&
                      isValidSourceBox(field.bbox, field.page_size_points),
                  )
                  .map((field) => (
                    <button
                      key={field.id}
                      ref={(element) => {
                        if (element) highlightRefs.current.set(field.id, element);
                        else highlightRefs.current.delete(field.id);
                      }}
                      type="button"
                      aria-label={`Select source for ${field.field_name}`}
                      title={field.evidence_text ?? field.field_name.replace(/_/g, " ")}
                      className={`absolute cursor-pointer border-2 transition ${
                        field.id === selectedId
                          ? "z-10 border-blue-600 bg-blue-200/45 ring-1 ring-blue-700"
                          : "border-emerald-600 bg-emerald-200/20 hover:bg-emerald-200/35"
                      }`}
                      style={pdfBoxToPercentStyle(field.bbox!, field.page_size_points!)}
                      onClick={() => onSelect(field.id)}
                    />
                  ))}
              </div>
              <span className="absolute bottom-1 right-1 rounded bg-white/80 px-1 text-[10px] text-muted-foreground">
                Page {pageNumber}
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}

function FieldList({
  fields,
  order,
  selectedId,
  onSelect,
  actionsDisabled,
}: {
  fields: Record<string, ExtractedFieldRecord>;
  order: string[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  actionsDisabled: boolean;
}) {
  return (
    <div aria-live="polite" className="space-y-2 max-h-[70vh] overflow-auto pr-1">
      {order.map((id) => (
        <FieldCard
          key={id}
          field={fields[id]}
          selected={id === selectedId}
          onSelect={() => onSelect(id)}
          actionsDisabled={actionsDisabled}
        />
      ))}
    </div>
  );
}

function FieldCard({
  field,
  selected,
  onSelect,
  actionsDisabled,
}: {
  field: ExtractedFieldRecord;
  selected: boolean;
  onSelect: () => void;
  actionsDisabled: boolean;
}) {
  const confirm = useSession((state) => state.confirmField);
  const uncertain = useSession((state) => state.markUncertain);
  const reject = useSession((state) => state.rejectField);
  const activeId = useSession((state) => state.activeFieldId);
  const [editOpen, setEditOpen] = useState(false);
  const busy = activeId === field.id;
  const value = effectiveValue(field);
  const accepted = field.status === "confirmed" || field.status === "corrected";

  return (
    <article
      className={`paper-card p-3 transition-colors ${accepted ? "border-emerald-300 bg-emerald-50/50" : ""} ${
        selected ? "ring-2 ring-accent" : ""
      }`}
    >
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
        <Button size="sm" variant="ghost" onClick={onSelect}>
          <Eye className="h-3 w-3 mr-1" aria-hidden />
          View source
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={busy || accepted || actionsDisabled}
          onClick={() => confirm(field.id).catch(() => undefined)}
        >
          {busy ? (
            <Loader2 className="h-3 w-3 mr-1 animate-spin" aria-hidden />
          ) : (
            <Check className="h-3 w-3 mr-1" aria-hidden />
          )}
          {accepted ? "Accepted" : "Accept"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={busy || actionsDisabled}
          onClick={() => setEditOpen(true)}
        >
          <Edit3 className="h-3 w-3 mr-1" aria-hidden />
          Correct
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy || actionsDisabled}
          onClick={() => uncertain(field.id).catch(() => undefined)}
        >
          <HelpCircle className="h-3 w-3 mr-1" aria-hidden />
          Uncertain
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy || actionsDisabled}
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
