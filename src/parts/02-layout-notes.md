# 02 — Layout system notes

Nine patterns. Each one converts vertical length into horizontal breadth in a way
the other eight can't. Files: `02-layout.css`, demo in `02-layout-patterns.html`.

---

## Container width: `--shell: 1560px`

Today: 1180px container + a 74px rail. On a 1920px screen that leaves ~660px of
dead paper and makes a chapter roughly twice as tall as it needs to be.

**Why 1560 and not 1180, 1360 or 1800:**

- 1560 is exactly what the workhorse pattern needs and no more:
  66ch of prose (~560px in Source Serif at 17px) + a 40px gap + a ~960px figure
  column. 960px is a comfortable ceiling for a code pane, a six-column table, or a
  four-up card row. Below ~1400 the figure column gets thin; above ~1600 the figure
  column stops improving and the wide band starts costing the eye a real head-turn.
- It fits the two screens that matter. At 1920: 1920 − 74 rail = 1846; a 1560 shell
  leaves ~143px of margin each side — enough to read as a page rather than as an
  edge-to-edge web app. At 1440: 1440 − 74 = 1366, so the shell is fluid and every
  pixel is used. At 2560 the extra width becomes margin, deliberately: an 1800px
  shell would mean a wide table you can't scan without moving your head.
- Prose never sees any of it. The shell grows; `--measure` does not.

Practical effect: a typical section that was ~1800px tall in one column lands around
700–900px as `.duo` + `.facts`. Chapter height roughly halves.

---

## The measure guard (the one rule everything else obeys)

```css
p,li,blockquote,.brief,.flagbox,.endcap,.dbody{max-width:var(--measure)} /* 66ch */
```

Applied once, globally, so no pattern can leak. Widening `--shell` widens the
*figure* track, never the *text* track. The two-column patterns additionally cap the
text **track** at `66ch` (`52ch` between 1100–1400px) so the leftover space goes to
the figure instead of pooling as whitespace beside a short paragraph — that
distinction is the whole reason the page gets shorter rather than just wider.

Tiles, cards, captions and ledger definitions opt out (`max-width:none`) because
they are already width-limited by their own grid track.

---

## The patterns

### 1. `.duo` — figure beside text  *(the workhorse)*
- **Use when:** one idea + one visual that are read together. Most sections.
- **Don't use when:** the visual is referenced by more than ~3 paragraphs (use
  `.aside`), or there is no visual at all — an empty second column is worse than one
  column.
- **Variants:** `.duo--flip` (figure first in source, figure on the left),
  `.duo--even` (two figures, 1:1, no prose).
- **Collapses:** text track 66ch → 52ch at 1400; single column at 1100. `--flip`
  reorders so the figure still leads.

### 2. `.aside` — prose + sticky visual
- **Use when:** 3–6 paragraphs all keep pointing at the same picture — LIVRPS,
  a stage/layer diagram, a screenshot being walked through.
- **Don't use when:** the prose is shorter than the visual (nothing to stick past),
  or there are two visuals (sticky fights sticky).
- **Note:** `align-items:start` on the container is load-bearing — it leaves `.stick`
  content-sized inside a full-height grid area, which is the only way sticky can
  travel in a grid. No ancestor may set `overflow` to anything but `visible`.
- **Collapses:** at 1100 the visual un-sticks (`position:static`) and moves above
  the prose. A sticky element in a one-column layout is just something covering
  your reading.

### 3. `.wide` — full-shell band
- **Use when:** the content is genuinely wide — a 5+ column table, a horizontal
  timeline, a wide diagram. `.wide--bleed` also eats the section's side padding;
  `.wide.scrollx` makes it scroll inside itself instead of pushing the page.
- **Don't use when:** it's prose, a list, or anything the reader reads left-to-right
  in sentences. One `.wide` per section, at most two.
- **Collapses:** bleed switches off at 700 (the gutter is doing real work by then);
  the table shrinks its type at 420 and scrolls horizontally inside `.scrollx`.

### 4. `.facts` — fact grid
- **Use when:** 3–6 facts that are each one value plus one clause —
  `metersPerUnit` values, the four kinds, unit conversions.
- **Don't use when:** any item needs a sentence with a verb and an object. That's a
  `.reel` card. Tiles are for glanceable, not readable.
- **Variants:** `.facts--roomy` (19rem minimum → fewer, wider tiles).
- **Collapses:** auto-fit; 13rem minimum → ~6-up at shell width, 3-up at 900,
  2-up at 700, 1-up at 420.

### 5. `.versus` — compare
- **Use when:** two things are meant to be scanned across, line for line:
  Python/USDA, before/after, don't/do. `.pane.good` / `.pane.bad` carry the accent
  and flag colours.
