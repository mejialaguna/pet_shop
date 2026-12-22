# React 19

Installed: `react` 19.2.1, `eslint-plugin-react-hooks` 7. The React Compiler
is off (`next.config.ts` has no `reactCompiler`), so nothing is memoized for
the author.

Follow one interaction across renders. For each piece of state, closure, DOM
node and pending request, name the render that owns it.

## What lint already covers

`npm run lint` fails on: Hook order (`rules-of-hooks`), missing `key`, and the
v7 recommended rules that come with `eslint-config-next` (state set in an
effect, a ref read or written during render, impure render, component defined
inside a component).

**Warnings only, so read them in the lint output:**
`react-hooks/exhaustive-deps` and `react/no-array-index-key`. A new
`eslint-disable` for any Hook rule needs a written reason that holds.

## Checks

- **Effects.** Name the external system the effect syncs with. No external
  system: the work belongs in render or in an event handler. Trace setup,
  each dependency change, cleanup, and unmount. Timers, listeners, observers,
  `AbortController`s and subscriptions need cleanup. Strict Mode is on, so
  every effect runs twice in development. An effect that breaks on the second
  run has a missing cleanup.
- **Stale closures.** For each callback, compare the values it captured with
  the values it needs when it runs. Look at timers, debounced functions,
  listeners added once, and promise handlers. `useEffectEvent` (19.2) is the
  tool for reading the latest value inside an effect. It may be called only
  from an effect, and it never goes in a dependency array or to a child.
- **State.** Mutation of an object or array in state. An update based on the
  previous value that does not use the updater form, when two updates can land
  in one batch. Two sources of truth for one fact (state copied from props, or
  state that can be computed from other state). An optimistic update with no
  rollback on failure.
- **Identity and keys.** Insert, remove and reorder an item. Trace local
  state, input values and focus. An index key is a defect only when items can
  move and hold state. A changed `key` or a component moved to another place
  in the tree remounts it and drops its state. Intended resets are fine.
- **Async races.** Start A, then B. Resolve B first, A last. Check data, error
  and loading flags, including `catch` and `finally` of the older call. Look
  for an abort, a request id check or a library guarantee before you report.
  Double submit: the button must be disabled or the handler must ignore a
  second call while one is pending.
- **Streams and abort.** The AI replies stream. Check: the reader is released
  on unmount and on a new request, an aborted fetch does not show as an error
  to the user, partial text is kept or cleared on purpose, and the loading
  flag ends on every path.
- **Hydration.** A Client Component is also rendered on the server. Compare
  the server output with the first client render: `window`, `document`,
  `localStorage`, `Date.now()`, `Math.random()`, locale and time zone
  formatting, `typeof window` branches. A value read after mount is fine.
  Invalid nesting (`<div>` in `<p>`, `<a>` in `<a>`, `<button>` in `<button>`)
  also breaks hydration.
- **React 19 forms.** `useActionState`, `useFormStatus`, `useOptimistic`:
  pending state comes from the action. `useFormStatus` reads the parent
  `<form>`, so it must be in a child component of that form.
  `useOptimistic` state resets when the action ends. Check the real state was
  updated by then.
- **`use`.** May run in a condition or loop. Must run in a component or Hook.
  Not inside `try`/`catch`. A promise created during render of a Client
  Component is new on every render and suspends forever. It must come from a
  Server Component, a cache, or state.
- **Refs.** `ref` is a normal prop in 19. `forwardRef` is not needed. A ref
  callback may return a cleanup function. An arrow ref with an implicit return
  (`ref={(el) => (x = el)}`) is a type error for that reason.
- **Context.** A new object or function as a context value on every render
  re-renders every consumer. Report only with a real cost (a long list, a
  typing lag).
- **Portals, dialogs, `<Activity>`.** A hidden `<Activity>` keeps state and
  unmounts effects. Check focus and timers when it hides.

## Do not report

Memoization "for performance" with no measured or traced cost. Style of state
management. A missing `useCallback` where the child is not memoized.
