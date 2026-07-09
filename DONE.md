# DONE — v13 (large 16:9 interactive Composer UI + right-rail wide layout)

Built v13 into `/v13/` (110 pages, 69 lessons). v13 answers the two latest
layout/diagram requests: the **Composer interface diagram is now a large 16:9
desktop screen** (inline SVG, full content width, clickable hotspots over each
panel), and **lessons use the horizontal space** — on screens wider than ~1100px
every lesson pairs the reading column with a sticky right rail of real learning
content, so the right side is no longer empty. `/v1`–`/v12`, `LOG.md`, and the
prior `NEXT.md` history were not modified (verified clean via git).

**Run:** `python3 v13/v13_run.py` (reuses the v12→…→v4 chain by import; fresh
files only — see the build note).

## 1 · Large 16:9 interactive Composer UI (the critical request)
- **`gen_composer.py`** generates `assets/diagrams/composer-screen.svg` at a true
  **1600×900 (16:9)** viewBox — a realistic Composer desktop screen: top menu bar
  (File/Edit/Create/Window/Layout/Help + Cache & Live Sync), a vertical toolbar,
  a **large central RTX viewport** (gradient + a sample astronaut render), the
  Stage panel (Stage/Layer/Render-Settings tabs + a monospace prim tree), the
  Property panel (Transform/Materials/Geometry), and the Content Browser. Regions
  are defined once in a `REGIONS` dict and exported as `REGIONS_PCT`.
- **Rendered + inspected with cairosvg** (1280px) — no clipped text, readable
  labels, correct spatial hierarchy. (Bug found and fixed on the first render:
  the radial-gradient had literal `%%`; corrected to `%`, re-rendered clean.)
- The `composerui` block (`v13_render.py`) now embeds that SVG **INLINE** (not an
  `<img>`), full content width via `aspect-ratio:1600/900`, with **9 transparent
  `<button>` hotspots** positioned by `REGIONS_PCT`/`TABS_PCT` (6 panel regions +
  3 Stage tabs). Clicking a hotspot highlights it (`aria-pressed`) and updates an
  `aria-live` description; large click targets; `:focus-visible` ring; native
  buttons + a `<details>` text fallback. **0 `<img>` used as the interface.**
- **Hotspot-alignment evidence:** rendered the SVG and overlaid the hotspot
  rectangles at their `REGIONS_PCT` positions — every region lands exactly on its
  panel and the three tabs sit on the Stage/Layer/Render-Settings labels (overlay
  inspected; see build note re: the artifact PNG).

## 2 · Right-rail wide lesson layout (screen real-estate fix)
- New **`build_lesson_v13`** keeps the comfortable reading measure for prose, then
  wraps the body in a `.lesson-cols` grid: **`.lesson-main` (prose) + a sticky
  `<aside class="lesson-rail">`**. The rail carries genuine learning material —
  the page-specific **visual summary** (the lesson's diagram), an **on-page
  mini-nav**, and the **takeaways** — not decorative cards.
- The lesson's diagram moved **out of the inline body into the rail** (no more
  auto-hosted `diagram-with-explainer`), so the diagram becomes the sticky
  right-side companion while wide blocks (code, tables, widgets, the Composer UI)
  fill the main column.
- **All 69 lessons** render `.lesson-cols` + a populated `.lesson-rail`; **36**
  carry a page diagram in the rail (the rest, where the diagram was intentionally
  removed in v12 to break reuse, keep on-page nav + takeaways + an in-body widget).
- **Responsive:** the grid only engages at `min-width:1100px`; below that it
  stacks to one column (rail flows below the prose). Mobile stacking preserved.
- **Width math (proof the right side is filled).** At a 1440px viewport: shell
  inner ≈ 1325px → content column ≈ 1001px (after 260px sidebar + 64px gap) →
  `.lesson-cols` splits into prose ≈ 617px + 64px gap + **320px rail**, spanning
  the content edge-to-edge. The 320px rail sits flush at the right edge, so the
  former empty right band is now the sticky summary rail. (At very wide ≥1680px a
  modest gap appears only to the right of plain paragraphs — by design, for
  readability — while visuals and the rail still fill the width.)

## Verification (real output)
```text
Total HTML pages: 110            Learning lessons: 69
Lessons with wide layout (.lesson-cols): 69
Lessons with sticky rail (.lesson-rail): 69
Lessons whose rail carries a page diagram: 36
Unique SVG diagrams: 48          (adds composer-screen.svg to v12's 47)
Composer interface-tour:
  - inline 1600x900 (16:9) SVG: 1
  - hotspot buttons (6 regions + 3 tabs): 9
  - <img> used as the interface: 0
  - aria-live description + <details> text fallback: yes
  - hotspot→panel alignment: verified by overlay render (exact)
Broken internal links: 0         Missing local assets: 0
href="#": 0                      Pages with >3 consecutive <p> (strict): 0
prefers-reduced-motion: supported
v1–v12, LOG.md: byte-unchanged (git clean, excluding __pycache__)
Opens from /v13/index.html directly (file://, no server, no build step).
```

## Diagram workflow (per the standing rule)
The one new SVG (`composer-screen.svg`) went through generate → render(cairosvg)
→ inspect → fix → re-render. The 47 page-specific SVGs from v12 are carried
forward unchanged (already render-checked). No instructional diagram exceeds 2
lesson pages (v12's reassignment is inherited).

## Build note (carried pattern)
Authored as fresh files only — `gen_composer.py`, `v13_render.py`, `v13_run.py`,
plus appended v13 CSS/JS — reusing the whole prior chain by import. `v13_run.py`
imports `v12_build` (full v12 setup), **replicates v12_run2's two extras** (the
corrected diagram-removal list + the page-specific widgets, since those live in
`v12_run2`, not `v12_build`), then installs the v13 renderers: `render_blocks_v13`
for PAGES, a `_v13_plus` dispatcher that routes `composerui` to the large UI while
keeping the v12→v11→v8 chain for everything else, and `build_lesson_v13` for the
rail layout. `sys.pycache_prefix=/tmp/v13_pycache` keeps `__pycache__` out of the
source tree.

## Known minor debt
- Two render-check PNGs (`assets/img/_composer_check.png`,
  `_hotspot_overlay.png`) remain — the build mount is read-only for deletes, so
  they couldn't be removed. They are **unreferenced** (no page links them) and
  harmless. Do **not** copy them into `/v14/`.
- A live full-page browser screenshot wasn't captured this session (the Chrome
  extension was offline and the headless-Chromium download was blocked in the
  sandbox). The Composer SVG + hotspot alignment were verified by real cairosvg
  renders; the rail layout was verified structurally + by the CSS width math
  above. A future session with a browser can capture a wide-viewport screenshot
  for the record.
