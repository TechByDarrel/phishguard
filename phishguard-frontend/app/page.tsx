"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  analyzeUrl,
  type AnalysisCheck,
  type UrlAnalysisResult,
  type Verdict,
} from "@/lib/analyzer";

const TYPEWRITER_LINES = [
  "Detecting subdomain spoofing...",
  "Checking for homoglyph lookalikes...",
  "Measuring typosquatting distance...",
  "Verifying the real domain with PSL...",
  "Blocking userinfo tricks...",
  "Checking allowlist to avoid false positives...",
];

const EXAMPLES = [
  { url: "https://www.google.com", label: "SAFE", tone: "safe" },
  { url: "https://paypa1.com/login", label: "HIGH RISK", tone: "risk" },
  {
    url: "https://paypal.login.evil.com/login",
    label: "HIGH RISK",
    tone: "risk",
  },
] as const;

const VERDICT_STYLES: Record<
  Verdict,
  { badge: string; score: string; label: string }
> = {
  SAFE: {
    badge: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
    score: "border-emerald-400/60 text-emerald-300",
    label: "Low risk detected",
  },
  SUSPICIOUS: {
    badge: "border-amber-400/30 bg-amber-400/10 text-amber-200",
    score: "border-amber-400/60 text-amber-200",
    label: "Review this URL carefully",
  },
  "HIGH RISK": {
    badge: "border-rose-400/30 bg-rose-400/10 text-rose-200",
    score: "border-rose-400/60 text-rose-200",
    label: "Potential brand impersonation",
  },
};

