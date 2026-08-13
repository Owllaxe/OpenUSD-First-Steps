# 07 — Tiling layer (layout v2) notes

Files: `07-tiles.css`, demo in `07-tiles-demo.html`. Load order is **`02-layout.css`
first, then `07-tiles.css`**. Nothing in v1 is restyled, duplicated or removed; every
token used here (`--measure`, `--gap`, `--gut`, `--r`, the palette, the global
`p,li{max-width:66ch}` guard, the `pre`/`code` overflow rules) comes from v1.

---

## The complaint, and what actually changed

v1 widened the shell to 1560px but kept one column of prose with a figure beside it
(`.duo`). The width went to pictures. v2 makes **text itself modular**: `.mosaic` lays
text tiles, figure tiles, fact tiles, code tiles and quote tiles on one shared grid,
4 across at full shell. A section stops being a river because there is no river —
there are units.

`.duo` is not deleted; it stops being the default. Rule of thumb for content agents:
if a section has one idea and one visual, `.duo`. If it has four or more peer units,
`.mosaic`.

---

## Hard problem 1 — ragged bottoms

**Rejected:**
- *CSS masonry* — not reliably available; the brief forbids depending on it.
- *`grid-auto-flow: dense`* — it reorders tiles visually away from DOM order. That is
  precisely what hard problem 2 forbids. Not used anywhere in this file.
- *`column-count` for the whole mosaic* — fragments tiles across column breaks and
  makes "text tile beside figure tile" impossible. Used only inside `.cols`.
- *Equal-height boxed tiles* — works, but produces a wall of boxes with big empty
  gaps at the bottom of the short ones. That is the "dashboard of boxes" the user
  explicitly does not want.

**Chosen: no bottoms.** A plain explicit grid with the default `align-items: stretch`,
plus the design rule that **most tiles have no fill and no border — only a 1px rule
along their top edge.**

- Tile *tops* align on a shared horizontal rule, row by row. Top alignment is what the
  eye reads as tidy; bottom alignment is not.
- A short tile beside a long one produces empty paper, not a short box next to a tall
  box. There is no ragged bottom to see, because no bottom edge is drawn.
- The two tile types that *do* need a container to be legible — `.t--code` and `.step`
  — are filled, and because they stretch, the boxes that exist do align at the bottom
  with their row-mates' boxes.

So the ragged-bottom problem is solved by removing the boxes rather than by equalising
them, which is also the cheaper answer to "simple, uncluttered, not over-designed".

**The one visible cost:** sparse auto-placement. A `--w3` tile that cannot fit in the
remaining columns of the current row leaves those cells empty rather than back-filling
(back-filling is exactly what `dense` would do, and dense is banned). Mitigation is
editorial, not CSS: put wide-span tiles last in a mosaic, so the hole lands at the
bottom-right where it reads as whitespace. The demo comments this in section 3.

## Hard problem 2 — reading order vs visual order

**No `order` property anywhere in `07-tiles.css`. No `grid-row`/`grid-column` line
placement — only `span`. No `grid-auto-flow: dense`.** Every tile is auto-placed in
source order, so DOM order == visual order == screen-reader order == tab order, at
every breakpoint. (`02-layout.css` uses `order` once, at ≤1100px on `.duo--flip`, where
it *restores* the intended order. This file adds no second case.)

`.abstract__l` is a real `<ol>` of real links: 2–3 grid columns, filled row-wise, so a
screen reader hears the sections in chapter order regardless of how many columns show.
Keyboard focus follows the same order and every link has a `:focus-visible` outline.

`.steps` is a real `<ol>` with CSS counters, so the numbering is the list's numbering
even when the grid shows two steps per row (left-to-right = source order = 1,2 then
3,4). `.keys` and `.check` are real `<ul>`s.

## Hard problem 3 — tile density vs readability

