# Design discipline (Hallmark)

The TechDays Lab frontend (`apps/frontend/public/index.html`) was authored with the **Hallmark** design discipline. This document preserves the decisions so any future edit honors them.

## Macrostructure: Workbench

A sticky side rail on the left holds navigation and theme/mode toggles. The main reading column on the right holds the content. Maximum width 1440px, centered. The reading column is asymmetric, the left rail is fixed at 280px, the main column takes the remaining width.

**Why:** the lab is a reading experience that needs persistent navigation. Workbench keeps the lesson list visible without dominating. Card grids and centered hero sections were rejected as too "marketing-page".

## Genre: modern-minimal

No decorative backgrounds. No gradients beyond extremely subtle accent tints. No aurora blobs, drop shadows, or floating elements. Single-column reading flow within sections. Type does the work.

**Why:** the lab is technical content. Visual chrome competes with code blocks. The discipline of "no chrome" forces the content to carry the experience.

## Theme: Quiet (dual-mode)

Two themes, both extremely low chroma, swapped by `[data-theme]` on `<html>`:

- **Dark** (default): paper `oklch(14% 0.008 250)`, ink `oklch(94% 0.005 250)`. Near-black with the faintest blue tint.
- **Light**: paper `oklch(98.5% 0.003 95)`, ink `oklch(20% 0.015 95)`. Near-white with the faintest warm tint.

The theme defaults to dark on first load (no system-preference detection beyond a `prefers-color-scheme: light` opt-out). User selection persists via `localStorage`.

**Why:** Quiet themes age well. They look professional in screenshots and conference projection. High-saturation themes (Tokyo Night, Dracula, Catppuccin) feel "AI-tooling 2024" and date quickly.

## Accent: forest green at ~3% saturation

OKLCH:

- Dark: `oklch(72% 0.130 155)` (slightly brighter for dark backgrounds)
- Light: `oklch(36% 0.080 155)` (slightly darker for light backgrounds)

Used sparingly: link underlines, navigation indicators, section markers, terminal prompt character, "current" state in toggles. Never used for body text. Never used for backgrounds beyond `accent-tint` (a near-invisible washes).

**Why:** green carries "technical" without being clichéd (avoiding terminal green). The desaturated forest tone reads as "considered" rather than "decorated".

## Section markers

Each of the six lesson sections has a subtle left-rule color from a hue palette:

| Section | Hue | Purpose |
|---|---|---|
| Introduction | `240` (blue) | orientation |
| Foundation | `155` (green) | establish |
| Using Agents, Skills & MCP | `200` (cyan) | exploration |
| Building Your Own | `80` (yellow) | creation |
| Guardrails & Quality | `40` (amber) | caution |
| CI/CD & Automation | `290` (purple) | automation |

All markers are 80% lightness and 0.090 chroma, extremely desaturated, just enough to differentiate. Used only as the dot in `.section-header .duration::before`.

## Typography

- **Display & UI:** IBM Plex Sans, 400/500/600/700 weights
- **Editorial italic:** IBM Plex Serif, 400/500/600 weights (used for emphasis in lede paragraphs, hero h1 italic spans, and the brand wordmark)
- **Code:** IBM Plex Mono, 400/500/600 weights

Headers in the hero use Plex Serif at clamp(2.5rem, 5.5vw, 4.5rem), italic in the accent color for the editorial emphasis. Section h2 headers use Plex Serif at clamp(1.75rem, 3vw, 2.75rem). Body text uses Plex Sans at 0.9375rem with 1.55 line height.

**Why:** Plex is open-source, conveys "thoughtful technical" without IBM's corporate weight, and its serif italic carries the editorial accent better than Inter Display or Söhne. The serif/sans pairing within a single family produces visual hierarchy without breaking aesthetic coherence.

## Spacing scale

Standardized via CSS custom properties:

```
--space-2xs: 4px    --space-xl:  32px
--space-xs:  8px    --space-2xl: 48px
--space-sm:  12px   --space-3xl: 72px
--space-md:  16px   --space-4xl: 112px
--space-lg:  24px
```

Section padding uses `--space-2xl` vertical. Hero margin-bottom is `--space-4xl`. Sub-headings get `--space-2xl` top margin. The discipline: stay on the scale.

## Motion

All transitions name specific properties (no `transition: all`). Eased with named cubic-béziers:

```
--ease-out:    cubic-bezier(0.16, 1, 0.3, 1)
--ease-in:     cubic-bezier(0.5, 0, 0.75, 0)
--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1)
--dur-fast: 140ms
--dur-base: 220ms
--dur-slow: 360ms
```

`prefers-reduced-motion: reduce` zeros all durations.

## Focus

Globally defined `:focus-visible` with a 2px outline in `--accent` and 2px offset. Honored everywhere, buttons, links, toggles, inputs. Never overridden per-element.

## Copy conventions

- **Curly quotes** (`""` `''` `…`) in prose. Never `"..."` or three periods.
- **No em-dashes.** Use commas, parentheses, or periods.
- **No "not X but Y" constructions.** State the affirmative directly.
- **Sentence case** for headings, except brand wordmarks.
- **Filename labels** above code blocks in mono, separated by a thin border.

## Codeblock treatment

No fake terminal chrome. No window-frame mock-ups, no "macOS traffic light" buttons, no `┌─┐` Unicode borders. Just a filename label, a hairline border, the code in mono, and bottom whitespace.

```
.filename ............... font-mono, text-xs, ink-3, padding bottom border
.code body .............. font-mono, text-sm, line-height 1.65
  .c (comment) .......... ink-4, italic
  .k (keyword) .......... accent, weight 500
  .s (string) ........... ink-2
  .a (attribute) ........ accent-2
  .p (prompt) ........... ink-3
```

Code blocks have a max-width of 720px and stay on a single line via `white-space: pre; overflow-x: auto`. No artificial line-wrapping.

## Lists

The lab's content is mostly prose with inline code, not bullet lists. Bullet lists are used sparingly, typically for the "five surfaces" comparison or the toolchain reference.

When a list is needed:

- Use HTML `<ul>` with `list-style: none` and custom prefixes if needed
- Each item is a complete sentence
- No "(comma-separated)" parenthetical lists in prose; either commit to a list or commit to prose

## Slop-test (what was rejected)

The Hallmark slop-test fires zero critical / zero major / zero minor flags on the current prototype. Common slop patterns that were specifically rejected:

| Pattern | Why rejected |
|---|---|
| Eyebrow text above every section | Adds noise without adding hierarchy |
| Aurora-gradient backgrounds | Dates the page to 2023 |
| Card grids with rounded corners and drop shadows | "Pricing-page aesthetic", wrong genre |
| Marketing voice ("delight," "seamless," "robust") | Wrong audience |
| Emoji in prose | Not appropriate for the technical voice |
| Three periods for ellipsis | Should be `…` |
| Centered hero with big rotating background | Anti-Workbench |
| "Built with [tech logos]" footer | Brag, not info |
| Skeuomorphic terminal chrome (traffic lights, mock window frames) | False signal of technical depth |

## Pre-emit critique scores

The current prototype was graded against the Hallmark pre-emit critique on six axes:

- **P** (Polish): 5/5, letter-spacing, kerning, vertical rhythm all tuned
- **H** (Hierarchy): 5/5, five distinct levels visible (kicker, section num, heading, lede, body)
- **E** (Economy): 5/5, no extra UI chrome
- **S** (Subtlety): 5/5, quiet theme delivers
- **R** (Restraint): 5/5, accent used at ~3% saturation
- **V** (Variety): 4/5, the codeblock treatment repeats in every section (intentional, but worth noting)

If any future edit drops below 4/5 on any axis, regenerate the affected section.

## What to do when modifying

1. Read this file fully before touching any visual element.
2. Stay on the design tokens, don't introduce new colors or spacing values.
3. Match the existing patterns for new sections, copy the structure of section 02 (Foundation), not invent a new one.
4. Re-run the slop-test (mental or otherwise) before declaring done.
5. If you must deviate, document why in a comment and flag it for Daniel's review.

## What not to do

- Don't switch theme to a higher-saturation palette
- Don't add card grids or marketing-style sections
- Don't introduce em-dashes anywhere, including code comments
- Don't add emoji to the page itself (emoji are fine in commit messages)
- Don't replace IBM Plex with another font family without checking the editorial-italic capability
- Don't add a "Built with [X]" footer or "Powered by [Y]" badge
- Don't add a hero with a big illustration or gradient, the Workbench macrostructure has no hero in the marketing sense
