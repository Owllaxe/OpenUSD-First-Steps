# 04 — Visual map

One visual per teaching point. Every asset path below was opened and looked at,
not matched on filename. Icons live in `parts/04-icons.svg` and are used as
`<svg class="ico"><use href="files/img/04-icons.svg#i-name"></use></svg>`
(sprite ships alongside the images; adjust the path if the build puts it elsewhere).

Placement vocabulary: `figure-beside-text` · `wide band` · `sticky visual` ·
`inline icon` · `card`.

Legend: **A** = existing asset · **I** = icon I authored · **G** = gap, see the
Gaps section at the end.

---

## Piece A — Introduction: "what OpenUSD actually is"

| # | Point it illustrates | Kind | Asset / icon | Caption (for a newcomer) | Placement | Alt text |
|---|---|---|---|---|---|---|
| A1 | Page opener — "you are at the start of a route" | A | `files/img/hero-00-start-here.png` | You are standing at the front of the catalogue; the route runs left to right through the whole site. | wide band (masthead of the page) | A card-catalogue cabinet with one drawer open, and a line leaving it that runs past a compass and off to the right, ticked T0, T1, T2. |
| A2 | **OpenUSD is an interchange format, not another file format** — one scene description that travels between tools instead of a chain of lossy exports | A | `files/img/usd-interchange-pipeline.png` | Without OpenUSD, each tool exports to the next and loses something; with it, every tool reads and writes the same `.usd` in the middle. | wide band | Top: five tools chained left to right, each hand-off marked by a torn file. Bottom: the same five tools all connected two-way to a single `.usd` file at the centre, nothing torn. |
| A3 | **It is also a composition engine** — a scene is many layers stacked, and the strongest layer's opinion is the one you see | A | `files/img/hero-01-core-concepts.png` | Four layers sit one above another; only the highlighted layer's statement reaches the objects on the ground. | wide band | Four stacked flat planes; the second from the top is filled solid and a line drops from it to a sphere below, whose outline matches it. Lines from the other planes fade out before arriving. |
| A4 | **USD vs OpenUSD vs AOUSD** — three names for three different *kinds* of thing | A | `files/img/00-usd-openusd-aousd.png` | USD is the technology, OpenUSD is the open-source project it was released as in 2016, and AOUSD is the body that has standardised it since 2023. | wide band | Three panels: a gear-and-layers emblem labelled the technology; the same emblem inside an opened crate labelled the open-source project, 2016; a round table with five seats labelled the governing body, 2023. An arrow runs technology to project; a second arcs back from the table over both. |
| A5 | **Who uses it** — media, robotics, manufacturing, architecture | I | `#i-domain-media`, `#i-domain-robotics`, `#i-domain-manufacturing`, `#i-domain-architecture` | Four industries that ship OpenUSD in production, one icon each. | card (four-up row, icon at the top of each card) | Film strip · robot arm with a two-pronged gripper · gear above a conveyor line · house above a floor line. |
| A6 | **Where to get OpenUSD and where to ask** — courses, source/binaries/`usd-core`, API reference, community | A | `files/img/00-first-steps-route.png` | The four places to go next, in the order most people use them: free browser courses, then a build of OpenUSD, then the API reference, then the community. | wide band | A route line with four stops: a browser window of course rows (marked as the recommended start), three file cards labelled source, binaries and usd-core, an open book tagged Usd.Stage, and three figures round a speech bubble, ending at a certification seal. |
| A7 | **Where this site takes you** — shared trunk, then a fork | A | `files/img/learning-path-tiers.svg` | Everyone walks the same four tiers, then the path forks into authoring or robotics. | figure-beside-text | Five tiers left to right — orientation, core concepts, working with data, tools — then two branches, Composer authoring and robotics, with a reference layer running underneath all of them. |

---

## Chapter 2 · §01 — "The whole data model is five nouns"

