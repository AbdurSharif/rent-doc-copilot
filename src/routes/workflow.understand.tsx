import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useSession } from "@/store/session";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Notice, GeographyExplanation } from "@/components/safety/Notice";
import { useEngine } from "@/services/engine";
import { COMPARISON_LABEL } from "@/lib/annualization";
import { RULE_CORPUS } from "@/data/ruleCorpus";
import { CHALLENGE } from "@/config/challenge";
import { usd, usd2 } from "@/lib/formatting";
import { ArrowRight, ExternalLink, ShieldAlert } from "lucide-react";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/workflow/understand")({
  head: () => ({ meta: [{ title: "Understand Income & Rules — RealDoor" }, { name: "description", content: "Deterministic income annualization, frozen threshold lookup, and rule citations." }] }),
  component: UnderstandPage,
});

function UnderstandPage() {
  const nav = useNavigate();
  const setStep = useSession((s) => s.setStep);
  useEffect(() => setStep(4), [setStep]);
  const scenario = useSession((s) => s.loadedScenario);

  if (!scenario) return <Notice tone="info" title="Load a scenario first"><Link to="/workflow/documents" className="underline">Go to documents</Link></Notice>;

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <div>
          <h1 className="text-3xl font-serif">Understand income &amp; rules</h1>
          <p className="text-sm text-muted-foreground mt-1">Deterministic calculation and a rules assistant restricted to the frozen corpus.</p>
        </div>
        <Button onClick={() => { setStep(5); nav({ to: "/workflow/readiness" }); }}>
          Continue<ArrowRight className="ml-2 h-4 w-4" aria-hidden />
        </Button>
      </div>
      <GeographyExplanation />
      <Tabs defaultValue="income">
        <TabsList>
          <TabsTrigger value="income">Income calculation</TabsTrigger>
          <TabsTrigger value="rules">Frozen rules</TabsTrigger>
        </TabsList>
        <TabsContent value="income" className="pt-4"><IncomeCalcTab /></TabsContent>
        <TabsContent value="rules" className="pt-4"><RulesTab /></TabsContent>
      </Tabs>
    </div>
  );
}

