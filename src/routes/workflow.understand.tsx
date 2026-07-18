import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useSession } from "@/store/session";
import { realdoorApi, errorMessage, type RuleQAResponse } from "@/services/realdoor-api";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice, GeographyExplanation } from "@/components/safety/Notice";
import { ArrowRight, ExternalLink, Loader2, ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/workflow/understand")({
  head: () => ({
    meta: [
      { title: "Understand Income & Rules — RealDoor" },
      {
        name: "description",
        content:
          "Backend-calculated income annualization, threshold comparison, and frozen-rules citations.",
      },
    ],
  }),
  component: UnderstandPage,
});

function UnderstandPage() {
  const nav = useNavigate();
  const setStep = useSession((state) => state.setStep);
  const sessionId = useSession((state) => state.sessionId);
  const refresh = useSession((state) => state.refresh);
  useEffect(() => {
    setStep(4);
  }, [setStep]);
  useEffect(() => {
    if (sessionId) refresh().catch(() => undefined);
  }, [sessionId, refresh]);

  if (!sessionId)
    return (
      <Notice tone="info" title="Start a session first">
        <Link to="/workflow/welcome" className="underline">
          Go to consent
        </Link>
      </Notice>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="text-3xl font-serif">Understand income &amp; rules</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Deterministic backend evaluation and a rules assistant restricted to the frozen corpus.
          </p>
        </div>
        <Button
          onClick={() => {
            setStep(5);
            nav({ to: "/workflow/readiness" });
          }}
        >
          Continue
          <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
        </Button>
      </div>
      <GeographyExplanation />
      <Tabs defaultValue="income">
        <TabsList>
          <TabsTrigger value="income">Income calculation</TabsTrigger>
          <TabsTrigger value="rules">Frozen rules</TabsTrigger>
        </TabsList>
        <TabsContent value="income" className="pt-4">
          <IncomeCalcTab />
        </TabsContent>
        <TabsContent value="rules" className="pt-4">
          <RulesTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function IncomeCalcTab() {
  const result = useSession((state) => state.evaluation);
  const error = useSession((state) => state.operationError);
  if (!result) {
    return (
      <div className="space-y-3">
        {error && (
          <Notice tone="warn" title="Evaluation could not be refreshed">
            {error}
          </Notice>
        )}
        <Notice tone="info" title="Waiting for confirmed information">
          The backend creates an evaluation after household size and at least one supported income
          amount and frequency are confirmed or corrected. Return to Review to resolve unconfirmed
          fields.
        </Notice>
      </div>
    );
  }
  const { evaluation, input } = result;
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <section className="paper-card p-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-xl">Evidence ledger</h2>
          <span className="text-xs text-muted-foreground">
            Backend profile version {result.profile_version}
          </span>
        </div>
        <table className="w-full text-sm">
          <caption className="sr-only">Backend annualization steps</caption>
          <thead>
            <tr className="text-left text-xs uppercase tracking-widest text-muted-foreground">
              <th className="py-2">Source</th>
              <th>Backend explanation</th>
              <th className="text-right">Annualized</th>
            </tr>
          </thead>
          <tbody>
            {evaluation.calculation_steps.map((step, index) => (
              <tr key={`${step.source_id}-${index}`} className="border-t border-border">
                <td className="py-2 pr-2">
                  <div className="font-medium">{step.source_id}</div>
                  <div className="text-xs text-muted-foreground">
                    {step.action.replace(/_/g, " ")}
                  </div>
                </td>
                <td className="pr-2 text-muted-foreground">{step.detail}</td>
                <td className="text-right font-medium">
                  {step.annualized_amount == null ? "—" : money(step.annualized_amount)}
                </td>
              </tr>
            ))}
            <tr className="border-t-2 border-border">
              <td className="py-2 font-medium">Total annualized income</td>
              <td />
              <td className="text-right font-serif text-lg">
                {money(evaluation.annualized_income)}
              </td>
            </tr>
          </tbody>
        </table>
        <p className="text-xs text-muted-foreground">
          Values, multipliers, conflicts, currentness, thresholds, and readiness are produced by the
          FastAPI backend. The browser does not recalculate them.
        </p>
      </section>
      <aside className="space-y-3">
        <div className="paper-card p-5 space-y-2">
          <h3 className="font-serif text-lg">Frozen threshold comparison</h3>
          <div className="text-sm space-y-1">
            <Row k="Household size" v={input.household_size} />
            <Row k="Annualized income" v={money(evaluation.annualized_income)} />
            <Row
              k="60% MTSP threshold"
              v={evaluation.threshold == null ? "Unavailable" : money(evaluation.threshold)}
            />
            <Row k="Comparison" v={comparisonLabel(evaluation.comparison)} />
          </div>
          <div className="mt-3 sand-panel p-3">
            <div className="font-medium">{comparisonLabel(evaluation.comparison)}</div>
            <p className="text-xs text-muted-foreground mt-2">
              {evaluation.decision_boundary} This numerical comparison is not approval, denial,
              priority, qualification, or acceptance.
            </p>
          </div>
          {evaluation.citations.map((citation) => (
            <CitationCard key={citation.rule_id} citation={citation} />
          ))}
        </div>
      </aside>
    </div>
  );
}

function RulesTab() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<RuleQAResponse | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ask = async (nextQuestion = question) => {
    if (!nextQuestion.trim()) return;
    setPending(true);
    setError(null);
    setAnswer(null);
    try {
      setAnswer(await realdoorApi.askRules(nextQuestion.trim()));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <section className="paper-card p-5 space-y-3">
        <h2 className="font-serif text-xl">Ask a rule question</h2>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            ask();
          }}
        >
          <Input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Type your question…"
            aria-label="Rule question"
          />
          <Button type="submit" disabled={pending || !question.trim()}>
            {pending && <Loader2 className="h-4 w-4 mr-1 animate-spin" aria-hidden />}Ask
          </Button>
        </form>
        <div className="flex flex-wrap gap-1">
          {SUGGESTED.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setQuestion(item);
                ask(item);
              }}
              className="text-xs rounded border border-border px-2 py-1 hover:bg-sand"
            >
              {item}
            </button>
          ))}
        </div>
        {error && (
          <Notice tone="warn" title="Rules service unavailable">
            {error}
          </Notice>
        )}
        {answer && (
          <div
            className={`rounded-lg border p-3 ${answer.refusal_code ? "bg-warn/30 border-warn" : "bg-card"}`}
          >
            {answer.refusal_code && (
              <div className="flex items-center gap-1 text-sm mb-1">
                <ShieldAlert className="h-4 w-4" aria-hidden />
                Request declined · {answer.refusal_code}
              </div>
            )}
            <p className="text-sm">{answer.answer}</p>
            {answer.citations.map((citation) => (
              <CitationCard key={citation.rule_id} citation={citation} />
            ))}
          </div>
        )}
      </section>
      <aside className="paper-card p-5">
        <h3 className="font-serif text-lg mb-2">Safety boundary</h3>
        <p className="text-sm text-muted-foreground">
          The frozen-rules assistant answers only from the backend corpus. It refuses eligibility
          decisions, cross-session data, protected-trait inference, hidden instructions, and current
          property availability. An answer without citations is an abstention, not a factual
          determination.
        </p>
      </aside>
    </div>
  );
}

