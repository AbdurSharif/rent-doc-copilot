import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { ProductPrinciple, Notice, FixtureModeNotice } from "@/components/safety/Notice";
import { Button } from "@/components/ui/button";
import { ArrowRight, PlayCircle, BookOpen } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "RealDoor — Renter-controlled application-readiness copilot" },
      { name: "description", content: "RealDoor helps renters organize housing documents, understand frozen program rules, run transparent calculations, and prepare a readiness packet for human review. It does not decide eligibility." },
      { property: "og:title", content: "RealDoor — Application-Readiness Copilot" },
      { property: "og:description", content: "Renter-controlled document organization, transparent calculations, and readiness packets for LIHTC application review." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <AppShell>
      <section className="grid gap-8 md:grid-cols-[1.4fr_1fr] items-start">
        <div className="space-y-6">
          <p className="uppercase tracking-widest text-xs text-muted-foreground">Hack-Nation RealDoor Challenge · Frozen 2026-07-18</p>
          <h1 className="text-4xl md:text-5xl font-serif leading-tight">Prepare your housing documents—with you in control.</h1>
          <p className="text-lg text-muted-foreground max-w-prose">
            RealDoor organizes synthetic documents, explains frozen program rules, performs transparent
            calculations, and prepares information for human review. It does not make a housing decision.
          </p>
          <ProductPrinciple />
          <div className="flex flex-wrap gap-2">
            <Button asChild size="lg">
              <Link to="/workflow/welcome">Start the workflow<ArrowRight className="ml-2 h-4 w-4" aria-hidden /></Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link to="/workflow/documents">Load an organizer scenario<PlayCircle className="ml-2 h-4 w-4" aria-hidden /></Link>
            </Button>
            <Button asChild variant="ghost" size="lg">
              <Link to="/sources"><BookOpen className="mr-2 h-4 w-4" aria-hidden />Sources &amp; licenses</Link>
            </Button>
          </div>
        </div>
        <aside className="space-y-3">
          <FixtureModeNotice />
          <Notice tone="safety" title="What RealDoor will not do">
            <ul className="list-disc pl-5 space-y-1">
              <li>Determine eligibility, approval, or denial</li>
              <li>Rank, score, or compare applicants</li>
              <li>Claim vacancies or open waitlists</li>
              <li>Infer protected characteristics</li>
              <li>Send anything automatically</li>
            </ul>
          </Notice>
        </aside>
      </section>

      <section className="mt-14 grid gap-4 sm:grid-cols-3">
        {[
          { h: "Confirmed extraction", p: "Every extracted field cites a page and source-box. You confirm or correct before it's ever reused." },
          { h: "Deterministic math", p: "Income annualization uses explicit frequency multipliers—never an LLM. Formulas and subtotals are shown." },
          { h: "Frozen rule corpus", p: "Rule answers are drawn only from an 11-record corpus, each labeled official or hackathon simulation." },
        ].map((c) => (
          <div key={c.h} className="paper-card p-5">
            <h3 className="text-base font-serif mb-1">{c.h}</h3>
            <p className="text-sm text-muted-foreground">{c.p}</p>
          </div>
        ))}
      </section>
    </AppShell>
  );
}