Type is set per tile type, not inherited from the page: prose tiles run at `.94rem` on
`1.62` leading rather than the page's `1rem`/`1.6`, because a narrow column reads
better slightly smaller with slightly more leading. Unfilled tiles have **no side
padding at all** — the grid gap is the padding. That buys back ~27px per tile versus a
boxed tile and is the reason a 345px track still holds 45 characters.

### Measure per tile type at 1560px (4 tracks)

Budget: shell 1560 − 2×`--gut`(2.25rem = 36px) = 1488; − 3×`--tgap`(2.1rem = 33.6px)
= 1387; ÷ 4 = **~346px per track**.

| Tile | Font | px/char | Content width | **Measure** |
|---|---|---|---|---|
| `.t--text` p | serif .94rem = 15.0px | ~7.5 | 346 (no side padding) | **~46ch** |
| `.t--fact` span | sans .79rem = 12.6px | ~6.3 | 346 | ~54ch (one clause, not prose) |
| `.t--fact` b | mono 1.5rem | — | 346 | fits ~19 mono chars, wraps `anywhere` |
| `.t--code` pre | mono .79rem = 12.6px | ~7.6 | 346 − 2×.85rem − 2px = 317 | **~41 code columns**, scrolls past that |
| `.t--quote` p | serif 1.04rem = 16.6px | ~8.3 | 346 | **~41ch** |
| `.t--fig` figcaption | sans .72rem = 11.5px | ~5.8 | 346 | ~60ch (captions are 1–2 lines) |
| `.t--text.t--w2` p | serif .94rem | ~7.5 | (2×346+33.6)/2 internal cols = 363 | **~48ch** |
| `.keys li` | sans .9rem = 14.4px | ~7.2 | ~446 (3-up) − 17 marker | **~60ch** |
| `.check li` span | sans .795rem = 12.7px | ~6.4 | ~438 − 25 marker | **~64ch** |
| `.step` p | sans .9rem | ~7.2 | ~677 − 60 padding | **~85ch** ⚠ see below |
| `.cols` p (2-up) | serif .95rem = 15.2px | ~7.6 | 104ch cap → 2 cols of ~382 | **~50ch** |
| `.cols--3` p | serif .95rem | ~7.6 | 150ch cap → 3 cols of ~360 | **~47ch** |
| `.takeaway` | serif 1.06rem | ~8.5 | `--measure` 66ch | **66ch** |
| `.note` | sans .85rem | ~6.8 | `--measure` 66ch → 450px | **~66ch** |

⚠ **`.step` is the one measure that runs long** — 2-up at shell width gives ~677px per
step, and the sans body line inside it reaches ~85ch. That is deliberate and bounded:
a step's prose is one or two sentences of instruction between a heading and a `<pre>`,
never a paragraph the reader dwells in, and the `<pre>` wants the width more than the
sentence wants a shorter line. If a step's prose ever grows past two sentences, that is
the signal to split the step, not to change the CSS.

`.t--w2` on a text tile would otherwise produce ~95ch, well past the vocabulary's own
70ch rule. It is handled by flowing that tile's paragraphs in two internal CSS columns
with `column-span:all` on the heading — so `--w2` text keeps a ~48ch measure. **Content
agents: only put `--w2` on a text tile with 3+ paragraphs.** With one paragraph the
internal split looks like a bug. `--w2`/`--w3` are otherwise for figures, code, quotes.

## Hard problem 4 — span modifiers degrading

Track count is **fixed per breakpoint, not `auto-fit`**, because `--w2` means nothing
unless the column count is known. 4 tracks ≥1440 · 3 tracks 1120–1439 · 2 tracks
700–1119 · 1 track ≤699.

| | 4 cols | 3 cols | 2 cols | 1 col |
|---|---|---|---|---|
| `--w2` | span 2 (half) | span 2 (two thirds) | span 2 (full) | `auto` (span 1) |
| `--w3` | span 3 (three quarters) | span 3 (full) | span 2 (full) | `auto` (span 1) |
| `--h2` | span 2 rows | span 2 rows | span 2 rows | `auto`, frame back to 4:3 |
| `--w2` on `.t--text` | 2 internal cols | 2 | 2 | 1 |

