---
name: react-next-pr-review
description: "Review a pull request, a branch comparison, uncommitted changes or a supplied diff in this React, Next.js, TypeScript and Tailwind app for actionable regressions and unmet requirements. Starts a workflow: one fresh reviewer agent per checklist, one end-to-end agent, then verifiers that try to refute each finding. Use for code review and re-review. Skip implementation tasks and general framework questions."
argument-hint: "[PR number | base branch | path]"
model: opus
effort: medium
---

# React, Next.js, TypeScript and Tailwind review

Help the author decide what to fix before merge. Find defects the change
introduces and requirements it misses. A review is read-only: do not edit
files, post comments, approve, merge or deploy unless the user asks for that
separately.

Target given with the command: `$ARGUMENTS` (empty: take it from the request).

## How this review works

You do not judge the code yourself. The session that runs this skill has
often written the code, or has read the author's reasons, and then reads what
was meant in place of what is there. So the review is done by agents that
start with nothing but the change and one checklist.

Your part is three jobs: scope the change, start the workflow, and write the
report from what it returns.

`${CLAUDE_SKILL_DIR}/review-workflow.js` does the rest, in code, so no step
can be skipped:

1. One fresh agent for each checklist in `references/` that matches the
   changed paths. The script picks them from the paths.
2. One fresh agent that follows the whole change end to end
   (`references/whole-change.md`): repo rules, sweep, trace, requirements.
3. Fresh verifiers that try to refute each finding
   (`references/findings.md`).
4. A result that names each agent, the paths it read, and anything missed.

## 1. Scope the change

Run the scope commands in **one parallel batch**. Start the two checks in the
background in the same batch, so they finish while the agents work.

| Target | Commands | `diffCommand` |
| --- | --- | --- |
| Branch | `git diff --name-status -M <base>...HEAD`, `git log --oneline <base>..HEAD`, `git status --short --untracked-files=all` | `git diff -M <base>...HEAD` |
| Uncommitted changes | `git status --short --untracked-files=all` | `git diff -M HEAD` |
| PR, head checked out | `gh pr view N --json title,body,baseRefName,headRefOid,files`, `git rev-parse HEAD`, `git status --short --untracked-files=all` | `git diff -M origin/<baseRefName>...HEAD` |
| PR, head not checked out | The same `gh pr view` | `gh pr diff N`, with `filterByPath: false` |

- Take the base from the PR or the request. If neither names one, use `main`
  and say so in the report. If you cannot tell what to compare, ask.
- **`--untracked-files=all` is required.** Without it git prints a new folder
  as one line and its files are hidden. The script refuses a folder.
- A branch review with uncommitted or untracked files: ask whether they are
  part of the review. If yes, compare the working tree with the merge base:
  `git diff -M <sha from git merge-base <base> HEAD>`, plus the untracked
  files.
- A PR whose head is not checked out: the agents can read the diff but not
  the files around it. Say so in `headNote` and in the report. Do not check
  out, reset, stash or clean the user's working tree.
- Background checks, only when the checkout is the code under review:
  `npm run check` and `npm run eval:check`. Both leave tracked files alone.

Build `changes` from the output: one entry per file, with the status letter
git prints (`A`, `M`, `D`, `R`, `??`). For a rename, `path` is the new path
and `from` is the old one. This list is the ledger. Every path in it gets a
status in the report.

## 2. Collect the stated requirements

Read the PR description, the linked issue ("Done when" and "Out of scope" in
the issue form) and the user's request. Copy the requirement text **as
written** into `requirements`.

Do not add your own account of how the code works, why it was written that
way, or what you think is risky. That text would hand your blind spots to the
reviewers. No requirement text: leave the field out.

## 3. Start the workflow

Call the `Workflow` tool once:

```json
{
  "scriptPath": "${CLAUDE_SKILL_DIR}/review-workflow.js",
  "args": {
    "skillDir": "${CLAUDE_SKILL_DIR}",
    "diffCommand": "git diff -M main...HEAD",
    "changes": [
      { "path": "src/app/api/sessions/route.ts", "status": "M" },
      { "path": "src/components/modal/modal.tsx", "status": "??" },
      { "path": "src/lib/usage.ts", "status": "R", "from": "src/lib/caps.ts" }
    ],
    "requirements": "Done when: …",
    "extraLenses": ["performance"]
  }
}
```

Pass `args` as a JSON value, not as a string. Other fields: `filterByPath`
(`false` for `gh pr diff`), `headNote`, `priorFindings` (re-review),
`dryRun` (`true` returns the plan and starts no agent).

**Model and effort.** The agents do not take the session's model or effort.
The defaults are in `AGENT_DEFAULTS` at the top of the script: `opus` with
effort `medium` for reviewers and for verifiers. Pass them in `args` only when
the user asks for other values:

| Field | Applies to |
| --- | --- |
| `model`, `effort` | Every agent |
| `reviewModel`, `reviewEffort` | Reviewers only. Wins over `model`, `effort` |
| `verifyModel`, `verifyEffort` | Verifiers only. Wins over `model`, `effort` |

Models: `opus`, `sonnet`, `haiku`, `fable`. Efforts: `low`, `medium`,
`high`, `xhigh`, `max`. Never pass `fable` unless the user asks for it.

**`extraLenses`.** The script picks checklists from the paths. It cannot see
inside a file. Add a lens when the content calls for it. You can add a lens.
You cannot remove one.

| The diff contains | Add |
| --- | --- |
| A database query or a schema type outside `src/lib/` | `data` |
| A new `'use client'`, a new package imported in client code, a new image, font or long list | `performance` |
| Auth, a cookie, a redirect target, a fetch of an outside URL, a log line or env use outside the usual files | `security` |
| A model id, prompt text, a cap or a cost outside `src/lib/ai/` | `ai-pipeline` |
| Class strings in a `.ts` file | `tailwind` |
| A Hook or stateful logic in a `.ts` file outside `src/components/` | `react` |

