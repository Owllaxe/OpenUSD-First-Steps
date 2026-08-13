# 03 — Motion layer

Two files: `03-motion.css` (tokens, transitions, marker morph) and `03-motion.js`
(the disclosure controller). No build step, no network, no library. Both work
from `file://`.

**Load order:** `03-motion.css` must come *after* the page's base stylesheet.
`03-motion.js` can go anywhere; it self-boots on `DOMContentLoaded` or
immediately if the DOM is already parsed.

---

## 1. The one thing the host page must do

Replace (or supplement) this line in the spine:

```js
document.querySelectorAll('details').forEach(d=>d.addEventListener('toggle',()=>{measure();paint();}));
```

with one delegated listener:

```js
document.addEventListener('motion:disclosure-settled', () => { measure(); paint(); });
```

### The signal, precisely

| | |
|---|---|
| **Event name** | `motion:disclosure-settled` |
| **Target** | the `<details>` element |
| **bubbles** | `true` (so one document-level listener catches all of them) |
| **cancelable** | `false` |
| **composed** | `false` (no shadow DOM on this site) |
| **`detail`** | `{ open: boolean, source: "pointer" \| "keyboard" \| "api" \| "external" }` |

**Fired when:** *after* the height animation has fully finished **and** every
inline style the controller applied (`height`, `overflow`) has been removed, and
the `open` attribute has reached its final value. At that instant the element is
at its final, natural, unclipped height — `getBoundingClientRect()` is safe.

**Guarantees:**

- Always asynchronous. Never dispatched synchronously from inside a click handler.
- Exactly once per settled state change.
- Fired in **every** mode: animated, `prefers-reduced-motion: reduce` (0 ms),
  no-WAAPI fallback, and externally-driven changes (find-in-page, deep link,
  `d.open = true` from another script — these arrive with `source: "external"`).
  The contract does not change shape between modes.
- Not fired mid-animation, and not fired for an animation that was cancelled and
  superseded by a reversal — only the final destination reports.

`source` values: `"pointer"` mouse/touch, `"keyboard"` Enter/Space on the
summary, `"api"` a `Motion.*` call, `"external"` something outside this layer
changed `open`.

**The native `toggle` event still fires** and is unmodified — but for an
*opening* disclosure it fires at the **start**, when the height is about to
change. Do not measure on it. The existing per-element `toggle` listener can stay
(measuring twice is harmless, `measure()` is idempotent), but the settled event
is the one that gives correct numbers.

Live-resizing during the animation is already covered for free: the spine has a
`ResizeObserver` on each `.sect`, which fires continuously while the height
interpolates, so the rail segments grow smoothly along with the disclosure. The
settled event is the authoritative final correction.

---

## 2. Technique, and why

### What was tried and rejected

- **`::details-content` + `interpolate-size: allow-keywords`.** The correct
  future answer, and by far the least code. Shipping in Chrome/Edge 131+ only.
  Firefox and Safari have neither as of writing, so on two of the three required
  browsers it does nothing at all. Not usable as the primary path.
- **`grid-template-rows: 0fr → 1fr`.** Needs a wrapper element around the
  content of every `<details>`, injected by JS. Works broadly, but Safari's
  `0fr` interpolation has historically been glitchy with tables — and the site's
  biggest disclosure *is* a table. Also has a known bug where content with
  intrinsic min-height refuses to collapse below it.
- **`max-height` to a guessed large value.** Rejected outright: the guess has to
  exceed the tallest content, which makes the easing curve wrong for everything
  shorter, and the closing animation stalls before it appears to start.

### What was built

**JS-driven `height` animation on the `<details>` element itself, via the Web
Animations API.** No wrapper element is injected — the element's own box is
animated between its collapsed height and its natural open height. This is why
it handles unknown/variable content: both endpoints are *measured*, never
guessed.

The order of operations in `run()` is load-bearing:

1. Measure the **current rendered height first**. Mid-animation this returns the
   interpolated value, so a reversal starts exactly where the eye is.
2. *Then* cancel any running animation.
3. Opening: flip `open = true` so the natural target height can be read.
   Closing: **leave `open` alone** — the content must stay in the DOM until the
   collapse finishes. `open` is only removed in the `finish` handler.
4. Set the target as an inline `height`, *then* start the animation with
   `fill: 'none'`. Because the inline height already equals the end value, there
   is no one-frame flash when the animation hands control back to CSS.

`overflow: hidden` is applied only while `data-mo-anim` is present. A settled
disclosure has no inline styles and no clipping at all — so focus rings inside it
are never cropped, and nothing about the static page is changed.

### Distinguishing our changes from everyone else's

