/* =============================================================================
   03-motion.js — animated disclosures + motion glue
   -----------------------------------------------------------------------------
   Plain script. No modules, no imports, no network. Works from file://.
   Safe to load twice. Safe to call Motion.enhance() any number of times.

   PUBLIC API
     Motion.enhance(root)     enhance every <details> in root (default: document)
     Motion.open(el)          animated open
     Motion.close(el)         animated close
     Motion.toggle(el)        animated toggle
     Motion.set(el, open)     instant state change, still fires the signal
     Motion.T                 timing tokens, numeric mirror of 03-motion.css
     Motion.EVENT             "motion:disclosure-settled"

   ---------------------------------------------------------------------------
   THE SIGNAL THE HOST PAGE MUST LISTEN FOR
   ---------------------------------------------------------------------------
     name       "motion:disclosure-settled"
     target     the <details> element;  bubbles: true,  cancelable: false
     timing     AFTER the height animation has fully finished AND all inline
                sizing has been removed — the element is at its final, natural,
                unclipped height. Never fired mid-animation. Always fired
                asynchronously, exactly once per settled state change, in every
                mode including reduced-motion and the no-animation fallback.
     detail     { open: boolean, source: "pointer"|"keyboard"|"api"|"external" }

     Host wiring — one delegated listener replaces the per-element `toggle` one:

       document.addEventListener('motion:disclosure-settled', function(){
         measure(); paint();
       });

     The native `toggle` event still fires as well, but at the START of an
     opening animation (and at the END of a closing one), so its height is about
     to change. Measure on the settled event.
   ============================================================================= */
