# Security and privacy

This is a public site with accounts, an admin area, paid AI calls, and a
server that fetches URLs a visitor supplies. Review by reading code and by
local tests with made-up data. Never use real accounts or production. Never
print a secret, a `.env` value, or real user data in the report.

## The pattern every changing route follows

`src/app/api/sessions/[slug]/route.ts` is the model. For each new or changed
`POST`, `PATCH`, `PUT` or `DELETE` handler, tick each line or name the reason
it does not apply:

1. `isSameOrigin(request)` first, and `isJson(request)` for a JSON body
   (`src/lib/security/origin.ts`). This is the CSRF guard.
2. A rate limit: `RateLimiter` keyed by `clientKey(request)`, with 429 and
   `Retry-After`.
3. Route params checked against a pattern (`SESSION_SLUG`, `uuidSchema`)
   before any database call.
4. Body parsed with a zod schema: `.strict()`, a `.max()` on each string.
5. Identity from the server: `resolveIdentity`, `adminFromCookieHeader`, or
   `currentUser`. Never an id, role or owner taken from the body or query.
6. Ownership inside the query (`ownerOf(identity)`), so another person's row
   is "not found". The reply for "not yours" and "does not exist" is the same
   404.
7. An event logged with `logEvent` where sibling routes log one.
8. A generic error body. Details go to the server log only.

A `GET` that returns personal data needs 2, 3, 5, 6 and 8, and no CORS
headers.

## Checks

- **Who can call it.** For each changed entry point list the callers: visitor
  with no account, signed-in user, user on a temporary password
  (`mustChangePassword`), deactivated user, admin. Say what each one gets.
  A page guard (`requireUser`) does not protect the API route behind the page.
- **Admin.** Every route under `src/app/api/admin/` and every admin page
  checks the admin role on the server. Admin accounts cannot be changed from
  the admin page: reset, budget, seat and delete return `admin_protected`
  (`src/lib/admin.ts`). A new admin action needs the same guard.
- **Sessions and passwords.** Cookies are made only by `serializeCookie`
  (HttpOnly, SameSite=Lax, Secure on https). Tokens come from
  `src/lib/security/tokens.ts`. Passwords go through
  `src/lib/security/password.ts`. A password change ends the user's other
  sessions (`changePassword`), and a deactivation ends all of them
  (`setSeatActive`). A new way to change a password or lock an account must
  leave no usable session. A temporary password expires.
- **Account discovery.** Sign-in, reset and request forms give the same text
  and the same timing whether or not the account exists. Work that depends on
  the account runs in `afterResponse`. A change that moves such work before
  the response, or adds a different message, is a finding.
- **Redirects.** A `next=` value or any redirect target from input goes
  through `safeNextPath`.
- **Fetching a visitor's URL (SSRF).** `src/lib/sources/`: the address check
  (`isPublicAddress`) applies to the resolved IP and to every redirect hop.
  Limits on size, time and content type stay in place (`limits.ts`). A new
  outbound `fetch` with a URL from input is a finding unless it uses the same
  guard.
- **Output.** React escapes text. Findings: `dangerouslySetInnerHTML`, an
  `href` or `src` built from input with no scheme check (`javascript:`),
  input placed in an email header, a log line, or a file path. Fetched page
  text and model output are input too.
- **SQL.** Queries go through Drizzle. A `sql` template with a value joined in
  as text (`sql.raw`, string concatenation) is a finding.
- **Secrets and env.** Read env only through `env` from `src/env.ts`. A server
  value must not get a `NEXT_PUBLIC_` name, be passed as a prop to a Client
  Component, or be returned by a route. No key, password or token in code,
  tests, fixtures or docs.
- **Privacy.** The database stores a keyed hash of an IP (`hashIp`), never
  the IP. Logs and events must not hold a raw IP, a session token, a password,
  or the full text of a reader's question or document unless the table is
  meant for it. `no-console` is a lint error: each `eslint-disable no-console`
  needs a look at what it prints.
- **Bot check.** The Turnstile token is verified on the server
  (`src/lib/security/turnstile.ts`). A client-only check is no check.
- **Cost as a security issue.** Each AI call costs money. A removed or
  loosened rate limit, cap, or budget check, or a path that reaches `runAi`
  without them, is a finding. See `ai-pipeline.md`.
- **Dependencies.** A new package: who publishes it, does it run an install
  script, does it reach the client bundle, is the lockfile change limited to
  it.
- **Workflows.** A change under `.github/workflows/`: permissions,
  `pull_request_target`, `id-token: write`, the allow list of tools, and any
  value from an issue or PR body used in a shell line. `docs/ai-workflow.md`
  lists the rules.

## Report

Name the boundary, the caller, the data, and the control that is missing.
Use made-up values in examples.
