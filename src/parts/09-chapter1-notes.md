# 09 — Chapter 1 restructure: notes

Input: `05-intro-chapter.html` (left untouched). Output: `09-chapter1.html`, sections only,
ready to paste inside `<div data-chapter-body="1">`.

## The split decision: KEEP AS ONE CHAPTER

The previous author proposed splitting §01–04 from §05–08 because the chapter ran long. I did
not split it, for three reasons.

1. **The length problem was a scanning problem.** 1,530 words of unbroken prose reads long;
   the same content as an abstract plus tiles does not. The complaint being fixed is "large
   blocks of text", not "too many words". Splitting would have moved the river, not drained it.
2. **§05 is the section a newcomer most needs and least seeks out.** "What OpenUSD is not"
   answers the four wrong assumptions people arrive with (it's a renderer / a modelling app /
   just a file format / an NVIDIA thing). Put it in a second chapter and the readers who most
   need it are exactly the ones who stop after chapter one.
3. **The eight sections are one argument.** What it is → why it exists → the two ideas →
   what it isn't → what the names mean → who uses it → what's next. Cutting after §04 ends
   the chapter on a mechanism with no payoff, and opens the next one on a disclaimer.

The `.abstract` at the top now does the job the split was meant to do: a reader sees all eight
sections in one screen and jumps to the one they want.

## Word count

| Measure | Original | New |
|---|---|---|
| All rendered text | ~1,710 | **1,935** |
| Running prose only (excl. abstract, takeaways, tile headings, figure captions) | ~1,530 | **~1,390** |

Prose is down ~140 words and now sits under the 1,400 target. The total is up ~225 because the
scan layer is new: the abstract (~80), eight `.takeaway` lines (183), tile/sub headings (188)
and four figure captions (95). That is deliberate — those words are the ones a scanning reader
actually reads.

Cuts made, per the previous author's own priority list: the schemas paragraph in §03 was
compressed, §08's second paragraph became two short tiles, and the USDZ closer in §07 became a
one-line fact tile rather than a sentence.

## Where the one-sentence definition went

Top of §01, in a `.t t--quote t--w2` tile — the first thing after the `.brief`, spanning two
columns so it cannot be scrolled past:

> OpenUSD is a description of a 3D scene, and a recipe for assembling that description out of
> many separate files — without editing any of them.

