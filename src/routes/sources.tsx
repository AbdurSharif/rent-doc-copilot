import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { Notice } from "@/components/safety/Notice";
import { CHALLENGE } from "@/config/challenge";
import { RULE_CORPUS } from "@/data/ruleCorpus";
import { ExternalLink } from "lucide-react";

export const Route = createFileRoute("/sources")({
  head: () => ({ meta: [
    { title: "Sources & Licenses — RealDoor" },
    { name: "description", content: "Source manifest and license status for the RealDoor prototype." },
  ]}),
  component: SourcesPage,
});

const LICENSES = [
  { item: "HUD FY 2026 MTSP limits", status: "Source verified · organizer review required" },
  { item: "HUD LIHTC property layer", status: "Source verified · organizer review required · preserve attribution and non-vacancy caveats" },
  { item: "Synthetic document fixtures and gold labels", status: "Pending organizer approval" },
  { item: "Starter code", status: "Proposed MIT license · pending organizer approval — do not claim final" },
  { item: "Model", status: "No model bundled · participant disclosure required" },
  { item: "PDF Base 14 fonts", status: "Reviewed · no external font files bundled" },
];

function SourcesPage() {
  return (
    <AppShell>
      <div className="space-y-6">
        <h1 className="text-3xl font-serif">Sources &amp; licenses</h1>
        <Notice tone="warn" title="Organizer pack status">{CHALLENGE.packStatus}</Notice>

        <section className="paper-card p-5">
          <h2 className="font-serif text-xl mb-3">License manifest</h2>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase tracking-widest text-muted-foreground">
              <th className="py-2">Item</th><th>Status</th>
            </tr></thead>
            <tbody>
              {LICENSES.map((l) => (
                <tr key={l.item} className="border-t border-border">
                  <td className="py-2 pr-2 font-medium">{l.item}</td>
                  <td className="text-muted-foreground">{l.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="paper-card p-5">
          <h2 className="font-serif text-xl mb-3">Rule corpus sources</h2>
          <ul className="text-sm space-y-3">
            {RULE_CORPUS.map((r) => (
              <li key={r.rule_id} className="sand-panel p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-mono text-xs">{r.rule_id}</span>
                  <span className="uppercase text-[10px] tracking-widest text-muted-foreground">{r.authority.replace(/_/g," ")}</span>
                </div>
                <div className="mt-1">{r.text}</div>
                <a className="text-xs underline inline-flex items-center gap-1 mt-1" href={r.source_url} target="_blank" rel="noreferrer">
                  {r.source_name} · {r.source_locator} <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="paper-card p-5">
          <h2 className="font-serif text-xl mb-3">Model disclosure</h2>
          <p className="text-sm text-muted-foreground">The FastAPI backend uses the operator-configured OpenAI model for structured document extraction. Participants must complete the model disclosure with the deployed provider and account settings.</p>
          <ul className="text-sm mt-3 space-y-1 list-disc pl-5">
            <li>Provider</li><li>Exact model / version</li><li>Intended purpose</li>
            <li>Data-retention setting</li><li>Usage terms</li>
            <li>Redistribution restrictions</li><li>Date reviewed</li>
          </ul>
          <p className="text-xs text-muted-foreground mt-2">API keys are never exposed to the browser. Server-side extraction runs in FastAPI; uploaded PDFs are stored in the session runtime until the renter deletes the session.</p>
        </section>
      </div>
    </AppShell>
  );
}
