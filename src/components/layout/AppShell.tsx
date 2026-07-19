import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Info,
  ShieldCheck,
  XCircle,
  Trash2,
  FlaskConical,
  Loader2,
} from "lucide-react";
import { useSession } from "@/store/session";
import { useEffect, useState, type ReactNode } from "react";
import { CHALLENGE, FEATURES } from "@/config/challenge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useNavigate } from "@tanstack/react-router";
import { realdoorApi } from "@/services/realdoor-api";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col">
      <SessionLifecycleGuard />
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <TopBanner />
      <Header />
      <main id="main" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {children}
      </main>
      <Footer />
    </div>
  );
}

function TopBanner() {
  return (
    <div role="status" className="bg-warn text-warn-foreground border-b border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex items-start gap-2 text-sm">
        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden />
        <span>
          <strong>Research prototype.</strong> Organizer pack status:{" "}
          <em>{CHALLENGE.packStatus}</em>. Frozen simulation date: {CHALLENGE.challengeDate}.
          RealDoor does not decide eligibility.
        </span>
      </div>
    </div>
  );
}

function Header() {
  const step = useSession((s) => s.step);
  return (
    <header className="border-b border-border bg-card">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2 no-underline">
          <div
            className="h-8 w-8 rounded-md bg-primary text-primary-foreground grid place-items-center font-serif text-lg"
            aria-hidden
          >
            R
          </div>
          <div>
            <div className="font-serif text-lg leading-none">RealDoor</div>
            <div className="text-xs text-muted-foreground">Application-Readiness Copilot</div>
          </div>
        </Link>
        <nav aria-label="Primary" className="flex flex-wrap items-center gap-1 text-sm">
          <NavLink to="/workflow/welcome" active={step === 1}>
            1. Consent
          </NavLink>
          <NavLink to="/workflow/documents" active={step === 2}>
            2. Documents
          </NavLink>
          <NavLink to="/workflow/profile" active={step === 3}>
            3. Review
          </NavLink>
          <NavLink to="/workflow/understand" active={step === 4}>
            4. Understand
          </NavLink>
          <NavLink to="/workflow/readiness" active={step === 5}>
            5. Readiness
          </NavLink>
          <NavLink to="/workflow/packet" active={step === 6}>
            6. Packet
          </NavLink>
        </nav>
        <div className="flex items-center gap-2">
          {FEATURES.discoverProperties && (
            <Link to="/discover" className="text-sm text-muted-foreground hover:text-foreground">
              Discover
            </Link>
          )}
          <Link to="/sources" className="text-sm text-muted-foreground hover:text-foreground">
            Sources
          </Link>
          <Link
            to="/dev/evaluation"
            className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            <FlaskConical className="h-3.5 w-3.5" aria-hidden />
            Dev
          </Link>
          <DeleteSessionButton />
          <StartOverButton />
          <DevelopmentResetButton />
        </div>
      </div>
    </header>
  );
}

function NavLink({ to, active, children }: { to: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      to={to}
      className={`px-2.5 py-1.5 rounded-md text-sm ${active ? "bg-sand text-primary font-medium" : "text-muted-foreground hover:text-foreground"}`}
      aria-current={active ? "step" : undefined}
    >
      {children}
    </Link>
  );
}