The `toggle` event is queued as a task; it fires long after we set `.open`. Any
synchronous "this was us" flag would already be cleared by then. The controller
instead stores `state.expected` — the open state it last committed — and
`onToggle` compares. Mismatch means someone else did it, and we normalise and
emit `motion:disclosure-settled` immediately with `source: "external"`.

---

## 3. Timing system

Three durations, two easings. That is the entire vocabulary; every transition in
the file reads one of them.

| Token | Value | Used for | Why |
|---|---|---|---|
| `--mo-fast` | `160 ms` | hover, marker morph, card lift, scrim fade-out | Below ~150 ms motion stops reading as motion and starts reading as a flicker. 160 is the floor that still registers. |
| `--mo-base` | `220 ms` | disclosure default, scrim, rail segment state | The workhorse. Long enough to show direction and causality, short enough that a fast reader opening four Q&A cards never waits on it. |
| `--mo-slow` | `280 ms` | menu drawer only | The only element that travels a long distance (330 px). Distance buys duration; nothing else on the site qualifies. |
| `--mo-ease` | `cubic-bezier(.2,0,0,1)` | entering / expanding / arriving | Fast out of the gate, long settle. The element reads as though it was already on its way. |
| `--mo-ease-exit` | `cubic-bezier(.4,0,1,1)` | leaving / collapsing | Slow start, quick finish. An exit should not linger. |

The disclosure duration is not a flat token — it scales gently with distance and
is clamped hard:

```
duration = clamp(170, 140 + |Δheight| × 0.35, 300)
```

A four-row Q&A card (~120 px) gets ~182 ms; the big capabilities table (~230 px)
gets ~220 ms; nothing ever exceeds 300 ms. Without the scale, a tall table at
180 ms looks like a jump-cut and a short card at 300 ms looks sluggish.

`03-motion.js` keeps numeric copies in `Motion.T`. **Change a number in one file,
change it in the other** — they are documented as a pair, deliberately, rather
than read via `getComputedStyle` on every animation.

Micro-interactions included, and nothing else: the `+`/`–` marker morph, summary
hover, burger→× retiming, drawer + scrim, rail segment fill, focus rings, card
hover. No decorative motion was invented.

### The marker morph

The base sheet draws the marker as literal text (`content: "+"` → `"–"`), and
`content` cannot be transitioned, so it snaps. It is replaced with two 1.7 px
bars: `::before` is the horizontal bar (always present, this is the `–`), and
`::after` is a vertical bar absolutely positioned exactly on top of it. Closed it
is `rotate(90deg) scale(1)` and together they read `+`; open it is
`rotate(0) scale(0)` and it spins down into the `–`.

Both rules are scoped under `html.motion-js`, a class added by the JS. That
raises specificity above the base sheet's `details[open] summary::before`, **and**
means the whole morph disappears if JS never runs, falling back cleanly to the
original text glyphs.

---

## 4. Browser support — what degrades where

| Environment | Disclosure | Marker | Everything else |
|---|---|---|---|
| Chrome / Edge 84+, Firefox 75+, Safari 13.1+ | **Full JS height animation.** Requires `Element.animate` (WAAPI), `:scope` in `querySelector`, `Element.closest`, `CustomEvent` — all baseline since 2020. | Animated bar morph | Full |
| Any browser without `Element.animate` | Native snap-open. The controller does **not** intercept the click at all, so behaviour is exactly today's. The `toggle` listener is still attached, so `motion:disclosure-settled` still fires and the rail still re-measures. | Original `+`/`–` text | CSS transitions only |
| **JS disabled entirely**, Chrome/Edge 131+ | **CSS-animated**, via the `@supports (interpolate-size: allow-keywords) and selector(::details-content)` block, scoped to `html:not(.motion-js)` so it can never fight the JS controller — only one of the two is ever live. | Original `+`/`–` text | CSS transitions only |
| **JS disabled entirely**, Firefox / Safari | Native snap-open. Content fully reachable. | Original `+`/`–` text | CSS transitions only |

Nothing in this layer is required for the content to be readable, reachable, or
operable. Everything degrades to "the page as it is today".

### Accessibility notes

- No ARIA is added. Native `<summary>` already exposes an expanded state through
  the details/summary accessibility mapping; a hand-written `aria-expanded`
  duplicates it in Firefox + NVDA.
- Content is never `display:none`'d, `visibility:hidden`'d or `aria-hidden`'d by
  this layer. It is only clipped by `overflow`, and only while animating.
