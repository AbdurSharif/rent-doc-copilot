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
      <section className="grid gap-10 md:grid-cols-[1.5fr_1fr] items-start">
        <div className="space-y-5">
          <p className="text-[12px] text-muted-foreground">Hack-Nation RealDoor Challenge · frozen 2026-07-18</p>
          <h1 className="text-[30px] md:text-[34px] leading-[1.15] tracking-tight font-semibold text-foreground">
            Prepare your housing documents, with you in control.
          </h1>
          <p className="text-[15px] text-muted-foreground max-w-prose leading-relaxed">
            RealDoor organizes documents, explains frozen program rules, performs transparent
            calculations, and prepares information for human review. It does not decide eligibility
            or approval.
          </p>
          <ProductPrinciple />
          <div className="flex flex-wrap gap-2 pt-1">
            <Button asChild size="default">
              <Link to="/workflow/welcome">Start application<ArrowRight className="ml-1.5 h-4 w-4" aria-hidden /></Link>
            </Button>
            <Button asChild variant="outline" size="default">
              <Link to="/workflow/documents"><PlayCircle className="mr-1.5 h-4 w-4" aria-hidden />Load an organizer scenario</Link>
            </Button>
            <Button asChild variant="ghost" size="default">
              <Link to="/sources"><BookOpen className="mr-1.5 h-4 w-4" aria-hidden />Sources</Link>
            </Button>
          </div>
        </div>
        <aside className="space-y-3">
          <Notice tone="safety" title="What RealDoor will not do">
            <ul className="list-disc pl-5 space-y-1">
              <li>Determine eligibility, approval, or denial</li>
              <li>Rank, score, or compare applicants</li>
              <li>Claim vacancies or open waitlists</li>
              <li>Infer protected characteristics</li>
              <li>Send anything automatically</li>
            </ul>
          </Notice>
          <FixtureModeNotice />
        </aside>
      </section>

      <section className="mt-12 grid gap-3 sm:grid-cols-3">
        {[
          { h: "Confirmed extraction", p: "Every extracted field cites a page and source-box. You confirm or correct before it's reused." },
          { h: "Deterministic math", p: "Income annualization uses explicit frequency multipliers — never an LLM. Formulas and subtotals are shown." },
          { h: "Frozen rule corpus", p: "Rule answers draw only from an 11-record corpus, each labeled official or hackathon simulation." },
        ].map((c) => (
          <div key={c.h} className="paper-card p-4">
            <h3 className="text-[15px] font-semibold mb-1 text-foreground">{c.h}</h3>
            <p className="text-[13px] text-muted-foreground leading-relaxed">{c.p}</p>
          </div>
        ))}
      </section>
    </AppShell>
  );
}
