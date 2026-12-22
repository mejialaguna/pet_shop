# The whole change, end to end

The other reviewers each apply one checklist to their own files. Defects also
sit between checklists: a client call that no longer matches its route, a
deleted export still imported elsewhere, a rule of the repo that no single
file shows. This file covers those.

Do the three parts in order: repo rules, sweep, trace.

## 1. Repo rules

These come from `CLAUDE.md` and the layout of the repo. A breach on a changed
line is a finding. Run the greps on the changed files.

| Rule | Check |
| --- | --- |
| Env only through `env` from `src/env.ts` | `grep -n "process\.env"` outside `src/env.ts`. A new variable is in the schema, in `.env.example`, and in the README if a person must set it |
| Client-visible env has the `NEXT_PUBLIC_` prefix, and nothing secret has it | Read the schema change |
| Imports use `@/` for `src/` | Deep `../../` imports on changed lines |
| Tests sit next to the code as `*.test.tsx` | A changed behaviour has a changed or new test |
| No `any`, no non-null assertion, no floating promise | Lint fails on these. Look for new `eslint-disable`, `@ts-expect-error`, `@ts-ignore`, and `as` casts that hide them |
| All AI work goes through `runAi` | `grep -rn "@anthropic-ai/sdk" src evals`: only `src/lib/ai/anthropic-provider.ts` |
| No live API call in a test | No test sets `AI_PROVIDER=anthropic` or reaches the network |
| The reader's question stays out of the system prompt | `SYSTEM_PROMPT` and `LEARN_SYSTEM_PROMPT` stay constants |
| A changed prompt or Claude request has live eval scores in the PR | Missing scores: finding. Never run a live eval yourself |
| `evals/baseline.json`, `.github/workflows/`, `CLAUDE.md` change only when the task asks | A change there needs its reason in the PR |
| A component is a folder: `name.tsx`, `name.test.tsx`, `index.ts` | New components follow it |

## 2. Sweep

These catch what a line-by-line read misses. Run them as greps.

- **Deleted or renamed** file, export, prop, route, class, env var or theme
  token: grep the whole repo for the old name. Check imports, `index.ts`
  re-exports, tests, mocks, links (`href='/old-path'`), README and `docs/`.
- **Changed signature** of an export, prop, type, route response or schema:
  grep every caller, including files the change does not touch.
- **New route or page**: is it linked from where users need it, does it have
  the guards its neighbours have, does it have a title?
- **Suppressions and leftovers** on added lines: `eslint-disable`,
  `@ts-expect-error`, `@ts-ignore`, `.skip`, `.only`, `console.`, `debugger`,
  `TODO`, `FIXME`, commented-out code, test data in shipped code.
- **`package.json`**: each added or changed dependency has a matching
  lockfile change and nothing else moved. Runtime packages are in
  `dependencies`, tools in `devDependencies`.
- **Generated files** match their source: `package-lock.json`,
  `drizzle/meta/**`, `next-env.d.ts`, snapshots. The block between the
  `nextjs-agent-rules` markers in `AGENTS.md` is written by `next dev`.
- **Copy and docs**: README, `docs/` and UI text that describe the changed
  behaviour still say the truth. Numbers in text (limits, word counts) match
  the constants.
- **Half-done change**: one of a pair was changed and its partner was left.
  Pairs here: mock and real provider, schema and migration, client call and
  route schema, constant and prompt text, a route and its test, a desktop
  class and its `max-[…]:` partner.

## 3. Trace

List the behaviours the change alters. One line each: entry point, who uses
it, what changed. For each, follow it from input or navigation through state,
request, server code, database and render. Compare old and new.

Run each of these that applies, and note the result:

- **States:** success, empty, loading, error, retry, slow network, offline.
- **Order:** double click, fast repeated input, two tabs, back and forward,
  reload in the middle, a reply that arrives after the user moved on.
- **People:** visitor with no account, visitor at the daily cap, signed-in
  user, user on a temporary password, deactivated user, admin.
- **Data:** nothing, one item, very many items, the longest allowed text, text
  with markup or emoji, a value at each limit and one past it.
- **Site-wide:** the site in demo mode after the daily budget is spent, and
  the mock provider.
- **Both ends:** for each client request in the change, open the route it
  calls. Method, path, body shape, status codes and response shape must agree
  on both sides. For each route in the change, open every client that calls
  it.

## Stated requirements

When you are given requirement text, write one line per requirement:
`Satisfied`, `Partly satisfied`, `Not satisfied` or `Unable to verify`, with
the file and line that shows it. "Partly" needs a shown partial
implementation. List what the change does that no requirement asks for. Do
not turn a guess into a requirement.

## Earlier findings

When you are given findings from an earlier review, mark each one `resolved`,
`still present` or `unable to verify`, with the line that shows it. Check
that each fix did not break its neighbours.
