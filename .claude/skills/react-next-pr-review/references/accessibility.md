# Accessibility and interaction

Lint enforces only `jsx-a11y/alt-text` and `jsx-a11y/aria-props` (plus the
rules in `eslint-config-next`). Everything below needs a person or a reviewer.

Walk the changed task with the keyboard only: Tab, Shift+Tab, Enter, Space,
Escape, arrow keys. Use a browser when one is available. If you only read the
code, say so.

## Checks

- **Right element.** A thing that navigates is a link (`<a>`, `next/link`). A
  thing that acts is a `<button type="button">` (or `submit` inside a form).
  A `<div onClick>` is a finding: no focus, no key support, no role.
  A `<button>` inside a `<form>` with no `type` submits the form.
- **Names.** Every control has a name: visible text, `<label htmlFor>`,
  `aria-label` or `aria-labelledby`. An icon-only button needs one, and its
  SVG needs `aria-hidden='true'`. Two controls with the same name in one list
  ("Delete", "Delete") need the item in the name.
- **State.** A toggle exposes its state with the attribute the styles use
  (`aria-pressed`, `aria-expanded`, `aria-current`, `aria-selected`). The
  attribute value changes when the visual state changes. `aria-controls`
  points at an id that exists.
- **Ids.** `id`, `htmlFor`, `aria-labelledby`, `aria-describedby` and
  `aria-controls` match and are unique on the page. A component used twice
  needs `useId`.
- **Focus is visible.** See `tailwind.md` section 4. Every `outline-none` or
  `outline-hidden` needs a replacement the user can see.
- **Focus moves on purpose.**
  - Dialog or modal (`src/components/modal`, `cap-dialog`): focus goes in on
    open, stays in while open, Escape closes, focus returns to the control
    that opened it. The page behind is inert.
  - Menu or popover: opens with Enter and Space, closes with Escape and on
    outside click, focus returns to its button.
  - An element removed while it has focus (a deleted row, a closed panel):
    focus moves to a sensible neighbour. It must not fall to `<body>`.
  - After a client navigation or a jump to a paragraph: the target is in view
    below the sticky header (`scroll-padding-top` in `globals.css`).
- **Hidden means hidden.** Content hidden with `opacity-0`, `invisible`, a
  zero size or off-screen position can still take focus. Use `hidden`, the
  `inert` attribute, or do not render it. A `max-[…]:hidden` element is gone
  for everyone at that width: check the mobile layout still offers the action.
- **Forms.** Each field has a label. An error is text, tied to the field with
  `aria-describedby`, and the field has `aria-invalid`. The first error gets
  focus or is announced. `autoComplete` is set on name, email, username and
  password fields (`current-password`, `new-password`). Required fields are
  marked in text.
- **Live updates.** Streaming answers, saved and deleted messages, cap
  warnings and errors that appear with no focus change need a live region:
  `role='status'` (polite) or `role='alert'` (urgent). A region that
  re-announces a whole streamed answer on each chunk is a finding. Loading
  state is exposed (`aria-busy` or status text).
- **Disabled.** A `disabled` button cannot be focused, so its reason must be
  visible elsewhere. `aria-disabled` keeps focus, so its handler must do
  nothing.
- **Headings and landmarks.** One `<h1>` per page. Levels do not skip.
  `<main>`, `<nav aria-label>`, `<header>` stay in place. Tables have
  `<th scope>` (the dashboards do this).
- **Contrast.** Text 4.5:1. Large text (24px, or 19px bold) and the parts of
  a control needed to see it 3:1. Compute from the real colours on changed
  lines. `globals.css` records which tokens fail as text (`magenta`, `cyan`).
  Placeholder text counts as text.
- **Target size.** At least 24 by 24 CSS px. The named classes use
  `min-height` of 2.25rem or more. A new icon button needs a size.
- **Zoom and reflow.** At 320px wide and at 200% zoom: no horizontal scroll
  for text, nothing cut off, no overlap.
- **Motion.** Large or looping motion respects `motion-reduce:`.
- **Images.** `alt` describes the purpose. Decorative: `alt=''`.
- **Language.** New copy is plain, and error text says what to do next.

## Report

Name the blocked action, who is blocked (keyboard, screen reader, low vision,
touch), and what should happen. Say which of these you did: code read,
automated check, keyboard test, screen reader test. One does not prove the
others.