When unsure, add it.

**A large change.** Above 12 review agents the script starts nothing and
returns the plan. Tell the user the number of agents, and ask. If they agree,
call it again with `"confirmLarge": true`.

Do not write your own script. Do not replace the workflow with your own
reading of the diff. If the `Workflow` tool is not available, go to "Without
the workflow".

## 4. While it runs

- Read the output of the two background checks. Sort failures into: caused by
  the change, already failing on the base, and environment trouble.
- Do not review the diff yourself in the meantime, and do not draft findings.
- Do not report results before the workflow's notification arrives.

## 5. Read the result

| Field | Use |
| --- | --- |
| `confirmed` | Findings a verifier followed and confirmed. All of them go in the report |
| `uncertain` | A verifier could not settle these, or gave no verdict. They go under Questions with the missing fact |
| `refuted` | Raised and then refuted, with the reason. One line each under Verification |
| `questions`, `notCovered` | From the reviewers. Questions go under Questions. `notCovered` goes under Verification |
| `requirements`, `unrequested`, `priorFindings` | From the end-to-end agent |
| `agents`, `agentSettings`, `lensesRun`, `lensesNotMatched`, `pathsWithNoChecklist` | The Coverage section. Name the model and effort of each stage |
| `incomplete`, `incompleteBecause` | When `incomplete` is true the assessment is `Review incomplete`, and the reasons are listed |

Rules for you:

- **Never drop or soften a confirmed finding.** If you think one is wrong,
  keep it and add one line under it that starts `Note from the session:`.
  The user decides.
- You may add a finding from the check output (a type error, a lint error, a
  failing test the change causes). Label its evidence `check output`.
- Do not add findings from your own reading of the code.
- A failed agent or an unread path: report it. Run the workflow again for it
  only when the user asks.

## 6. Report

Use the output format the user asks for. Otherwise use this one, and leave out
empty sections. Put findings first.

**Findings.** Order by severity, then harm. One finding per root cause. Use
the location the reviewer gave. Never invent one.

```
[P2] Consequence and trigger in one line
path/to/file.tsx:42-48 · confirmed by a verifier · code trace · found by: tailwind

When it happens, what should happen, what happens, who is affected, and how
the changed lines cause it.
Fix: the smallest correction.
Regression check: the scenario and the assertion.
```

No finding qualifies: write "No actionable findings in the reviewed scope."
No real review was possible: say what blocked it.

**Questions.** Each uncertain finding and each reviewer question, as one
precise question with its file and line.

**Requirements.** One line per requirement: Satisfied, Partly satisfied, Not
satisfied or Unable to verify, with the evidence. Then what the change does
that nothing asked for.

**Verification.** `npm run check` and `npm run eval:check`: the command, the
revision and the result. Findings raised and refuted, one line each. What no
agent could check, and what only a person can check: a live eval
(`AI_PROVIDER=anthropic npm run eval`), a browser pass at named widths, a
screen reader pass.

**Coverage.** One line per agent: its checklist, how many paths it read, and
its status. Then the checklists that matched no path, the paths that no
checklist covered (the end-to-end agent read them), and any path no agent
reported reading.

**Assessment.** One of: `Changes recommended`, `No actionable findings`, or
`Review incomplete`.

## Re-review

Give the earlier findings as `priorFindings`, word for word. Set
`diffCommand` to the change since the last review
(`git diff -M <last-reviewed-sha>...HEAD`) and build `changes` from it. The
end-to-end agent marks each earlier finding resolved, still present or unable
to verify. Do not repeat a resolved comment.

## Without the workflow

Use this only when the `Workflow` tool is not available, for example in a
GitHub Action or inside a subagent.

1. Do sections 1 and 2.
2. If the `Agent` tool is available, start one agent per matching checklist
   and one for `references/whole-change.md`, all in one batch. Give each
   agent the `diffCommand`, its paths, its checklist path and
   `references/findings.md`. Give no account of the code. Set the model and
   effort from `AGENT_DEFAULTS` in the script, or the values the user asked
   for.
   Then start one more agent to try to refute the findings.
3. With no agent tool, read `references/findings.md`,
   `references/whole-change.md` and each matching checklist, and do the
   review yourself.
4. In every case, write at the top of the report which of these happened.
   For case 3 write: "Single reviewer. No independent agents checked this
   change."

Checklists and the paths that select them:

| Checklist | Paths |
| --- | --- |
| `react.md` | `.tsx` files, `.ts` files under `src/components/` |
| `next.md` | `src/app/**`, `next.config.*` |
| `typescript.md` | Every code file that is not a test |
| `tailwind.md` | `.tsx` files outside `src/app/api/`, `.css` files |
| `security.md` | `src/app/api/**`, `src/lib/*.ts`, `src/lib/security/**`, `src/lib/sources/**`, `src/env.ts`, `.env.example`, `package.json`, `next.config.*`, `scripts/**`, `.github/workflows/**` |
| `ai-pipeline.md` | `src/lib/ai/**`, `src/app/api/ai/**`, `evals/**`, `src/lib/caps.ts`, `src/lib/usage.ts`, `src/env.ts` |
| `data.md` | `src/lib/db/**`, `drizzle/**`, `src/lib/*.ts`, `scripts/**` |
| `accessibility.md` | `.tsx` files outside `src/app/api/`, `.css` files |
| `performance.md` | `src/app/**`, `src/lib/db/**`, `package.json`, `next.config.*` |
| `testing.md` | Every code file and every test |

The script holds the same rules in `LENSES`. Change both together.
