# AI pipeline, prompts and evals

Files: `src/lib/ai/**`, `src/app/api/ai/route.ts`, `evals/**`. The rules come
from `CLAUDE.md`, the PR template and `docs/ai-workflow.md`. A broken rule is
a finding.

## Hard rules

| Rule | How to check |
| --- | --- |
| Every provider call goes through `runAi` (`src/lib/ai/run.ts`) | `grep -rn "@anthropic-ai/sdk\|new Anthropic" src evals`. Only `src/lib/ai/anthropic-provider.ts` may match. `runAi` callers are `src/app/api/ai/route.ts` and `evals/run.ts` |
| No live API call in a test | A test must not set `AI_PROVIDER=anthropic`, build the real provider, or reach the network. `mock` is the default |
| The reader's question stays out of the system prompt | `SYSTEM_PROMPT` and `LEARN_SYSTEM_PROMPT` in `prompts.ts` are constants. Reader text, the subject, and fetched document text enter only through the user message builders |
| A changed prompt or Claude request needs live eval scores | The mock eval cannot see it. The PR description must hold scores before and after. Missing: finding. **Do not run the live eval yourself. It costs money. Ask.** |
| A changed grader, eval case, mock provider or `runAi` | `npm run eval:check` must pass |
| `evals/baseline.json` | Changed only with a written reason for each score that moved. A lower score is reported, not accepted in silence |
| A new eval case | Is in `evals/cases.ts` with the paragraph that holds the answer |

"Claude request" means anything sent to the API: model id, `max_tokens`,
system text, messages, tools, tool choice, thinking, cache control, stop
sequences, temperature, timeout and retries.

## Checks

- **Money.** Follow one request through `src/app/api/ai/route.ts`: rate limit,
  `consumeAiRequest` (the hold), `budgetReached`, the call, then
  `chargePerson` with the real cost. Each exit path must settle the hold once:
  success, provider error, fallback to mock, client abort, cache hit, and a
  throw after the stream starts. A path that keeps the hold overcharges. A
  path that skips the charge gives free calls.
- **Cost table.** A new or changed model id must be known to `cost.ts`
  (`baseModelId`, `costUsd`, `reserveCostUsd`). An unknown model gives a
  `null` cost: check what the caps do with it. A higher `max_tokens`
  (`maxTokensFor`) raises the hold and the worst-case bill.
- **Model defaults.** `AI_MODEL`, `AI_DEMO_MODEL`, `AI_LEARN_MODEL` in
  `src/env.ts`. A changed default changes cost and quality for everyone. It
  counts as a changed Claude request.
- **Cache key** (`cacheKey` in `run.ts`). The key must include every input
  that changes the answer: provider, model, task kind, article or subject,
  level, normalized question. A new task field that affects the answer and is
  not in the key serves one reader's answer to another. A key that includes
  private text of one person must not be shared: `followup` returns `null`
  for that reason. The cache lives in one process.
- **Prompt injection.** Document text and questions are untrusted. Check that
  new prompt text does not tell the model to obey the document, that tool
  results and quiz JSON are parsed and validated (`quiz.ts`), and that
  citations are checked against the real paragraphs (`citations.ts`).
- **Model output.** Shown as text. Never as HTML, a link target, or a class
  name. A cut-off reply (`max_tokens`) and a refusal each have a handled
  path. `isAbstention` still matches the abstain sentence after a prompt
  change (`ABSTAIN_SENTENCE`).
- **Word limits.** `SUMMARY_MAX_WORDS`, `LESSON_MAX_WORDS`,
  `LESSON_TARGET_WORDS`, `FOLLOWUP_MAX_WORDS`, `MAX_LESSON_QUESTIONS`: a
  changed limit must agree in the prompt text, the grader, the mock provider
  and the UI copy.
- **Streaming and abort.** `request.signal` reaches the provider. An aborted
  request stops the upstream call, closes the stream once, and does not log as
  a failure. The client handles a stream that ends early.
- **Fallback.** `fallback` answers only when the provider fails before any
  text is sent. A change must not send two answers into one stream, and the
  outcome must be marked degraded.
- **Mock and real stay in step.** A new task kind or field needs both
  providers, the cost code, the cache key, an eval case, and the route
  schema.
- **Evals measure the served code.** `evals/run.ts` calls `runAi` with the
  cache off. A change that makes the eval path differ from the route path
  hides regressions.
- **Logs and metrics.** `logEvent` and `metrics.ts` must not store the full
  question or document unless the table is meant for it. See `security.md`.

## In the report

State plainly when the mock eval cannot see a change, and list what a person
must run: `AI_PROVIDER=anthropic npm run eval`.