| # | Point it illustrates | Kind | Asset / icon | Caption | Placement | Alt text |
|---|---|---|---|---|---|---|
| 1.1 | Brief — "OpenUSD's entire data model is five nouns" | **G** | **gap G1** | — | wide band | — |
| 1.2 | Card 1 — **Stage**: the scene you have open | I | `#i-stage` | — (icon sits in the card head, next to the word) | inline icon | A framed scene holding a sphere and a cube on a ground line. |
| 1.3 | Card 2 — **Prim**: one object | I | `#i-prim` | — | inline icon | A single cube: one object. |
| 1.4 | Card 3 — **Property**: a named value on a prim | I | `#i-property` | — | inline icon | A luggage tag with a hole: a name attached to a value. |
| 1.5 | Card 4 — **Layer**: one USD file, and layers stack | I | `#i-layer` | — | inline icon | Three flat planes stacked one above another. |
| 1.6 | Card 5 — **Opinion**: a single statement, strongest wins | I | `#i-opinion` | — | inline icon | A speech bubble containing two lines of statement. |
| 1.7 | Closing paragraph — "everything else is one of these five seen from another angle; ask which of the five it belongs to first" | A | `files/img/data-model-containment.svg` | Three of the five nest inside each other: a stage holds prims, and each prim holds properties. | figure-beside-text | Left: a stage box containing three prims indented as a tree — /World, /World/Car, /World/Car/Wheel — each tagged with its type. Right: the Wheel prim opened up, listing four properties with their value types, one of them a relationship pointing at a material. |

> Honesty note for 1.7: this asset covers Stage, Prim and Property only. The caption
> must say "three of the five" — do not caption it as all five.

---

## Chapter 2 · §02 — Stage

| # | Point | Kind | Asset / icon | Caption | Placement | Alt text |
|---|---|---|---|---|---|---|
| 2.1 | Brief + first paragraph — **a stage is not a file; it is the result of composing files** | A | `files/img/01-stage-composes-layers.png` | Three separate USD files go in; one live scene comes out — that scene is the stage. | wide band | Three file cards labelled geometry.usd, materials.usd and lighting.usd, with arrows converging into a single framed scene containing a cube, a sphere and a light, over the strip "open, edit, save". |
| 2.2 | Capability 1 — **loading and saving** (`Usd.Stage.Open`) | I | `#i-open-save` | — | inline icon (table row + prose list) | An open folder with an arrow pointing down into it. |
| 2.3 | Capability 2 — **reach a prim** (`GetPrimAtPath`) | I | `#i-get-prim` | — | inline icon | A crosshair centred on a single node. |
| 2.4 | Capability 3 — **walk the graph** (`Traverse()`) | I | `#i-traverse` | — | inline icon | Three progressively indented rows with an arrow running downward beside them. |
| 2.5 | Capability 4 — **edit through a chosen layer** (`GetEditTarget`) | I | `#i-edit-target` | — | inline icon | A pencil aimed at one plane in a stack of three. |

---

## Chapter 2 · §03 — Prim

| # | Point | Kind | Asset / icon | Caption | Placement | Alt text |
|---|---|---|---|---|---|---|
| 3.1 | Brief + the `/World/Characters/CharacterA` pane — **a path is the names of all its ancestors** | A | `files/img/01-prim-path-anatomy.png` | Every slash-separated piece of the path is one step down the tree — the string and the hierarchy are the same thing. | wide band (replaces or sits above the ASCII pane) | The path /World/Characters/CharacterA written large with each name boxed, and a leader line dropping from each box to the matching node in the tree below, which hangs from a root node marked with a slash. Two grey siblings show the tree is bigger than this one path. |
| 3.2 | Paragraph — **"rename an ancestor and every descendant's path changes with it"** | **G** | **gap G2** | — | figure-beside-text | — |

---

## Chapter 2 · §04 — Pseudo-root