Cited as "the one sentence to keep". The original buried this in the third paragraph of §01;
it is now the visual anchor of the section. §01's `.takeaway` does not repeat it — it points at
the half that is actually novel ("the merging is what separates USD from every 3D format you
have used before"), so the reader gets the definition once, sharply, rather than twice, softly.

## What changed, section by section

**Chapter opener** — new `.abstract` with one linked line per section. Every `<section>` now
carries `id="s-<slug>"` derived from its `data-label`.

**§01 What it is** (`#s-what-it-is`) — four paragraphs → a `.mosaic`: the definition quote tile,
two text tiles (half one: the description / half two: the merge), three `.t--fact` tiles for
`.usda` / `.usdc` / `.usd`, and a provenance tile. The file-extension list was a sentence
pretending to be a table; it is now three fact tiles.

**§02 The problem** (`#s-the-problem`) — the export-chain story was the single longest block in
the chapter. It is now a `.versus` with a `.pane.bad` (export tool to tool) beside a
`.pane.good` (everyone reads the same files), four bullets each. The "why not FBX or glTF"
paragraph became a text tile plus a two-item `.keys` that states the distinction flatly
(delivery format answers *how do I ship this*; USD answers *how do we keep building it*).
Robotics moved to its own tile. Figure A2 sits in the mosaic beside them.

**§03 Description** (`#s-description`) — split into what *is* in the file vs what is *not*,
side by side; the three consumers (path tracer / game engine / physics simulator) were a
sentence and are now `.keys`; schemas got its own tile.

**§04 Composition** (`#s-composition`) — `layer` and `stage` moved out of prose into a
`.ledger`, which is what that paragraph always was. The old `.grid3`/`.gc` block became mosaic
tiles (reuse / override / parallel work) so the figure can sit among them. "The stage is not a
file" and "you don't need the acronym yet" became `.note--tip` callouts. Non-destructiveness is
the `.takeaway`.

**§05 What it is not** (`#s-what-it-is-not`) — four paragraphs → four tiles, one assumption
each, exactly as briefed. Two `.t--fact` tiles carry the details that were cluttering the
prose: `usdview` inspects rather than builds, and the licence.

**§06 Four names** (`#s-four-names`) — four paragraphs → four tiles, each headed with the name
*and what kind of thing it is* ("USD — the technology", "AOUSD — the standards body"), which is
the actual lesson. Figure A4 spans two columns beneath them. Takeaway is "USD ≠ Omniverse".

**§07 Who uses it** (`#s-who-uses-it`) — restructured to the four domain icons from the visual
map. Media, robotics and manufacturing (as industrial digital twins) map straight onto the old
paragraphs; **architecture** is new, written to use `#i-domain-architecture` — separate
structural, mechanical and interior teams merging rather than copying. Games kept but demoted
to a fifth, icon-less tile since there is no games icon in the set and the point is that games
use USD in the pipeline, not at runtime. USDZ is a fact tile.

**§08 What's next** (`#s-whats-next`) — the "by the end you will be able to" paragraph was five
list items jammed into one sentence; it is now a five-item `.keys`. Cost and reference links
are two small tiles beside figure A6. The old `.endcap` became the section `.takeaway` (see
vocabulary gaps).

## Facts handled

- **Licence** — now stated as the **Tomorrow Open Source Technology License 1.0**, described as
  "Apache 2.0 with a more restrictive Section 6 on trademarks". "Modified Apache 2.0" is gone.
- **Unity** — removed from the main claim. §07 now says only that Unreal has first-class USD
  import, with a `.note note--unverified` recording that Unity's USD packages have been through
  deprecation and revival cycles and that the reader should check the current state.
- Everything else (2016 open-sourcing, AOUSD 2023 founding members, Storm as the bundled
  viewport renderer, Omniverse described generically) carried over unchanged from the original
  author's verified text.

## Originality

No NVIDIA prose was imported. Every sentence is either carried over from `05-intro-chapter.html`
(itself original to this project) or written fresh for this restructure. The two NVIDIA links in
§08 are link-outs, not reproductions. Figure captions and alt text are taken verbatim from
`04-visual-map.md`, which is this project's own file.

## Visuals — one discrepancy to flag

The brief said to keep "the four `<figure>` elements already wired into the current file" plus
one unfilled `<!-- VISUAL -->`. **`05-intro-chapter.html` contains no `<figure>` elements at
all — it has five `<!-- VISUAL -->` comments and no image references.** I resolved this by
wiring four of the five to the Piece A assets that genuinely depict them, and keeping one
comment as the declared gap:

| Section | Asset | Piece A row |
|---|---|---|
| §02 The problem | `files/usd-interchange-pipeline.png` | A2 |
| §04 Composition | `files/hero-01-core-concepts.png` | A3 |
| §06 Four names | `files/00-usd-openusd-aousd.png` | A4 |
| §08 What's next | `files/00-first-steps-route.png` | A6 |
| **§01 What it is** | **none — `<!-- VISUAL -->` kept** | — |

The §01 gap ("one composed scene, many contributing files, none of them modified") is the one
kept. No image was invented for it, and I appended a note to the comment saying no asset exists.

The fifth original comment — §03's "one `.usd` file feeding three consumers" — was **dropped**,
because the instruction was to keep exactly one and Piece A has no asset for it either. If you
would rather ship both honest gaps, re-add it; §03's mosaic has room. It is the only place I
removed a declared gap and I would prefer it back.

Captions use `.figc`; figures sit inside `.mosaic` as `<figure class="t t--fig t--w2">`.

## Vocabulary gaps and judgement calls

1. **`.endcap` and `.grid3`/`.gc` are not in VOCAB-v2.** They exist in the original file but are
   absent from both the KEEP list and the NEW list. I treated them as retired: `.grid3` became
   `.mosaic` tiles (§04), `.endcap` became the §08 `.takeaway`. If the CSS agent is still
   shipping `.endcap`, §08's closing line is the one to convert back.
2. **Tile span modifier spelling.** VOCAB-v2 writes "Span modifiers on any tile: `--w2`" without
   showing the full class. Following the `.t t--text` pattern I wrote **`t--w2`**. If the CSS
   agent implemented bare `--w2` or `w2`, this is a one-line find-and-replace — flagging it
   because it is the only name in the file I had to infer.
3. **Icon class.** Used `<svg class="ic" aria-hidden="true"><use href="#i-…"/></svg>` per the
   brief. Note `04-visual-map.md` uses `class="ico"` and `href="files/img/04-icons.svg#i-…"`.
   I followed the brief, not the map, on both counts — the sprite is assumed inlined.
4. **A fifth industry tile.** §07 has five tiles for four icons. The brief asked for a four-tile
   grid with the four domain icons; games had to go somewhere, and dropping it would lose the
   most-asked question in the section. It sits as an icon-less fifth tile.

## Verification pass — outcomes

Re-read the output against the five required checks.

- **(a) Any block over ~70 words?** No. Scripted check over every `<p>`, `<li>`, `<h4>` and
  `<figcaption>`: the longest is 55 words. Nothing exceeded even a 60-word threshold. Longest
  runs are the §05 tiles at ~45 words.
- **(b) Does "prim" appear anywhere?** No. Case-insensitive regex for `prim` over the whole
  file: **0 matches** — including as a substring, so no "primary"/"primitive" leaks either. The
  discipline holds. `layer`, `stage`, `opinion`, `schema` and `digital twin` are still each
  defined against something outside USD, so no circular definitions were introduced.
- **(c) Every section has an id, a scannable opener, and a takeaway?** Yes. 8 sections, 8 ids,
  8 `.brief` openers, 8 `.takeaway` (one per section, none doubled). Every section keeps its
  `<section class="sect" data-label="…">` and its `.shead` with `.n` / `h2` / `.mins`, so the
  progress rail is unaffected. Section numbers, labels and minute estimates are unchanged.
- **(d) Does the abstract link every section correctly?** Yes. The eight `href="#s-…"` values
  match the eight `id` values exactly, in order, one-to-one.
- **(e) Are all image paths `files/…`?** Yes. Four `src` values, all `files/<name>`, none with
  an `img/` segment. All four carry alt text, `loading="lazy"` and the inline width/height
  style.

No failures found that needed fixing after the pass.
