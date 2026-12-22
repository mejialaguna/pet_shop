# Next.js 16 App Router

Installed: `next` 16.5.3. This repo is App Router only (`src/app/`), with no
`pages/` folder, no `proxy.ts`, and `cacheComponents` off.

**This Next.js is newer than most training data.** `AGENTS.md` says so. Before
you report a finding that depends on framework behaviour, open the matching
page under `node_modules/next/dist/docs/app/` and cite it.

| Topic | Doc under `node_modules/next/dist/docs/app/` |
| --- | --- |
| What changed in 16 | `guides/upgrading/version-16.md` |
| Caching with `cacheComponents` off (this repo) | `guides/caching-without-cache-components.md` |
| Caching with `cacheComponents` on | `getting-started/caching.md`, `guides/migrating-to-cache-components.md` |
| Server and client split | `guides/server-and-client-boundary.md`, `api-reference/directives/` |
| Data exposure, Server Actions | `guides/data-security.md`, `guides/server-actions.md` |
| Route handlers, segment config | `api-reference/file-conventions/route.md`, `…/route-segment-config/` |
| `proxy.ts` (was `middleware.ts`) | `api-reference/file-conventions/proxy.md` |
| Functions (`cookies`, `after`, `redirect`, …) | `api-reference/functions/` |

## Rules that changed in 16

- `cookies()`, `headers()`, `draftMode()`, `params` and `searchParams` are
  async only. `params` is a `Promise` in pages, layouts and route handlers
  (`const { slug } = await context.params`). Sync access does not work.
- `middleware.ts` is deprecated. The file is `proxy.ts`, the export is
  `proxy`, and it runs on Node.js only.
- `revalidateTag(tag)` with one argument is deprecated and a type error. It
  needs a profile: `revalidateTag(tag, 'max')`. `updateTag` gives
  read-your-writes and works only in Server Actions.
- Every parallel route slot (`@name`) needs a `default.tsx`. The build fails
  without it.
- `runtime = 'edge'` is deprecated. `next lint` is removed (this repo runs
  `eslint .`). Turbopack is the default bundler.
- With `cacheComponents` on, the `dynamic`, `revalidate` and `fetchCache`
  exports are removed. A PR that turns it on must migrate every
  `export const dynamic = 'force-dynamic'` in `src/app/`.

## Checks

- **Static by accident.** A page or `GET` handler that reads the database but
  calls no request API (`cookies`, `headers`, `searchParams`) is prerendered
  at build time and serves that data until the next deploy. Pages here that
  show per-user or live data export `dynamic = 'force-dynamic'`. For each new
  or changed page: does it read live data, and what makes it dynamic?
- **Dynamic by accident.** A layout that reads cookies makes every page under
  it dynamic. Report only with a real cost.
- **Per-user data in a shared cache.** For any `fetch` cache option,
  `unstable_cache`, `revalidate` or `'use cache'`: name what is cached, the
  key, the lifetime and who shares it. Describe two reads by two different
  people and say what the second one gets. Then follow a write through
  invalidation to the next read. The in-memory AI cache is in
  `ai-pipeline.md`.
- **Server and client split.** A file with `'use client'` and everything it
  imports ships to the browser. Trace its imports for `@/lib/db/**`,
  `@/lib/auth`, `next/headers`, `node:` modules, and server values from
  `@/env`. This repo does not use the `server-only` package, so nothing stops
  such an import except this check.
- **Props across the split.** Props from a Server Component to a Client
  Component are serialized into the HTML. Pass only the fields the client
  needs. A whole `User` row or database row is a finding when it holds a
  password hash, token, email, IP hash or budget the viewer may not see.
  Functions (except Server Actions), class instances and `Date` handling need
  a check against the serialization rules.
- **Auth on every entry.** A page guard does not protect a route handler or a
  Server Action. Each one checks the caller itself. See `security.md`.
- **`redirect()`, `notFound()`, `unauthorized()`, `forbidden()` throw.** Inside
  `try`/`catch` they are swallowed unless the catch rethrows
  (`unstable_rethrow`). Code after them does not run.
- **Route handlers.** The right status for each path (400, 401, 403, 404, 409,
  429, 503). A `Retry-After` on 429. No stack trace or database error text in
  a response body. A handler with module-level state (a `RateLimiter`, a
  cache) keeps it per server process: state the effect with several instances.
- **`after()` / `afterResponse`.** The work runs after the reader has the
  response. A failure there is invisible to them. Check that money, caps and
  must-happen writes are not left wrong when it fails.
- **Navigation.** Compare a direct load with a client navigation, changed
  `searchParams`, back and forward, and a redirect. A layout keeps its state
  across navigation. A page does not. Check `loading.tsx`, `error.tsx` (must
  be a Client Component) and `not-found.tsx` for the changed segment.
- **Links and redirects.** Internal links use `next/link`. A redirect target
  built from user input goes through `safeNextPath`/`loginPath` in
  `src/lib/next-path.ts`.
- **Metadata.** A new page has a title. `generateMetadata` awaits `params`.
- **Env at build time.** `NEXT_PUBLIC_*` values are fixed at build time and
  visible to everyone. `next.config.ts` imports `src/env`, so an invalid new
  variable fails the build. That is intended.
- **`next/image`, `next/font`, `next/script`.** Image `width`/`height` or
  `fill` with a sized parent. `priority` only on the largest above-the-fold
  image. Remote image hosts are in `images.remotePatterns`. Several image
  defaults changed in 16: read the upgrade guide before you comment.
- **`next.config.ts` changes.** Each new option: read its doc page under
  `api-reference/config/next-config-js/`. `serverExternalPackages` must keep
  `@electric-sql/pglite`.
- **`AGENTS.md`.** `next dev` rewrites the block between the
  `nextjs-agent-rules` markers. A diff there is generated. Do not review it
  as authored text.