| # | Point | Kind | Asset / icon | Caption | Placement | Alt text |
|---|---|---|---|---|---|---|
| 4.1 | Brief — **one hidden top prim at `/` makes the scene one tree instead of several** | A | `files/img/01-pseudo-root-tree-vs-forest.png` | Without a shared top node you have separate trees and no single address for anything; the pseudo-root gives all of them one trunk. | figure-beside-text (900×540) | Left: three small trees floating apart with a question mark in the gap. Right: the same three trees all hanging from one highlighted node labelled with a slash, over the line "every path starts at /". |
| 4.2 | Paragraph — **usdview shows it as *root*; USD Composer hides it but still walks through it** | I | `#i-hidden-root` | — | inline icon (at the head of the paragraph) | A top node struck through, with its two children still visible below it — present but not shown. |

---

## Chapter 2 · §05 — Composition

| # | Point | Kind | Asset / icon | Caption | Placement | Alt text |
|---|---|---|---|---|---|---|
| 5.1 | Flag box — **"authored to fill a gap"** | I | `#i-gap-flag` | — | inline icon (inside the flag box, before the label) | A flag whose middle is missing — a hole in the source material. |
| 5.2 | Brief — **many layers, each with opinions; when they conflict one ordering decides who wins, and the loser is discarded rather than averaged** | A | `files/img/01-opinion-value-resolution.png` | Two layers disagree about the ball's radius; the stronger one wins outright and the value is never split down the middle. | wide band | Two layer cards, one saying radius = 2 and the other radius = 5. The first runs a solid line through a junction marked LIVRPS and out to a ball with its radius drawn as 2; the second's line stops dead at the junction with a cross. A boxed "3.5" below is struck out — the average that never happens. |
| 5.3 | The hint + card row — **there are exactly six arcs, and they differ in where they pull data from and whether they stay live** | A | `files/img/composition-arcs-overview.svg` | The six ways data can arrive at one prim, with the solid ones baked in at reference time and the dashed ones staying live. | sticky visual (pinned beside the six-card scroller) | A prim at the centre with six labelled connections arriving: sublayers, inherits, specializes, references, payloads and variants, each tagged with where it composes from, solid for encapsulated and dashed for live. |
| 5.4 | Card **L — Local** | I | `#i-arc-local` | — | inline icon | A single plane with a mark on it: the opinion is right here. |
| 5.5 | Card **I — Inherits** | I | `#i-arc-inherits` | — | inline icon | One node above, three nodes below, all fed from it. |
| 5.6 | Card **V — VariantSet** | I | `#i-arc-variant` | — | inline icon | A dial with three marked positions and the pointer on one. |
| 5.7 | Card **R — References** | I | `#i-arc-reference` | — | inline icon | An arrow arriving into a box from outside it. |
| 5.8 | Card **P — Payload** | I | `#i-arc-payload` | — | inline icon | A box with a dashed interior and an arrow waiting to load into it. |
| 5.9 | Card **S — Specializes** | I | `#i-arc-specializes` | — | inline icon | A solid plate above a dashed plate, with the arrow running down to the weaker one. |
| 5.10 | Paragraph — **read the first letters downward and you get LIVRPS, the strength order** | A | `files/img/livrps-strength-order.svg` | The six arcs listed strongest first; the first opinion found going down this list is the one you see. | figure-beside-text | Six stacked bars labelled Local, Inherits, Variants, References, Payloads and Specializes, shaded from dark at the top to pale at the bottom, with an arrow beside them running from strong to weak. |
| 5.11 | Q&A — **"Why did my edit not show up?"** | I | `#i-blocked-edit` | — | inline icon (in the `<summary>`) | A pencil with a line struck through it: the edit was made but something stronger overrode it. |
| 5.12 | Q&A — **"Reference or payload?"** — same behaviour, but a payload can stay unloaded | A | `files/img/reference-payload-pattern.svg` | A light interface layer is always loaded, while the heavy contents behind it come in only when you ask for them. | figure-beside-text (inside the disclosure) | A downstream scene referencing a small interface file that carries only kind, variants and extents; behind it a dashed payload link to a separate heavy geometry file loaded on demand. |
| 5.13 | Q&A — **"Inherits or specializes?"** — inherits is strong and broadcasts, specializes is always weakest | A | `files/img/composition-arcs-comparison.svg` | Side by side: inherits broadcasts an edit to everything under it, while specializes only supplies a default that anything else can beat. | figure-beside-text (inside the disclosure) | A four-row table comparing references, payloads, inherits and specializes on what they compose from, whether they stay live, their LIVRPS strength, and their typical use — inherits marked strong and broadcast, specializes marked weakest and defeatable. |
| 5.14 | Q&A — **"Where does this bite me later?"** | I | `#i-later-chapters` | — | inline icon (in the `<summary>`) | A stack of pages with an arrow pointing forward: this returns in later chapters. |

