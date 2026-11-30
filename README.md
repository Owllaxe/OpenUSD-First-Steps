# OpenUSD First Steps — OpenUSD & NVIDIA Omniverse Learning Portal

**English** · [简体中文](README.zh-CN.md)

Two static, self-contained learning sites for **OpenUSD** and **NVIDIA
Omniverse**, reorganized from NVIDIA's documentation. No build step and no
server required.

| | Live | Source |
|---|---|---|
| **First Steps in OpenUSD** (current) | [`/`](https://owllaxe.github.io/OpenUSD-First-Steps/) | `index.html` + `files/` |
| **First Steps in OpenUSD — 中文** (Simplified Chinese) | [`/zh/`](https://owllaxe.github.io/OpenUSD-First-Steps/zh/) | `zh/index.html` + `files/` |
| **USD Sandbox** — the interactive tool | [`/sandbox.html`](https://owllaxe.github.io/OpenUSD-First-Steps/sandbox.html) · [中文](https://owllaxe.github.io/OpenUSD-First-Steps/zh/sandbox.html) | `sandbox.html` + `files/24-*` |
| **v13 learning portal** (previous) | [`/v13/`](https://owllaxe.github.io/OpenUSD-First-Steps/v13/) | `v13/` |

---

## First Steps in OpenUSD — the current site

A single-page reader covering six chapters in dependency order, so each one
only uses words an earlier one introduced.

- **6 chapters · 33 sections · ~1.7 h**, plus a standalone guide to building
  your own USD Composer from NVIDIA's Kit App Template.
- **61 inline SVG figures** themed from the same palette tokens as the page,
  plus 7 diagram assets carried over from the reference set.
- **Scan layer** — every chapter opens with a one-screen map of its sections,
  and a section rail tracks reading position.
- **Opening sequence** — a WebGL shader intro that respects
  `prefers-reduced-motion`, skips on any interaction, plays once per tab, and
  degrades to nothing if WebGL is unavailable.

### Chinese edition

`/zh/` is the whole reader in Simplified Chinese — home, menu, rail, the
install guide and all six chapters. A toggle in the masthead and in the menu
switches language, and keeps your place when you switch mid-chapter.

- Terms are Chinese with the English in parentheses on first use, bare English
  after, so they match what usdview and Composer show on screen.
- Code, `.usda`, API names and paths are never translated.
- `src/parts-zh/GLOSSARY.md` fixes every term once.
- The five interactive tutorials and the USD Sandbox are Chinese too: the sandbox
  has its own page at `zh/sandbox.html`. Their strings live in JS, so they go
  through a `t()` lookup; the Chinese pages load `files/29-zh-*.js` dictionaries
  and the English pages load none, so English output is unchanged. The build
  fails if a dictionary is missing a string or carries a stale one.

### Structure

```
index.html          the whole site — all 6 chapters in one document
zh/index.html       the Chinese edition, built from src/parts-zh/
sandbox.html        the USD Sandbox (below) — a separate document
files/              stylesheets, scripts and diagram assets for both
src/                the sources the two pages are built from
.nojekyll           serve the tree verbatim, no Jekyll processing
```

### Type

Body prose is Source Serif 4 throughout and stays that way. Every piece of
furniture around it — section numerals, headings, standfirsts, pull quotes,
labels, captions — is Bricolage Grotesque, a variable grotesque self-hosted
from `files/bricolage-var.woff2` (131 KB, latin subset; the site makes no
network requests at runtime).

`files/27-type.css` holds that system. It began as a pilot scoped to chapter 6
and now dresses all six. Each section hangs off a fixed left spine: the
numeral, its reading-time stub and the standfirst rule in the same place every
time, the numeral alternating solid and hollow down the page. That replaced the
alternating left/centre/right section alignment in `files/22-variation.css`,
which is commented out there rather than deleted, with the reasoning written
alongside it.

`files/27-ch6-packs.css` stays scoped to chapter 6 — the asset-pack table and
its download buttons are that chapter's subject matter, not a type decision.

### Building

`index.html` and `sandbox.html` are generated, not hand-edited. Edit the part
files under `src/parts/` and rebuild:

```
python -X utf8 src/build-v4.py --deploy
python -X utf8 src/build-v4.py --deploy --lang zh
```

The second line builds `zh/index.html` from the twins in `src/parts-zh/`,
which must carry the same section ids, chapter links and icon references as
their English originals or the build stops.

That writes `index.html`, `sandbox.html` and `files/` in place — the same tree
Pages serves, so there is no copy step to forget. Without `--deploy` it writes
a flat preview tree into `src/content/` instead, with assets beside the pages
rather than under `files/`.

The build fails loudly rather than shipping a broken page: it checks that every
`files/` asset resolves, that no icon reference dangles, that no two chapters
share a section id, and that every abstract link has a target.

The reader ends at chapter 6. Chapters 7–13 — usdview, USD Composer,
performance, the two robotics chapters, samples, and setup/legal — were cut;
their part files and a snapshot of the 13-chapter `index.html` are kept in
`archive/removed-chapters-07-13/`, which is gitignored and never shipped.
`SOURCES` in `src/build-v4.py` is the list that decides what is built.

---

## USD Sandbox

A small OpenUSD authoring surface that runs in the browser, linked from the
home page, the menu, and from Chapters 2, 6 and 7 where it is relevant.

- **Author prims** — Cube, Sphere, Cylinder, Cone and Capsule as the schema
  declares them, plus `Mesh` prims that carry their own points and faces, and
  `Xform`/`Scope` for structure.
- **Manipulate them** — translate, rotate and scale gizmos in local or world
  space. Keys are `Q` select, `W` move, `R` rotate, `S` scale (`E` also
  rotates, since Composer itself binds W/E/R), plus `F` to frame and `Ctrl+D`
  to duplicate. Navigation is Composer's: Alt+LMB orbit, MMB pan, RMB look,
  wheel dolly. With Move active you can also just drag a prim along the ground
  rather than hunting for a handle.
- **Simulate the layer stack** — four layers with real disagreement in the
  sample scene. Retarget your edits, mute a layer, reorder strength, and watch
  the stage recompose. Every property names the layer that won it, and one
  click shows the whole opinion stack, losers and schema fallback included.
- **Read the result as USD** — a tab per layer plus the flattened composition,
  generated from the same specs the viewport draws, and close enough to
  `usdcat` output to paste into a real `.usda` file.
- Deleting a prim a weaker layer defined authors `active = false` instead of
  erasing it, because that is what USD actually does.

What it models: layers, strength order, `def` and `over` specs, opinion
resolution, muting, deactivation. What it deliberately does not: references,
payloads, variants, and time samples — Chapter 3 covers those, and a toy
editor would teach them badly.

Everything runs locally: raw WebGL, no libraries, no server, and the stage is
saved into your own browser.

### Sandbox source

```
sandbox.html            page shell
files/24-sandbox.css    the shell, laid out after USD Composer
files/24-sandbox-gl.js  mat4/vec3, prim geometry, renderer, colour-id picking
files/24-sandbox-usd.js layers, composition, .usda serialisation
files/24-sandbox-app.js camera, manipulators, panels, menus, keys
```

Everything is plain HTML, CSS and vanilla JS. There is no framework, no
bundler, and no dependency to install.

### Known gaps

Honest list of what is not finished:

- **Search is a stub.** The field in the menu accepts input but has no handler.
- **Deep links do not resolve.** There is no `hashchange` handling, so
  `#s-2-composition` will not open its chapter.
- The carried-over diagram assets use a cooler palette than the authored ones.
- `files/` still holds 16 assets that nothing references — leftovers from the
  reference set, harmless but shipped.

---

## v13 learning portal — the previous site

Still fully live at [`/v13/`](https://owllaxe.github.io/OpenUSD-First-Steps/v13/), with
every internal link intact.

- **110 pages / 69 lessons** across Foundations, What is USD?, First Hands-On,
  Patterns, Composer, Scripting, Kit, OmniGraph, Robotics, Production, DCC
  Guides, Reference, and Installation.
- Interactive USD Composer tour, a 16:9 recreation of the Composer interface.
- Build tooling for it lives in `v13/` (`v13_render.py`, `v13_run.py`,
  `gen_composer.py`).

---

## Provenance

A community learning project. **Not affiliated with, endorsed by, or reviewed
by NVIDIA.** NVIDIA, Omniverse and Isaac Sim are trademarks of NVIDIA
Corporation. Content was reorganized from NVIDIA's public documentation;
sections written to fill gaps the source never covered are marked as authored
in the page itself.
