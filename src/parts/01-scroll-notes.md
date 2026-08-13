# 01 — scroll engine notes

> **Later change, read this first.** The travelling bronze dot and the 2px
> `#topbar` progress strip have both been removed. The rail now shows position
> *within* a section as a continuous colour ramp instead: `paint()` publishes a
> `--i` per `.seg` that peaks at the section's centre and falls to 0 at its
> edges. Everything below about the reading-line arithmetic still holds — the
> ramp is derived from the same `line` value the dot was — but wherever the
> prose says "the dot", read "the active segment's `--i`". The `dotSize` config
> key and the `#dot` / `#topbar` DOM requirements are gone.

## 1. The root cause of the scroll-truncation bug

**It is not Lenis. It is the reading-line arithmetic.** Your hypothesis (stale
Lenis dimensions cached while the chapter view was `display:none`) is wrong for
this symptom — see §1.3 for why, and §1.4 for the real-but-different Lenis bug I
did find and also fixed.

### 1.1 The actual defect

`paint()` computes the reading line as

```js
const line = Math.min(end, Math.max(start, scrollY + innerHeight*READ));  // READ = 0.35
```

`scrollY` maxes out at `scrollMax = docHeight - innerHeight`. So the line maxes
out at

```
docHeight - innerHeight + 0.35*innerHeight  =  docHeight - 0.65*innerHeight
```

Everything inside the **last 0.65 viewport-heights of the document is
permanently below the reading line** and can never activate. The
`Math.min(end, …)` clamp is a no-op: the line stops moving long before it
reaches `end`.

In this page the last section (`§09 Types & schemas`) is short — heading, brief,
one `<details>`, the end-cap — roughly 370 px, and `.wrap` adds 96 px of bottom
padding under it. Its `top` therefore sits only ~466 px above the document
bottom. On any viewport taller than ~717 px, `0.65 × vh > 466`, so `§09` never
activates and progress caps out short of 100%.

### 1.2 How I verified it

I could not open a browser, so I did two things:

1. **Read the vendored Lenis 1.1.18 source** (`content/lenis.min.js`) to rule
   Lenis in or out — findings in §1.3/§1.4.
2. **Numerically simulated `paint()`** with realistic section heights for this
   exact chapter (9 sections, ~5040 px document, 900 px viewport). Result:

   ```
   OLD  @ max scroll: line 4453, active §8, 90%     <-- your reported symptom, exactly
   NEW  @ max scroll: line 4942, active §9, 100%
   ```

   The old code freezes on **section 8 at 90%** — which is precisely what you
   reported ("stops around section 8, section 9 never reachable"). That match is
   the strongest evidence available without a browser: the failure is
   deterministic geometry, not a timing or caching race.

   I also checked the remap's slope on a document tall enough for the physical
   reading line to reach the end: slope = `1.000000`, i.e. the fix is a no-op
   whenever the naive formula would have worked.

### 1.3 Why the "stale Lenis dimensions" hypothesis does not fit

Lenis 1.1.18 clamps every scroll target with `t = clamp(0, t, this.limit)`, and
`limit = dimensions.scrollHeight - dimensions.height` is a cached value. So
stale dimensions **can** truncate scrolling. But:

- The home view is roughly 1200 px tall on a 900 px viewport, giving
  `limit ≈ 300 px`. If the chapter inherited that limit you would be stuck
  ~300 px in — inside **section 1**, not section 8. The symptom is off by an
  order of magnitude.
- `Dimensions` installs a `ResizeObserver` on `document.documentElement`, and
  `html { height: auto }` means the root element's box really does grow when
  `#chapter` becomes `display:block`. So the observer fires and the limit
  self-corrects — after a **250 ms debounce** (`new E(t, e, {autoResize, debounce: 250})`).
  A 250 ms window is a transient, not a permanent wall.

So the truncation the user sees is the rail/progress freezing, not the page
refusing to scroll. Both read as "cannot get to the end".

### 1.4 The real Lenis bugs I did find (fixed anyway)