**The trap this avoids:** `grid-column: span 3` in a grid with 1 explicit column does
**not** clamp — it *creates implicit columns* and pushes the page sideways, straight
under the rail. So every span is reset explicitly at every narrower step rather than
being left to clamp. This is the single most likely way for this file to break if
someone adds a breakpoint later.

## Hard problem 5 — `.cols` orphans and the empty last column

Four defences, all needed:

1. **`column-fill: balance`** stated explicitly. It is the default in a non-fragmented
   context, but it is the whole answer to "the last column is nearly empty": the browser
   equalises column heights instead of filling column 1 to the element's height. Stated
   so nobody deletes it thinking it is redundant.
2. **`orphans: 3; widows: 3`** on `.cols p`, so a paragraph cannot leave a one- or
   two-line stub at the foot or head of a column. Dropped to 2/2 below 1100px where the
   element is single-column and the constraint would only cause odd breaks.
3. **`max-width: min(100%, 104ch)`** (and `150ch` for `--3`). Without it, 2 columns of a
   1488px shell are 91ch each — wider than the single column the pattern was meant to
   replace, which would be a worse outcome than doing nothing.
4. **`column-count: 1` at ≤1100px**, matching v1's "all multi-column prose is over"
   breakpoint. `.cols--3` drops to 2 at 1120 first.

Standing rule for content agents: `.cols` is for ≤180 words of genuinely linear prose,
with **no figure, no `<pre>`, no heading, and nothing the reader will want to find
again.** Multicol fragments its content; anything findable must not live in it.

---

## Per pattern: use / don't use / how it collapses

### `.mosaic` + `.t` (+ `--text` `--fig` `--code` `--fact` `--quote`, spans `--w2` `--w3` `--h2`)
- **Use:** a section with 4+ peer units — a definition, a diagram, a number, a code
  sample, a caution. The headline pattern; the answer to the complaint.
- **Don't:** for one continuous argument (`.cols` or `.duo`), or for fewer than four
  tiles (that is a `.facts` row). A text tile past ~70 words is not a tile.
- **Collapses:** 4 → 3 → 2 → 1 tracks at 1440 / 1120 / 700. Spans reset at each step.
  At 1 column a mosaic is simply a stack of top-ruled blocks, which is a perfectly
  reasonable mobile document.
- **Aliases:** both `.t--w2` and `.t.w2` are styled, because VOCAB-v2 writes the
  modifiers bare (`--w2`) and a content agent could reasonably guess either form.

### `.cols`
- **Use:** ≤180 words of linear prose that must be read in order.
- **Don't:** with figures, code, headings, or findable content. See problem 5.
- **Collapses:** `--3` → 2 at 1120; both → 1 at 1100, capped at `--measure`.

### `.abstract`
- **Use:** exactly once, at the top of a chapter. Every section needs `id="s-<slug>"`.
- **Don't:** mid-chapter (that is `.subhead` + `.keys`); or with fewer than four
  sections — a three-item list does not earn a scan layer.
- **Collapses:** `auto-fit` on a 21rem minimum → 3-up at shell, 2-up ~1100, 1-up at 700.
- It is the only pattern here with a full box, on purpose: it is the one element that
  must announce itself as chrome rather than as content.

### `.keys`
- **Use:** a paragraph that is secretly a list of 3–6 parallel points.
- **Don't:** for items over ~22 words or items that are not parallel. Those are `.t--text`
  tiles in a `.mosaic`.
- **Collapses:** `auto-fit` 25rem → 3-up at shell, 2-up ~1050–1400, 1-up at 700.
- Deviation from VOCAB, deliberate — see "what I fought" below.

