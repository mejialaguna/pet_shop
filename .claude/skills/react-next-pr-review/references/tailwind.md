# Tailwind CSS 4, CSS and responsive layout

Installed: `tailwindcss` 4.3.5 through `@tailwindcss/postcss`. Confirm with
`node -p "require('tailwindcss/package.json').version"` if the diff touches
`package.json`. The facts below come from the v4.3 docs (tailwindcss.com/docs).

Most Tailwind mistakes fail silently: no error, no lint warning, the style is
absent. Type checks and tests do not catch them. Read class strings by hand.

## How this repo uses Tailwind

- All config is CSS in `src/app/globals.css`: `@import 'tailwindcss'`, tokens
  in `@theme`, font tokens in `@theme inline`, element defaults in
  `@layer base`, named classes (`.btn`, `.field`, `.chip`, `.link`,
  `.data-table`, …) in `@layer components`. There is no `tailwind.config.*`.
- No `clsx`, `tailwind-merge` or `cva`. Classes are plain strings and template
  literals. Shared class lists are `const` strings: `PRIMARY` and `SECONDARY`
  from `src/components/modal/modal.tsx` (each built on `BUTTON`), `TH`, `TD`,
  `BOX` from `src/components/ai-dashboard/parts.tsx`, and local ones (`H2`,
  `CELL`, `ROW`). A constant can contain another constant.
- Responsive rules are written desktop-first with arbitrary widths:
  `max-[1000px]:`, `max-[760px]:`, `max-[640px]:`, `max-[480px]:`,
  `max-[380px]:`. That is the convention here. Do not ask for `sm:`/`md:`.
- Many colours are raw hex in arbitrary values (`text-[#a60053]`). That is
  also the convention. See "Tokens" for when a hex value is a finding.
- No dark theme. No Prettier Tailwind plugin, so class order in the string is
  free. Do not comment on class order.

## 1. Was the class generated?

Tailwind reads source files as plain text and generates only the complete
class names it finds.

- A class built from pieces is never generated:
  `` `bg-${color}-600` ``, `'text-' + size`, `` `max-[${w}px]:hidden` ``.
  Required form: a lookup of complete strings
  (`{ ok: 'text-cyan-ink', bad: 'text-error' }[state]`).
- For each interpolated value (`${tone}`, `${className}`), find every value it
  can hold. Each must be a complete literal in a scanned file.
- Not scanned: files in `.gitignore`, `node_modules`, CSS files, lock files,
  binary files. A class that exists only in a database row, an API response,
  model output or a `.gitignore`d file is never generated. The fix is
  `@source "<path>"` or `@source inline("<classes>")` in `globals.css`.
- A utility for a token that does not exist generates nothing: `text-rose`
  needs `--color-rose` in `@theme`. When the diff renames or removes a
  `@theme` variable, grep `src/` for every utility built on it
  (`bg-`, `text-`, `border-`, `decoration-`, `outline-`, `fill-`, `font-`).
- Arbitrary values: a space is written as `_`
  (`shadow-[0_0_0_3px_#dc006e12]`). A real space ends the class. In
  `grid-cols-[…]`, `grid-rows-[…]` and `object-[…]` a comma is no longer a
  space: `grid-cols-[max-content_auto]`.
- Before you report "this class does not exist", confirm it: grep the built
  CSS under `.next/` for the escaped name (`max-\[760px\]\:mb-3`). If no build
  is present, label the finding as a code trace.

## 2. Which class wins?

Two utilities that set the same property on one element: the one **later in
the stylesheet** wins. The order in the `class` string has no effect.

- `` `${H2} mb-6` `` when `H2` already has `mb-4`: the result is decided by
  stylesheet order and can differ from what the author expects. Open the
  constant and compare every property the added classes set (margin, padding,
  font size, colour, display, width). This pattern is the most likely Tailwind
  defect in this repo.
- A `className` prop appended to a component's own classes has the same
  problem. Check each caller's value against the component's base classes.
- A conditional pair must be exclusive: `active ? 'bg-rose' : 'bg-white'`.
  Finding: `` `bg-white ${active ? 'bg-rose' : ''}` ``.
- `!` goes last (`flex!`). A leading `!flex` is deprecated. A new `!` is a
  sign of a conflict the author did not resolve. Find the conflict.
- Layers: `theme, base, components, utilities`. A utility beats any
  `@layer components` rule, including one with a pseudo-class. `btn bg-rose`
  also overrides `.btn:hover`, so the button loses its hover colour unless the
  author adds `hover:bg-…`. Same for `.chip[aria-pressed='true']`.