---

## Chapter 2 · §06 — Model kind

| # | Point | Kind | Asset / icon | Caption | Placement | Alt text |
|---|---|---|---|---|---|---|
| 6.1 | Brief — **kind is metadata saying what role a prim plays, and the four kinds nest** | A | `files/img/model-kind-hierarchy.svg` | The four kinds in the order they nest, worked through one car. | figure-beside-text | Four nested levels: Assembly (a car, a model made of other models), Group (the suspension, an organising container), Component (the wheel assembly, a leaf model, four of them), Subcomponent (the wheel, a notable sub-part). |
| 6.2 | Card — **`component`**, a leaf model | I | `#i-kind-component` | — | inline icon | One closed block with a single core: a model that stands alone. |
| 6.3 | Card — **`assembly`**, built from other models | I | `#i-kind-assembly` | — | inline icon | A large frame holding three smaller blocks. |
| 6.4 | Card — **`group`**, organising container | I | `#i-kind-group` | — | inline icon | A folder: it organises, it is not itself a thing. |
| 6.5 | Card — **`subcomponent`**, a part inside a component | I | `#i-kind-subcomponent` | — | inline icon | A small block held between two brackets: a named part inside something larger. |
| 6.6 | Disclosure — **"selecting by kind is what makes *select the whole car* work instead of picking one bolt"** | A | `files/img/01-kind-select-modes.png` | The same click on the same wheel selects a different ancestor depending on which kind the select mode is set to. | wide band (inside the disclosure) | Four identical four-level trees — Car, Suspension, WheelAssembly, Wheel — each with the same cursor on the bottom node, but a different node highlighted in each: Car under assembly mode, Suspension under group, WheelAssembly under component, Wheel under subcomponent. |

---

## Chapter 2 · §07 — Variant set

| # | Point | Kind | Asset / icon | Caption | Placement | Alt text |
|---|---|---|---|---|---|---|
| 7.1 | Brief — **a variant set is a named switch with named positions, carried on the prim** | A | `files/img/01-variant-set-switch.png` | The variant set is the switch's name and the variant is the position it points at; changing the position swaps what the prim is. | wide band | A prim card labelled /World/Car carrying a dial under the bracket "variantSet material", with three positions red, blue and green and the pointer on blue. To the right, three cars stacked; only the middle one is drawn solid, linked back to the pointer. |
| 7.2 | Paragraph — **"anyone referencing that asset inherits the choice, and can override it without touching the original file"** | **G** | **gap G3** | — | figure-beside-text | — |

---

## Chapter 2 · §08 — Units

