# 11 — the scan layer

Two files: `11-scan.js` (the controller) and `11-scan.css` (only the states the
JS toggles). No build step, no library, no network. Both work from `file://`.

**Load order:** `11-scan.css` after the base sheet *and* after `03-motion.css`
(it reads that file's timing tokens, with fallbacks). `11-scan.js` anywhere —
it self-boots on `DOMContentLoaded`, or immediately if the DOM is already
parsed. It does **not** need to load after `01-scroll-engine.js`; see §3.

---

## 1. The one rule this layer obeys

**The rail and the abstract are the same fact rendered twice.**

`Spine.paint()` decides which section is active. That decision is written to the
rail as `.seg.on` / `.seg.done`. This controller does not recompute it, does not
measure anything, does not read `scrollY`, and does not run a loop. It reads the
engine's rendered decision and mirrors it onto the abstract rows. If the rail is
wrong, the abstract is wrong in exactly the same way — which is the correct
failure mode. They cannot disagree, because there is only one decision.

Concretely: there is no `IntersectionObserver` in this file, no scroll listener,
no `getBoundingClientRect`, no timer.

---

## 2. The Spine API I depend on

### 2.1 The active-section signal — **does not exist today**

`Spine` exposes `init / openChapter / goHome / remeasure / current / destroy /
lenis`. None of them tells anyone when the active section changes.
`paint()` computes the index `i` locally and writes it straight to the DOM.

**What I built instead (works today, no engine change):** a `MutationObserver`
on `#rail` with `attributeFilter: ['class']`, plus `childList: true`.

- `.seg` index === `.sect` index — the engine's own invariant (`bindChapter()`
  maps `S.sects` 1:1 onto `S.segs`; `paint()` indexes both with the same `j`).
  So "segment 4 is `.on`" resolves to `S.sects[4]`, and from there to the row
  whose `href` points into that section.
- `attributeFilter` is load-bearing. `paint()` calls
  `seg.setAttribute('aria-current','true')` and `measure()` writes
  `seg.style.flex` — observing `aria-current` or `style` would wake the
  observer ~60×/second during a smooth scroll (this is the same trap
  `03-motion.js` hit with its `MutationObserver` and the `#audit` text node).
  Filtering to `class` is enough: `classList.toggle(tok, force)` with an
  unchanged `force` performs no update steps and therefore queues **no**
  mutation record. Records arrive only when the active index actually changes —
  roughly once per section, not once per frame.
- `childList` on the rail is a free chapter-change signal: `unbindChapter()`
  does `rail.innerHTML = ''` and `bindChapter()` appends fresh buttons. That is
  how the controller re-binds itself without the host having to call anything.

**What I want instead — please add it to the engine:**

| | |
|---|---|
| **Event name** | `spine:section` |
| **Dispatched on** | `document` |
| **bubbles** | irrelevant (dispatched on `document`), `cancelable: false` |
| **`detail`** | `{ index, total, section, chapter, progress }` — `index` the 0-based active section index, `total` `S.M.length`, `section` the `.sect` element, `chapter` the chapter object, `progress` `t` in `[0,1]` |
| **Fires when** | inside `paint()`, **only when `index` differs from the previously dispatched index**, and once immediately after `bindChapter()` so late subscribers get an initial value. Never on every frame. |
| **Also fires** | with `index: -1, section: null, chapter: null` from `goHome()` |

Three lines in `paint()`:

```js
if (i !== S.lastIdx) {
  S.lastIdx = i;
  document.dispatchEvent(new CustomEvent('spine:section', { detail: {
    index: i, total: M.length, section: S.sects[i], chapter: S.cur, progress: t
  }}));
}
```

`11-scan.js` **already listens for this event** and prefers it over the
observer. Adding it to the engine requires no change to my files; the observer
just becomes redundant. Until then the observer is the mechanism, and it is
correct — it is derived from the engine's output, not a second computation of
it.

### 2.2 Scrolling — `scrollToSection` is private

`Spine.scrollToSection(target)` exists inside the IIFE and is exactly what I
need, but it is not on `window.Spine`. Nor is `topOffset` readable after
`init()`. So `jumpTo()` currently:

1. calls `Spine.scrollToSection(target)` if it is ever exported (already coded
   for — a one-line engine change makes this the live path);
2. otherwise drives `Spine.lenis.scrollTo(target, { offset: -58, immediate:
   reduced(), force: true })` — the engine's *own* Lenis instance, so there is
   no second scroll driver;
