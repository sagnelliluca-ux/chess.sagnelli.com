# Design System

Original visual identity (no third-party brand assets). The goal is a
commercial-grade desktop experience with its own look.

## Tokens

All color, radius, shadow and motion values are CSS custom properties in
`src/styles/tokens.css`, surfaced to Tailwind in `tailwind.config.ts` via
`rgb(var(--token) / <alpha-value>)`. Theming is centralized: light and dark are
two token sets switched by `data-theme` on `<html>`.

### Color roles

- Surfaces: `bg`, `surface`, `surface-2`, `surface-3`, `overlay`.
- Text: `fg`, `fg-muted`, `fg-subtle`.
- Lines: `border`, `border-strong`.
- Brand: deep emerald/teal (`brand`, `brand-fg`, `brand-muted`) — deliberately
  distinct from any existing chess site.
- Semantic: `success`, `warning`, `danger`, `info`.
- Classification palette: a dedicated hue per move class (brilliant, great,
  best, excellent, good, book, inaccuracy, mistake, miss, blunder).
- Board: `board-light`, `board-dark`.

## Typography

Inter for UI, JetBrains Mono for evaluations/clocks. Fallbacks to system fonts.

## Spacing, radius, shadow, motion

Tailwind scale plus named radii (`sm`→`xl`), elevation shadows that adapt per
theme, and an `out-expo` easing with `fade-in` / `slide-up` / `scale-in`
animations. Honors `prefers-reduced-motion`.

## Components (`src/components/ui`)

Button, Input/Field, Card (+ header/body), Slider (Radix, with tick marks),
Modal (Radix Dialog), Tooltip (Radix), Toast (store + viewport), Badge, Switch
(Radix), Select (styled native), Segmented, Spinner/EmptyState. Icons are
hand-authored SVGs on a 24×24 grid in `src/components/icons.tsx`.

All interactive components expose hover/active/disabled/focus states and
visible focus rings (`shadow-focus`) for keyboard accessibility.

## Layout

Fixed collapsible sidebar (7 sections) + main content with a consistent
`PageHeader`/`PageBody`. One system across every screen.

## Language

Spanish by default (`src/i18n/es.ts`); architecture ready for English without
code changes to components.

## Board & pieces

Original piece set (`sagnelli`) and board themes (emerald/classic/slate/walnut)
rendered as vectors. No imported third-party piece artwork.
