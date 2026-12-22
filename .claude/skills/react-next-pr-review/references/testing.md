# Tests

Jest 29 with `next/jest`, jsdom, React Testing Library, `user-event` 14. Tests
sit next to the code as `*.test.ts(x)`. Route tests use an in-memory PGlite
database per test file and the helpers in `src/test/server.ts`. The AI
provider in tests is `mock`.

`CLAUDE.md` requires a new or updated test for each changed behaviour. A
behaviour change with no test change is a finding under that rule. Report it
once, tied to the behaviour.

## Is the changed behaviour tested?

For each changed behaviour, find the test that would fail if the change were
reverted. If none would fail, the behaviour is untested.

| Changed | A test that proves it |
| --- | --- |
| Interaction or state | Does the user action with `userEvent`, asserts what the user sees. Repeats the action and resets |
| Effect or request | Resolves requests out of order, unmounts mid-request, retries. Asserts cleanup and the loading flag |
| Route handler | Calls the exported handler with a real `Request`. Covers: wrong origin, not JSON, bad body, not signed in, not the owner, rate limited, success |
| Roles and caps | Uses separate made-up users and visitors. Reads again after a write |
| Schema or contract | Valid, missing, wrong type, too long, extra key |
| Migration | The route tests run on PGlite with every migration applied, so a broken migration fails them |
| AI pipeline | Mock provider only. `npm run eval:check` for graders, cases, mock, `runAi` |
| Layout or focus | jsdom has no layout and no CSS. A class-name assertion proves nothing about what is seen. Needs a browser check by a person |

## Tests that pass and prove nothing

- A mock that replaces the changed code, or returns the value the code under
  test should compute. `jest.mock` of the module that changed.
- An assertion that cannot fail: `expect(x).toBeDefined()` on a value that is
  always defined, `toHaveBeenCalled()` with no argument check, a
  `try`/`catch` with the `expect` only in the `catch`.
- An async assertion that never runs: a missing `await` on `findBy…`,
  `waitFor`, `userEvent` calls (v14 is async) or `expect(…).rejects`.
- `getBy…` used to assert absence (it throws first). Use `queryBy…`.
- A snapshot updated in the diff. Read the snapshot diff as code: which
  assertions were lost?
- `.skip`, `.only`, `xit`, `xdescribe`, a commented-out test, a raised
  timeout, or a deleted test. Each needs a reason in the PR.
- A test that depends on order, on the real clock, on real time zones, or on
  state left by another test. Rate limiter and cache state are module-level:
  check they are reset or keyed per test (`nextIp()`).
- A test that reaches the network or the real provider.
- Queries by class name or test id where a role and name query would also
  check accessibility (`getByRole('button', { name: … })`).
- `act` warnings in the output. They point at an update the test did not wait
  for.

## Running checks in a review

- `npm run check` (types, lint, tests) and `npm run eval:check` are safe:
  they change no tracked file. The session that starts the review runs both,
  once. A reviewer agent does not run the full suite: several agents work at
  the same time. Use a narrow run.
- Never run: `--updateSnapshot`/`-u`, `lint:fix`, `format`,
  `eval -- --update-baseline`, `db:migrate`, `npm install`, a live eval.
- A narrow run is faster while you check one finding:
  `npx jest path/to/file.test.tsx -t "name"`.
- A result counts for the PR only when the checkout is the PR head. If the
  working tree holds other changes, say so next to the result.
- A failure on the head is not proof the PR caused it. Compare with the base
  when you can do so without changing the user's working tree. Otherwise
  report it as "fails on head, base not checked".
- Never claim a test, build or browser check you did not run.

## Suggesting tests

Tie each suggested test to one failure mode. Give the scenario and the
assertion in one or two lines. Do not report one bug twice, as a defect and
as a missing test.