3. otherwise `target.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' })`,
   relying on the existing `.sect { scroll-margin-top }` — identical to the
   engine's own fallback.

**The ask:** export `scrollToSection` on `window.Spine`. It accepts an element.
That deletes the only duplicated constant in this layer — `topOffset: 58`,
which I currently carry in `Scan`'s config and which will silently desynchronise
if anyone ever changes the masthead height in `Spine.init`.

Alternatively, expose the resolved config: `Spine.config()` returning a frozen
copy of `S.cfg`. Exporting the scroll is better — it also keeps the
reduced-motion decision in one place.

### 2.3 What I depend on that *does* exist

- `window.Spine.lenis` (may be `null` — handled).
- `body[data-view="chapter"|"home"]`.
- `[data-chapter-body="N"]`, hidden via `hidden` + `style.display:none`.
- `.sect` elements in DOM order inside that body.
- `#rail` containing one `.seg` per `.sect`, in the same order, carrying
  `.on` / `.done`.
- `.sect { scroll-margin-top }` in the base sheet (native fallback only).
- `motion:disclosure-settled` from `03-motion.js` (optional; a belt-and-braces
  re-sync after a height change).

I added **no** requirement to `Spine` and changed **no** engine behaviour.

---

## 3. How it binds

```js
Scan.boot({ topOffset: 58 })   // auto-called on DOMContentLoaded
Scan.bind(root)                // optional; root defaults to the visible body
Scan.refresh()                 // re-read the active index and repaint rows
Scan.active()                  // { index, id, section } | null
Scan.destroy()                 // removes every listener + both observers
```

`bind()` is idempotent and always clears the rows it previously marked before
adopting new ones, so a chapter body that is swapped out is left with no stray
`is-on` / `is-done` / `aria-current`.

**The host does not have to call anything.** Two `MutationObserver`s do the
re-binding:

| observer | target | filter | why |
|---|---|---|---|
| rail | `#rail` | `childList` + `attributes:['class']`, `subtree` | `childList` ⇒ chapter changed ⇒ rebind. `class` ⇒ active index changed ⇒ re-sync. |
| view | `document.body` | `attributes:['data-view']` | home ⇄ chapter, including the `goHome()` path where the rail empties. |

Both are rAF-coalesced (`bindQueued` / `syncQueued`), so the burst of records
from `rail.innerHTML=''` followed by nine `appendChild` calls costs one bind.

Total listeners and observers, for the whole session, regardless of how many
chapters are opened: **4 document listeners + 2 observers.** All are registered
once in `boot()` and all are torn down by `Scan.destroy()`. Nothing is
registered per chapter, per row or per section — the click handler is delegated
on `document`, which is why chapter swaps need no listener bookkeeping at all.

Row → section resolution is `href` → id → `closest('.sect')` → `indexOf` in the
body's `.sect` list. That tolerates the id sitting on the section *or* on the
heading inside it, tolerates rows in a different order than the sections,
tolerates rows for only some sections, and tolerates extra links in the abstract
that point nowhere (they get `i = -1` and are simply never marked).

---

## 4. Markup the content agents must produce

Four items. The first two are **required** — the layer does not work without
them. The last two are strongly wanted.

### 4.1 REQUIRED — section ids must be unique *document-wide*

`VOCAB-v2.md` says `id="s-<slug>"`. That is not sufficient here: **every chapter
body lives in the DOM at once** (Spine hides the inactive ones), so two chapters
that both have a "Stage" section produce two `id="s-stage"` in the same
document. My JS resolves ids scoped to the bound body first, so *I* am safe —
but the no-JS path is not: a native `#s-stage` jump resolves to the **first**
match in document order, which may be a hidden chapter, and the page appears not
to respond at all.

**Amendment to propose to VOCAB:** `id="s-<chapter-number>-<slug>"`, e.g.
`id="s-2-stage"`, with the abstract's `href` matching. Any scheme that
guarantees document-wide uniqueness is fine; per-chapter prefixing is the
cheapest.

### 4.2 REQUIRED — the abstract sits *outside* every `.sect`

It must be a direct child of `[data-chapter-body]`, **before** the first
`<section class="sect">`. If it is placed inside the first section, the rail
measures it as part of section 1 and the chapter's geometry lies. If it is
placed after the last section it lands past the 100% mark (the same reason the
scroll notes give for the end-cap having to live *inside* `§09`).

### 4.3 WANTED — make it a real landmark and label it