1. **The 250 ms debounce is a genuine, reproducible wall.** Hit the devbar
   "toggle all disclosures" button and flick to the bottom within 250 ms and
   Lenis clamps you against the pre-expansion limit. Same for the first quarter
   second after any view switch.
2. **`goHome()` from deep in a chapter is worse.** The document *shrinks*.
   Lenis's own debounced path calls `Dimensions.resize()` only — it does **not**
   re-sync `animatedScroll`/`targetScroll`. Only `Lenis.prototype.resize()` does
   (`this.animatedScroll = this.targetScroll = this.actualScroll`). So Lenis is
   left believing it is at y=4000 in a 1200 px document until a native scroll
   event happens to correct it.

The engine therefore calls `lenis.resize()` synchronously on every view switch
and on every coalesced remeasure (`syncLenis()`).

### 1.5 A separate, unrelated finding you should check

`spine-v2.html` loads `<script src="files/lenis.min.js">`, but the vendored file
is at `content/lenis.min.js` and **there is no `files/` directory** anywhere
under this project. Opened from `file://` as-is, that script 404s,
`window.__lenisFailed = 1`, and the page silently runs in native-scroll fallback
with the badge reading "lenis: failed to load". Either the path is wrong or your
publishing step aliases `files/` → `content/`. Worth confirming — it changes
which code path you are actually testing.

---

## 2. The fix

Treat the reading line as a **linear remap of scroll onto the chapter's
document-space extent**, instead of a fixed offset from `scrollY`:

```
yStart = max(0,        start - vh*READ)    // scroll at which the line should sit on `start`
yEnd   = min(scrollMax, end   - vh*READ)   // scroll at which the line should sit on `end`
t      = clamp01((scrollY - yStart) / (yEnd - yStart))
line   = start + (end - start) * t
```

- When the document is tall enough (`end - vh*READ <= scrollMax`) the slope is
  **exactly 1** and `line` is byte-for-byte the physical 35% reading line.
- Only when the document physically cannot scroll far enough does the slope rise
  above 1, and by exactly the amount needed to land on `end` at maximum scroll.
  For this chapter the slope is ~1.18 — the dot drifts ahead of the text by at
  most a fraction of a section near the end, which is the price of the last
  section being reachable at all.
- Progress % is `t` — chapter progress in the rail's own coordinate space, not
  `scrollY / scrollMax` (which would fold in the masthead, the trailing page
  padding, and on the home view a different document entirely).

Degenerate cases: chapter shorter than the remap window → fall back to
`scrollY / scrollMax`; chapter fits on one screen (`scrollMax === 0`) → `t = 1`.

---

## 3. Host-page changes you must make

Precise list. Nothing here is optional.

### 3.1 Delete from the existing `<script>`

Everything from `/* ---------- views ---------- */` to the end of the file:
`goHome`, `openChapter`, the Lenis boot block, `jump`, `jumpTo`, `READ`,
`sects`, `segs`, `M`, `measure`, `paint`, all four `ResizeObserver`/listener
registrations, and the trailing `measure();paint();`. Keep `CHAPTERS`, the home
wall renderer, the menu renderer, and the menu open/close code. Delete `const CUR=2;`
— current-chapter highlighting is now derived, not declared.

### 3.2 Replace every inline `onclick` navigation with data attributes

The engine binds one delegated click listener; inline `onclick="openChapter(n)"`
will no longer resolve.

| Was | Becomes |
| --- | --- |
| `<button class="plate" onclick="goHome()">` | `<button class="plate" data-goto-home>` |
| `<button class="cta" onclick="openChapter(2)">Start at Chapter 1 →</button>` | `<button class="cta" data-goto-chapter="1">Start at Chapter 1 →</button>` — **note the number now matches the label** |
| `<button class="resume" … onclick="openChapter(2)">` | `… data-goto-chapter="2"` |
| chapcard template `onclick="openChapter(${c.n})"` | `data-goto-chapter="${c.n}"` |
| menu `.mrow` home row `onclick="goHome()"` | `data-goto-home` |
| menu `.mrow` chapter template `onclick="openChapter(${c.n})"` | `data-goto-chapter="${c.n}"` |
| end-cap `<button onclick="openChapter(3)">` | see §3.4 |

