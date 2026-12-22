# TypeScript and runtime contracts

Compiler: `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`,
`isolatedModules`. Validation library: `zod` 4.

## What the tools already cover

`npm run check` fails on: type errors, `any`, non-null `!`, floating promises,
unused variables, missing return types on exported functions, non-`type`
imports of types. Do not report these from reading. Read the check output.

**Not covered, so check by hand:** `as` casts, `as unknown as`,
`@ts-expect-error`, `@ts-ignore`, `eslint-disable`, type predicates
(`x is T`) whose body does not prove the claim, and values the compiler trusts
with no proof (`JSON.parse`, `response.json()`, `localStorage`, `FormData`,
`searchParams`, database JSON columns, model output).

## Checks

- **Each cast and suppression on a changed line.** Name a reachable value that
  breaks the assumption and the operation that then fails. No such value: no
  finding. `as unknown as Db` in `src/lib/db/client.ts` is existing and known.
- **Trust boundaries.** Follow each value from where it enters (request body,
  route param, query string, cookie, storage, fetched page, model output)
  through parsing to its consumers. Is there a zod parse or an equivalent
  check before first use? Client code that reads an API response: does it
  handle a non-200 body and a body with another shape?
- **Zod 4.**
  - `.strict()` objects reject unknown keys. Plain `z.object` strips them. A
    PATCH body that should allow one change at a time needs `.strict()`
    members in a `z.union` (see `src/app/api/sessions/[slug]/route.ts`).
  - Strings: `.trim()` runs before `.max()` only when written first. `.max()`
    is needed on every string that reaches the database, an email, a prompt or
    a log.
  - `z.coerce.number()` turns `''` into `0` and `null` into `0`.
    `z.coerce.boolean()` turns `'false'` into `true`.
  - `.optional()`, `.nullable()` and `.default()` differ. Compare with what
    the sender really sends and what the column allows.
  - Prefer `safeParse` in request paths. A thrown `ZodError` in a handler
    becomes a 500. Do not send `error.issues` to the client when it echoes
    secret input.
  - Top-level formats in zod 4: `z.email()`, `z.url()`, `z.uuid()`.
    `z.string().email()` is deprecated.
  - The type from `z.infer` is the output type. Code that builds input for the
    schema needs `z.input`.
- **Absent values.** Tell apart: key missing, `undefined`, `null`, `''`, `0`,
  `false`, `NaN`. `||` replaces `0` and `''`. `??` does not. A check
  `if (value)` on a number or string drops `0` and `''`.
- **Indexing.** `noUncheckedIndexedAccess` makes `arr[i]` and `record[key]`
  possibly `undefined`. Look at how the author satisfied it: a real guard, or
  a cast or `?? ''` that hides a case which then shows wrong output.
- **Unions.** A new member of a union or enum (`EventType`, `AiTask['kind']`,
  request kinds, statuses): grep every `switch` and `if` chain on it. A
  `switch` with no `default` and an explicit return type fails the type check
  when a case is missing. A chain of `if`s does not.
- **Changed contracts.** For a changed prop, parameter, return type or
  exported type, grep every caller, including files the diff does not touch.
  A field made optional moves the failure to run time in callers that assumed
  it.
- **Dates, numbers, money.** `Date` across JSON becomes a string. Days are UTC
  calendar days in the caps code. Dollar amounts are floats: check rounding
  and comparisons at the cap boundary.
- **Errors.** `catch (error)` is `unknown`. Check narrowing before
  `.message`. A swallowed error must be an intended choice with a log.
- **Async.** `await` in a loop where order does not matter. A promise stored
  and never awaited passes lint when assigned. `Promise.all` where one failure
  should not cancel the rest.

## Do not report

A type that could be "tighter" with no reachable bad value. `interface`
against `type`. Naming.