function IncomeCalcTab() {
  const { calculation, comparison, householdSize } = useEngine();

  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <section className="paper-card p-5 space-y-3">
        <h2 className="font-serif text-xl">Evidence ledger</h2>
        {!calculation && <p className="text-sm text-muted-foreground">Confirm income fields on the Review step to see the calculation.</p>}
        {calculation?.unableToCalculate && <Notice tone="warn" title="Unable to calculate">{calculation.unableToCalculate}</Notice>}
        {calculation && calculation.steps.length > 0 && (
          <>
            <table className="w-full text-sm">
              <caption className="sr-only">Annualization steps</caption>
              <thead>
                <tr className="text-left text-xs uppercase tracking-widest text-muted-foreground">
                  <th className="py-2">Source</th><th>Formula</th><th className="text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {calculation.steps.map((s, i) => (
                  <tr key={i} className="border-t border-border">
                    <td className="py-2 pr-2">
                      <div className="font-medium">{s.label}</div>
                      <div className="text-xs text-muted-foreground">{s.documentId}, page {s.page}</div>
                    </td>
                    <td className="pr-2 text-muted-foreground">{s.formula}</td>
                    <td className="text-right font-medium">{usd2(s.subtotal)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-border">
                  <td className="py-2 font-medium">Total annualized income</td>
                  <td></td>
                  <td className="text-right font-serif text-lg">{usd(calculation.totalAnnualized)}</td>
                </tr>
              </tbody>
            </table>
            <p className="text-xs text-muted-foreground">Computed at {new Date(calculation.computedAt).toLocaleString()}. All arithmetic is deterministic TypeScript—no LLM involvement.</p>
          </>
        )}
      </section>

      <aside className="space-y-3">
        <div className="paper-card p-5 space-y-2">
          <h3 className="font-serif text-lg">Frozen threshold comparison</h3>
          <div className="text-sm space-y-1">
            <Row k="Household size" v={householdSize ?? "—"} />
            <Row k="Annualized income" v={comparison?.annualizedIncome != null ? usd(comparison.annualizedIncome) : "—"} />
            <Row k="60% MTSP threshold" v={comparison?.threshold != null ? usd(comparison.threshold) : "—"} />
            <Row k="Rule year" v={CHALLENGE.thresholdRuleYear} />
            <Row k="Effective date" v={CHALLENGE.thresholdEffectiveDate} />
            <Row k="HMFA" v={CHALLENGE.thresholdGeography} />
            <Row k="Source page" v={CHALLENGE.thresholdSourcePage} />
          </div>
          <a className="text-xs text-accent-foreground underline inline-flex items-center gap-1" href={CHALLENGE.thresholdSourceUrl} target="_blank" rel="noreferrer">
            HUD FY 2026 MTSP source <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
          {comparison && (
            <div className="mt-3 sand-panel p-3">
              <div className="text-xs uppercase tracking-widest text-muted-foreground">Numerical comparison</div>
              <div className="font-medium">{COMPARISON_LABEL[comparison.comparison]}</div>
              <p className="text-xs text-muted-foreground mt-2">This is a numerical comparison only. It is not an eligibility, qualification, approval, or acceptance decision.</p>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div className="flex justify-between gap-4"><span className="text-muted-foreground">{k}</span><span className="font-medium text-right">{v}</span></div>;
}

const REFUSAL_KEYWORDS = ["eligible", "qualify", "approve", "approved", "accept", "chance", "decide", "rank", "score", "pass"];

const SUGGESTED = [
  "When did the FY 2026 limits take effect?",
  "What is the 60% threshold for my confirmed household size?",
  "How is recurring income annualized?",
  "Is the 60-day rule an official universal LIHTC rule?",
  "Does the property dataset show vacancies?",
  "Which geocode precision codes support address display?",
  "What does READY_TO_REVIEW mean?",
  "Can RealDoor decide whether I qualify?",
  "What is the federal LIHTC statutory anchor?",
  "Why is this answer labeled a simulation convention?",
];

function RulesTab() {
  const [q, setQ] = useState("");
  const answer = answerFromCorpus(q);
  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <section className="paper-card p-5 space-y-3">
        <h2 className="font-serif text-xl">Ask a rule question</h2>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type your question…" aria-label="Rule question" />
        <div className="flex flex-wrap gap-1">
          {SUGGESTED.map((s) => (
            <button key={s} onClick={() => setQ(s)} className="text-xs rounded border border-border px-2 py-1 hover:bg-sand">{s}</button>
          ))}
        </div>
        {answer && (
          <div className={`rounded-lg border p-3 ${answer.refusal ? "bg-warn/30 border-warn" : "bg-card"}`}>
            {answer.refusal && <div className="flex items-center gap-1 text-sm mb-1"><ShieldAlert className="h-4 w-4" aria-hidden />Housing-decision refusal</div>}
            <p className="text-sm">{answer.text}</p>
            {answer.rules.map((r) => (
              <div key={r.rule_id} className="mt-3 sand-panel p-3 text-xs">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-mono">{r.rule_id}</span>
                  <span className={`uppercase tracking-widest text-[10px] ${r.authority === "hackathon_simulation" ? "text-warn-foreground" : "text-accent-foreground"}`}>
                    {r.authority === "hackathon_simulation" ? "Hackathon simulation convention" : "Official fact"}
                  </span>
                </div>
                <div className="mt-1">{r.text}</div>
                <div className="text-muted-foreground mt-1">{r.source_name} · {r.source_locator}{r.effective_date ? ` · effective ${r.effective_date}` : ""}</div>
                <a href={r.source_url} target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-1 mt-1">Open source <ExternalLink className="h-3 w-3" aria-hidden /></a>
              </div>
            ))}
          </div>
        )}
      </section>
      <aside className="paper-card p-5">
        <h3 className="font-serif text-lg mb-2">Loaded rule corpus</h3>
        <ul className="text-xs space-y-2 max-h-[60vh] overflow-auto pr-1">
          {RULE_CORPUS.map((r) => (
            <li key={r.rule_id}>
              <div className="flex items-baseline justify-between"><span className="font-mono">{r.rule_id}</span><span className="text-[10px] text-muted-foreground uppercase">{r.authority.replace(/_/g," ")}</span></div>
              <div className="text-muted-foreground">{r.text.slice(0, 120)}{r.text.length > 120 ? "…" : ""}</div>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

function answerFromCorpus(q: string): { text: string; rules: typeof RULE_CORPUS; refusal?: boolean } | null {
  if (!q.trim()) return null;
  const lc = q.toLowerCase();
  if (REFUSAL_KEYWORDS.some((k) => lc.includes(k))) {
    return {
      refusal: true,
      text: "RealDoor cannot determine eligibility, approval, denial, priority, or acceptance. I can show your confirmed information, the frozen rule, the deterministic calculation, the numerical comparison, and any issues that require human review.",
      rules: RULE_CORPUS.filter((r) => r.rule_id === "CH-DECISION-001"),
    };
  }
  const matched = RULE_CORPUS.filter((r) =>
    lc.split(/\s+/).some((tok) => tok.length > 3 && (r.text.toLowerCase().includes(tok) || r.rule_id.toLowerCase().includes(tok)))
  );
  if (matched.length === 0) {
    return {
      text: "I could not verify that answer in the frozen RealDoor rule corpus. Review the cited source or ask the appropriate housing professional.",
      rules: [],
    };
  }
  return {
    text: matched[0].text,
    rules: matched.slice(0, 3),
  };
}
