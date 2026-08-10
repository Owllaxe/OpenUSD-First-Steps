/* ============================================================================
   Scan — the in-page scan layer (.abstract) for "First Steps in OpenUSD"
   ----------------------------------------------------------------------------
   Plain JS. No modules, no imports, no network. Works from file://.

   WHAT THIS IS
   ------------
   The `.abstract` block at the top of a chapter is a list of that chapter's
   sections. Static, it is useful once. This controller makes it the reader's
   map: it shows where they are, how far they have read, and gets them anywhere
   in one click.

   WHAT THIS IS NOT
   ----------------
   It does NOT measure sections, does NOT compute a reading line, does NOT
   decide which section is active. The Spine engine (01-scroll-engine.js) owns
   all of that. This file MIRRORS the engine's decision onto the abstract.
   There is exactly one source of truth for "which section is current", and it
   lives in Spine.paint().

   HOW IT LEARNS THE ACTIVE SECTION  (see 11-scan-notes.md §2)
   -----------------------------------------------------------
   Preferred : a `spine:section` CustomEvent from the engine. The engine does
               NOT emit this today. If/when it does, this file uses it with no
               changes required here.
   Today     : a MutationObserver on `#rail` watching `class` on `.seg`
               elements. The rail IS the engine's rendered active state, so
               reading it is derivation, not duplication. Segment index i
               corresponds to `.sect` index i — that is the engine's own
               documented invariant (bindChapter / paint).

   PUBLIC API (all on window.Scan)
   -------------------------------
     Scan.boot(config)   -> one-time boot. Idempotent. Auto-called on DOM ready.
     Scan.bind(root)     -> (re)bind to a chapter body. root optional; defaults
                            to the visible [data-chapter-body]. Idempotent.
     Scan.refresh()      -> re-read the active section and repaint the rows.
     Scan.active()       -> { index, id, section } or null.
     Scan.destroy()      -> removes every listener and observer this file added.

   config
   ------
     topOffset : 58   px cleared for the sticky masthead on a jump. MUST match
                      Spine's `topOffset`. See notes §2.2 — this constant is
                      duplicated only because Spine does not expose its scroll.
     jumpFocus : true set false to suppress the focus move to the heading.
   ========================================================================== */