### `.takeaway`
- **Use:** once per section, at its end or beside its opening. One sentence.
- **Don't:** twice. Two takeaways is zero takeaways. Not a summary paragraph.
- **Collapses:** it is a single capped line of text; nothing to collapse. Inside a
  `.mosaic` it drops its `--measure` cap (the tile is already narrow).

### `.steps` / `.step` / `.expect`
- **Use:** an install or setup procedure where each step has a command and a "you should
  see" confirmation.
- **Don't:** for one-line steps (a plain `<ol>`), or when order does not matter (a
  `.mosaic`). This is the one place boxes are correct: a procedure must show where one
  step stops.
- **Collapses:** `auto-fit` 30rem → 2-up at shell, 1-up below ~1000 and forced 1-up at
  700. Step indent tightens at 420.
- `.expect`'s tick is drawn with CSS borders, not a glyph — it survives a missing emoji
  font and is not announced as content.

### `.check`
- **Use:** prerequisites, before a procedure. Every item **must** carry a verifiable
  test — that is the only thing separating `.check` from `.keys`.
- **Don't:** when there is no way to test the item; then it is a `.keys` point.
- **Collapses:** `auto-fit` 24rem → 3-up at shell, 2-up ~1050, 1-up at 700.
- The checkbox is a CSS-drawn empty box with `content:""`, so assistive tech is not told
  about a checkbox that isn't interactive.

### `.note` (`--tip` / `--warn` / `--unverified`)
- **Use:** one or two sentences qualifying the thing beside them.
- **Don't:** for a paragraph of argument; and never three in a row — three notes means
  the prose above them is wrong.
- **Collapses:** capped at `--measure`; inside a `.mosaic` it takes its cell and drops
  the cap. Padding tightens at 420.
- **Tones differ by shape as well as colour** — solid accent rule / solid flag rule /
  **dashed** neutral rule — so they stay distinguishable in greyscale and for
  colour-blind readers. `--unverified` is deliberately grey-and-dashed rather than a
  third colour: it means "we do not know", not "danger", and it should not compete with
  `--warn` for alarm.
- The `::before` label is real text and *is* announced by screen readers. That is
  intended: "Unverified" must be heard, not just seen.

### `.subhead`
- **Use:** a named break inside a section that runs past ~2 screens.
- **Don't:** when it is really a new section — then it needs its own `h2` and `id`, or
  the rail and the `.abstract` will both be lying.
- **Collapses:** full shell width at every size; type drops slightly at 420.
- Selector is `.subhead, .sect h3.subhead` because the spine's `.sect h3 { max-width:66ch }`
  is (0,1,1) and would beat a bare `.subhead` (0,1,0).

---

## Verification, done by reading

**1. Horizontal overflow at 380px? No.**
Budget: 380 − 74 rail = 306 inside `.wrap`; `--gut` is clamped to 1rem at ≤420px, so
306 − 32 = **274px** of content box.
- `.mosaic` is `minmax(0,1fr)`, single track, at ≤700.
- `.steps`, `.keys`, `.check`, `.abstract__l` are all forced to `minmax(0,1fr)` at ≤700,
  so their `auto-fit` minimums (30rem/25rem/24rem/21rem) never apply at this width. Even
  if a breakpoint were removed, every one of them is written
  `minmax(min(100%, Xrem), 1fr)`, so the minimum can never exceed the container.
- Every span modifier is reset to `auto` at ≤700. This is the important one: a
  `span 3` left in place would create implicit columns and overflow — it does not clamp.
- `--h2`'s `min-height: 13rem` on `.frame` is a *height*, and is reverted at ≤700 anyway.
- Widest fixed inline element: `.step`'s 2.5rem + .85rem padding (~54px), leaving 220px
  for its `<pre>`, which scrolls inside itself.
- `.cols` `max-width: 66ch` (~501px) exceeds 274px but a block simply shrinks to its
  container — a `max-width` larger than available never overflows.