```html
<nav class="abstract" aria-labelledby="ab-2">
  <p class="abstract__h" id="ab-2">What is on this page</p>
  <ol class="abstract__l">
    <li><a href="#s-2-stage"><b>Stage</b><span>the composed scene, not a file</span></a></li>
    …
  </ol>
</nav>
```

Changes from the VOCAB sample, all additive — **no new class names**:

- `<div class="abstract">` → `<nav class="abstract">`. A screen-reader user can
  then jump to it from the landmarks list, which is most of the point of a scan
  layer. It stays `.abstract` for CSS.
- `aria-labelledby` pointing at the `.abstract__h`, with the heading carrying an
  `id`. An unlabelled `<nav>` is announced as "navigation" and is useless when
  there are two of them (this one and the masthead). The id must also be
  document-unique — `ab-<chapter-number>`.
- Keep `<ol>`: the order is meaningful, and it gives "list, 9 items" on entry.
- Keep the `<b>` + `<span>` shape. `11-scan.css` styles both in the current
  state; if a row is a bare `<a>text</a>` it still works, it just has one less
  colour step.

I do **not** need `role`, `aria-expanded`, `aria-controls`, or a hand-written
`aria-current` in the markup — the controller sets `aria-current="location"` on
the active row and removes it elsewhere.

### 4.4 WANTED — every `.sect` opens with a real `<h2>`

Already a VOCAB rule ("Headings must be real"). The jump focuses
`sect.querySelector('h2')`, falling back to `h3`, falling back to the section
itself. A section without a heading still works but announces less well.

---

## 5. The sticky mini-map: **not built.** Here is why

The brief called it "optional but recommended". I am declining it, and the
reason is not effort.

**The persistent map already exists and it is the rail.** `#rail` is
`position: fixed`, has one segment per section, each segment carries the
section's `data-label` as its accessible name, each marks `.on` / `.done`, each
is a `<button>` that scrolls to its section. That is — feature for feature — a
sticky mini-map. Building a second one would mean:

- three renderings of one state (rail, abstract, mini-map) instead of two;
- a second fixed element competing for the same viewport edge;
- a third click path into the same sections, with its own focus behaviour to
  keep consistent;
- and a direct hit on the standing constraint: *simple, uncluttered, not
  over-designed*.

The abstract's job is **first contact** — "what is on this page", read once, in
one screen, before you start. The rail's job is **orientation while reading**.
Those are two different jobs and they are each already done by one component.
Adding a sticky abstract would be solving the rail's problem twice.

**The one case where this reasoning breaks**, and what to do about it: if the
rail is hidden below some breakpoint (narrow / mobile), then scrolling past the
abstract really does leave the reader with no map. The correct fix then is *to
make the rail work at that width* — collapse it to a thin unlabelled tick strip,
say — not to introduce a different component that only exists on small screens.
One map, one behaviour, one thing to learn. I have not touched the rail's CSS
because I do not own it; flagging it as the layout agent's call.

If you overrule this, the hook is cheap: `Scan.active()` returns
`{ index, id, section }` and `spine:section` (once it exists) fires on change —
a sticky strip is ~20 lines against that, and it would go in a separate file so
this one stays a mirror and nothing more.

---

## 6. Degradation

| Environment | Behaviour |
|---|---|
| **JS disabled** | `html.scan-js` is never added, so **none** of `11-scan.css`'s state rules apply. The abstract is a plain `<ol>` of in-page anchors; clicking one is a native fragment navigation, cleared of the masthead by the existing `.sect { scroll-margin-top }`, and the browser moves focus to the target for free. The focus-ring rules in `11-scan.css` are deliberately *not* scoped to `.scan-js`, so keyboard users still see a ring. Requires §4.1 (unique ids). |
| **Spine absent / failed** | `Spine.lenis` is undefined → `scrollIntoView` path. Rows never mark current/done because `#rail` is empty — no errors, no stuck state. The abstract is still a working jump list. |
| **Lenis absent** | Same as above; the engine is already in its native fallback and so are we. |
| **`prefers-reduced-motion`** | Spine never constructs Lenis, so we take `scrollIntoView({ behavior: 'auto' })` — an instant jump. If Lenis somehow exists anyway, `immediate: true` is passed. The row-state transitions in `11-scan.css` read `03-motion.css`'s tokens, which that file already collapses to `1ms` under reduced motion, so there is no second timing system to keep in step. The focus move is what tells a reduced-motion user something happened — this is the concrete answer to open item 5 in `01-scroll-notes.md` §7. |
| **No `MutationObserver`** (pre-2012) | `watchRail()` / `watchView()` bail. Clicking still works; state reflection does not. |
| **`history.replaceState` throws** | Wrapped in `try`. The jump has already happened; only the URL is unchanged. |

