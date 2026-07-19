import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Calculator,
  FileCheck2,
  FileSearch,
  LibraryBig,
  ShieldCheck,
  UserRoundCheck,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "RealDoor - Renter-controlled application-readiness copilot" },
      {
        name: "description",
        content:
          "RealDoor helps renters organize housing documents, review extracted details, and prepare information for human review. It does not decide eligibility.",
      },
      { property: "og:title", content: "RealDoor - Application-Readiness Copilot" },
      {
        property: "og:description",
        content:
          "Renter-controlled document organization, transparent calculations, and readiness packets for housing application review.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const trustSignals = [
  {
    title: "Never decides eligibility",
    description: "A qualified human decides, not the app.",
    icon: UserRoundCheck,
  },
  {
    title: "Every value is cited",
    description: "Extracted fields link back to their source.",
    icon: FileCheck2,
  },
  {
    title: "You stay in control",
    description: "Preview, download, or delete your work anytime.",
    icon: ShieldCheck,
  },
];

const features = [
  {
    title: "Confirmed extraction",
    description:
      "Every extracted field cites its page and source box. You confirm or correct it before it is reused.",
    icon: FileSearch,
  },
  {
    title: "Deterministic math",
    description:
      "Income annualization uses explicit frequency multipliers, never an LLM. Formulas and subtotals stay visible.",
    icon: Calculator,
  },
  {
    title: "Frozen rule corpus",
    description:
      "Rule answers use only an 11-record corpus. Every source is labeled official or hackathon simulation.",
    icon: LibraryBig,
  },
];

function Landing() {
  return (
    <AppShell>
      <section className="relative overflow-hidden rounded-2xl border border-border bg-card px-6 py-12 sm:px-10 sm:py-16 lg:px-16 lg:py-20">
        <div
          className="pointer-events-none absolute -bottom-16 -right-10 hidden h-80 w-72 rounded-t-full border-[28px] border-mint/70 lg:block"
          aria-hidden="true"
        />
        <div className="relative max-w-2xl">
          <p className="mb-5 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Housing documents, made manageable
          </p>
          <h1 className="text-[36px] font-semibold leading-[1.08] tracking-[-0.035em] text-foreground sm:text-[46px] lg:text-[52px]">
            Prepare your housing documents, with you in control.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Organize your documents, check every extracted detail, and prepare a packet for human
            review. RealDoor never decides approval.
          </p>
          <div className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <Button asChild size="lg" className="min-h-11 px-6">
              <Link to="/workflow/welcome">
                Start application
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <a
              href="#how-it-works"
              className="rounded-sm text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              See how it works
            </a>
          </div>
        </div>
      </section>

      <section className="mt-6" aria-labelledby="trust-heading">
        <h2 id="trust-heading" className="sr-only">
          How RealDoor protects your control
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {trustSignals.map(({ title, description, icon: Icon }) => (
            <li key={title} className="paper-card flex items-start gap-3 p-4 sm:p-5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-mint text-forest">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-foreground">{title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                  {description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section
        id="how-it-works"
        className="mt-14 scroll-mt-6 sm:mt-20"
        aria-labelledby="features-heading"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Clear at every step
          </p>
          <h2
            id="features-heading"
            className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            Built for careful review
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
            See where information came from, how totals were calculated, and which rules were used.
          </p>
        </div>
        <div className="mt-7 grid gap-4 sm:grid-cols-3">
          {features.map(({ title, description, icon: Icon }) => (
            <article key={title} className="paper-card flex h-full flex-col p-5 sm:p-6">
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-muted text-forest">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-base font-semibold text-foreground">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
            </article>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
