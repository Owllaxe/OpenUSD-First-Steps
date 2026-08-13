# 08 — Chapter 2 restructure notes

Rewrote the nine sections of Chapter 2 as tiled, scannable markup. Teaching content and
section order are unchanged. What changed is shape: a chapter-level scan layer, `.mosaic`
tiling in every section, `.keys` where a paragraph was secretly a list, `h3.subhead` breaks
in the long sections, and a one-sentence `.takeaway` closing each section.

Output file: `08-chapter2.html` — paste inside `<div data-chapter-body="2">`.

---

## Global changes

**The scan layer.** A `.abstract` now opens the chapter, above section 01, with one line per
section: bold label plus a six-word-or-fewer gloss, each linking to `#s-<slug>`. It sits as a
bare sibling of the sections rather than inside section 01, because it describes the whole
chapter. Verified safe: `01-scroll-engine.js` collects `$$('.sect', body)` and builds the rail
from `data-label`, so a non-`.sect` sibling in the chapter body is ignored by the engine and
simply renders.

**Stable ids.** Every `<section class="sect">` gained `id="s-<slug>"` derived from its
`data-label`: `s-five-nouns`, `s-stage`, `s-prim`, `s-pseudo-root`, `s-composition`,
`s-model-kind`, `s-variant-set`, `s-units`, `s-types-schemas`.

**`.duo` is gone.** All seven `.duo` blocks were replaced. `.duo` was the pattern that produced
the complaint — a paragraph parked beside a figure, still one river of text. There is now no
`.duo` in the chapter at all. The `.aside`/`.stick` sticky-figure block in §05 also went, for
the same reason: it wrapped a reel and two long paragraphs in a single column.

**Kept untouched, as instructed:** all nine `.shead` blocks and their `data-label`s, the nine
`.brief` cards, the `.flagbox` in §05, the `.asks` Q&A grid, both `.reel` card rows, the two
`<details>` disclosures, the `.ledger` in §02, and the `.endcap` slot with all four
`data-endcap*` attributes verbatim.

---

## Per section

### §01 Five nouns
Reel of five cards kept as-is. The closing `.duo` (two paragraphs beside one figure) became a
`.mosaic`: a "two axes, not one list" text tile, the `data-model-containment.svg` figure at
`--w2`, a "how to use this later" text tile, and a `5` fact tile. Caption still says "three of
the five", per the honesty note in `04-visual-map.md` §1.7. Takeaway added.

### §02 Stage
The `.duo` holding prose plus a code pane became a five-tile `.mosaic`: the
`01-stage-composes-layers.png` figure at `--w2`, a `t--quote` carrying "A stage is not a file",
a text tile explaining what you actually opened, a fact tile, and the Python block as a
`t--code --w2` tile. The orphan line "Four capabilities cover almost everything you will do"
became the `h3.subhead` that introduces the `.ledger` — it was a heading pretending to be a
sentence. Takeaway is the vocab file's own example line.

### §03 Prim
The single trailing paragraph was the clearest "secretly a list" in the chapter. It is now a
four-item `.keys` block under an `h3.subhead`, with the two facts it implied but never stated
(paths are absolute; sibling names must be unique) made explicit. The figure moved into a
`.mosaic` alongside a quote tile and a path fact tile.

### §04 Pseudo-root
`.duo--flip` replaced by a three-tile `.mosaic`: figure at `--w2`, a `/` fact tile, and the
`#i-hidden-root` paragraph as a headed text tile. Takeaway added.

### §05 Composition — the heaviest restructure
Flagbox and brief kept. Then:
- `.mosaic` #1: the value-resolution figure `--w2`, a quote tile ("The loser is discarded, not
  averaged"), a "why this is the whole chapter" text tile, and a `6` fact tile.
- `h3.subhead` "The six arcs, strongest first" → the existing six-card reel, unchanged.
- `.mosaic` #2 replaces the whole `.aside`/`.stick` construction: the arcs-overview figure
  `--w2`, a `LIVRPS` fact tile, a "two axes" text tile, the `livrps-strength-order.svg` figure,
  and a "do not memorise it today" text tile. The two long paragraphs that previously ran under
  the reel are now those two text tiles, at 36 and 29 words.
- The bare `<h3>` before the Q&A became `h3.subhead`, per the vocabulary.
- `.asks` kept, with one wording correction (below).

### §06 Model kind
The `.duo` wrapping a paragraph, a nested `.facts` grid and a figure became one flat `.mosaic`:
a "label about role" text tile, the hierarchy figure `--w2`, and the four kinds as `t--fact`
tiles keeping their `#i-kind-*` icons. Nesting a facts grid inside a duo column was the main
reason that section read as dense. Disclosure and its wide figure unchanged.

### §07 Variant set
Wide figure and `.duo` became one `.mosaic`: figure `--w2`, a `set : variant` fact tile, a text
tile, and the USDA snippet as `t--code --w2` with a heading that says what the snippet does
("override the choice downstream") rather than just naming the language.