(function (global) {
  'use strict';

  var doc = global.document;

  /* ---------------------------------------------------------------- helpers */
  function $(sel, root) { return (root || doc).querySelector(sel); }
  function $$(sel, root) {
    return Array.prototype.slice.call((root || doc).querySelectorAll(sel));
  }
  function reduced() {
    try { return global.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    catch (e) { return false; }
  }

  /* ------------------------------------------------------------------ state */
  var CFG = { topOffset: 58, jumpFocus: true };

  var S = {
    booted: false,
    body: null,        // the [data-chapter-body] we are bound to
    sects: [],         // .sect elements of that body, in DOM order == seg order
    rows: [],          // { a, box, i }  i = index into S.sects, or -1
    idx: -1,           // last applied active index
    railObs: null,     // MutationObserver on #rail
    viewObs: null,     // MutationObserver on body[data-view]
    off: [],           // teardown thunks
    syncQueued: false,
    bindQueued: false,
    tabbed: null       // element we gave a temporary tabindex="-1"
  };

  /* ------------------------------------------------------- DOM resolution */

  /* The host keeps every chapter body in the DOM and hides the inactive ones
     (Spine.showBody sets `hidden` AND `display:none`). The visible one is the
     one we bind to. */
  function activeBody() {
    var bodies = $$('[data-chapter-body]');
    for (var i = 0; i < bodies.length; i++) {
      if (!bodies[i].hidden && bodies[i].style.display !== 'none') return bodies[i];
    }
    // Single-body page, or a page that never wrapped its chapters.
    return $('#chapter .wrap') || $('#chapter') || null;
  }

  function inChapterView() {
    return doc.body && doc.body.dataset && doc.body.dataset.view === 'chapter';
  }

  /* id lookup, scoped to the bound body FIRST. Chapter ids can collide across
     chapters (see notes §4 — we ask the content agents to make them unique);
     scoping means a collision cannot make US jump into a hidden chapter. */
  function byId(id, root) {
    if (!id) return null;
    var hit = null;
    if (root) {
      try {
        hit = root.querySelector('#' + (global.CSS && CSS.escape ? CSS.escape(id) : id));
      } catch (e) { hit = null; }
      if (!hit) {
        // Attribute form: survives ids that are not valid CSS identifiers.
        var all = root.getElementsByTagName('*');
        for (var i = 0; i < all.length; i++) {
          if (all[i].id === id) { hit = all[i]; break; }
        }
      }
    }
    return hit || doc.getElementById(id);
  }

  function hashOf(a) {
    var h = a.getAttribute('href') || '';
    if (h.charAt(0) !== '#' || h.length < 2) return '';
    try { return decodeURIComponent(h.slice(1)); } catch (e) { return h.slice(1); }
  }

  /* -------------------------------------------------------------- binding */

  function clearRows() {
    for (var i = 0; i < S.rows.length; i++) {
      var r = S.rows[i];
      r.box.classList.remove('is-on', 'is-done');
      r.a.removeAttribute('aria-current');
    }
  }

  function bind(root) {
    var body = root || activeBody();

    // Home view, or nothing to bind to: drop state, leave the DOM clean.
    if (!body || !inChapterView()) {
      clearRows();
      S.body = null; S.sects = []; S.rows = []; S.idx = -1;
      return;
    }

    clearRows();
    S.body = body;
    S.sects = $$('.sect', body);
    S.rows = [];

    // Every in-page anchor inside any .abstract in this body. Tolerant of the
    // abstract being <div>, <nav> or <aside>, and of rows being <li><a> or a
    // bare <a> — we mark the closest <li> when there is one.
    $$('.abstract a[href^="#"]', body).forEach(function (a) {
      var target = byId(hashOf(a), body);
      var sect = target ? (target.closest ? target.closest('.sect') : null) : null;
      if (!sect && target && target.classList && target.classList.contains('sect')) sect = target;
      var i = sect ? S.sects.indexOf(sect) : -1;
      // The row container is the <li> when there is one — but only if that <li>
      // is genuinely inside the abstract. If `.abstract` itself sits inside
      // some other list, closest('li') would escape upward and we would mark a
      // completely unrelated element.
      var ab = a.closest ? a.closest('.abstract') : null;
      var li = a.closest ? a.closest('li') : null;
      if (li && ab && !ab.contains(li)) li = null;
      S.rows.push({ a: a, box: li || a, i: i });
    });

    S.idx = -1;
    apply(activeIndex());
  }

  function scheduleBind() {
    if (S.bindQueued) return;
    S.bindQueued = true;
    requestAnimationFrame(function () { S.bindQueued = false; bind(null); });
  }

  /* ------------------------------------------- the active-section signal */

  /* Read the engine's OWN rendered decision. `.seg` index === `.sect` index.
     Returns -1 when the rail is empty (home view, or mid-rebuild). */
  function activeIndex() {
    var rail = $('#rail');
    if (!rail) return -1;
    var segs = rail.getElementsByClassName('seg');
    for (var i = 0; i < segs.length; i++) {
      if (segs[i].classList.contains('on')) return i;
    }
    return -1;
  }

  function apply(i) {
    if (i === S.idx) return;
    S.idx = i;
    for (var k = 0; k < S.rows.length; k++) {
      var r = S.rows[k];
      var on = r.i > -1 && r.i === i;
      var done = r.i > -1 && i > -1 && r.i < i;
      r.box.classList.toggle('is-on', on);
      r.box.classList.toggle('is-done', done);
      // aria-current="location" — the WAI-ARIA value for "the current item in
      // a set of links to places within the page". The rail uses "true"; both
      // resolve to the same state, and they are driven by the same index.
      if (on) r.a.setAttribute('aria-current', 'location');
      else r.a.removeAttribute('aria-current');
    }
  }

  function sync() { apply(activeIndex()); }

  function scheduleSync() {
    if (S.syncQueued) return;
    S.syncQueued = true;
    requestAnimationFrame(function () { S.syncQueued = false; sync(); });
  }

  /* ------------------------------------------------------------- jumping */

  /* Move focus to the target heading so a keyboard or screen-reader user is
     actually taken there, not just scrolled there.

     Done BEFORE the scroll, with preventScroll, so:
       - the browser's own focus-scroll cannot fight Lenis;
       - under reduced motion the jump is not silent;
       - two clicks in quick succession cannot leave focus on the first target
         (there is no deferred callback to go stale). */
  function focusHeading(sect) {
    if (!CFG.jumpFocus || !sect) return;
    var h = sect.querySelector('h2') || sect.querySelector('h3') || sect;

    /* Return any previously borrowed tabindex before borrowing another — but
       NEVER for the element we are about to focus again. Stripping tabindex
       from the currently-focused element makes it unfocusable, which queues a
       focusout whose target still equals S.tabbed; our focusout handler would
       then strip the tabindex we are about to re-add. Same row clicked twice
       in a row is exactly that case. */
    if (S.tabbed && S.tabbed !== h) releaseTab();

    if (!h.hasAttribute('tabindex')) {
      h.setAttribute('tabindex', '-1');
      h.setAttribute('data-scan-tab', '');
      S.tabbed = h;
    }
    try { h.focus({ preventScroll: true }); }
    catch (e) { h.focus(); }
  }

  function releaseTab() {
    if (!S.tabbed) return;
    var h = S.tabbed;
    S.tabbed = null;
    if (h.hasAttribute('data-scan-tab')) {
      h.removeAttribute('tabindex');
      h.removeAttribute('data-scan-tab');
    }
  }

  /* Scroll using the engine's scroller, so Lenis and the masthead offset are
     respected. NOTE: Spine exposes no scrollToSection(), so we drive its Lenis
     instance directly and duplicate `topOffset`. See notes §2.2 — replacing
     this whole function with `Spine.scrollToSection(target)` is the ask. */
  function jumpTo(target) {
    var Spine = global.Spine;

    if (Spine && typeof Spine.scrollToSection === 'function') {
      Spine.scrollToSection(target);                 // preferred, if it lands
      return;
    }
    var lenis = Spine && Spine.lenis;
    if (lenis && typeof lenis.scrollTo === 'function') {
      try {
        lenis.scrollTo(target, {
          offset: -CFG.topOffset,
          immediate: reduced(),
          force: true
        });
        return;
      } catch (e) { /* fall through to native */ }
    }
    // Native path — identical to Spine's own fallback. Relies on the existing
    // `.sect { scroll-margin-top: calc(var(--top) + 8px) }` for the masthead.
    if (target.scrollIntoView) {
      target.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    }
  }

  /* One delegated listener on the document: survives every chapter swap, needs
     no rebinding, and leaks nothing. */
  function onClick(e) {
    if (e.defaultPrevented) return;
    if (e.button !== undefined && e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    var t = e.target;
    if (!t || !t.closest) return;
    var a = t.closest('.abstract a[href^="#"]');
    if (!a) return;
    // Only ours: an abstract inside the chapter view.
    if (!inChapterView()) return;

    var root = S.body || activeBody();
    var target = byId(hashOf(a), root);
    if (!target) return;                       // unresolvable: let the browser try

    var sect = (target.closest && target.closest('.sect')) ||
               (target.classList && target.classList.contains('sect') ? target : null);

    e.preventDefault();

    focusHeading(sect || target);
    jumpTo(sect || target);

    // Behave like a link without pushing a history entry per click (a chapter
    // has ~9 rows; pushState would make Back useless). replaceState keeps the
    // URL copyable/bookmarkable. Guarded: some browsers throw on file://.
    try {
      if (global.history && history.replaceState) {
        history.replaceState(null, '', '#' + hashOf(a));
      }
    } catch (err) { /* URL stays as-is; navigation already happened */ }

    // The rail repaints on the next scroll frame; nudge in case the target is
    // already on screen and no scroll event follows.
    scheduleSync();
  }

  /* ------------------------------------------------ observers / listeners */

  function watchRail() {
    var rail = $('#rail');
    if (!rail || typeof MutationObserver !== 'function') return;

    S.railObs = new MutationObserver(function (recs) {
      var structural = false;
      for (var i = 0; i < recs.length; i++) {
        if (recs[i].type === 'childList') { structural = true; break; }
      }
      // Rail rebuilt => Spine.bindChapter ran => a new chapter is on screen.
      if (structural) scheduleBind();
      else scheduleSync();
    });

    /* attributeFilter is load-bearing. Spine writes `aria-current` and
       `style.flex` on segments every frame; observing those would wake this
       observer 60x/second. `class` only mutates when the active index actually
       changes (classList.toggle with an unchanged force value performs no
       update steps and therefore queues no record). */
    S.railObs.observe(rail, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: ['class']
    });
  }

  function watchView() {
    if (!doc.body || typeof MutationObserver !== 'function') return;
    S.viewObs = new MutationObserver(function () { scheduleBind(); });
    S.viewObs.observe(doc.body, { attributes: true, attributeFilter: ['data-view'] });
  }

  /* ---------------------------------------------------------------- boot */

  function boot(config) {
    if (S.booted) return global.Scan;
    config = config || {};
    if (config.topOffset != null) CFG.topOffset = config.topOffset;
    if (config.jumpFocus != null) CFG.jumpFocus = !!config.jumpFocus;

    // Gates every JS-only state style. Without JS the abstract is a plain list
    // of anchors and none of 11-scan.css applies.
    doc.documentElement.classList.add('scan-js');

    doc.addEventListener('click', onClick);
    S.off.push(function () { doc.removeEventListener('click', onClick); });

    // Forward-compatible: if the engine ever emits this, we prefer it and the
    // rail observer simply becomes redundant. Nothing here needs to change.
    var onSpine = function (e) {
      if (e && e.detail && typeof e.detail.index === 'number') apply(e.detail.index);
      else sync();
    };
    doc.addEventListener('spine:section', onSpine);
    S.off.push(function () { doc.removeEventListener('spine:section', onSpine); });

    // A disclosure changing height can move the reading line across a section
    // boundary. Spine re-measures and repaints on this event; we re-read after.
    var onSettled = function () { scheduleSync(); };
    doc.addEventListener('motion:disclosure-settled', onSettled);
    S.off.push(function () { doc.removeEventListener('motion:disclosure-settled', onSettled); });

    // Focus borrowed by a jump is returned when it leaves.
    var onFocusOut = function (e) {
      if (S.tabbed && e.target === S.tabbed) releaseTab();
    };
    doc.addEventListener('focusout', onFocusOut);
    S.off.push(function () { doc.removeEventListener('focusout', onFocusOut); });

    watchRail();
    watchView();

    S.booted = true;
    bind(null);
    return global.Scan;
  }

  function destroy() {
    clearRows();
    releaseTab();
    if (S.railObs) { try { S.railObs.disconnect(); } catch (e) {} S.railObs = null; }
    if (S.viewObs) { try { S.viewObs.disconnect(); } catch (e) {} S.viewObs = null; }
    while (S.off.length) { try { S.off.pop()(); } catch (e) {} }
    doc.documentElement.classList.remove('scan-js');
    S.body = null; S.sects = []; S.rows = []; S.idx = -1;
    S.booted = false;
  }

  global.Scan = {
    boot: boot,
    bind: function (root) { if (!S.booted) return boot(); bind(root || null); return global.Scan; },
    refresh: function () { sync(); return global.Scan; },
    active: function () {
      if (S.idx < 0 || !S.sects[S.idx]) return null;
      return { index: S.idx, id: S.sects[S.idx].id || null, section: S.sects[S.idx] };
    },
    destroy: destroy
  };

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', function () { boot(); }, { once: true });
  } else {
    boot();
  }
})(window);