(function (global) {
  'use strict';

  /* Idempotent install: if a previous copy of this file already ran, reuse its
     object so element state and window listeners are never duplicated. */
  var Motion = (global.Motion && global.Motion.__mo) ? global.Motion : { __mo: true };
  global.Motion = Motion;

  var EVENT = Motion.EVENT = 'motion:disclosure-settled';
  var ATTR  = 'data-mo';        // marks an enhanced <details>
  var ANIM  = 'data-mo-anim';   // "open" | "close", present only while animating
  var KEY   = '__moState';      // per-element state bag

  /* ---------------------------------------------------------------------------
     1. TIMING — numeric mirror of the custom properties in 03-motion.css.
        Change a number there, change it here.
     ------------------------------------------------------------------------ */
  var T = Motion.T = {
    fast: 160,
    base: 220,
    slow: 280,
    ease:     'cubic-bezier(.2,0,0,1)',
    easeExit: 'cubic-bezier(.4,0,1,1)',
    reduced: false
  };

  var mq = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
  T.reduced = !!(mq && mq.matches);
  if (mq) {
    if (mq.addEventListener) mq.addEventListener('change', function (e) { T.reduced = !!e.matches; });
    else if (mq.addListener) mq.addListener(function (e) { T.reduced = !!e.matches; });
  }

  /* Duration scales gently with distance travelled and is clamped hard, so a
     four-row table (~120px) takes ~180ms and the tallest panel on the site
     never exceeds 300ms. Reduced motion collapses this to 0. */
  function durationFor(delta) {
    if (T.reduced) return 0;
    return Math.max(T.fast + 10, Math.min(300, 140 + Math.abs(delta) * 0.35));
  }

  /* Web Animations API is the only hard requirement. Without it we do not
     intercept anything at all — the browser's native snap-open stands, which is
     precisely today's behaviour. Never a broken page. */
  var CAN_ANIMATE = (typeof Element !== 'undefined') &&
                    (typeof Element.prototype.animate === 'function');

  /* ---------------------------------------------------------------------------
     2. STATE

     `expected` is the open-state this controller last committed. It is the only
     way to tell our own state changes apart from someone else's, because the
     `toggle` event is queued as a task and fires LONG after we set .open — any
     synchronous "internal" flag would already be cleared by then.
     ------------------------------------------------------------------------ */
  function state(el) {
    return el[KEY] || (el[KEY] = { anim: null, dir: null, expected: el.open });
  }

  var running = Motion.__running || (Motion.__running = new Set());

  function px(v) { return parseFloat(v) || 0; }

  function raf(fn) {
    if (global.requestAnimationFrame) global.requestAnimationFrame(fn);
    else setTimeout(fn, 16);
  }

  function emit(el, source) {
    el.dispatchEvent(new CustomEvent(EVENT, {
      bubbles: true,
      cancelable: false,
      detail: { open: el.open, source: source || 'api' }
    }));
  }

  /* Height the element would have with open=false, computed WITHOUT touching the
     open attribute (which would fire spurious toggle events and destroy the
     content we are mid-way through animating). */
  function collapsedHeight(el) {
    var summary = el.querySelector(':scope > summary');
    if (!summary) return el.getBoundingClientRect().height;
    var cs = getComputedStyle(el);
    return summary.getBoundingClientRect().height +
           px(cs.paddingTop)     + px(cs.paddingBottom) +
           px(cs.borderTopWidth) + px(cs.borderBottomWidth);
  }

  /* What a toggle should do RIGHT NOW.

     `el.open` is not enough: during a closing animation the element is still
     open (on purpose — the content has to stay in the DOM), so a second click
     would read `!el.open === false` and close it a second time. The animation's
     destination is the real current intent, so reverse against that. */
  function intendedOpen(el) {
    var s = state(el);
    if (s.dir) return s.dir === 'close';
    return !el.open;
  }

  function clearInline(el) {
    el.style.height = '';
    el.style.overflow = '';
    el.removeAttribute(ANIM);
  }

  function settle(el, source) {
    var s = state(el);
    s.anim = null;
    s.dir = null;
    s.expected = el.open;
    running.delete(el);
    clearInline(el);
    emit(el, source);
    retargetAncestor(el);
  }

  /* If this disclosure sits inside another one that is mid-animation, the outer
     animation's target height was measured before the inner one changed size.
     Re-aim it from wherever it currently is. */
  function retargetAncestor(el) {
    var p = el.parentElement && el.parentElement.closest('details[' + ANIM + ']');
    if (!p) return;
    var ps = state(p);
    if (!ps.anim) return;
    run(p, ps.dir === 'open', 'api');   // run() cancels the stale animation itself
  }

  /* ---------------------------------------------------------------------------
     3. THE ANIMATION

     Order of operations is load-bearing; it is what makes interruption work:
       1. measure the CURRENT rendered height first — mid-animation this returns
          the interpolated height, so a reversal starts exactly where the eye is;
       2. only then cancel any running animation;
       3. for opening, flip `open` so the natural target height can be read;
          for closing, leave `open` alone — the content must stay in the DOM
          until the collapse finishes;
       4. commit the target as an inline height, THEN animate to it. Because the
          inline height already equals the end value, there is no one-frame flash
          when the fill:none animation hands control back to CSS.
     ------------------------------------------------------------------------ */
  function run(el, wantOpen, source) {
    var s = state(el);

    /* Sequence token. The instant path settles on the next animation frame; if a
       newer run() starts before that frame, the stale callback must not fire and
       strip the new animation's inline styles. */
    var seq = s.seq = (s.seq || 0) + 1;

    var from = el.getBoundingClientRect().height;      // 1

    if (s.anim) { s.anim.cancel(); s.anim = null; }    // 2

    var to;                                            // 3
    if (wantOpen) {
      if (!el.open) { el.open = true; }
      s.expected = true;
      el.style.height = '';                            // read the natural height
      el.style.overflow = 'hidden';
      to = el.getBoundingClientRect().height;
    } else {
      el.style.overflow = 'hidden';
      to = collapsedHeight(el);
      // `open` stays true until finish — see step 3 above.
    }

    el.setAttribute(ANIM, wantOpen ? 'open' : 'close');
    s.dir = wantOpen ? 'open' : 'close';
    running.add(el);

    var dur = durationFor(to - from);

    /* Instant path: reduced motion, no WAAPI, or nothing to travel. Same
       contract — asynchronous, exactly one settled event. */
    if (dur === 0 || !CAN_ANIMATE || Math.abs(to - from) < 1) {
      el.style.height = '';
      if (!wantOpen && el.open) { el.open = false; }
      s.expected = el.open;
      raf(function () { if (s.seq === seq) settle(el, source); });
      return;
    }

    el.style.height = from + 'px';
    var anim = el.animate(
      { height: [from + 'px', to + 'px'] },
      { duration: dur, easing: wantOpen ? T.ease : T.easeExit, fill: 'none' }
    );
    el.style.height = to + 'px';                       // 4: committed end state
    s.anim = anim;

    anim.addEventListener('finish', function () {
      if (s.anim !== anim) return;                     // superseded by a newer run
      if (!wantOpen && el.open) { el.open = false; }
      settle(el, source);
    });
    /* `cancel` deliberately has no handler: whoever cancels starts a new run()
       in the same task and owns the cleanup. */
  }

  /* ---------------------------------------------------------------------------
     4. EVENT WIRING
     ------------------------------------------------------------------------ */
  function onSummaryClick(e) {
    var summary = e.currentTarget;
    var el = summary.parentElement;
    if (!el || el.tagName !== 'DETAILS') return;
    if (e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    /* Leave genuinely interactive children inside the summary alone. */
    var inner = e.target.closest && e.target.closest('a[href],button,input,select,textarea');
    if (inner && inner !== summary) return;

    e.preventDefault();                    // this controller owns the state change
    run(el, intendedOpen(el), e.detail === 0 ? 'keyboard' : 'pointer');
  }

  /* Anything that changes `open` without going through this controller lands
     here: find-in-page auto-expansion, a deep link, the devbar's "toggle all",
     `d.open = true` from another script. The browser has already committed the
     state so there is nothing left to animate — normalise and emit the settled
     signal immediately so the rail still re-measures. */
  function onToggle(e) {
    var el = e.currentTarget;
    var s = state(el);
    if (el.open === s.expected) return;    // our own change; settle() will emit
    s.seq = (s.seq || 0) + 1;              // invalidate any pending instant-path settle
    if (s.anim) { s.anim.cancel(); s.anim = null; }
    s.dir = null;
    running.delete(el);
    s.expected = el.open;
    clearInline(el);
    emit(el, 'external');
  }

  /* Resize: any in-flight target height was measured against the old viewport.
     Snap to the end state rather than animate towards a stale number. */
  function finishAll() {
    running.forEach(function (el) {
      var s = state(el);
      if (s.anim) { try { s.anim.finish(); } catch (err) { /* already finished */ } }
    });
  }

  if (!Motion.__resizeBound) {
    Motion.__resizeBound = true;
    global.addEventListener('resize', finishAll, { passive: true });
    global.addEventListener('orientationchange', finishAll, { passive: true });
  }

  /* ---------------------------------------------------------------------------
     5. enhance()
     ------------------------------------------------------------------------ */
  Motion.enhance = function (root) {
    root = root || document;

    if (CAN_ANIMATE) document.documentElement.classList.add('motion-js');

    var list = [];
    if (root.nodeType === 1 && root.tagName === 'DETAILS') list.push(root);
    if (root.querySelectorAll) {
      var found = root.querySelectorAll('details');
      for (var i = 0; i < found.length; i++) list.push(found[i]);
    }

    for (var j = 0; j < list.length; j++) {
      var el = list[j];
      if (el.hasAttribute(ATTR)) continue;       // already enhanced — idempotent
      el.setAttribute(ATTR, '');

      var summary = el.querySelector(':scope > summary');
      if (!summary) continue;

      state(el);                                 // seeds expected = el.open

      /* Native <summary> is already keyboard-operable and already exposes an
         expanded state to assistive tech through the details/summary mapping.
         We add no ARIA — a hand-written aria-expanded here doubles up in
         Firefox + NVDA. Content is never display:none'd or aria-hidden by this
         layer; it is only clipped by overflow, and only while animating. */
      if (CAN_ANIMATE) summary.addEventListener('click', onSummaryClick);

      /* Attached even without WAAPI, so the host's re-measure contract holds in
         every browser. */
      el.addEventListener('toggle', onToggle);

      /* Open on load: nothing to animate, nothing to clip. Left untouched. */
    }

    return Motion;
  };

  /* No-ops if the element is already settled in the requested state; still acts
     if it is animating the other way, so a reversal is always possible. */
  Motion.open  = function (el) {
    if (el && !(el.open && !state(el).dir)) run(el, true, 'api');
    return Motion;
  };
  Motion.close = function (el) {
    if (el && !(!el.open && !state(el).dir)) run(el, false, 'api');
    return Motion;
  };
  Motion.toggle = function (el) { if (el) run(el, intendedOpen(el), 'api'); return Motion; };

  /* Instant, unanimated state change that still emits the settled signal. Use
     for deep-link / restore-state work where animation would just be noise. */
  Motion.set = function (el, open) {
    if (!el) return Motion;
    var s = state(el);
    var seq = s.seq = (s.seq || 0) + 1;
    if (s.anim) { s.anim.cancel(); s.anim = null; }
    s.dir = null;
    if (el.open !== !!open) el.open = !!open;
    s.expected = el.open;
    running.delete(el);
    clearInline(el);
    raf(function () { if (s.seq === seq) settle(el, 'api'); });
    return Motion;
  };

  /* ---------------------------------------------------------------------------
     6. BOOT + late-arriving content

     The chapter view is rendered from JS on this site and future content may be
     too, so we watch for injected <details>. The observer filters on added
     ELEMENT nodes containing a <details>: the host's paint() rewrites
     `audit.textContent` on every scroll frame, which is a childList mutation of
     text nodes — without this filter we would re-scan the document 60×/sec.
     ------------------------------------------------------------------------ */
  function hasDetails(node) {
    if (node.nodeType !== 1) return false;
    return node.tagName === 'DETAILS' ||
           (node.querySelector && !!node.querySelector('details'));
  }

  function boot() {
    Motion.enhance(document);

    if (!Motion.__observer && global.MutationObserver) {
      var queued = false;
      Motion.__observer = new MutationObserver(function (records) {
        if (queued) return;
        for (var i = 0; i < records.length; i++) {
          var added = records[i].addedNodes;
          for (var k = 0; k < added.length; k++) {
            if (hasDetails(added[k])) {
              queued = true;
              raf(function () { queued = false; Motion.enhance(document); });
              return;
            }
          }
        }
      });
      Motion.__observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

})(typeof window !== 'undefined' ? window : this);