Also drop `${c.n===CUR?' cur':''}` from the menu template — the engine adds and
removes `.cur` itself, and adds `aria-current="true"` alongside it.

### 3.3 Wrap chapter content in a per-chapter body

Inside `<div class="view" id="chapter"><div class="wrap">`, wrap the nine
existing `<section class="sect">` blocks in:

```html
<div data-chapter-body="2">
  … the nine sections …
</div>
```

Do this for every chapter that has real content. Chapters with no
`[data-chapter-body]` get an honest generated placeholder — no CSS needed, the
engine toggles `display` inline.

### 3.4 Make the end-cap data-driven

Replace the hardcoded end-cap inside `§09` with slots. It must live **inside the
last `.sect` of a chapter body**, not after it — the rail measures `.sect`
elements, so an end-cap outside them would sit below the 100% mark.

```html
<div class="endcap" data-endcap>
  <b data-endcap-title></b> <span data-endcap-next></span>
  <br><button type="button" data-endcap-go hidden></button>
</div>
```

The engine writes `Chapter N complete.` / `Next: Chapter N+1 · Title — desc`
and the button label + target, all from the same chapter object. On the last
chapter the button stays `hidden` and the text reads "That is the last chapter."

### 3.5 Optional but recommended: a placeholder `<template>`

If you want to control the placeholder's wording and markup yourself, add:

```html
<template id="chapPlaceholder">
  <section class="sect" data-label="Not written yet">
    <div class="shead"><span class="n">--</span><h2 data-slot="heading"></h2></div>
    <div class="brief"><em>Status</em><p data-slot="body"></p></div>
    <div class="endcap" data-endcap>
      <b data-endcap-title></b> <span data-endcap-next></span>
      <br><button type="button" data-endcap-go hidden></button>
    </div>
  </section>
</template>
```

The engine fills `[data-slot="heading"]`, `[data-slot="title"]`,
`[data-slot="number"]` and `[data-slot="body"]` with `textContent`. Without this
template it generates equivalent markup itself.

### 3.6 Boot code

```html
<script src="…/lenis.min.js"></script>   <!-- fix the path, see §1.5 -->
<script src="parts/01-scroll-engine.js"></script>
<script>
  Spine.init({
    chapters: CHAPTERS,                 // {n,t,d,s,m,p} is accepted as-is
    homeCrumb: '12 chapters · ~4 h',
    onNavigate: function () { closeMenu(); }
  });
</script>
```

### 3.7 CSS changes

**None are required.** Two things I relied on, which already exist — do not
remove them:

- `.sect { scroll-margin-top: calc(var(--top) + 8px) }` — this is what clears
  the sticky masthead in the **native / no-Lenis** fallback (`scrollIntoView`
  has no offset parameter).
- `.seg { min-height: 38px }` — kept deliberately. It is exactly why the dot is
  positioned from each segment's *measured* `getBoundingClientRect()` rather
  than from proportional arithmetic.

One cosmetic note: the `.probe` debug line is drawn at a fixed `top: 35vh`. With
the remap, the reading line only coincides with that CSS line where the slope is
1 (i.e. the middle of a long chapter); near the very top and very bottom it
deliberately does not. The probe is an audit tool, so I left it alone rather
than touch styling — just don't read it as a bug.

---

## 4. API contract

```js
Spine.init(config)      // boot once; returns Spine. Throws if config.chapters
                        // is missing or #chapter / #rail are absent.
Spine.openChapter(n)    // n is a chapter number (string or number). Unknown n
                        // is a silent no-op — it never falls back to "some
                        // other chapter", which is how the old bug happened.
Spine.goHome()          // home view; drops every chapter-scoped observer.
Spine.remeasure()       // force re-measure + lenis.resize() + repaint,
                        // coalesced to one rAF.
Spine.current()         // active chapter object, or null on home.
Spine.destroy()         // full teardown: observers, listeners, rAF, Lenis.
Spine.lenis             // the Lenis instance, or null in fallback mode.
```

`config`:

| key | default | meaning |
| --- | --- | --- |
| `chapters` | *required* | single source of truth. Accepts `{n,t,d,s,m,p}` or `{n,title,desc,sections,minutes,progress}` |
| `readingLine` | `0.35` | reading line as a fraction of the viewport |
| `topOffset` | `58` | px subtracted on rail-click scrolls (52 masthead + 6) |
| `homeCrumb` | `"N chapters"` | crumb text on the home view |
| `placeholderTemplateId` | `'chapPlaceholder'` | id of the optional `<template>` |
| `onNavigate(chapter\|null)` | – | called after every view switch; close your menu here |
| `startChapter` | – | boot straight into a chapter instead of home |

DOM contract: `body[data-view=home|chapter]`, `#chapter`, `#chapter .wrap`
(mount point for generated placeholders), `[data-chapter-body="N"]`,
`.sect[data-label]`, `#rail`, `#pct`, `#crumbTxt`,
`#lenisBadge` (optional), `#audit` (optional), `[data-goto-chapter="N"]`,
`[data-goto-home]`, `[data-endcap]` + `[data-endcap-title|-next|-go]`.

---

## 5. Scenario walk-through

Each of these was walked against the finished code; two of them changed the code.

**(a) Load on home → switch to chapter → scroll to the very bottom.**
`init()` ends in `goHome()`: view `home`, rail emptied, `pct` blank. Clicking
the CTA runs `openChapter(1)` (see §3.2 — the label and the number now agree).
`showBody()` reveals the matching `[data-chapter-body]`, `data-view` flips to
`chapter`, `bindChapter()` builds one `.seg` per `.sect` and attaches one
`ResizeObserver` per section plus one on the body. Then, **in this order**:
scroll to top, `measure()` (layout is now real, so rects are non-zero),
`syncLenis()` → `lenis.resize()` (updates `limit` *and* re-syncs
`animatedScroll` — no 250 ms window), `paint()`, then one more
`scheduleRemeasure()` on the next frame for late-settling layout. At maximum
scroll `scrollY === yEnd`, so `t === 1`, `line === end`, §09 is `.on`, the dot
sits at the bottom of §09's segment rect, `#pct` reads `100%`. **Verified
numerically in §1.2.**

**(b) Open every `<details>` mid-chapter.**
A single capturing `toggle` listener on `document` catches all of them —
`toggle` does not bubble, but non-bubbling events still run the capture phase on
ancestors, so this is equivalent to one listener per `<details>` without the
bookkeeping or the leak. It also covers `<details>` inside chapter bodies that
were swapped in later. Each toggle also fires that section's `ResizeObserver`.
Both funnel into `scheduleRemeasure()`, which coalesces the burst into **one**
rAF: `measure()` (new heights → new `flex-grow` on the segments → new
`S.scrollMax`), `lenis.resize()` (kills the 250 ms stale-limit wall from §1.4),
`paint()`. Segments re-proportion, the dot stays inside the active segment's
rect because it is read fresh from `getBoundingClientRect()`.

**(c) Resize the window narrow.**
`resize` → `scheduleRemeasure()`. Sections reflow taller (the `.split` and `.qa`
grids collapse to one column at 860 px), so the per-section observers fire too;
all coalesced into one pass. `S.scrollMax` and `vh` are both re-read, so `yEnd`
recomputes and the last section stays reachable at the new aspect ratio. On a
short/wide window where the chapter now fits on one screen, `scrollMax === 0`
and the degenerate branch sets `t = 1` rather than dividing by zero.

**(d) Lenis missing.**
`typeof window.Lenis === 'function'` is false → `S.lenis = null`; a passive
`scroll` listener drives an rAF-throttled `queuePaint()` instead of a permanent
rAF loop. `scrollToTopNow()` uses `window.scrollTo(0,0)`; `scrollToSection()`
uses `el.scrollIntoView({behavior:'smooth', block:'start'})` and relies on the
existing `.sect { scroll-margin-top }` for the masthead clearance.
`syncLenis()` is a no-op. The badge reads "lenis: off (not loaded)". Rail,
dot, progress and both bug fixes work identically — none of the geometry depends
on Lenis.