- **No negative margins, no `100vw`, no fixed `min-width` in this file at all.**

**2. `min-width: 0` on every grid child that can hold a `<pre>` or a long path —
paired with a real escape?** Yes. `min-width:0` only *permits* overflow; each is paired:

| Selector with `min-width:0` | The escape it is paired with |
|---|---|
| `.mosaic > *` | — (container-level) |
| `.t` | `overflow-wrap:break-word` on `.t`; `.t pre{overflow-x:auto;max-width:100%}` |
| `.t--fact > b` | `overflow-wrap:anywhere` |
| `.step` | `overflow-wrap:break-word`; `.step > pre{overflow-x:auto;max-width:100%}` |
| `.keys > li` | `overflow-wrap:break-word` |
| `.check > li` | `overflow-wrap:break-word`; `.check li b{overflow-wrap:anywhere}` |
| `.abstract__l > li` | `.abstract__l span{overflow-wrap:anywhere}` |
| `.note` | `overflow-wrap:break-word` |
| `.cols > *` | inherits v1's `code{overflow-wrap:anywhere}` |

Worst cases walked through at 274px:
- `/World/Characters/CharacterA` bare in a `.t--text` paragraph → `break-word` on `.t`
  breaks it mid-path rather than overflowing.
- The same path inside `<code>` → v1's `code{overflow-wrap:anywhere}`.
- The 96-character Python line in section 3's `--w3` tile → `.t--code pre` scrolls
  inside the tile; the track does not move.
- `.t--fact b` with a long identifier (`GetStageMetersPerUnit`) → wraps `anywhere`.

**3. Span modifiers at 1, 2 and 3 columns?** Checked — table under hard problem 4.
Traced against the demo's section 3 (11 tiles including a `--w2`, an `--h2` and a
`--w3`): at 4 columns it packs into 4 rows with a single hole at bottom-right; at 3
columns into 5 rows with no hole; at 2 columns `--w2` and `--w3` both go full-width; at
1 column every span is `auto` and it is a clean stack.

**4. Anything reaching the 74px rail?** No. This file contains no `position:fixed`, no
`position:absolute` except two `::before` markers positioned *inside* their own `li`
(`.keys`, `.check`) and one inside `.step`, all with `position:relative` parents. No
negative margin, no `100vw`, no `width` over `100%`. Everything is inside
`.wrap { margin-right: var(--rail) }` and `.sect { max-width: var(--shell) }`.

**5. Contrast of every new text colour** (WCAG 2.1, computed by hand):

| Text | On | Ratio | AA |
|---|---|---|---|
| `--ink` #1E1B16 | `--paper` #F6F3EC | 16.0:1 | ✓ |
| `--ink2` #5E574B (`.t > h4`, `.keys`, `.check span`, `.note`, `.t--quote cite`) | `--paper` #F6F3EC | **6.44:1** | ✓ |
| `--ink2` | `--card` #FDFBF6 | 6.90:1 | ✓ |
| `--ink2` | `--sunk` #EFEAE0 (`.note--unverified`) | **5.97:1** | ✓ |
| `--acctxt` #634E18 (`.expect`, `.abstract__h`, `.t--fact b`) | `--card` #FDFBF6 | 7.75:1 | ✓ |
| `--acctxt` | `--wash` #F2EBDA (`.note--tip`) | 6.76:1 | ✓ |
| `--flag` #7A4128 (`.note--warn` label) | `--flagwash` #F6E9E2 | 6.76:1 | ✓ |
| `--acc` #8A6E2A (`.step::before` numeral, 1.05rem bold) | `--card` #FDFBF6 | 4.63:1 | ✓ |
| `--rule2` #C7BCA6 (`.check` box border, `.keys` dash) | `--paper` | 1.9:1 | n/a — decorative, never sole carrier of meaning |

