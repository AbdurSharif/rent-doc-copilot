import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useSession } from "@/store/session";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Notice } from "@/components/safety/Notice";
import { ArrowRight, FileText, Loader2, Upload } from "lucide-react";

export const Route = createFileRoute("/workflow/documents")({
  head: () => ({
    meta: [
      { title: "Upload Documents — RealDoor" },
      { name: "description", content: "Upload synthetic PDFs for server-side extraction." },
    ],
  }),
  component: DocumentsPage,
});

function DocumentsPage() {
  const nav = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const setStep = useSession((state) => state.setStep);
  const sessionId = useSession((state) => state.sessionId);
  const documents = useSession((state) => state.documents);
  const progress = useSession((state) => state.documentProgress);
  const fieldCount = useSession((state) => state.fieldOrder.length);
  const uploading = useSession((state) => state.uploading);
  const error = useSession((state) => state.operationError);
  const uploadAndExtract = useSession((state) => state.uploadAndExtract);
  const refresh = useSession((state) => state.refresh);

  useEffect(() => {
    setStep(2);
  }, [setStep]);
  useEffect(() => {
    if (sessionId) refresh().catch(() => undefined);
  }, [sessionId, refresh]);

  if (!sessionId) {
    return (
      <Notice tone="info" title="Start a session first">
        <Link to="/workflow/welcome" className="underline">
          Return to consent
        </Link>
      </Notice>
    );
  }

  const chooseFiles = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    const invalid = files.find(
      (file) => file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf"),
    );
    if (invalid) {
      setSelectedFiles([]);
      setSelectionError(`${invalid.name} is not a PDF. Choose PDF documents only.`);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setSelectionError(null);
    setSelectedFiles(files);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif">Upload Documents</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Upload one or more synthetic PDFs. Each document is stored temporarily, classified, and
          extracted by the backend.
        </p>
      </div>

      <Notice tone="safety" title="Renter-controlled extraction">
        Extracted values remain unconfirmed until you review them. Only confirmed or corrected
        values can enter the backend evaluation.
      </Notice>

      <section aria-labelledby="upload-h" className="paper-card p-5 space-y-4">
        <div>
          <h2 id="upload-h" className="font-serif text-lg">
            Choose PDF documents
          </h2>
          <p className="text-sm text-muted-foreground">
            PDF only. The server enforces its configured size limit and validates every upload.
          </p>
        </div>
        <label
          htmlFor="uploader"
          className="block sand-panel border-dashed border-2 p-8 text-center cursor-pointer focus-within:ring-2 focus-within:ring-accent"
        >
          <Upload className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
          <div className="mt-2 text-sm font-medium">Click to browse</div>
          <div className="text-xs text-muted-foreground mt-1">Select one or more PDF files</div>
          <input
            ref={inputRef}
            id="uploader"
            type="file"
            multiple
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(event) => chooseFiles(event.target.files)}
          />
        </label>
        {selectedFiles.length > 0 && (
          <div className="text-sm">
            <div className="font-medium">Ready to upload</div>
            <ul className="list-disc pl-5 text-muted-foreground">
              {selectedFiles.map((file) => (
                <li key={`${file.name}-${file.size}`}>{file.name}</li>
              ))}
            </ul>
          </div>
        )}
        <Button
          disabled={!selectedFiles.length || uploading}
          onClick={async () => {
            try {
              await uploadAndExtract(selectedFiles, allowDuplicate);
              setSelectedFiles([]);
              setAllowDuplicate(false);
              if (inputRef.current) inputRef.current.value = "";
            } catch {
              /* Safe error text is rendered below. */
            }
          }}
        >
          {uploading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Upload className="mr-2 h-4 w-4" aria-hidden />
          )}
          {uploading ? "Uploading and extracting…" : "Upload and extract"}
        </Button>
        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={allowDuplicate}
            onChange={(event) => setAllowDuplicate(event.target.checked)}
          />
          Upload an identical file intentionally. By default, the backend refuses files whose
          SHA-256 hash already exists in this session.
        </label>
      </section>

      {selectionError && (
        <Notice tone="warn" title="Unsupported file">
          {selectionError}
        </Notice>
      )}
      {error && (
        <Notice tone="warn" title="Document processing stopped">
          {error}
        </Notice>
      )}

      {documents.length > 0 && (
        <section aria-labelledby="loaded-h" className="space-y-3">
          <h2 id="loaded-h" className="font-serif text-lg">
            Session documents
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {documents.map((document) => (
              <Card key={document.document_id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <FileText className="h-4 w-4" aria-hidden />
                    {document.original_filename}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-sm space-y-1">
                  <div>
                    <span className="text-muted-foreground">Type:</span>{" "}
                    {document.document_type?.replace(/_/g, " ") ?? "Classifying"}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Size:</span>{" "}
                    {(document.size_bytes / 1024).toFixed(1)} KB
                  </div>
                  <StatusChip status={progress[document.document_id] ?? "uploaded"} />
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="flex justify-end">
            <Button
              disabled={fieldCount === 0 || uploading}
              onClick={() => {
                setStep(3);
                nav({ to: "/workflow/profile" });
              }}
            >
              Review {fieldCount} extracted {fieldCount === 1 ? "field" : "fields"}
              <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

function StatusChip({ status }: { status: "uploaded" | "extracting" | "extracted" | "failed" }) {
  const label = {
    uploaded: "Uploaded",
    extracting: "Extracting",
    extracted: "Extraction complete",
    failed: "Extraction failed",
  }[status];
  const tone =
    status === "extracted"
      ? "border-accent bg-teal/10"
      : status === "failed"
        ? "border-destructive text-destructive"
        : "border-warn bg-warn/20";
  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] uppercase tracking-wide rounded border px-1.5 py-0.5 ${tone}`}
    >
      {status === "extracting" && <Loader2 className="h-3 w-3 animate-spin" aria-hidden />}
      {label}
    </span>
  );
}