### On the URL

A click does `history.replaceState(null,'','#s-2-stage')` — not `pushState`. A
chapter has ~9 rows; pushing one entry per row makes Back useless for leaving
the chapter, which is the thing readers actually want Back to do. The URL stays
copyable and bookmarkable. If deep-linking on load is wanted later, it belongs
in the engine (`Spine.init({ startChapter })` already exists) — not here.

---

## 7. Scenario walk-through

No browser was available. Each scenario was traced against the finished code.
**Two found real bugs, which are fixed** and marked below.

### (a) Load, scroll to the middle — do the rail and the abstract agree?

`boot()` runs on `DOMContentLoaded`. At that moment `Spine.init()` may not have
run yet: `data-view` is unset, `bind()` takes its early-return branch, rows are
untouched. When the host opens a chapter, `openChapter()` synchronously sets
`data-view='chapter'`, reveals the body, rebuilds the rail, then measures and
paints. Both observers' records are delivered at the microtask checkpoint after
that whole task, i.e. *after* `paint()` has already marked a segment `.on`. Both
schedule a rebind; `bindQueued` collapses them to one rAF. `bind()` finds the
visible body, maps 9 rows onto 9 sections, and applies `activeIndex()` — which
is section 0. **Order is safe by construction, not by luck.**

Scrolling: Lenis's rAF loop calls `paint()` every frame, but `classList.toggle`
only mutates when the value changes, so the observer stays asleep until the
reading line crosses a section top. Then one record → one rAF → `apply(i)`. The
index used is *literally the index the rail just used*. They cannot disagree.
`apply()` early-returns when `i` is unchanged, so even a spurious wake is free.

### (b) Click the last abstract row

`onClick` matches `.abstract a[href^="#"]`, resolves `#s-2-types` → the `.sect`,
`preventDefault()`, focuses its `<h2>` with `preventScroll: true`, then
`lenis.scrollTo(sect, { offset: -58 })`. Lenis clamps to `limit`, landing at
`scrollMax` — where the engine's remap gives `t === 1`, so §09 activates and
progress reads 100% (scroll-notes §5(f)). The rail's class change wakes our
observer and the last row goes `is-on` with `aria-current="location"`, every row
above it `is-done`.

