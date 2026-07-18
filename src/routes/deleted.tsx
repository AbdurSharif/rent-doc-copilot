import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/deleted")({
  head: () => ({ meta: [{ title: "Session deleted — RealDoor" }, { name: "robots", content: "noindex" }]}),
  component: () => (
    <AppShell>
      <div aria-live="polite" className="max-w-lg mx-auto text-center paper-card p-8">
        <CheckCircle2 className="h-10 w-10 text-accent mx-auto" aria-hidden />
        <h1 className="text-2xl font-serif mt-3">Your RealDoor prototype session has been deleted.</h1>
        <p className="text-sm text-muted-foreground mt-2">
          All uploaded document metadata, extracted fields, confirmations, corrections, notes, calculations, checklists, packet configuration, and consent log have been removed from this browser.
        </p>
        <Link to="/" className="inline-block mt-4 underline">Return home</Link>
      </div>
    </AppShell>
  ),
});
