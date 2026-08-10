# NV-OpenUSD — OpenUSD & NVIDIA Omniverse Learning Portal

Two static, self-contained learning sites for **OpenUSD** and **NVIDIA
Omniverse**, reorganized from NVIDIA's documentation. No build step and no
server required.

| | Live | Source |
|---|---|---|
| **First Steps in OpenUSD** (current) | [`/`](https://owllaxe.github.io/NV-OpenUSD/) | `index.html` + `files/` |
| **v13 learning portal** (previous) | [`/v13/`](https://owllaxe.github.io/NV-OpenUSD/v13/) | `v13/` |

---

## First Steps in OpenUSD — the current site

A single-page reader covering twelve chapters in dependency order, so each one
only uses words an earlier one introduced.

- **12 chapters · 107 sections · ~4.2 h**, plus a standalone guide to building
  your own USD Composer from NVIDIA's Kit App Template.
- **146 authored diagrams** as inline SVG, themed from the same palette tokens
  as the page, plus 28 diagram assets carried over from the reference set.
- **Scan layer** — every chapter opens with a one-screen map of its sections,
  and a section rail tracks reading position.
- **Opening sequence** — a WebGL shader intro that respects
  `prefers-reduced-motion`, skips on any interaction, plays once per tab, and
  degrades to nothing if WebGL is unavailable.

### Structure

```
index.html          the whole site — all 12 chapters in one document
files/              37 assets: 6 stylesheets, 4 scripts, 27 diagrams
.nojekyll           serve the tree verbatim, no Jekyll processing
```

Everything is plain HTML, CSS and vanilla JS. There is no framework, no
bundler, and no dependency to install.

### Known gaps

Honest list of what is not finished:

- **Search is a stub.** The field in the menu accepts input but has no handler.
- **Deep links do not resolve.** There is no `hashchange` handling, so
  `#s-2-composition` will not open its chapter.
- The chapter counter reads "of 13" because the standalone Composer guide is
  stored alongside the twelve chapters.
- The 28 carried-over diagram assets use a cooler palette than the 146 authored
  ones.

---

## v13 learning portal — the previous site

Still fully live at [`/v13/`](https://owllaxe.github.io/NV-OpenUSD/v13/), with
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