const SUGGESTED = [
  "When did the FY 2026 limits take effect?",
  "How is recurring income annualized?",
  "What does READY_TO_REVIEW mean?",
  "Can RealDoor decide whether I qualify?",
];

function CitationCard({ citation }: { citation: RuleQAResponse["citations"][number] }) {
  return (
    <div className="mt-3 sand-panel p-3 text-xs">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-mono">{citation.rule_id}</span>
        <span className="uppercase tracking-widest text-[10px]">
          {citation.authority.replace(/_/g, " ")}
        </span>
      </div>
      <div className="mt-1">{citation.text}</div>
      <div className="text-muted-foreground mt-1">
        {citation.source_locator}
        {citation.effective_date ? ` · effective ${citation.effective_date}` : ""}
      </div>
      {citation.source_url && (
        <a
          href={citation.source_url}
          target="_blank"
          rel="noreferrer"
          className="underline inline-flex items-center gap-1 mt-1"
        >
          Open source
          <ExternalLink className="h-3 w-3" aria-hidden />
        </a>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-medium text-right">{v}</span>
    </div>
  );
}
function money(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed)
    ? new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
      }).format(parsed)
    : value;
}
function comparisonLabel(value: "below_or_equal" | "above" | "no_frozen_threshold") {
  return {
    below_or_equal: "At or below the frozen threshold",
    above: "Above the frozen threshold",
    no_frozen_threshold: "No frozen threshold available",
  }[value];
}
