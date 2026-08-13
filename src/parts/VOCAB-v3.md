# Shared vocabulary — v3 (visual density + layout variation)

**This file is the contract.** v2 still applies in full; v3 adds to it. Nobody
invents a class outside these two files.

## The two problems v3 fixes

1. **Not enough visuals.** Chapters are text with an occasional figure. Every
   section needs at least one authored diagram, and the heavy sections need two.
2. **Every section has the same shape.** 02-layout.css caps prose at `--measure`
   and leaves it flush left, so a hundred sections all hug the left edge with
   dead space on the right.

## NEW — section alignment (on the `<section class="sect">` element)

| Class | Effect |
|---|---|
| *(none)* | prose column flush left — the v2 default |
| `sect--mid` | prose column centred in the shell |
| `sect--end` | prose column pushed to the right |
| `sect--wide` | drops the measure cap; **tiles/tables only, never running prose** |

**HARD RULE — no two consecutive sections in a chapter may use the same
alignment.** Rotate deliberately, e.g. `— · mid · end · — · mid · end`.
Tiles, mosaics, ledgers and figures are unaffected by these modifiers; they
were never measure-capped.

## NEW — figure placement patterns

| Class | Shape | Use for | Budget |
|---|---|---|---|
| `band` (+`band--wash`) | full bleed, edge to edge, caption centred | the chapter's biggest idea | max 2 per chapter |
| `figrow` (+`--2`) | 2–4 equal figures across | diagrams that are peers | any |
| `inset inset--left` / `inset--right` | figure floated, **prose wraps around it** | a figure that supports a paragraph | any |
| `stack` | centred figure over centred caption, ~44rem | when the diagram *is* the argument | any |
| `split3` | prose \| figure \| prose | a figure that mediates two ideas | max 1 per chapter |
| `offset offset--left` / `--right` | breaks out one gutter only | asymmetric tension | any |

`inset` is not `duo`. `duo` builds a grid, so a short paragraph leaves a tall
empty column. `inset` floats, so prose wraps — prefer it for short text.

**HARD RULE — no figure pattern twice in a row within a chapter.**

## NEW — `.dgm` figure chrome

Put `class="dgm"` on any authored inline `<svg>` so it sits on a card with a
border. Without it a pale diagram dissolves into the paper.

## Authoring diagrams — inline SVG, not files

Write diagrams as **inline `<svg>`** in the chapter HTML. No new asset files, no
build step, no network request, and they inherit the palette.

### Required
- `viewBox` always; **never** hard-code `width`/`height` attributes.
- `role="img"` plus a `<title>` as the first child (this is the accessible name).
- Use palette tokens via `currentColor` or the CSS custom properties:
  `var(--ink)`, `var(--ink2)`, `var(--ink3)`, `var(--rule)`, `var(--rule2)`,
  `var(--acc)`, `var(--acctxt)`, `var(--card)`, `var(--wash)`, `var(--sunk)`.
  **Never** a raw hex, and never a colour outside this list. No blues, no greens.
- Type inside SVG: `font-family:var(--sans)`, `font-size` 11–13px, `fill:var(--ink2)`.
- Stroke weights 1–1.5. Corner radius 4.
- Diagrams must read in both a wide and a narrow viewport — no text smaller
  than 10px, no more than ~9 labelled elements.

### Shape
A diagram must show a **mechanism**, not decorate the heading. "Three boxes
labelled with the three bullet points" is not a diagram. Show the relationship:
what flows where, what contains what, what wins over what, what happens in what
order. If you cannot name the mechanism, do not draw it.

### Caption
Every figure gets a `<figcaption class="figc">` that says something the diagram
alone does not — not a restatement of the title.

## What NOT to touch
- Do not change any prose except where a new figure needs a sentence to lead
  into it. Content is settled.
- Do not change section ids, `data-label`, `.shead`, section order, or the
  `.abstract` block at the top of each chapter.
- Do not change the number of sections, or the `<span class="mins">` values.
- Do not add CSS. If you need a class that is not in v2 or v3, use the closest
  one that exists and say so in your report.