### §08 Units
Split into two mosaics with an `h3.subhead` between them. First: the scale-ruler figure `--w2`
plus five value fact tiles. Second, under "The 100× bug": the mismatch figure `--w2`, the `100×`
fact tile (moved out of the value grid, where it did not belong — it is not a `metersPerUnit`
value), and a "where it shows up" text tile naming Isaac Sim and Composer. A `.note--warn`
added before the takeaway.

### §09 Types & schemas
The single Xform-vs-Scope paragraph was doing two comparisons at once. Split into two text
tiles — one per type — with the figure between them and a `1 + n` fact tile. Disclosure kept.
Takeaway added above the endcap so the endcap stays last in the section.

---

## Technical corrections made

1. **§01, Property card.** The card labelled the API type `UsdAttribute`. `UsdProperty` is the
   base class; `UsdAttribute` and `UsdRelationship` derive from it, and the section's own figure
   (`data-model-containment.svg`) explicitly shows a relationship among the properties listed.
   Changed to `UsdProperty` and extended the card text to "Or a link to another prim."

2. **§05, reference vs payload.** The old text read "A reference bakes its contents in at
   composition time; a payload can sit unloaded until you ask for it." The first clause is
   wrong: a reference does not bake anything: it composes live from the referenced layer, and
   editing that layer and reopening the stage shows the change. The real distinction is load
   state, not bake-vs-live. Rewritten as "Each arc differs in where the data comes from, and in
   whether it must be loaded. A payload can sit unloaded until you ask for it." The matching Q&A
   answer was tightened the same way: "Composition behaviour is identical. The one difference: a
   payload can be left unloaded, so its contents never enter the stage until you load it."

3. **§05, arcs-overview caption.** Old caption said "solid arrives at reference time, dashed
   stays live", which repeats the same bake-vs-live error. Replaced with "The six ways data can
   arrive at one prim, and where each one composes from." The image's own alt text still uses
   the encapsulated/live wording from the artwork; I left alt text alone since it describes the
   drawing, not the claim.

4. **§08, `100×` tile.** It sat in a grid of `metersPerUnit` values, implying `100×` was one.
   Moved into the bug mosaic.

Everything else was reshaped, not re-taught. No NVIDIA prose was copied; the rephrased tiles are
written fresh.

---

## Vocabulary gaps

None blocking. Every class used appears in `VOCAB-v2.md`. Two small notes for the CSS agent:

- **`.t--quote` needs a `--w1` visual weight that still reads as a pull quote at narrow width.**
  I used it three times (§01 has none, §02, §03, §05 have one each) as a single-column tile. If
  it only works at `--w2`, tell me and I will widen those three.
- **`.mosaic` sibling ordering matters here.** In §09 the figure sits *between* the two text
  tiles deliberately (Xform / figure / Scope). If the grid reflows so the figure lands first at
  some breakpoint, the comparison still works but loses its symmetry. Not a blocker.
- I did **not** need any class outside the vocabulary, and invented none. The `style="width:100%;
  height:auto"` on images and the two legacy `style="max-width:none"` attributes inside
  `<details>` bodies are carried over from the existing markup unchanged.

Icons: all 24 icon ids used were checked against `parts/04-icons.svg` and all exist. No new icon
is required. `#i-next-chapter` (visual map 9.3) is not in my markup because the endcap button's
contents are generated by `01-scroll-engine.js`, not authored here.

---

## Verification outcomes

Ran a parser over the finished file. All five required checks pass.

| Check | Result |
|---|---|
| (a) Any text block over ~70 words? | **No.** Longest is 36 words (§05, "The two axes that separate them"). Next four: 35, 34, 32, 30. |
| (b) Every section has an id, a scannable opener, a takeaway? | **Yes.** 9 sections, 9 ids, 9 `.brief` openers, 9 `.takeaway`. |
| (c) Abstract lists every section with matching hrefs? | **Yes.** 9 `<li>`, and the href list is identical to the id list in the same order. |
| (d) Image paths and icon ids? | **Yes.** All 16 `src` values are `files/<name>` with no `img/` segment, and all 16 filenames exist in `content/`. All 24 icon ids appear in `04-icons.svg` and in `04-visual-map.md`. |
| (e) Endcap slots kept? | **Yes.** `data-endcap`, `data-endcap-title`, `data-endcap-next`, `data-endcap-go` all present, verbatim, still last in §09. |

Also confirmed: 9 `<section class="sect">` with unchanged `data-label` values, 9 `.shead` blocks
with their `NN` numbering intact, `.flagbox` present, `.asks` present with 4 `<details>`, 2
`.reel` rows with 5 and 6 cards, 0 occurrences of `.duo`.

**Before/after, longest unbroken text block:** before, the §05 pair of paragraphs under the reel
ran to roughly 95 words with no heading, list or break between them, and §02's opening `.duo`
column ran about 60 words of continuous prose into a dangling one-line lead. After, 36 words, and
every block sits inside a titled tile, a list item, or a `.brief`.

**Tiles produced:** 47 `.t` tiles across 11 `.mosaic` blocks, plus 4 `.keys` items.