function DeleteSessionButton() {
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const del = useSession((s) => s.deleteSession);
  const sessionId = useSession((s) => s.sessionId);
  const nav = useNavigate();
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        disabled={!sessionId}
        onClick={() => {
          setDeleteError(null);
          setOpen(true);
        }}
        aria-label="Delete session"
      >
        <Trash2 className="h-4 w-4 mr-1" aria-hidden />
        Delete
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this session</DialogTitle>
            <DialogDescription>
              This permanently deletes uploaded PDFs and session records from the backend, then
              clears the browser's saved session ID and display state. Type <strong>DELETE</strong>{" "}
              to confirm.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label="Type DELETE to confirm"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE"
          />
          {deleteError && (
            <p role="alert" className="text-sm text-destructive">
              {deleteError}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={confirmText !== "DELETE" || deleting}
              onClick={async () => {
                setDeleting(true);
                setDeleteError(null);
                try {
                  await del();
                  setOpen(false);
                  setConfirmText("");
                  nav({ to: "/workflow/welcome" });
                } catch (error) {
                  setDeleteError(
                    error instanceof Error ? error.message : "The session could not be deleted.",
                  );
                } finally {
                  setDeleting(false);
                }
              }}
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 mr-1 animate-spin" aria-hidden />
              ) : (
                <XCircle className="h-4 w-4 mr-1" aria-hidden />
              )}
              {deleting ? "Deleting…" : "Delete session"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function StartOverButton() {
  const sessionId = useSession((state) => state.sessionId);
  const startNew = useSession((state) => state.startNewApplication);
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!sessionId) return null;
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Start over
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start a new application?</DialogTitle>
            <DialogDescription>
              This leaves the current backend session intact but removes it from this browser and
              creates a new, empty session. No documents or review state will carry over.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await startNew();
                  setOpen(false);
                  nav({ to: "/workflow/welcome" });
                } catch (caught) {
                  setError(
                    caught instanceof Error
                      ? caught.message
                      : "A new application could not be started.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy && <Loader2 className="h-4 w-4 mr-1 animate-spin" aria-hidden />}
              Start new application
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function DevelopmentResetButton() {
  const reset = useSession((state) => state.resetLocalTestData);
  const nav = useNavigate();
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    realdoorApi
      .getDevelopmentResetStatus()
      .then((result) => setEnabled(result.enabled))
      .catch(() => setEnabled(false));
  }, []);
  if (!enabled) return null;
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Reset local test data
      </Button>
      {message && (
        <span role="status" className="text-xs">
          {message}
        </span>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset all local test data</DialogTitle>
            <DialogDescription>
              This development-only action deletes every RealDoor test session under the configured
              runtime directory. Type <strong>RESET</strong> to confirm.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label="Type RESET to confirm"
            value={confirmText}
            onChange={(event) => setConfirmText(event.target.value)}
            placeholder="RESET"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={confirmText !== "RESET" || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const count = await reset();
                  setMessage(
                    `Reset complete. Removed ${count} local test ${count === 1 ? "session" : "sessions"}.`,
                  );
                  setConfirmText("");
                  setOpen(false);
                  nav({ to: "/workflow/welcome" });
                } catch (caught) {
                  setMessage(
                    caught instanceof Error
                      ? caught.message
                      : "Local test data could not be reset.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy && <Loader2 className="h-4 w-4 mr-1 animate-spin" aria-hidden />}
              Reset local test data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SessionLifecycleGuard() {
  const sessionId = useSession((state) => state.sessionId);
  const validate = useSession((state) => state.validateStoredSession);
  const nav = useNavigate();
  useEffect(() => {
    if (!sessionId) return;
    validate()
      .then((valid) => {
        if (!valid) nav({ to: "/workflow/welcome" });
      })
      .catch(() => undefined);
  }, [nav, sessionId, validate]);
  return null;
}

function Footer() {
  return (
    <footer className="mt-16 border-t border-border bg-card">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid gap-6 sm:grid-cols-3 text-sm">
        <div>
          <div className="font-serif text-base mb-2">RealDoor</div>
          <p className="text-muted-foreground">
            The system extracts, explains, retrieves, calculates, and prepares. The renter confirms.
            A qualified human decides.
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <Link
            to="/sources"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            Sources &amp; licenses
          </Link>
          <Link
            to="/dev/evaluation"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            <FlaskConical className="h-3.5 w-3.5" aria-hidden />
            Developer evaluation
          </Link>
          <Link
            to="/dev/adversarial"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            <Info className="h-3.5 w-3.5" aria-hidden />
            Adversarial tests
          </Link>
        </div>
        <div className="text-muted-foreground text-xs">
          Boston-Cambridge-Quincy HMFA (income thresholds) · CBSA 14460 Boston-Cambridge-Newton MSA
          (property records). These geographies are not interchangeable.
        </div>
      </div>
    </footer>
  );
}
