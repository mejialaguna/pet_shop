# Performance

Start from one changed page load or one changed interaction. Name the extra
work, how often it runs, and who pays. Report measured numbers as measured and
traced costs as traced. Never invent a timing or a Core Web Vitals change.

## Checks

- **Client bundle.** A new import in a `'use client'` file ships to every
  visitor of that route. Check each new dependency: is it already in the
  bundle, how large is it, can the code run on the server. A `'use client'`
  added to a file that was a Server Component moves its whole import tree to
  the browser. Move the directive down to the smallest interactive part.
- **Server-only packages.** `linkedom`, `defuddle`, `nodemailer`,
  `drizzle-orm`, `@anthropic-ai/sdk`, `@electric-sql/pglite` must never be
  reachable from a client file.
- **Request waterfalls.** Server: sequential `await`s that do not depend on
  each other (use `Promise.all`). Client: a fetch that starts only after
  another one ends, or after mount when the server could have sent the data.
- **Duplicate work.** The same query or fetch twice in one request (layout
  and page both load the user). The same client request on every render or on
  every keystroke with no debounce. Count requests over two navigations.
- **Database.** A query in a loop, a missing `limit`, a missing index on a
  growing table. See `data.md`.
- **Largest paint (LCP).** The largest element above the fold: is it found in
  the first HTML, is the image sized and given `priority`, is text blocked by
  a font? Fonts load through `next/font` in `src/app/layout.tsx`. A new font
  weight or family adds a download.
- **Layout shift (CLS).** Space is reserved for images, late content, the
  streamed answer area, and banners that appear after load. A value read from
  `localStorage` after mount that changes the layout shifts the page.
- **Interaction (INP).** Work in an input or click handler: a large list
  re-rendered per keystroke, a heavy computation, layout reads and writes in
  a loop. Streamed text: one state update per chunk re-renders its subtree,
  so the subtree must be small.
- **Lists.** A list that can grow without limit (sessions, events, turns)
  needs paging or a cap.
- **Leaks.** Timers, listeners, observers and stream readers that outlive the
  component. Count them over several navigations.
- **Server memory.** Module-level maps (`RateLimiter`, `ResponseCache`) need
  a size limit and expiry.
- **Server time.** A slow step before the first byte of a streamed answer.
  Work that can run in `afterResponse` and blocks the response for no reason.
- **Cache headers.** A personal response must not be cacheable by a shared
  cache. A static asset should be.

## Evidence

Best: two production builds (`npm run build`) of base and head, same route,
compared by route size in the build output, or a trace under the same
conditions. `npm run dev` numbers do not count. If you did not measure, write
"traced, not measured".

## Do not report

`useMemo`/`useCallback`/`React.memo` with no traced cost. Lazy loading of
small components. A bundle "budget" the repo does not have.