| # | Point | Kind | Asset / icon | Caption | Placement | Alt text |
|---|---|---|---|---|---|---|
| 8.1 | Brief first half + the three numeric cards — **each file records its own `metersPerUnit`, and these are the values you actually meet** | A | `files/img/01-mpu-scale-ruler.png` | Every common unit expressed as a multiple of one metre, so you can see how far apart centimetres and metres really are. | figure-beside-text (beside the value cards) | Seven flags on one logarithmic ruler — millimetre 0.001, centimetre 0.01, inch 0.0254, foot 0.3048, metre 1 (highlighted as the baseline), kilometre 1000, mile 1609.34 — with a bracket from centimetre to metre marked ×100. |
| 8.2 | Card — **`Z / Y` upAxis, also recorded per file** | I | `#i-up-axis` | — | inline icon | Two axis arrows meeting at a corner: which way is up is also written into the file. |
| 8.3 | Brief second half + closing paragraph — **USD does not auto-rescale on reference; Isaac Sim expects `1.0`, Composer authors `0.01`, and that is the 100× bug** | A | `files/img/units-mpu-mismatch.svg` | Reference a metres asset into a centimetres stage and nothing rescales it — you get an object 100 times the wrong size until something corrects it. | wide band | Top: a six-metre asset referenced into a centimetre stage arrives as six centimetres, marked 100× wrong. Bottom: the same reference passed through a Metrics Assembler, which applies the correction and shows six metres. |

---

## Chapter 2 · §09 — Prim types & schemas

| # | Point | Kind | Asset / icon | Caption | Placement | Alt text |
|---|---|---|---|---|---|---|
| 9.1 | Brief — **a prim has a type saying what it *is* — `Mesh`, `Xform`, `Scope`** | A | `files/img/01-xform-vs-scope.png` | The two grouping types compared: an Xform moves everything under it, a Scope only tidies. | figure-beside-text (margin figure, 480×360) | Top: a parent with two children and a move arrow at its origin, plus a ghost of all three shifted together. Bottom: the same parent and children drawn as a plain folder with no arrow, noted "no transform". |
| 9.2 | Disclosure — **typed vs applied: one type, any number of applied schemas** | A | `files/img/typed-vs-api-schemas.svg` | A prim has exactly one type, and then any number of applied schemas bolted on to add physics, mass, material binding and so on. | figure-beside-text (inside the disclosure) | One prim, /World/Ball, with a single typed schema (Sphere) marked "exactly one", and three applied API schemas beside it — rigid body, mass and material binding — marked "zero or more". |
| 9.3 | Endcap — **chapter complete, continue to Chapter 3** | I | `#i-next-chapter` | — | inline icon (on the continue button) | An arrow forward inside a circle. |

---

## Piece B — Installation guide: building your own USD Composer-like app from the Kit App Template

| # | Point | Kind | Asset / icon | Caption | Placement | Alt text |
|---|---|---|---|---|---|---|
| B1 | **Decide what you actually want before you install anything** — scripting, inspecting, or authoring visually | A | `files/img/install-first-launch-paths.svg` | Three goals, three different installs — pick yours before you download anything. | figure-beside-text | Three columns from the question "what do you want to do?": script or use the API leads to pip install usd-core and importing from pxr; inspect a stage leads to pre-built OpenUSD binaries and launching usdview; author visually leads to installing and launching USD Composer. A note points at the requirements chapter for GPU and driver. |
| B2 | **Prerequisite — an RTX-class GPU** | I | `#i-gpu` | — | inline icon (prerequisites checklist) | A graphics card with a fan and an edge connector. |
| B3 | **Prerequisite — a supported driver branch** | I | `#i-driver` | — | inline icon | A chip with an arrow pointing down into it: software installed onto hardware. |
| B4 | **Prerequisite — disk space for the build** | I | `#i-disk` | — | inline icon | A stack of disks. |
| B5 | **Step — clone the Kit App Template repository** | I | `#i-clone-repo` | — | inline icon (numbered step) | A branch splitting off a line and rejoining: a copy of a repository. |
| B6 | **Step — run the repo tool to fetch dependencies and build** | I | `#i-build` | — | inline icon | A wrench: the setup and build tooling. |
| B7 | **Step — choose which app template you are starting from** (base editor vs Composer-like vs viewer) | **G** | **gap G4** | — | figure-beside-text | — |
| B8 | **Step — launch the built app** | I | `#i-launch` | — | inline icon | A play control inside an application window. |
| B9 | **What you actually get on first launch** | **G** | **gap G6** | — | wide band | — |
| B10 | **Your app is a `.kit` file listing the extensions it enables** — this is the part that makes it *yours* | **G** | **gap G5** | — | figure-beside-text | — |
| B11 | **Step — package the app so someone else can run it** | I | `#i-package` | — | inline icon | A sealed shipping crate. |