function useTypewriter() {
  const [lineIndex, setLineIndex] = useState(0);
  const [text, setText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const currentLine = TYPEWRITER_LINES[lineIndex];

  useEffect(() => {
    const delay = isDeleting ? 30 : text === currentLine ? 1250 : 55;
    const timeout = setTimeout(() => {
      if (!isDeleting && text === currentLine) {
        setIsDeleting(true);
      } else if (isDeleting && text.length === 0) {
        setIsDeleting(false);
        setLineIndex((index) => (index + 1) % TYPEWRITER_LINES.length);
      } else if (isDeleting) {
        setText((currentText) => currentText.slice(0, -1));
      } else {
        setText(currentLine.slice(0, text.length + 1));
      }
    }, delay);

    return () => clearTimeout(timeout);
  }, [currentLine, isDeleting, text]);

  return text;
}

function CheckList({ checks }: { checks: AnalysisCheck[] }) {
  return (
    <div className="mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-white">Analysis checks</h3>
        <p className="text-xs text-slate-400">
          {checks.filter((check) => check.passed).length} of {checks.length} passed
        </p>
      </div>

      <ul className="grid gap-3 md:grid-cols-2">
        {checks.map((check, index) => (
          <li
            key={`${check.name}-${index}`}
            className="rounded-xl border border-white/10 bg-slate-950/70 p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold ${
                    check.passed
                      ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
                      : "border-rose-400/20 bg-rose-400/10 text-rose-200"
                  }`}
                >
                  <span aria-hidden="true">{check.passed ? "✓" : "✕"}</span>
                  {check.passed ? "Pass" : "Fail"}
                </span>
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-slate-100">
                    {check.name}
                  </h4>
                  <p className="mt-1 break-words text-sm leading-6 text-slate-400">
                    {check.explanation}
                  </p>
                </div>
              </div>
              <span className="shrink-0 text-xs font-medium text-slate-400">
                {check.points > 0 ? `+${check.points}` : "0"} pts
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function HomePage() {
  const typedLine = useTypewriter();
  const [inputUrl, setInputUrl] = useState("");
  const [analysis, setAnalysis] = useState<UrlAnalysisResult | null>(null);
  const [inputError, setInputError] = useState("");

  function runAnalysis(url: string) {
    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      setAnalysis(null);
      setInputError("Enter a URL to analyze.");
      return;
    }

    setInputUrl(trimmedUrl);
    setInputError("");
    setAnalysis(analyzeUrl(trimmedUrl));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runAnalysis(inputUrl);
  }

  const parseFailed = analysis?.checks.some(
    (check) => check.name === "Parse" && !check.passed,
  );
  const verdictStyle = analysis ? VERDICT_STYLES[analysis.verdict] : null;

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 text-slate-100 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/5 px-3 py-1.5 text-xs font-semibold tracking-[0.16em] text-cyan-200">
            <span
              aria-hidden="true"
              className="flex h-5 w-5 items-center justify-center rounded-md bg-cyan-300/15 text-cyan-200"
            >
              P
            </span>
            PHISHGUARD URL ANALYZER
          </div>

          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl md:text-6xl">
            PhishGuard
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-7 text-slate-300 sm:text-lg">
            Check any URL. Know the real domain. Spot phishing before you click.
          </p>
          <p
            aria-live="polite"
            className="mt-4 min-h-6 font-mono text-sm text-cyan-200 sm:text-base"
          >
            <span>{typedLine}</span>
            <span aria-hidden="true" className="ml-0.5 animate-pulse text-cyan-300">
              |
            </span>
          </p>
        </header>

        <section
          aria-labelledby="analyzer-heading"
          className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 shadow-2xl shadow-black/20 sm:p-7"
        >
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-[0.18em] text-slate-400">
                URL INSPECTION
              </p>
              <h2
                id="analyzer-heading"
                className="mt-2 text-xl font-semibold text-white sm:text-2xl"
              >
                Analyze a link
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                The scan runs locally in your browser. Your URL is not sent to a server.
              </p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/5 px-3 py-1.5 text-xs text-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
              Client-side analysis
            </span>
          </div>

          <form onSubmit={handleSubmit}>
            <label
              htmlFor="url-input"
              className="mb-2 block text-sm font-medium text-slate-200"
            >
              URL to check
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="url-input"
                autoComplete="url"
                inputMode="url"
                value={inputUrl}
                onChange={(event) => setInputUrl(event.target.value)}
                placeholder="https://example.com/login"
                className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3.5 text-base text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-400 focus:ring-4 focus:ring-cyan-400/10"
              />
              <button
                type="submit"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-cyan-300 px-6 py-3 font-semibold text-slate-950 transition hover:bg-cyan-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
              >
                Analyze
                <span aria-hidden="true">→</span>
              </button>
            </div>
            {inputError && (
              <p role="alert" className="mt-2 text-sm text-rose-300">
                {inputError}
              </p>
            )}
          </form>

          <div className="mt-5">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
              Try an example
            </p>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((example) => (
                <button
                  key={example.url}
                  type="button"
                  onClick={() => runAnalysis(example.url)}
                  className="inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-left text-xs transition hover:border-slate-500 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                >
                  <span className="truncate font-mono text-slate-300">
                    {example.url}
                  </span>
                  <span
                    className={`shrink-0 font-semibold ${
                      example.tone === "safe"
                        ? "text-emerald-300"
                        : "text-rose-300"
                    }`}
                  >
                    {example.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {analysis && (
            <div
              aria-live="polite"
              className="mt-7 border-t border-white/10 pt-6"
            >
              {parseFailed ? (
                <div>
                  <div
                    role="alert"
                    className="rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-sm text-amber-100"
                  >
                    Couldn&apos;t parse this URL. Try with https://
                  </div>
                  <CheckList checks={analysis.checks} />
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                    <div
                      className={`flex h-28 w-28 shrink-0 flex-col items-center justify-center rounded-full border-[5px] bg-slate-950 ${verdictStyle?.score}`}
                      aria-label={`Risk score ${analysis.score} out of 100`}
                    >
                      <span className="text-3xl font-bold leading-none">
                        {analysis.score}
                      </span>
                      <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        / 100
                      </span>
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-3">
                        <span
                          className={`inline-flex rounded-full border px-3 py-1 text-sm font-bold ${verdictStyle?.badge}`}
                        >
                          {analysis.verdict}
                        </span>
                        <span className="text-sm text-slate-400">
                          {verdictStyle?.label}
                        </span>
                      </div>
                      <p className="mt-4 text-sm text-slate-400">
                        Real domain (eTLD+1)
                      </p>
                      <p className="mt-1 break-all font-mono text-lg font-semibold text-white">
                        {analysis.eTLDPlus1 ?? "Not available"}
                      </p>
                    </div>
                  </div>

                  <CheckList checks={analysis.checks} />
                </>
              )}
            </div>
          )}
        </section>

        <section aria-labelledby="features-heading" className="py-12 sm:py-14">
          <div className="mb-5">
            <p className="text-xs font-semibold tracking-[0.18em] text-slate-500">
              BUILT FOR LINK INSPECTION
            </p>
            <h2
              id="features-heading"
              className="mt-2 text-xl font-semibold text-white"
            >
              What PhishGuard checks
            </h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <article className="rounded-xl border border-white/10 bg-slate-900/60 p-5">
              <h3 className="font-semibold text-white">Subdomain Spoof Detection</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Flags brand names in a subdomain when the real domain belongs elsewhere.
              </p>
            </article>
            <article className="rounded-xl border border-white/10 bg-slate-900/60 p-5">
              <h3 className="font-semibold text-white">
                Homoglyph &amp; Typosquat Detection
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Finds common lookalike characters and near-spellings of protected brands.
              </p>
            </article>
            <article className="rounded-xl border border-white/10 bg-slate-900/60 p-5">
              <h3 className="font-semibold text-white">
                Real Domain Parsing with PSL
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Uses the Public Suffix List to identify a URL&apos;s registrable domain.
              </p>
            </article>
            <article className="rounded-xl border border-white/10 bg-slate-900/60 p-5">
              <h3 className="font-semibold text-white">
                Allowlist — No False Positives
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Keeps listed legitimate brand domains out of lookalike detections.
              </p>
            </article>
          </div>
        </section>

        <footer className="border-t border-white/10 py-6 text-center text-sm text-slate-500">
          PhishGuard — Built for safer browsing.
        </footer>
      </div>
    </main>
  );
}