**(e) Reduced motion.**
Same native path as (d), plus `behavior: 'auto'` on `scrollIntoView`, so rail
clicks jump instead of animating. Lenis is never constructed. A runtime change
of the media query re-runs `startDriver()`, which tears down the old driver
first (`stopDriver()` cancels the rAF and calls `lenis.destroy()`), so flipping
the setting repeatedly cannot stack loops or listeners.

**(f) Click the last rail segment.**
`lenis.scrollTo(section, {offset: -58})`. Lenis clamps the target to `limit`,
so if §09's top is beyond `scrollMax` it lands at `scrollMax` — where `t === 1`
anyway, so §09 activates and progress shows 100%. Native path: `scrollIntoView`
is clamped by the browser identically, the resulting scroll event triggers
`paint()`, same outcome. **This scenario is the one that fails outright in the
old code** — it would land at the bottom and still highlight §08 at 90%.

### Changes these walks forced

1. `paintIdentity()` originally toggled `.cur` on *every* `[data-goto-chapter]`,
   which would have marked end-cap "continue" buttons (they point at the *next*
   chapter) as the current chapter. Now scoped with `:not([data-endcap-go])`.
2. `paint()` originally called `docHeight()` — a forced layout read — on every
   one of 60 frames per second, interleaved with the `dot.style.top` write. Now
   `S.scrollMax` is cached in `measure()`, since every path that can change
   document height already routes through `scheduleRemeasure()`.

---

## 6. Leaks and re-entrancy

- `bindChapter()` calls `unbindChapter()` first, so switching chapters 50 times
  leaves exactly `sections + 1` observers, never `50 × (sections + 1)`.
  `goHome()` unbinds too. Segment click handlers die with `rail.innerHTML = ''`.
- Document-level listeners (click, toggle, resize, fonts, media query) are
  registered **once** in `init()` and every one has an unregister thunk in
  `S.off`, drained by `Spine.destroy()`.
- `measure()` holds a re-entrancy flag so a `ResizeObserver` callback fired *by*
  `measure()`'s own `flex-grow` writes cannot recurse. In practice it cannot
  happen — `measure()` writes only to rail segments, and the rail is not
  observed — but the guard is cheap insurance against the classic
  "ResizeObserver loop limit exceeded" console error.
- `measure()` discards a reading where every section has zero height (which is
  what you get if an observer fires while the view is `display:none`) and keeps
  the last good geometry. This is the concrete failure your `html.lenis
  { height:auto }` / `display:none` worry would have produced, and it is
  defended against explicitly.

---

## 7. Edge cases I did not resolve

1. **Slope > 1 near the end of a short chapter.** Unavoidable: if the document
   cannot scroll far enough, either the last section is unreachable (old
   behaviour) or the dot moves slightly faster than the text (new behaviour). I
   chose the second. It is only visible on the final ~0.65 viewport-heights, and
   only when the chapter's tail is shorter than that. Adding ~65vh of bottom
   padding to `.wrap` would make the slope exactly 1 everywhere — but that is a
   layout change, which I was told not to make. **Flagging it as your call.**
2. **The `.probe` audit line no longer marks the true reading line at the
   extremes** (§3.7). Cosmetic, audit-tool only, and fixing it means touching
   styling.
3. **`<details>` inside a section that is itself inside a horizontally scrolled
   `.hscroll`** would report height changes that do not affect vertical layout,
   causing a harmless extra remeasure. There are none today.
4. **I could not execute the page.** The verification is (i) reading the
   vendored Lenis source and (ii) a numeric simulation of the geometry that
   reproduces your reported symptom exactly. That is strong for the truncation
   bug — it is deterministic arithmetic — but the DOM-restructuring work in §3
   (per-chapter bodies, placeholders, end-cap slots) has **not** been run in a
   browser. Load it once and click through: home → ch 1 (placeholder) → ch 2
   (real) → bottom → continue → ch 3 (placeholder) → home.
5. **`prefers-reduced-motion` + rail click** currently jumps with no scroll
   animation at all. Some users read that as "nothing happened". A focus move
   to the target heading would fix it, but that is an a11y/UX decision beyond
   "the scroll engine", so I left it.