- Variants stack left to right: `*:first:pt-0`, `group-hover:not-focus:…`.
- Breakpoints: `max-[N]:` rules are emitted widest first, so the narrower one
  wins when both match (checked in this repo's built CSS). This holds when the
  values share a unit. Mixed `px` and `rem` on one property: read the built
  CSS.
- `max-[1000px]:` means **below** 1000px (`not (min-width: 1000px)`). Its
  pair is `min-[1000px]:`. A `max-[1000px]:` paired with `min-[1001px]:`
  leaves a 1px range where neither applies.
- `min-*`/`lg:` mixed with `max-[…]:` on one property: work out the range
  where both match and say which rule wins there.

## 3. Changes from v3 that still appear in new code

Report these only on changed lines.

| Written | In v4 it means | Usually intended |
| --- | --- | --- |
| `outline-none` | `outline-style: none`. Removes the focus outline in forced-colors mode too | `outline-hidden` plus a visible focus style |
| `shadow-sm`, `rounded-sm`, `blur-sm`, `drop-shadow-sm`, `backdrop-blur-sm` | One step smaller than v3 | `*-xs` matches the old `*-sm` |
| `ring` | 1px, `currentColor` | `ring-3` and a colour |
| `border`, `divide-x`, `divide-y` with no colour | `currentColor` | Add `border-line` or another token |
| `bg-opacity-*`, `text-opacity-*` and the rest | Removed. Generates nothing | `bg-black/50` |
| `flex-shrink-*`, `flex-grow-*`, `overflow-ellipsis` | Removed | `shrink-*`, `grow-*`, `text-ellipsis` |
| `bg-gradient-to-r` | Renamed | `bg-linear-to-r` |
| `bg-[--brand]` | Not read as a variable | `bg-(--brand)` |
| `transition-[opacity,transform]` | Does not animate `translate-*`, `scale-*`, `rotate-*` | `transition-[opacity,scale]` and so on |
| `transform-none` | Does not reset `scale-*`, `rotate-*`, `translate-*` | `scale-none` and so on |
| `space-x-*`, `space-y-*` | Margin on every child but the last | Prefer `gap-*` on flex and grid |
| `hover:` | Applies only where the device can hover | Nothing needed for a visual extra |
| `hidden` attribute | Beats `block`, `flex` and other display utilities | Remove the attribute to show |
| `<button>` | `cursor: default` | Not a finding by itself |
| Placeholder text | Current colour at 50% | Set `placeholder:text-…` and check contrast |

## 4. Focus, hover and motion

- `globals.css` gives every element a 3px magenta `:focus-visible` outline in
  `@layer base`. Any outline utility removes it. Each `outline-none`,
  `outline-hidden` or `outline-0` on a focusable element needs a replacement
  the user can see: a border change or an outline on another element. A
  low-alpha box shadow alone is too faint, and box shadows are dropped in
  forced-colors mode.
- Prefer `focus-visible:` for rings on buttons and links. `focus:` is right
  for text inputs.
- A control shown only with `hover:` or `group-hover:` is unreachable on touch
  screens and by keyboard. It needs `focus-visible:`/`group-focus-within:` or
  to be always visible.
- New `animate-*` or long `transition-*`: check for `motion-reduce:` when the
  motion is large or loops.
- One `dark:` class in a site with no dark theme gives OS-dark users one
  mismatched element. Finding unless the PR adds a full dark theme.
- State from ARIA: `aria-pressed:`, `aria-expanded:`, `group-aria-pressed:`,
  `data-[state=open]:`. The style must follow the same attribute the
  component sets. Check the attribute is on the styled element (or on the
  `group`/`peer` element, and a `peer` must come before the styled sibling).

## 5. Tokens and `globals.css`

- `@theme` variables create utilities. Plain `@theme` variables must be
  top-level. A token that points at another variable belongs in
  `@theme inline` (the `next/font` variables are done this way).
- Colour rules written in `globals.css`: `magenta` and `cyan` are for lines
  and marks. As text they fail contrast. `text-magenta` or `text-cyan` on
  readable text is a finding. Use `magenta-ink`, `cyan-ink`.
- Raw hex: finding only when (a) the value equals an existing token
  (`[#dc006e]` is `rose`) on a line the PR adds, or (b) a new text or
  background pair fails contrast (see `accessibility.md`).
- New CSS in `globals.css`: element defaults go in `@layer base`, multi-part
  classes in `@layer components` (so utilities can still override them),
  single-purpose utilities in `@utility name { … }`. Unlayered CSS beats every
  utility. A new unlayered rule is a finding when it can match existing
  markup.
- A changed `.btn`, `.field`, `.chip`, `.link` or `.data-table` rule changes
  every page that uses the class. Grep the class name and list the surfaces.
- `@apply` in any CSS file other than `globals.css` needs
  `@reference "…/globals.css"`.
- Browser floor for Tailwind 4: Safari 16.4, Chrome 111, Firefox 128.

## 6. Layout checks

Walk each changed layout at: just below, at, and just above each width the
changed classes name, plus 320px and a wide desktop.

- Text: a long title, a long unbroken word or URL, an empty value, 200% zoom.
  A flex child that must shrink or truncate needs `min-w-0`.
  `truncate` needs a width limit on the element or its flex parent.
- Fixed heights (`h-[…]`, `max-h-[…]`) on a box that holds text: what happens
  when the text wraps to more lines?
- `overflow-hidden` on a parent clips focus outlines, menus and tooltips.
- Sticky header: `html` has `scroll-padding-top: 96px`. A changed header
  height needs the same change there.
- `fixed`/`sticky`/`z-*`: name what stacks above what. `isolate` starts a new
  stacking context. A `z-*` inside it cannot rise above a sibling context.
- Full-height mobile layouts: `h-screen` ignores the mobile browser bar. Use
  `h-dvh` or `min-h-dvh`.
- `after:absolute after:inset-0` (the whole-card link pattern in
  `src/app/page.tsx`): the parent needs `relative`, and other controls inside
  the card need a higher stacking level or they cannot be clicked.
- A value that changes at run time (a width in percent, a position) belongs in
  `style={{…}}`. That is correct. Do not ask for a class.

## Evidence

State how you know: built CSS read, browser check at a named viewport, or code
trace. A layout claim with no browser check is a code trace. Say so.
