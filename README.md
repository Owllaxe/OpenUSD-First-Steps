# NV-OpenUSD — OpenUSD & NVIDIA Omniverse Learning Portal

A static, self-contained learning portal for **OpenUSD** and **NVIDIA
Omniverse**, reorganized from NVIDIA's documentation into a curated,
visual-first learning site. No build step and no server required — just open
`index.html` in a browser (works over `file://`).

## Highlights
- **110 pages / 69 lessons** across Foundations, What is USD?, First Hands-On,
  Patterns, Composer, Scripting, Kit, OmniGraph, Robotics, Production, DCC
  Guides, Reference, and Installation.
- **Interactive USD Composer tour** — a large 16:9 recreation of the Composer
  desktop rendered as inline SVG; click any panel (Viewport, Stage, Property,
  Content Browser, toolbar, menu, and the Stage/Layer/Render-Settings tabs) to
  highlight it and read what it does. Keyboard-accessible with a text fallback.
- **Wide, two-column lesson layout** — on desktop each lesson pairs the reading
  column with a sticky rail carrying a visual summary diagram, an on-page nav,
  and the takeaways. Stacks to one column on mobile.
- **Page-specific diagrams** (48 unique SVGs), interactive widgets (layer stack,
  reference-vs-payload, variant switcher, prim-tree explorer, knowledge checks),
  progressive disclosure via `<details>`, and `prefers-reduced-motion` support.
- Dark-first theme (NVIDIA green on near-black) with a light toggle.

## Open it
Open `index.html` in any modern browser. Everything is local — no install.

## Repo layout
```
index.html              Home / portal front door
all-topics.html         Filterable index of every page
learning-path/          Group hubs + all 69 lessons
what-is-usd/  dcc-guides/  reference/  installation/   Section pages
assets/
  css/site.css          Design system + layout/interaction/widget layers
  js/site.js            Theme toggle, widgets, Composer UI, etc.
  diagrams/*.svg        48 diagrams (incl. the 1600x900 composer-screen.svg)
gen_composer.py         Regenerates the 16:9 Composer screen SVG
v13_render.py           Renderer: inline Composer UI + right-rail lesson layout
v13_run.py              Build entry (reuses the versioned build chain locally)
```
> The `*.py` files are the build tooling that generated this site; the site
> itself is fully static and needs none of them to run.