- Focus is never moved, trapped, or blurred. `preventDefault()` on the summary
  click does not affect focus (that is `mousedown`'s job).
- Focus rings are deliberately **not** transitioned — a fading focus ring reads
  as lag to a keyboard user. Instant in both motion modes.
- The `summary` stays above the clipped body (`z-index:1`) during animation so a
  focus ring on it is never sliced by the animating edge.

### One layout-affecting declaration

`html.motion-js .qa > details { align-self: start }`.

`.qa` is a two-column grid, so its `<details>` children inherit
`align-self: stretch` and are sized by the tallest item in the row rather than by
their own content. Without this, a closing disclosure animates down to its true
closed height and then snaps back up to the stretched height on settle. This is a
correctness requirement, not taste. It is scoped to `html.motion-js`, so the
no-JS rendering is unchanged. Visible difference: a closed Q&A card no longer
stretches to match an open sibling.

---

## 5. Scenario walkthrough (verification)

No browser was available. Each scenario below was traced against the code by
hand; three of them found real bugs, which were fixed before this document was
written. Those three are marked **[bug found → fixed]**.

### (a) Open a disclosure, then close it before the opening animation finishes

Click 1 → `run(el, true)`: `open = true`, `expected = true`, measures
`from = 42` (collapsed), `to = 260` (natural), starts a ~215 ms animation, sets
inline `height: 260px`.

Click 2 at t≈100 ms → `onSummaryClick` → `intendedOpen(el)`.

**[bug found → fixed]** The first version used `!el.open`. During an opening
animation `el.open` is already `true`, so that gave `false` = close — correct
here by luck. But during a *closing* animation `el.open` is **also** still `true`
(deliberately — the content must stay in the DOM), so a second click during a
close read as "close again" and the disclosure could never be re-opened
mid-collapse. Fixed by adding `intendedOpen()`, which reverses against the
animation's *destination* (`state.dir`) rather than against `el.open`.

So: click 2 → `intendedOpen` sees `dir === 'open'` → returns `false` → close.
`from = el.getBoundingClientRect().height` is read **before** `anim.cancel()`, so
it is the interpolated ~165 px, not 42 and not 260 — the reversal starts exactly
where the eye is. Cancel fires no `finish`, and the stale finish handler is
double-guarded by `if (s.anim !== anim) return`. New animation runs 165 → 42, and
on finish sets `open = false` and settles. **One** settled event, reporting
`open: false`. ✓

### (b) A disclosure that is `open` on page load

`enhance()` seeds `state.expected = el.open` (`true`) and attaches listeners. It
sets no inline styles and no `data-mo-anim`, so there is no clipping and no
height. CSS transitions do not run on initial render, so the marker renders in
its open position without animating in. The first click reads
`intendedOpen` → `dir` is null → `!el.open` → `false` → animates closed from its
real current height. ✓

The `@supports` block cannot interfere: it is scoped to `html:not(.motion-js)`
and JS has added `.motion-js`. ✓

### (c) Two disclosures opened in rapid succession

State is per-element (`el.__moState`) and each has its own WAAPI animation
object; there is no shared queue and no global "current" element. Both animate
concurrently at their own distance-scaled durations. The spine's per-section
`ResizeObserver` fires throughout both, so the rail stays live; then two separate
`motion:disclosure-settled` events arrive and `measure(); paint();` runs twice.
`measure()` is a pure re-read, so running it twice is harmless. ✓

Rapid clicking of the *same* summary: each click cancels the previous animation
and re-measures from the live interpolated height, so the height is always
continuous — no accumulation, no drift. ✓

### (d) Reduced motion enabled

CSS: all three duration tokens collapse to `1 ms`, which kills every transition
in the file at once (they all read the tokens), plus a blanket
`*{transition-duration:1ms!important; animation-duration:1ms!important}` that
also catches transitions declared in the base sheet or by other agents. `1 ms`
rather than `0` so any `transitionend` listener anywhere still fires.

JS: `durationFor()` returns `0`, which takes the instant path — inline height
cleared, `open` flipped, and `settle()` scheduled on the next animation frame.
**The settled event still fires, still asynchronously, still exactly once.** The
host's re-measure contract is byte-identical in both modes; this was a specific
design goal so the rail cannot behave differently for reduced-motion users.

A change to the OS setting mid-session is picked up live via a `matchMedia`
`change` listener (with the legacy `addListener` fallback for older Safari). ✓

### (e) JS disabled entirely — is the content still reachable?

Yes, completely. Without JS, `html.motion-js` is never added, so:

- No click is intercepted; `<details>` behaves natively.
- The clipping rule `details[data-mo-anim]{overflow:hidden}` never matches,
  because only JS sets that attribute. Nothing is ever hidden.
- The `.qa > details{align-self:start}` rule does not apply — layout is
  unchanged from today.
- The marker morph rules do not apply; the base sheet's `+`/`–` text stands.
- The `@supports` block *does* apply, so Chrome/Edge 131+ still get a real
  animated disclosure with zero JS.

The failure mode is "the site as it exists today". ✓

### (f) Find-in-page landing inside a closed disclosure

Chrome auto-expands a closed `<details>` to reveal a find-in-page match and
fires `toggle`. Our `onToggle` sees `el.open (true) !== state.expected (false)`,
recognises an external change, normalises (clears any inline styles, removes
`data-mo-anim`) and emits `motion:disclosure-settled` with `source: "external"`
so the rail re-measures. No animation is attempted — the browser already
committed the state and there is nothing left to interpolate. ✓

Firefox and Safari do not auto-expand; the match is simply not found. That is
native behaviour and this layer does not make it worse: closed content is hidden
by the UA, not by us, and we add no `content-visibility` or `hidden` of our own.

The same path handles the devbar's `document.querySelectorAll('details')
.forEach(d => d.open = !d.open)` and any future deep-linking. ✓

### (g) Window resized while a disclosure is open

**Settled and open:** there are no inline styles left at all — `settle()` clears
`height` and `overflow`. The disclosure reflows naturally at the new width like
any other block. Nothing to do. ✓

**Mid-animation:** the target height was measured against the old viewport width
and is now wrong. A `resize` listener calls `anim.finish()` on every running
animation, which runs the normal `finish` handler → `settle()` → inline styles
cleared → natural height at the new width. Worst case is a single frame at the
stale target before the finish task runs. The listener is registered once ever,
guarded by `Motion.__resizeBound`. ✓

### Additional scenarios traced

**Nested disclosures.** None exist in the current content, but if an inner one
settles while an outer one is animating, the outer target is stale and the outer
would clip the inner. `settle()` calls `retargetAncestor()`, which finds the
closest ancestor `details[data-mo-anim]` and re-runs it toward the same
destination from its live height. Terminates because it walks strictly upward.

**Loading `03-motion.js` twice.** The IIFE reuses `window.Motion` when
`Motion.__mo` is set, so `__running`, `__resizeBound` and `__observer` survive.
`enhance()` skips any element carrying `data-mo`, so listeners are never
double-attached. Idempotent. ✓

**Late-injected content.** A `MutationObserver` on `documentElement` re-runs
`enhance()` when a `<details>` is added. **[bug found → fixed]** The first
version scheduled a rescan on *any* childList mutation — but the spine's
`paint()` rewrites `audit.textContent` on every scroll frame, which is a
childList mutation of text nodes, so the document was being re-scanned ~60×/sec
during smooth scrolling. The observer now filters on added **element** nodes that
are or contain a `<details>`, and the rescan is `requestAnimationFrame`-debounced.

**`toggle` fires asynchronously.** **[bug found → fixed]** The first version used
a synchronous `internal` counter incremented around `el.open = ...` to recognise
its own changes. Per spec `toggle` is queued as an element task, so the counter
was always back at zero by the time the handler ran, and every controller-driven
open would have been misreported as `source: "external"` and double-signalled.
Replaced with the persistent `state.expected` comparison described in §2.

**Stale settle callbacks.** The instant path (reduced motion, no WAAPI, or a
sub-pixel distance) schedules `settle()` on the next animation frame. If a newer
`run()` — or an external `toggle` — lands before that frame, the stale callback
would strip the new animation's inline styles. Every entry point bumps a
per-element `seq` token and the callback checks it before running.

**Clicks on interactive children of a summary.** `onSummaryClick` bails on
modifier keys, on `defaultPrevented`, and on clicks landing inside an
`a[href]`/`button`/`input`/`select`/`textarea` within the summary, so the
disclosure never eats a link click. (No such children exist today; the
`summary span` metadata is inert.)

**Keyboard.** `<summary>` synthesises a `click` from Enter and Space, so the
single click handler covers keyboard operation with no extra keydown wiring, and
`e.detail === 0` distinguishes it for the `source` field. `preventDefault()` on
`click` reliably suppresses the summary's activation behaviour.

---

## 6. API reference

```js
Motion.enhance(root)     // idempotent; root defaults to document; also accepts
                         // a <details> element directly. Call after injecting
                         // content — or don't, the MutationObserver handles it.
Motion.open(el)          // animated; no-op if already settled open
Motion.close(el)         // animated; no-op if already settled closed
Motion.toggle(el)        // animated; reverses correctly mid-animation
Motion.set(el, open)     // instant, no animation, still emits the settled event.
                         // Use for deep-link / restore-state work.
Motion.T                 // { fast, base, slow, ease, easeExit, reduced }
Motion.EVENT             // "motion:disclosure-settled"
```
