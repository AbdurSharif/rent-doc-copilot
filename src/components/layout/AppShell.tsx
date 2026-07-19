import { Link } from "@tanstack/react-router";
import { ShieldCheck, XCircle, Trash2, FlaskConical } from "lucide-react";
import { useSession } from "@/store/session";
import { useState, type ReactNode } from "react";
import { CHALLENGE, FEATURES } from "@/config/challenge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useNavigate } from "@tanstack/react-router";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col bg-background">
      <a href="#main" className="skip-link">Skip to content</a>
      <Header />
      <ContextBar />
      <main id="main" className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-10">
        {children}
      </main>
      <Footer />
    </div>
  );
}

function Header() {
  return (
    <header className="border-b border-border bg-card">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 no-underline group">
          <div
            className="h-7 w-7 rounded-md grid place-items-center text-[13px] font-semibold text-primary-foreground"
            style={{ background: "var(--forest)" }}
            aria-hidden
          >
            R
          </div>
          <div className="leading-tight">
            <div className="text-[15px] font-semibold text-foreground">RealDoor</div>
            <div className="text-[11px] text-muted-foreground -mt-0.5">Application readiness</div>
          </div>
        </Link>
        <div className="flex items-center gap-1 text-sm">
          {FEATURES.discoverProperties && (
            <Link to="/discover" className="px-2.5 py-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted">Discover</Link>
          )}
          <Link to="/sources" className="px-2.5 py-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted">Sources</Link>
          <Link to="/dev/evaluation" className="px-2.5 py-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted inline-flex items-center gap-1">
            <FlaskConical className="h-3.5 w-3.5" aria-hidden />Dev
          </Link>
          <div className="w-px h-5 bg-border mx-1" aria-hidden />
          <DeleteSessionButton />
        </div>
      </div>
    </header>
  );
}

function ContextBar() {
  return (
    <div className="border-b border-border bg-muted/60">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-1.5 text-[12px] text-muted-foreground flex items-center gap-2">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          Research prototype · pack status <span className="text-foreground">{CHALLENGE.packStatus}</span> · frozen {CHALLENGE.challengeDate} · does not decide eligibility
        </span>
      </div>
    </div>
  );
}

function DeleteSessionButton() {
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const del = useSession((s) => s.deleteSession);
  const nav = useNavigate();
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Delete session"
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-sm text-destructive border border-transparent hover:border-destructive/40 hover:bg-destructive/5"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden />Delete
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this session</DialogTitle>
            <DialogDescription>
              This removes all local session data: uploads, extracted fields, corrections, notes, calculations, checklists, packet configuration, and consent log. Type <strong>DELETE</strong> to confirm.
            </DialogDescription>
          </DialogHeader>
          <Input aria-label="Type DELETE to confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="DELETE" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={confirmText !== "DELETE"}
              onClick={() => { del(); setOpen(false); setConfirmText(""); nav({ to: "/deleted" }); }}
            ><XCircle className="h-4 w-4 mr-1" aria-hidden />Delete session</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Footer() {
  return (
    <footer className="mt-16 border-t border-border bg-card">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 grid gap-6 sm:grid-cols-3 text-sm">
        <div>
          <div className="text-[15px] font-semibold mb-1.5">RealDoor</div>
          <p className="text-muted-foreground text-[13px] leading-relaxed">
            The system extracts, explains, retrieves, calculates, and prepares. The renter confirms. A qualified human decides.
          </p>
        </div>
        <div className="flex flex-col gap-1.5 text-[13px]">
          <Link to="/sources" className="text-muted-foreground hover:text-foreground">Sources &amp; licenses</Link>
          <Link to="/dev/evaluation" className="text-muted-foreground hover:text-foreground">Developer evaluation</Link>
          <Link to="/dev/adversarial" className="text-muted-foreground hover:text-foreground">Adversarial tests</Link>
        </div>
        <div className="text-muted-foreground text-[12px] leading-relaxed">
          Boston-Cambridge-Quincy HMFA (income thresholds) · CBSA 14460 Boston-Cambridge-Newton MSA (property records). Not interchangeable.
        </div>
      </div>
    </footer>
  );
}