**Deliberate divergence from v1:** v1 uses `--ink3` #8B8474 for small uppercase eyebrows
(`.ptitle`, `.pane > h4`, `.figc`). `--ink3` on `--paper` is **3.35:1** — it passes AA
for large text only, and those eyebrows are 11px. That is a pre-existing failure in
`02-layout.css` and the spine, not something I should propagate, so **every new eyebrow
and caption in this file uses `--ink2` (6.44:1) instead.** The two files will therefore
show slightly different eyebrow greys until someone does the one-line fix. My
recommendation: change `--ink3`'s uses in `02-layout.css`/the spine to `--ink2`, or
darken `--ink3` to about **#767061** (4.55:1 on `--paper`), which keeps the
three-step grey ramp and fixes it globally. I have not edited v1 — it is not my file.

**6. Focus and keyboard.** `.abstract__l a` is the only interactive element added, and
it carries `:focus-visible { outline: 2px solid var(--acc); outline-offset: 1px }` plus
a non-colour hover cue (background shift). Nothing here is a click target that is not a
real link.

**7. Print and reduced motion.** Print flattens every grid to `display:block`, sets
`column-count:1`, adds `break-inside:avoid` to `.t` and `.step`, and drops the fills.
Nothing in this file animates, so there is no `prefers-reduced-motion` block to write —
the `.abstract` link hover is a paint change, not motion.

---

## What I had to fight in VOCAB-v2

Implemented as written in all cases, per the brief. These are the objections.

1. **`.keys` "2-up" is wrong at shell width.** A literal fixed 2-up on a 1488px content
   box gives ~91ch per line — wider than the single column the pattern exists to
   replace, and a direct violation of the "prose measure stays ≤70ch" rule three
   sections later in the same file. Implemented as `auto-fit` on a 25rem minimum, which
   *is* 2-up through most of the laptop range (~1050–1400px) and 3-up at 1560px. The
   class name and markup are exactly as specified; only the column count at the top end
   differs. **Highest-priority item to confirm with the vocabulary owner.**

2. **`.t` is a dangerously short class name.** A single letter in a global stylesheet
   that also carries a spine, a motion layer and six content fragments is one careless
   `.t { }` away from a silent collision. I checked: no `.t` exists today in
   `v3-template.html`, `02-layout.css` or `03-motion.css`, so it is safe *now*.
   `.tl` or `.tile2` would have been safer. Implemented as `.t`.

3. **The span modifiers are named ambiguously.** VOCAB writes them bare as `--w2`, not
   `.t--w2`, which reads like a custom property. I implemented `.t--w2 / .t--w3 / .t--h2`
   as the canonical form and added `.t.w2 / .t.w3 / .t.h2` as aliases so a content agent
   guessing the other form still gets styled markup rather than nothing. The vocabulary
   should pick one and say so.

4. **`--w2` on a text tile contradicts the 70ch rule.** VOCAB says "span modifiers on
   any tile" and separately caps prose at 70ch; at 4 tracks a `--w2` text tile is 95ch.
   Resolved in CSS (two internal columns), but the vocabulary should say "`--w2`/`--w3`
   are for figures, code and quotes; a text tile that needs width needs `.cols`".

5. **`.abstract` requires stable section `id`s that nothing enforces.** `id="s-<slug>"`
   is a convention with no failure mode — a typo produces a link that silently does
   nothing. Worth a line in the vocabulary telling content agents to verify each
   `href` against an `id` in the same file before shipping.

6. **`.t--quote` uses `<cite>` for a gloss, not a source.** `<cite>` means "title of a
   work". VOCAB's example (`<cite>the thing to remember</cite>`) is an editorial
   caption. Harmless visually, mildly wrong semantically; `<small>` or a
   `<p class="figc">` would be more honest. Implemented as written.

7. **Minor, not a fight:** `.note` is specified as a `<p>`, so it cannot legally contain
   a list or a second paragraph. That is a good constraint and I have relied on it — the
   styling assumes a single flow of inline content.