---

## Gaps — what still needs drawing

Seven. Each has a one-line brief, a size, and why an icon would be dishonest.

**G1 — `01-five-nouns-map.png` · wide, 1200 × 500 · Chapter 2 §01 brief**
Draw all five nouns in one picture and show how they connect: two layer files
each holding an opinion, feeding a stage, which contains a tree of prims, one
of which is opened to show its properties — five labelled zones, one image.
*Why not an icon:* the point is the relationship between the five, not the five
individually; five separate icons is exactly the alphabetical-glossary problem
the section exists to fix. This is the frame the whole chapter hangs on.
Nearest existing asset, `data-model-containment.svg`, covers only three of five.

**G2 — `01-path-rename-cascade.png` · inline, 900 × 420 · Chapter 2 §03**
Before/after pair: the same four-node tree, with one ancestor renamed, and every
descendant path underneath rewritten — the changed portion of each path string
picked out.
*Why not an icon:* it is a consequence over time (before → after) across several
strings at once. A static 24 px mark cannot say "and everything below it changed too".

**G3 — `01-variant-override-downstream.png` · wide, 1200 × 500 · Chapter 2 §07**
Two files side by side: the asset file defines a variant set with `red` selected;
a downstream scene file contains only a two-line `over` flipping the selection to
`blue`; an arrow shows the downstream choice winning while the asset file is
visibly untouched.
*Why not an icon:* the whole lesson is "the original file is not modified", which
requires showing two files and which one changed. An icon can only show a switch,
and `01-variant-set-switch.png` already does that.

**G4 — `kit-app-template-choice.svg` · inline, 900 × 420 · Install §B7**
Three template cards side by side — base editor, Composer-like authoring app,
lightweight viewer — each listing what it ships with enabled and what you would
have to add, with one marked as the right start for a Composer-like app.
*Why not an icon:* it is a comparison of what each option contains. Three
near-identical window icons would carry none of the deciding information.

**G5 — `kit-file-anatomy.png` · inline, 900 × 540 · Install §B10**
The `01-usda-anatomy.png` treatment applied to a `.kit` file: one short excerpt
set large, with the app name, version, and the `[dependencies]` extension list
each boxed and labelled — "this line is what makes it your app, not the template's".
*Why not an icon:* it teaches how to read a specific piece of syntax; icons
cannot contain text and this point *is* text.

**G6 — screenshot: the built app on first launch · wide, 1600 × 900 · Install §B9**
Not a drawing — an actual screenshot of the template app running, with the
viewport, stage tree and property panel called out. Must be captured on a real
machine and captioned with the template version and date.
*Why not an icon, and why not a diagram:* the reader's only way to know the
install worked is to recognise what they are looking at. A stylised diagram of a
UI would be a fabricated screenshot, which this site should not ship.

**G7 (soft) — `00-layers-compose.png` · wide, 1200 × 500 · Intro §A3**
A labelled version of the layering idea for absolute beginners: three named
layer files, the same property authored in two of them, and an arrow showing
which value reaches the scene.
*Why it is soft:* `hero-01-core-concepts.png` is currently mapped here and does
genuinely depict a winning opinion — but it carries no labels at all, because it
was drawn as a decorative section banner. It works with a strong caption; it
would work better as a real diagram. Lower priority than G1–G6.