- **Don't use when:** the two things aren't parallel. If the right column is not
  answering the left column line for line, it's a `.duo`.
- **Variants:** `.versus--3` for three-way (rarely — e.g. reference vs payload vs
  inherit).
- **Collapses:** `--3` → 2-up at 1240; both → 1 column at 1100. Order in source
  must therefore be the order you want read top-to-bottom (wrong first, right
  second, so the right answer is the thing left on screen).

### 6. `.reel` — horizontal scroller
- **Use when:** an enumerable, peer set you want the reader to feel the *size* of:
  the 5 nouns, the 6 composition arcs, 8 usdview panels.
- **Don't use when:** the set is ordered and the order matters for comprehension
  past position 3 (people don't scroll horizontally to finish an argument), or
  when items differ wildly in length.
- **The trick:** `flex:1 1 15rem; min-width:15rem` — cards *grow* to fill the shell
  when they fit (6 arcs fill 1560px exactly), and only overflow into a snap-scroller
  when they don't. So on desktop it reads as a fact row, not as hidden content.
- **Collapses:** below ~1100 it becomes a real scroller; at 420 cards are 78% of the
  viewport so the next card always peeks. `scroll-snap-type` is disabled under
  `prefers-reduced-motion`. Always pair with a `.reelhint` line.

### 7. `.asks` — Q&A grid
- **Use when:** the reader's actual questions, 4–8 of them, answers collapsed.
  Height stays flat regardless of how many you add — the single cheapest height win
  on the site.
- **Don't use when:** the answer is required reading. Collapsed content is optional
  content; if they must read it, it's a paragraph.
- **Collapses:** auto-fit on a 26rem minimum → 3-up at shell, 2-up around 1100,
  1-up below ~880. `align-items:start` so an open answer doesn't stretch its row.

### 8. `.ledger` — term / definition rows  *(my addition)*
- **Justification:** none of the other eight handles a *glossary run* — 10–14
  short "X is Y" pairs. `.facts` tiles are too heavy (a border and padding per
  item), `.reel` hides half of them, and a table needs a header row it doesn't
  deserve. `.ledger` runs two term/definition pairs per row against a shared
  alignment, so twelve stacked paragraphs become six 40px rows. It removes more
  vertical length per section than anything else here.
- **Use when:** the API-name roll-call, the units list, the "words this chapter
  gives you" recap.
- **Don't use when:** a definition needs more than about 100 characters, or when
  any item deserves its own emphasis. Then it's a `.duo` or `.facts`.
- **Collapses:** two pair-columns → one at 1100; term over definition (not beside)
  at 700.

### 9. `.plates` — media row
- **Use when:** 2–4 screenshots or diagrams that belong to one moment — usdview,
  Composer, Isaac Sim side by side.
- **Don't use when:** any image needs to be studied. One studied image is a `.duo`
  figure at full figure-column width.
- **Note:** `.frame` holds a fixed 4:3 box, so the row does not jitter while images
  load. (Image *sourcing* is owned elsewhere; this is just the box.)
- **Collapses:** auto-fit 17rem → 15rem at 1240 → 1 column at 420.

---

## Breakpoints, in one table

| Width | What changes |
|---|---|
| ≥1400 | Full system. Text track 66ch, figure track takes the rest of 1560. |
| 1400 | `.duo`/`.aside` text track 66ch → 52ch; figure gets the difference. |
| 1240 | `.versus--3` → 2-up; `.plates` minimum 17rem → 15rem. |
| 1100 | **All two-column patterns → one column.** `.stick` goes static. `.ledger` → one pair-column. Flipped variants reorder so the figure leads. |
| 700 | `.wide--bleed` bleed off. `.facts` minimum → 10.5rem. `.lrow` stacks term over definition. |
| 420 | `--gut` fixed at 1rem, section padding tightens, `.facts`/`.plates` → 1 column, `.reel` cards → 78% viewport, `.wide` table type down to .8rem. |

At **900px**: single column everywhere, tiles 2–3 up, reel scrolling, tables
scrolling inside `.wide.scrollx`. At **380px**: single column everywhere, tiles
1-up, gutters 1rem.

---

## Verification (done by reading, not in a browser)

**1. Horizontal overflow at 380px?** No.
Budget: 380 − 74 (rail) = 306 usable inside `.wrap`; − 2 × 1rem gutter = **274px**
of content box.
- Every `auto-fit` track uses `minmax(min(100%, Xrem), 1fr)`. The `min(100%, …)`
  is what stops a 26rem minimum from forcing a 416px track in a 274px container —
  this was checked on `.facts`, `.asks`, `.plates`, `.ledger`.
- `.reel` is the only intentional horizontal scroller. Its children are
  `flex:0 0 78%; min-width:0` under 420px, so the flex line overflows *the reel's
  own* `overflow-x:auto` box and never the page. Above 420 the 15rem (240px)
  minimum still fits inside 274px.
- `.wide--bleed`'s negative margin is switched off under 700px.
- Fixed minimums audited: `.reel > *` 15rem is the only one, and it's inside a
  scroll container.

**2. Long unbreakable content blowing out a track?** No — two mechanisms, both needed.
- `min-width:0` is set on the children of *every* grid/flex pattern
  (`.duo > *`, `.aside > *`, `.versus > *`, `.facts > *`, `.asks > *`,
  `.plates > *`, `.lrow > *`, `.wide`, `.pane`, `figure`). Without it, grid's
  `auto` minimum is min-content and a `<pre>` line pushes the track wide.
- `min-width:0` alone only *permits* the overflow, so it is paired with an escape:
  `pre { overflow-x:auto; max-width:100% }` (code scrolls inside its pane) and
  `code { overflow-wrap:anywhere }` plus the same on `.tile b`, `.card s`, `.term`
  (a bare `/World/Characters/CharacterA` wraps instead of overflowing).
- Tested mentally against the worst cases in the demo: the 46-char Python line in
  the `.duo` pane at 274px → the pane scrolls, the grid doesn't move; the
  `/World/Characters/CharacterA` in a `.ledger` definition at 274px → wraps mid-path;
  the 5-column `.wide` table at 274px → scrolls inside `.scrollx`.

**3. Collision with the 74px rail?** No.
- Everything lives inside `.wrap { margin-right: var(--rail) }`, and the layout CSS
  contains **no** `position:fixed`, no `position:absolute`, no `100vw`, and exactly
  one negative margin (`.wide--bleed`, `-var(--gut)`), which pulls only to the
  section's own padding edge — still inside `.wrap`.
- `.sect` is `max-width:var(--shell); margin:0 auto` inside `.wrap`, so its right
  edge is at most `100% − rail`. Bleeding to that edge is safe by construction.
- `.stick` is `position:sticky`, which stays in flow and inside its grid area.
- `--rail` is read as a token, never hard-coded, so if the rail owner sets
  `--rail:0` on small screens the layout reclaims the space with no edit here.

**4. Sticky actually sticks?** Yes, conditionally — verified by inspection:
`.aside` sets `align-items:start` (item is content-sized, grid area is full row
height → sticky has travel), and neither `.wrap` nor `.sect` sets `overflow`, which
would silently kill it. If a future wrapper adds `overflow:hidden`, `.stick` breaks
silently — worth a comment wherever that's tempting.

**5. Accessibility spot-checks.** Colour pairs are unchanged from the spine tokens
(`--ink`/`--ink2` on `--paper`/`--card`; `--acctxt` on `--wash`), so contrast is
inherited, not newly risked. `.asks summary` keeps a `:focus-visible` outline and
native disclosure semantics. `.reel` is a plain overflow container, so it is
keyboard-scrollable; the snap type is dropped under `prefers-reduced-motion`.
Source order equals reading order in every pattern — the only `order` use is at
≤1100px on `--flip` variants, where it *restores* figure-then-text.

---

## Recipe: converting an existing single-column section

1. **Read the section and label each block**: running prose / visual / enumerable
   set / short facts / questions / comparison / definitions.
2. **Keep the opener single-column.** `.shead` + `.brief` + one orienting paragraph
   stay at the measure, full stop. The reader needs one calm column to land in.
3. **Pair each visual with the one paragraph that explains it** → `.duo`. This is
   80% of the conversion. If one visual serves several paragraphs, use `.aside` and
   add `.stick` to the visual instead.
4. **Look for runs of 3+ consecutive short paragraphs.** They are almost never
   really prose:
   - each is "name — one clause" → `.ledger`
   - each is "value — what it means" → `.facts`
   - they are peers in a named set (LIVRPS, the five nouns) → `.reel`
   - they are two sides of one choice → `.versus`
5. **Promote any table or wide diagram** to `.wide` (add `--bleed` if it's still
   tight, `.scrollx` always).
6. **Sweep the trailing "but what about…" paragraphs** into `.asks`. Anything the
   reader can safely not read belongs in a collapsed cell, not in the column.
7. **Delete the leftovers.** After steps 3–6, whatever prose remains should be the
   argument itself. If a paragraph exists only to introduce the pattern below it,
   cut it — the pattern introduces itself.
8. **Check the two ends**: does it read at 380px (everything single column, nothing
   clipped), and does it look *deliberate* at 1920 (no pattern leaving a
   half-empty second column)?

Rule of thumb: a converted section should be under two viewport heights at 1440px.
If it isn't, it's two sections.
