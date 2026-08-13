# 04 — Visual notes

What I opened, what I rejected, what is wrong with the assets themselves, and
whether Chapter 2 is now visually complete.

I viewed 23 of the 43 staged assets directly (every PNG plausibly relevant, plus
every SVG's full text content). Nothing below is a filename guess.

---

## 1. Assets inspected and REJECTED — do not re-try these

**`files/img/01-usda-anatomy.png`** — a genuinely good diagram: one `.usda` line,
`def Xform "Car" (references = @./car_body.usd@)`, with four tokens boxed and
labelled (specifier / typed schema / prim name / asset path). It has **no home in
Chapter 2 as written.** The only USDA in the chapter is §07's `over "Chair"
(variants = {...})`, which is a different specifier making a different point, and
§09's brief names types but never shows syntax. Mapping it to §07 would be
teaching `def` next to a snippet about `over`. Reserve for Chapter 3, Chapter 5,
or a future "reading `.usda`" sidebar.

**`files/img/01-purpose-render-proxy-guide.png`** — four panels of the same teapot
under `default` / `render` / `proxy` / `guide`. Correct and clear, but Chapter 2
never mentions `purpose`. Belongs in a performance or prim-types chapter.

**`files/img/01-geomsubset-regions.png`** — per-region face sets on a car body.
Chapter 2 has no primvars/materials content at all. Not this chapter.

**`files/img/00-asset-protection-layers.png`** and
**`files/img/00-restricted-layer-access.png`** — both accurate to their specs
(nested protection wrappers around an unprotected `.usd`; an `ArResolver` gating
one restricted layer). Both are answers to encryption/access FAQ questions. The
introduction as briefed ("what OpenUSD actually is") does not raise access
control, and pulling a DRM diagram into a beginner's first page would land as a
warning rather than an explanation. Rejected for the intro; keep for a legal /
pipeline chapter.

**`files/img/hero-08-setup-legal.png`** — a clipboard with ticks, a sealed
certificate and a keyboard. It is a *legal and requirements* banner, not an
install banner: the certificate seal reads as licensing. Rejected for the
installation guide, which needs a build/tooling image, not a compliance one.

**`files/img/interpolation-modes.svg`**, **`materials-pipeline.svg`**,
**`format-to-usd-mapping-flow.svg`**, **`model-structure-patterns.svg`**,
**`robot-asset-structure.svg`**, **`robotics-tracks-map.svg`**,
**`ros-omnigraph-nodes.svg`**, **`usdview-quickstart-flow.svg`** — all inspected,
all sound, none touch a Chapter 2, intro, or Kit-App-Template teaching point.
`model-structure-patterns.svg` (aggregate / atomic / package / selector models)
was the closest near-miss for §06 Model kind, but those are *asset-structure
patterns*, not the four `kind` values the section teaches — mapping it there
would introduce four new terms the section never defines. Rejected deliberately.

**`files/img/hero-02..hero-07`** — chapter banners for other chapters. Not
inspected in detail; out of scope.

---

## 2. Assets whose content needs a caveat

**`files/img/00-usd-openusd-aousd.png` — has a rendering defect.** The three panel
labels along the top run into each other and into the dashed "standardizes"
arrow: "OpenUSD — the open-source project" is overstruck by the arrow and by the
neighbouring caption, and the word "standardizes" collides with the panel label
beneath it. The three panels themselves are correct and readable. **Ship it only
if the top strip is regenerated or cropped**, or place the three panel names in
HTML beneath the image instead of relying on the baked-in labels. This is the one
asset in my map with a real production defect.

**`files/img/01-opinion-value-resolution.png` — the "3.5" element is nearly
invisible.** The spec calls for a struck-through `3.5` (the average that never
happens) in a small box below the LIVRPS junction. It rendered as a faint box
with the numeral almost entirely hidden behind the diagonal slash. The image
still works — two opinions in, one out — but do **not** rely on that box to make
the "never averaged" point in prose; say it in the caption instead. My caption
does.

**`files/img/01-mpu-scale-ruler.png` — the `×100` bracket is unlabelled in
practice.** The bracket from centimetre to metre renders as a plain hairline
frame with `×100` well below it, reading as a stray box rather than a span. It
does not undermine the ruler, which is the point of the image.

**Palette mismatch — affects every SVG.** The nine hand-authored SVGs
(`livrps-strength-order`, `data-model-containment`, `typed-vs-api-schemas`,
`units-mpu-mismatch`, `model-kind-hierarchy`, `composition-arcs-*`,
`reference-payload-pattern`, `install-first-launch-paths`, `learning-path-tiers`)
are drawn in a cool slate/zinc palette (`#475569`, `#94a3b8`, `#27272a`,
`#71717a`) on white. The PNGs are drawn on warm-neutral ash `#F2F2F0` with
NVIDIA green `#76B900` accents. The site is warm paper `#F6F3EC` with bronze
`#8A6E2A`. **Three palettes, none of them the site's.** The SVGs are text-based
and cheap to recolour — a find/replace of the slate ramp to a bronze ramp and the
white grounds to `#F6F3EC` would bring nine assets into the design system in one
pass. The PNGs cannot be recoloured without regeneration; their ash ground is
close enough to the paper to pass, but the green accent will read as foreign next
to bronze. Someone owns this decision; it is not mine, but the chapter will look
assembled-from-parts until it is made.

