# 05 — Intro chapter: notes

Fragment: `05-intro-chapter.html`. Sections only, no wrapper, no styles. Markup copied from
`content/spine-v2.html` conventions: `.sect[data-label]` + `.shead` (`.n` / `h2` / `.mins`),
`.brief` cards, `.grid3`/`.gc`, `.endcap`, `code`, plain `<p>`.

## The one-sentence definition

> **OpenUSD is an open-source way to write down what is in a 3D scene — plus a set of rules for
> merging many of those written-down scenes into one, without editing any of the originals.**

Restated at the end of section 01 in a shorter, more repeatable form:
*"USD is a description of a scene, and a recipe for assembling that description out of many
separate files."* The intentional repetition is there so a first-time reader can say it back.

## Section list

| # | Rail label | Heading | Est. |
|---|---|---|---|
| 01 | What it is | What OpenUSD is | 2 min |
| 02 | The problem | The problem it solves | 3 min |
| 03 | Description | Idea one: it describes, it does not draw | 2 min |
| 04 | Composition | Idea two: many files, one scene | 3 min |
| 05 | What it is not | What OpenUSD is not | 2 min |
| 06 | Four names | USD, OpenUSD, AOUSD, Omniverse | 2 min |
| 07 | Who uses it | Who uses it, and for what | 2 min |
| 08 | What's next | What you can do with it today | 1 min |

Total ~17 min. Rail labels are all short enough for the vertical `.seg span`.

Note: the spine prototype currently gives Chapter 1 (Orientation) 5 sections and ~14 min. This
fragment is 8 sections / ~17 min on its own, before the install guide another agent is writing.
If Chapter 1 needs to stay small, the natural split is **01–04 as "What OpenUSD is"** and
**05–08 as "Names, users, and what's next"**, or fold 05+06 together.

## Length

~1,530 words of running prose (paragraphs and `.brief` cards); ~1,700 counting headings, card
text and the endcap. That is over the 900–1,400 guide. I cut two full passes to get here; the
remaining excess is spread evenly and every section is now at or under ~215 words. If you want
it strictly under 1,400, the cheapest cuts in priority order are: the `USDZ` closer in 07 (~28
words), the schemas paragraph in 03 (~50), and the second paragraph of 08 (~45) — none are load
bearing.

## Visual placeholders

Five `<!-- VISUAL: ... -->` comments, in sections 01, 02, 03, 04, 06. No image files referenced.
The two that matter most for comprehension are the composition diagram in 04 (layers stacking,
strongest opinion winning) and the export-chain-vs-shared-layers comparison in 02.

## External links used

| URL | Where | What it supports |
|---|---|---|
| https://www.khronos.org/gltf/ | §02 | glTF as a Khronos delivery format, for the "why not glTF" contrast |
| https://github.com/PixarAnimationStudios/OpenUSD | §05 | OpenUSD is Pixar-authored and developed in the open — supports "not an NVIDIA product" |
| https://aousd.org/ | §06 | The Alliance for OpenUSD itself |
| https://openusd.org/release/index.html | §08 | Canonical spec and API reference, link-out instead of reproducing detail |
| https://docs.nvidia.com/learn-openusd/latest/index.html | §08 | NVIDIA's free browser-based learning path |

Deliberately **not** linked: any `docs.omniverse.nvidia.com` page whose content I paraphrased.
Facts from those pages are used; nothing is quoted, and the reader is sent to canonical
openusd.org / aousd.org for detail wherever possible.

## Facts to double-check

1. **Unity's USD support.** I wrote that "both Unreal and Unity can bring USD scenes in." Unreal's
   USD Stage support is solid and current. Unity's USD package has been through deprecation and
   revival cycles; I am not confident about its status as of 2026. Consider softening to "Unreal
   has first-class USD import, and Unity has had USD packages" or dropping Unity.
2. **"Modified Apache 2.0 licence."** OpenUSD ships under Apache 2.0 with Pixar's modifications
   (trademark/attribution). I am fairly confident but have not read the current LICENSE file.
   Worth a 30-second check against the repo before publishing.
3. **Omniverse's current shape.** I describe Omniverse as "NVIDIA's platform of applications and
   SDKs built on top of OpenUSD." NVIDIA has repositioned parts of Omniverse repeatedly; the
   sentence is deliberately generic, but check it still reads as current.
4. **AOUSD membership.** The five named (Pixar, Adobe, Apple, Autodesk, NVIDIA) are the founding
   members and I present them as such. Membership is much larger now; wording says "formed... by",
   which should stay accurate, but confirm.
5. **Storm.** I call Storm "the basic viewport renderer that ships with USD." Accurate as far as I
   know (Hydra's bundled rasterizing render delegate), but I simplified past Hydra deliberately —
   Hydra is never named in this chapter. Confirm that simplification is acceptable to you.
6. **"Pixar open-sourced it in 2016"** and **"AOUSD formed in 2023 under the Linux Foundation's
   Joint Development Foundation"** — both stated in the reference material and consistent with my
   own knowledge. Low risk.

## Verification pass

I re-read the finished draft hunting for the four failure modes and fixed what I found:

- **Circular definitions:** none. Every USD term is defined against something outside USD —
  *layer* = one USD file, *stage* = the merged scene you get after following a layer's pointers,
  *opinion* = one claim about one value, *schema* = a named bundle of properties, *digital twin* =
  a live 3D model of a real facility. The stage↔prim circularity the site suffers from is avoided
  outright: **the word "prim" never appears in this chapter.** Neither does LIVRPS, arc, sublayer,
  variant set, or any composition machinery beyond "there is a fixed priority order."
- **Terms used before definition:** checked in reading order. `layer` and `stage` are introduced
  in §04, and neither appears earlier. `composition` is introduced in its own `.brief` in §04.
  `Isaac Sim` is named in §05 and characterised in §07 — acceptable, but flag if you disagree.
- **Marketing register:** removed. No "powerful", "revolutionary", "seamless", "unlock",
  "industry-leading". Claims are followed by a concrete instance (a car through five tools; a
  chair referenced two hundred times; a robot in twenty environments).
- **Source echo:** I read `00-start-here.md` and `01-core-concepts.md` for facts, then wrote from
  scratch. No sentence, clause, table row, or list ordering is carried over. The framings that
  could have been lifted — the FAQ's USD/OpenUSD/AOUSD split, the "silos of data" pipeline story,
  the composition chapter's opinion example — are all rebuilt with different structure, different
  examples, and different wording. The only overlap with source text is unavoidable proper nouns
  and the "radius is 2" style of example, which I re-cast as a ball radius in a sentence of my own
  construction.

**Originality statement:** every sentence in `05-intro-chapter.html` was written for this site.
Nothing was reproduced from NVIDIA documentation or any other source. Facts were taken from the
reference material and from my own knowledge of OpenUSD; expression is original throughout.
