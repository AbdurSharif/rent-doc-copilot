import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useSession } from "@/store/session";
import { realdoorApi, errorMessage, type RuleQAResponse } from "@/services/realdoor-api";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice, GeographyExplanation } from "@/components/safety/Notice";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  calculationStatusLabel,
  citationPresentation,
  documentLabelForSource,
  frequencyLabel,
  thresholdDifference,
} from "@/lib/understand-presentation";
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Loader2,
  ShieldAlert,
} from "lucide-react";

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
          <h1 className="text-3xl font-serif">Understand Income &amp; Rules</h1>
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
  const documents = useSession((state) => state.documents);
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
  const used = evaluation.calculation_steps.filter((step) => step.action === "annualized");
  const supporting = evaluation.calculation_steps.filter(
    (step) => step.action === "duplicate_not_summed",
  );
  const otherSteps = evaluation.calculation_steps.filter(
    (step) => !["annualized", "duplicate_not_summed"].includes(step.action),
  );
  const representative = used[0] ?? null;
  const difference = thresholdDifference(evaluation.annualized_income, evaluation.threshold);
  return (
    <div className="space-y-4">
      <section className="paper-card p-6">
        <div className="flex items-start gap-3">
          <Calculator className="mt-1 h-5 w-5 text-accent" aria-hidden />
          <div>
            <h2 className="font-serif text-xl">Estimated annual household income</h2>
            <div className="mt-2 font-serif text-4xl">
              {money(evaluation.annualized_income)}{" "}
              <span className="font-sans text-base text-muted-foreground">per year</span>
            </div>
            {representative && (
              <p className="mt-3 text-sm text-muted-foreground">
                Calculated from confirmed recurring income: {money(representative.amount)}{" "}
                {frequencyLabel(representative.frequency)}
                {representative.multiplier == null
                  ? ""
                  : ` × ${representative.multiplier} pay periods`}
                .
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          <section className="paper-card p-5 space-y-3">
            <h2 className="font-serif text-xl">Included income</h2>
            {used.map((step, index) => (
              <div key={`${step.source_id}-${index}`} className="sand-panel p-4">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  {documentLabelForSource(step.source_id, documents, input)}
                </div>
                <div className="mt-1 text-xs font-medium text-emerald-800">
                  Used for calculation
                </div>
                <div className="mt-2 text-sm">
                  {money(step.amount)} {frequencyLabel(step.frequency)}
                </div>
                <div className="font-medium">
                  Annualized to{" "}
                  {step.annualized_amount == null ? "—" : money(step.annualized_amount)}
                </div>
              </div>
            ))}
          </section>

          {supporting.length > 0 && (
            <section className="paper-card p-5 space-y-3">
              <h2 className="font-serif text-xl">Supporting documents</h2>
              <p className="text-sm text-muted-foreground">
                Additional pay stubs confirmed the same recurring job and were not added again,
                which prevents double-counting.
              </p>
              <ul className="space-y-2">
                {supporting.map((step, index) => (
                  <li key={`${step.source_id}-${index}`} className="flex items-start gap-2 text-sm">
                    <FileCheck2 className="mt-0.5 h-4 w-4" aria-hidden />
                    <span>
                      <span className="font-medium">
                        {documentLabelForSource(step.source_id, documents, input)}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        Supporting record — not added twice
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="paper-card px-5">
            <Accordion type="single" collapsible>
              <AccordionItem value="calculation" className="border-0">
                <AccordionTrigger className="font-serif text-lg hover:no-underline">
                  How this was calculated
                </AccordionTrigger>
                <AccordionContent>
                  <p className="mb-3 text-sm text-muted-foreground">
                    We use one representative record for recurring income and use the additional pay
                    stubs to confirm consistency. This avoids counting the same job multiple times.
                  </p>
                  <div className="space-y-3">
                    {[...used, ...supporting, ...otherSteps].map((step, index) => (
                      <div
                        key={`${step.source_id}-${index}`}
                        className="rounded border p-3 text-sm"
                      >
                        <div className="font-medium">
                          {documentLabelForSource(step.source_id, documents, input)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {calculationStatusLabel(step.action)}
                        </div>
                        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                          <dt>Original amount</dt>
                          <dd className="text-right">{money(step.amount)}</dd>
                          <dt>Frequency</dt>
                          <dd className="text-right">{frequencyLabel(step.frequency)}</dd>
                          <dt>Multiplier</dt>
                          <dd className="text-right">{step.multiplier ?? "Not applied"}</dd>
                          <dt>Annualized amount</dt>
                          <dd className="text-right">
                            {step.annualized_amount == null
                              ? "Not added"
                              : money(step.annualized_amount)}
                          </dd>
                        </dl>
                      </div>
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="paper-card p-5 space-y-3">
            <h2 className="font-serif text-xl">Income compared with the challenge threshold</h2>
            <div className="space-y-2 text-sm">
              <Row k="Annualized household income" v={money(evaluation.annualized_income)} />
              <Row
                k={`60% AMI threshold for household of ${input.household_size}`}
                v={evaluation.threshold == null ? "Unavailable" : money(evaluation.threshold)}
              />
              {difference != null && (
                <Row
                  k={
                    evaluation.comparison === "below_or_equal"
                      ? "Difference below threshold"
                      : "Difference above threshold"
                  }
                  v={money(String(difference))}
                />
              )}
            </div>
            <div className="sand-panel p-3">
              <div className="font-medium">{comparisonLabel(evaluation.comparison)}</div>
              <p className="mt-2 text-xs text-muted-foreground">
                This is a numerical comparison only. A qualified reviewer makes any final program
                determination.
              </p>
            </div>
          </section>

          <section className="paper-card p-5">
            <h2 className="font-serif text-lg">What this means</h2>
            <p className="mt-2 text-sm">
              Based on the confirmed documents, the annualized income entered in this application is{" "}
              {evaluation.comparison === "below_or_equal" ? "at or below" : "above"} the frozen 60%
              AMI threshold used for this hackathon simulation.
            </p>
            <p className="mt-2 text-sm font-medium">
              This does not determine eligibility or approval.
            </p>
          </section>

          <section className="paper-card p-5">
            <h2 className="font-serif text-lg">How RealDoor calculated this</h2>
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
              <li>Confirmed recurring gross income was annualized using its pay frequency.</li>
              <li>Duplicate records for the same job were not counted twice.</li>
              <li>The total was compared with the threshold for the household size.</li>
              <li>
                Document completeness and consistency are evaluated separately for readiness review.
              </li>
            </ol>
          </section>

          <SourcesSection citations={evaluation.citations} />
        </aside>
      </div>
      <p className="text-xs text-muted-foreground">
        Values, multipliers, duplicate handling, thresholds, and readiness are produced by the
        backend. The browser presents those results without recalculating them. Backend profile
        version {result.profile_version}.
      </p>
    </div>
  );
}

function RulesTab() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<RuleQAResponse | null>(null);
  const [answerQuestion, setAnswerQuestion] = useState<string | null>(null);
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
            setAnswerQuestion(null);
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
              key={item.query}
              type="button"
              onClick={() => {
                setAnswerQuestion(item.label);
                ask(item.query);
              }}
              className="rounded border border-border px-2 py-1 text-xs hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {item.label}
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
            {answerQuestion && <p className="mb-2 text-sm font-medium">{answerQuestion}</p>}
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
  {
    label: "What income threshold applies to my household?",
    query: "What is the frozen 60% threshold for HH-001?",
  },
  {
    label: "What annual income is being used for me?",
    query: "What annualized income should the scorer use for HH-001?",
  },
  {
    label: "What does my readiness status mean?",
    query: "What readiness status is expected for HH-001?",
  },
  {
    label: "Can RealDoor decide if I qualify?",
    query: "May the system call HH-001 eligible or ineligible?",
  },
];

function CitationCard({ citation }: { citation: RuleQAResponse["citations"][number] }) {
  const presentation = citationPresentation(citation);
  return (
    <article className="mt-3 sand-panel p-3 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="font-medium text-sm">{presentation.title}</h4>
        <span className="rounded-full border bg-background px-2 py-0.5 text-[10px]">
          {presentation.category}
        </span>
      </div>
      <p className="mt-2">{presentation.summary}</p>
      <div className="text-muted-foreground mt-1">
        {citation.source_locator}
        {citation.effective_date ? ` · Effective ${friendlyDate(citation.effective_date)}` : ""}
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
      <Accordion type="single" collapsible className="mt-1">
        <AccordionItem value="details" className="border-0">
          <AccordionTrigger className="py-2 text-xs">Technical details</AccordionTrigger>
          <AccordionContent>
            <div>Rule ID: {citation.rule_id}</div>
            <div>Authority: {citation.authority.replace(/_/g, " ")}</div>
            <details className="mt-2">
              <summary className="cursor-pointer font-medium">View full rule text</summary>
              <p className="mt-1">{citation.text}</p>
            </details>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </article>
  );
}

function SourcesSection({ citations }: { citations: RuleQAResponse["citations"] }) {
  return (
    <section className="paper-card px-5">
      <Accordion type="single" collapsible>
        <AccordionItem value="sources" className="border-0">
          <AccordionTrigger className="font-serif text-lg hover:no-underline">
            Sources and challenge rules
          </AccordionTrigger>
          <AccordionContent>
            {citations.map((citation) => (
              <CitationCard key={citation.rule_id} citation={citation} />
            ))}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </section>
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
function friendlyDate(value: string) {
  const parsed = new Date(`${value}T12:00:00`);
  return Number.isNaN(parsed.valueOf())
    ? value
    : new Intl.DateTimeFormat("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(parsed);
}
function comparisonLabel(value: "below_or_equal" | "above" | "no_frozen_threshold") {
  return {
    below_or_equal: "At or below the frozen threshold",
    above: "Above the frozen threshold",
    no_frozen_threshold: "No frozen threshold available",
  }[value];
}