**Filename vs. content — all clean.** I found no asset whose content contradicts
its filename. `01-pseudo-root-tree-vs-forest.png` is the one where I expected a
mismatch (the name suggests two ideas) and it delivers exactly what it says.

---

## 3. Coverage

- **23 points** mapped to an existing asset.
- **36 points** mapped to an icon I authored (36 symbols in `04-icons.svg`).
- **7 gaps** — 6 hard (G1–G6), 1 soft (G7).

Of the 43 staged assets, **23 are now placed**; 20 are either other chapters' or
rejected above.

---

## 4. Judgement: is Chapter 2 visually complete?

**Nearly, and the near-miss is at the top.**

Sections 02 through 09 are in good shape. Every one of them now opens on a real
diagram that was drawn for exactly that idea — stage-as-composed-result,
path-as-tree, tree-vs-forest, strongest-opinion-wins, LIVRPS, kind select modes,
the variant switch, the unit mismatch, typed vs applied. That is unusually good
coverage; the images were commissioned against these very sections and it shows.
The chapter will not feel thin.

**Section 01 is the hole, and it is the worst one.** The chapter's entire premise
is "before the glossary overwhelms you, here are five nouns" — and that promise
has no picture. The five cards get icons, which is honest but is exactly the
atomised list the section exists to replace; and the closing paragraph gets
`data-model-containment.svg`, which shows only three of the five (Layer and
Opinion are absent). A reader arrives at the chapter's framing idea and sees five
small marks and a partial diagram. **G1 is worth drawing before anything else on
this list.**

Two other real holes, both consequence-shaped rather than object-shaped:
§03's rename cascade (G2) and §07's downstream variant override (G3). Both are
the "so what" sentence of their section — the reason the concept matters — and
both are currently the only paragraph on their page without a visual.

For the two new pieces: the **introduction is well served** (five strong assets,
one icon row) with the caveat that its layering point rests on a decorative
banner rather than a labelled diagram (G7). The **installation guide is the thin
one** — it has exactly one genuinely matching asset (`install-first-launch-paths.svg`,
and even that one predates the Kit App Template and does not mention it), and its
three most load-bearing moments (which template to start from, what the running
app looks like, what a `.kit` file is) are all gaps. An install guide where the
reader never sees the thing they built is not finished. G6 in particular cannot
be solved by drawing: someone has to run the build and take the screenshot.