**Focus before scroll is deliberate.** Focusing after would either fight Lenis
(the browser's own focus-scroll) or need a deferred callback that goes stale —
see (g).

### (c) Switch chapters and back

`openChapter(3)` → `unbindChapter()` empties the rail → `childList` record →
rebind. `bind()` calls `clearRows()` on the **old** rows first, so chapter 2's
abstract — still in the DOM, just hidden — is left with no `is-on`, no
`is-done`, no `aria-current`. Then it adopts chapter 3's body. Coming back
re-derives everything from scratch.

Observer count after 50 switches: still 2. Listener count: still 4. Nothing is
allocated per chapter. `Scan.destroy()` disconnects both observers, drains the
four teardown thunks, releases any borrowed `tabindex`, clears the rows and
removes `html.scan-js` — the DOM is left exactly as it was found.

Chapter 3 is a *generated placeholder* with one section and no `.abstract`:
`bind()` finds zero rows, `S.rows` is empty, `apply()` loops over nothing. No
guard needed, no error.

### (d) Open a disclosure, changing section heights

`03-motion.js` animates the height; the engine's per-section `ResizeObserver`
fires throughout and `motion:disclosure-settled` fires at the end. Both funnel
into `Spine.scheduleRemeasure()` → `measure()` + `paint()`. If the new geometry
moves the reading line across a boundary, `paint()` re-toggles `.on` and our
observer picks it up. We *also* listen to `motion:disclosure-settled` directly
and `scheduleSync()` — redundant, but it costs one `apply()` that early-returns
when nothing changed, and it covers the case where the engine repaints without
a class change we would otherwise have observed too early.

The abstract itself lives outside every `.sect` (§4.2), so its own height never
participates in the chapter geometry.

### (e) Reduced motion

`Spine.startDriver()` sees the media query and never constructs Lenis, so
`Spine.lenis` is `null` and `jumpTo()` takes `scrollIntoView({ behavior:
'auto' })` — a hard jump, no animation. `reduced()` is re-read on every click
rather than cached, so a mid-session OS change is picked up with no listener.
Row-state transitions collapse to `1ms` via `03-motion.css`. The focus move is
unchanged in both modes, which is what stops the instant jump reading as
"nothing happened".

### (f) JS disabled

`html.scan-js` is absent → every state rule in `11-scan.css` is inert → the
abstract renders exactly as the tiling agent styled it. The `<a href="#…">`
elements are ordinary fragment links; Enter activates them; the browser moves
focus and applies `scroll-margin-top`. The focus-ring rules still apply.
**This is the scenario that produced requirement §4.1** — without unique ids the
native jump silently targets a hidden chapter's section.

### (g) Rapid clicking of two rows in succession — **[2 bugs found → fixed]**

Click A then click B, 80 ms apart.

Scroll: the second `lenis.scrollTo` retargets the running animation. Lenis owns
this; nothing to coordinate.

Focus: there is **no deferred focus callback anywhere in this file** — focus
happens synchronously at click time. So there is no stale-callback class of bug
at all. But tracing it found two real ones:

1. **[bug → fixed]** `focusHeading()` called `releaseTab()` unconditionally
   before borrowing a new `tabindex`. Clicking the **same** row twice meant:
   strip `tabindex` from the element that currently has focus → it becomes
   unfocusable → a `focusout` is queued whose `target` still equals `S.tabbed`
   → we re-add `tabindex` and re-focus → *then* the queued `focusout` runs and
   strips the `tabindex` off the element we just focused. Fixed with
   `if (S.tabbed && S.tabbed !== h) releaseTab();`.
2. The A-then-B case is handled by the `focusout` guard comparing
   `e.target === S.tabbed`: by the time A's `focusout` is delivered, `S.tabbed`
   is B's heading, so A's event is a no-op and B keeps its `tabindex`. A's
   `tabindex` was already removed by `releaseTab()`. No element is ever left
   permanently focusable.

**[bug → fixed]** A third, unrelated bug found while tracing (c): row → `<li>`
resolution used a bare `a.closest('li')`. If a chapter ever nests `.abstract`
inside a list, that escapes upward and marks an unrelated `<li>`. Now the
candidate must be contained by the `.abstract` itself, otherwise the class goes
on the `<a>` — which is why every rule in `11-scan.css` is written for both
shapes.

---

## 8. Colour and contrast

Measured against `--card #FDFBF6` and `--wash #F2EBDA`:

| Pair | Ratio | Verdict |
|---|---|---|
| `--acctxt #634E18` on `--card #FDFBF6` | **7.15:1** | AAA |
| `--acctxt #634E18` on `--wash #F2EBDA` | **6.35:1** | AA (AAA for ≥18.66px) |
| `--ink2 #5E574B` on `--card #FDFBF6` | **7.10:1** | AAA |
| `--ink2 #5E574B` on `--wash #F2EBDA` | **6.09:1** | AA |
| `--ink3 #8B8474` on `--card #FDFBF6` | **3.52:1** | **fails AA for text** |

`--ink3` is therefore used for **no text anywhere in this file**. The obvious
design for "already read" is to grey it out — which would land on `--ink3` and
fail. Read rows instead keep full-contrast `--ink2` text and are distinguished
by their leading rule dropping from `--acc` bronze to `--rule`. They are still
jump targets; making them harder to read would be backwards.

No state is signalled by colour alone: current adds a 2px bronze inset rule
**and** a weight change **and** `aria-current`; read changes the rule's colour
against a row that is otherwise unstyled. Hover borrows the wash but never the
bronze rule, so it cannot be mistaken for "you are here".

---

## 9. Open items

1. **`spine:section` does not exist** (§2.1). The observer is a correct
   stand-in, not a workaround for a missing behaviour, but the event is cheaper,
   exact, and removes the dependency on segment/section index parity.
2. **`Spine.scrollToSection` is not exported** (§2.2), so `topOffset: 58` is
   duplicated in this layer. This is the only duplicated constant and it will
   drift the day someone changes the masthead height.
3. **Section id uniqueness** (§4.1) is a VOCAB amendment I cannot make
   unilaterally. Until it lands, the no-JS path is wrong for any slug that
   repeats across chapters.
4. **I could not run this.** Every claim above is traced, not observed. The
   highest-value browser check is (g): click two abstract rows 80 ms apart and
   confirm focus lands on the second heading and no heading retains a
   `tabindex` afterwards (`document.querySelectorAll('[data-scan-tab]')` should
   be empty once focus moves away).
