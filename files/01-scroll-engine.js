/* ============================================================================
   Spine — scroll engine + travelling section rail for "First Steps in OpenUSD"
   ----------------------------------------------------------------------------
   Plain JS. No modules, no imports, no network. Paste inside a <script> tag
   AFTER the DOM it operates on (or call Spine.init on DOMContentLoaded).

   PUBLIC API (all on window.Spine)
   --------------------------------
     Spine.init(config)      -> boots the engine. Safe to call once.
     Spine.openChapter(n)    -> switches to chapter view for chapter number n.
     Spine.goHome()          -> switches to the home view.
     Spine.remeasure()       -> force a re-measure + repaint (coalesced to rAF).
     Spine.current()         -> the active chapter object, or null on home.
     Spine.destroy()         -> tears everything down (observers, listeners).
     Spine.lenis             -> the Lenis instance, or null.

   config
   ------
     strings  : optional overrides for the engine's own UI text. See STRINGS
                below for the keys; each value is a function, not a template.
     chapters : REQUIRED array, the single source of truth for chapter identity.
                Each entry: { n, t|title, d|desc, s|sections, m|minutes, p|progress }
     onNavigate(chapter|null)  optional callback after every view switch. The
                host uses this to close its menu; the engine does not own the menu.
     readingLine : 0.35   fraction of the viewport that defines the reading line
     topOffset   : 58     px subtracted on rail-click scrolls (52px masthead + 6)
     placeholderTemplateId : 'chapPlaceholder'  optional <template> id

   See 01-scroll-notes.md for the DOM/CSS contract the host page must satisfy.
   ========================================================================== */
(function (global) {
  'use strict';

  /* ---------------------------------------------------------------- helpers */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };
  var clamp = function (lo, v, hi) { return v < lo ? lo : (v > hi ? hi : v); };
  var clamp01 = function (v) { return clamp(0, v, 1); };

  function docHeight() {
    var d = document.documentElement, b = document.body;
    return Math.max(d.scrollHeight, b ? b.scrollHeight : 0);
  }

  /* ----------------------------------------------------------------- strings */
  /* Every user-visible string the engine produces, in one table. Each is a
     FUNCTION of the chapter object it describes rather than a template with a
     placeholder in it: word order moves between languages, and "Chapter 3 of 6"
     is not a reordering of the same pieces in Chinese. Override the whole table
     or any single entry with Spine.init({ strings: {...} }) — see
     src/parts-zh/v4-template.html, which passes the Chinese set. */
  var STRINGS = {
    heading: function (c) { return 'Chapter ' + c.n + ' · ' + c.title; },
    unwritten: function () {
      return 'This chapter is not written yet. Only Chapter 2 has real content in this ' +
             'prototype. Nothing here is a stand-in for the real thing — there is ' +
             'simply no text yet.';
    },
    crumb: function (c, total) {
      return 'Chapter ' + c.n + ' of ' + total + ' · ' + c.title +
             ' · ' + c.sections + ' sections · ~' + c.minutes + ' min';
    },
    homeCrumb: function (total) { return total + ' chapters'; },
    capDone: function (c) { return 'Chapter ' + c.n + ' complete.'; },
    capTodo: function (c) { return 'Chapter ' + c.n + ' is not written yet.'; },
    capNext: function (nxt) {
      return 'Next: Chapter ' + nxt.n + ' · ' + nxt.title + ' — ' + nxt.desc;
    },
    capLast: function () { return 'That is the last chapter.'; },
    capGo: function (nxt) { return 'Continue to Chapter ' + nxt.n + ' →'; }
  };

  /* ------------------------------------------------------------------ state */
  var S = {
    booted: false,
    cfg: null,
    chapters: [],          // normalised chapter objects
    cur: null,             // active chapter object, or null (home)
    lenis: null,
    reduce: false,
    // live chapter binding — rebuilt on every openChapter, torn down on goHome
    sects: [],             // .sect elements of the ACTIVE chapter body
    segs: [],              // one rail <button> per section, same index
    M: [],                 // measured geometry in DOCUMENT coordinates
    // plumbing
    obs: [],               // every ResizeObserver we own
    off: [],               // every removeListener thunk we own
    rafId: 0,
    scrollMax: 0,          // cached in measure(); reading scrollHeight per frame thrashes layout
    railH: 0,              // rail's inner height, cached in measure()
    segH: 26,              // one rail row's height, cached in measure()
    segPad: 10,            // breathing room at each end of the rail
    remeasureQueued: false,
    paintQueued: false,
    measuring: false       // re-entrancy guard against ResizeObserver loops
  };

  var el = {};             // cached chrome elements

  /* ------------------------------------------------------- chapter identity */

  // Accepts both the terse prototype shape {n,t,d,s,m,p} and verbose keys.
  function normaliseChapter(c) {
    return {
      n:        c.n,
      title:    c.title    != null ? c.title    : c.t,
      desc:     c.desc     != null ? c.desc     : c.d,
      sections: c.sections != null ? c.sections : c.s,
      minutes:  c.minutes  != null ? c.minutes  : c.m,
      progress: c.progress != null ? c.progress : (c.p || 0),
      // written === "this chapter has a real [data-chapter-body] in the DOM"
      written:  false
    };
  }
  function chapterByNumber(n) {
    n = Number(n);
    for (var i = 0; i < S.chapters.length; i++) if (S.chapters[i].n === n) return S.chapters[i];
    return null;
  }
  function nextChapter(c) {
    var i = S.chapters.indexOf(c);
    return (i > -1 && i + 1 < S.chapters.length) ? S.chapters[i + 1] : null;
  }
  function bodyFor(c) {
    return $('[data-chapter-body="' + c.n + '"]', el.chapter);
  }

  /* ------------------------------------------------------------- placeholder */

  /* An unwritten chapter must SAY it is unwritten. It must never silently
     render another chapter's content under a borrowed title. */
  function buildPlaceholder(c) {
    var host = el.mount, tpl = null, node;
    if (S.cfg.placeholderTemplateId) tpl = document.getElementById(S.cfg.placeholderTemplateId);

    if (tpl && tpl.content) {
      node = document.createElement('div');
      node.appendChild(tpl.content.cloneNode(true));
    } else {
      // Fallback markup — deliberately minimal; the host page owns real content.
      node = document.createElement('div');
      var sec = document.createElement('section');
      sec.className = 'sect';
      sec.setAttribute('data-label', 'Not written yet');
      sec.innerHTML =
        '<div class="shead"><span class="n">--</span>' +
        '<h2 data-slot="heading"></h2></div>' +
        '<div class="brief"><em>Status</em><p data-slot="body"></p></div>' +
        '<div class="endcap" data-endcap>' +
        '<b data-endcap-title></b> <span data-endcap-next></span>' +
        '<br><button type="button" data-endcap-go hidden></button></div>';
      node.appendChild(sec);
    }

    // Fill slots with textContent (never innerHTML) so titles cannot inject markup.
    var h = $('[data-slot="heading"]', node);
    if (h) h.textContent = S.str.heading(c);
    var t = $('[data-slot="title"]', node);
    if (t) t.textContent = c.title;
    var num = $('[data-slot="number"]', node);
    if (num) num.textContent = String(c.n);
    var b = $('[data-slot="body"]', node);
    if (b) b.textContent = S.str.unwritten();

    var wrap = document.createElement('div');
    wrap.setAttribute('data-chapter-body', String(c.n));
    wrap.setAttribute('data-generated', '');
    while (node.firstChild) wrap.appendChild(node.firstChild);
    host.appendChild(wrap);
    return wrap;
  }

  /* The chapter array carries the standalone guide as n:0, which is not part
     of the numbered run — so "of N" counts the numbered chapters only. */
  function numberedCount() {
    var n = 0;
    for (var i = 0; i < S.chapters.length; i++) if (S.chapters[i].n > 0) n++;
    return n;
  }

  /* Every chapter-identity surface derives from ONE chapter object. */
  function paintIdentity(c) {
    // crumb
    if (el.crumb) {
      el.crumb.textContent = c
        ? S.str.crumb(c, numberedCount())
        : (S.cfg.homeCrumb || S.str.homeCrumb(numberedCount()));
    }
    // menu rows / chapter cards: .cur marks the chapter we are actually in.
    // End-cap buttons also carry data-goto-chapter (they point at the NEXT
    // chapter) so they are excluded from the "you are here" marking.
    $$('[data-goto-chapter]:not([data-endcap-go])').forEach(function (node) {
      var isCur = !!c && Number(node.getAttribute('data-goto-chapter')) === c.n;
      node.classList.toggle('cur', isCur);
      if (isCur) node.setAttribute('aria-current', 'true');
      else node.removeAttribute('aria-current');
    });
    if (!c) return;

    // end-cap(s) inside the ACTIVE body only — so text can never belong to
    // a different chapter than the one on screen.
    var body = bodyFor(c);
    if (!body) return;
    var nxt = nextChapter(c);
    $$('[data-endcap]', body).forEach(function (cap) {
      var title = $('[data-endcap-title]', cap);
      var next = $('[data-endcap-next]', cap);
      var go = $('[data-endcap-go]', cap);
      if (title) {
        title.textContent = c.written ? S.str.capDone(c) : S.str.capTodo(c);
      }
      if (next) {
        next.textContent = nxt ? S.str.capNext(nxt) : S.str.capLast();
      }
      if (go) {
        if (nxt) {
          go.hidden = false;
          go.textContent = S.str.capGo(nxt);
          go.setAttribute('data-goto-chapter', String(nxt.n));
        } else {
          go.hidden = true;
          go.removeAttribute('data-goto-chapter');
        }
      }
    });
  }

  /* =====================================================================
     COORDINATE SPACES  (the part worth reading twice)
     ---------------------------------------------------------------------
     Three spaces are in play:

       (1) DOCUMENT space  — y measured from the top of the document.
           Sections live here:  top = rect.top + window.scrollY.
           M[] is entirely in document space.

       (2) VIEWPORT space  — y measured from the top of the window.
           Rail segments live here: the rail is position:fixed, and
           getBoundingClientRect() already returns viewport coords, so it
           needs NO scroll correction.

       (3) SCROLL space    — window.scrollY, range [0, scrollMax].

     The "reading line" is a single value in DOCUMENT space that drives the
     active segment and each segment's --i intensity. Naively it is:

           line = scrollY + innerHeight * READ            (READ = 0.35)

     THAT NAIVE FORM IS THE BUG. scrollY tops out at scrollMax = docH - vh,
     so the naive line tops out at  docH - 0.65*vh.  Everything inside the
     last 0.65 viewport-heights of the document is therefore NEVER above the
     reading line: the final section never activates and progress never
     reaches 100%. Clamping the line to `end` does not help, because the
     line stops moving before it gets there.

     Fix: treat the reading line as a LINEAR REMAP of scroll onto the
     chapter's document-space extent [start, end]:

           yStart = max(0,        start - vh*READ)   // scroll where line == start
           yEnd   = min(scrollMax, end   - vh*READ)  // scroll where line == end
           t      = (scrollY - yStart) / (yEnd - yStart)
           line   = start + (end - start) * t

     When the document is tall enough that `end - vh*READ <= scrollMax`, the
     slope is exactly 1 and `line` is byte-for-byte the physical reading line.
     Only when the document physically cannot scroll far enough does the slope
     rise above 1, and it rises by exactly the amount needed for the line to
     land on `end` at maximum scroll. So the last section always activates and
     progress always reaches 100%, without lying about position anywhere else.

     Progress % is `t`, i.e. chapter progress in the rail's own coordinate
     space — not scrollY / scrollMax, which would include the home view,
     the masthead and the trailing page padding.
     ===================================================================== */

  function measure() {
    if (S.measuring) return;                     // RO re-entrancy guard
    if (document.body.dataset.view !== 'chapter' || !S.sects.length) return;
    S.measuring = true;
    try {
      var sy = window.scrollY;
      var m = [], any = false;
      for (var i = 0; i < S.sects.length; i++) {
        var r = S.sects[i].getBoundingClientRect();
        if (r.height > 0) any = true;
        m.push({ top: r.top + sy, h: r.height, bottom: r.top + sy + r.height });
      }
      // A hidden/zero-height read is garbage — keep the previous good numbers.
      if (!any) return;
      S.M = m;
      // docHeight() forces a layout read; do it here (a handful of times per
      // session) rather than inside the 60 fps paint loop. Every path that can
      // change document height routes through scheduleRemeasure() -> measure().
      S.scrollMax = Math.max(0, docHeight() - window.innerHeight);
      /* Rail geometry. Rows are absolutely positioned and MOVED by paint(),
         so unlike the old proportional bar their heights owe nothing to the
         sections'. Both numbers come from the DOM rather than from a constant
         so the CSS stays the single source of truth for --segh. */
      S.railH = el.rail.clientHeight || 0;
      if (S.segs.length) S.segH = S.segs[0].offsetHeight || S.segH;
    } finally {
      S.measuring = false;
    }
  }

  /* ---------------------------------------------------------------- rowY
     The rail row for section j, in rail-local pixels.

     Each row has two slots, both fixed for a given chapter:

       park(j) = pad + j*H                  its place in the read pile, at the
                                            TOP of the rail
       wait(j) = railH - pad - (N-j)*H      its place in the unread pile, at
                                            the BOTTOM of the rail

     Both are strictly increasing in j with a step of exactly H, so the two
     piles are each perfectly spaced. A row travels between its own two slots
     on p — how far the reading line has moved through THAT section:

       p(j) = (line - top_j) / height_j, clamped to [0,1]

     p is 0 before the section is reached, 1 once it is passed, so at the head
     of a chapter every row is on its wait slot and at the foot every row is on
     its park slot — exactly the two end states, with no special-casing.

     WHY ROWS CANNOT STACK. A travelling row j is somewhere in [park(j),
     wait(j)]. Everything above it (0..j-1) has p=1 and is parked at park(j)-H
     or higher; everything below it (j+1..) has p=0 and is waiting at wait(j)+H
     or lower. So the nearest neighbour in either direction is a full H away at
     the moment of contact, and two rows can never travel at once (p is only
     strictly between 0 and 1 for the section the line is inside). The gap is
     never less than H, whatever the section lengths.

     On a short viewport the two piles can meet — 2*N*H > railH. Then wait(j)
     lands above park(j) and the max() below simply parks that row from the
     start rather than letting it travel backwards. */
  function rowY(j, line) {
    var N = S.segs.length, H = S.segH, pad = S.segPad;
    var park = pad + j * H;
    var wait = Math.max(park, S.railH - pad - (N - j) * H);
    var m = S.M[j];
    var p = clamp01((line - m.top) / Math.max(1, m.h));
    return wait + (park - wait) * p;
  }

  function paint() {
    if (document.body.dataset.view !== 'chapter' || !S.M.length) return;
    var M = S.M, last = M.length - 1;
    var vh = window.innerHeight;
    var READ = S.cfg.readingLine;

    var start = M[0].top;
    var end = M[last].bottom;
    var span = Math.max(1, end - start);

    var scrollMax = S.scrollMax;
    var y = window.scrollY;

    var yStart = Math.max(0, start - vh * READ);
    var yEnd = Math.min(scrollMax, end - vh * READ);

    var t;
    if (yEnd > yStart) t = clamp01((y - yStart) / (yEnd - yStart));
    else if (scrollMax > 0) t = clamp01(y / scrollMax);   // chapter shorter than the remap window
    else t = 1;                                           // chapter fits on one screen

    var line = start + span * t;                          // DOCUMENT space, always in [start, end]

    // active section = last one whose top is at or above the reading line
    var i = 0;
    for (var k = 0; k < M.length; k++) if (line >= M[k].top) i = k;

    for (var j = 0; j < S.segs.length; j++) {
      var seg = S.segs[j];
      seg.classList.toggle('on', j === i);
      seg.classList.toggle('done', j < i);
      if (j === i) seg.setAttribute('aria-current', 'true');
      else seg.removeAttribute('aria-current');

      /* Where the row goes. Quantised to a half pixel and edge-triggered:
         paint() runs every frame, style writes must not. */
      var y = Math.round(rowY(j, line) * 2) / 2;
      if (seg._y !== y) { seg._y = y; seg.style.setProperty('--y', y + 'px'); }
    }

    // Broadcast the active section so other layers (the .abstract scan list)
    // derive from the SAME index rather than computing a second, drifting one.
    // Edge-triggered only — paint() runs every frame, this must not.
    if (i !== S.lastSent) {
      S.lastSent = i;
      document.dispatchEvent(new CustomEvent('spine:section', {detail: {
        index: i, total: M.length, section: S.sects[i], chapter: S.cur,
        progress: t
      }}));
    }

    // How far through the ACTIVE section the reading line sits. The travelling
    // dot that used to be placed from this is gone — the rail's own colour ramp
    // now carries position within a section — but the audit readout still wants
    // the fraction, and it is what `--i` above is derived from.
    var f = clamp01((line - M[i].top) / Math.max(1, M[i].h));

    var p = Math.round(t * 100);
    if (el.pct) el.pct.textContent = p + '%';
    if (el.audit) {
      el.audit.textContent = '§' + (i + 1) + '/' + M.length + ' · ' +
        Math.round(f * 100) + '% through · chapter ' + p + '%';
    }
  }

  /* --------------------------------------------------- coalesced scheduling */

  function queuePaint() {
    if (S.paintQueued) return;
    S.paintQueued = true;
    requestAnimationFrame(function () { S.paintQueued = false; paint(); });
  }

  /* Every "the world changed size" path funnels through here. It is coalesced
     to one rAF so a burst of ResizeObserver callbacks costs one layout pass,
     and it ALWAYS tells Lenis, because Lenis's own dimension refresh is
     debounced by 250 ms — long enough for a user to flick the wheel and be
     clamped against a stale, too-short limit. */
  function scheduleRemeasure() {
    if (S.remeasureQueued) return;
    S.remeasureQueued = true;
    requestAnimationFrame(function () {
      S.remeasureQueued = false;
      measure();
      syncLenis();
      paint();
    });
  }

  function syncLenis() {
    // lenis.resize() re-reads documentElement.scrollHeight AND re-syncs
    // animatedScroll/targetScroll to the real scrollTop. The second half
    // matters when the document SHRINKS (chapter -> home): without it Lenis
    // keeps an animatedScroll far beyond the new limit.
    if (S.lenis) { try { S.lenis.resize(); } catch (e) {} }
  }

  /* ------------------------------------------------------------- scrolling */

  function scrollToTopNow() {
    if (S.lenis) S.lenis.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo(0, 0);
  }

  function scrollToSection(target) {
    if (S.lenis) {
      S.lenis.scrollTo(target, { offset: -S.cfg.topOffset });
    } else {
      // Native fallback. .sect has scroll-margin-top in CSS, which is what
      // clears the sticky masthead here.
      target.scrollIntoView({
        behavior: S.reduce ? 'auto' : 'smooth',
        block: 'start'
      });
    }
  }

  function startDriver() {
    stopDriver();
    S.reduce = global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var hasLenis = typeof global.Lenis === 'function';

    if (hasLenis && !S.reduce) {
      S.lenis = new global.Lenis({
        duration: 1.05,
        easing: function (x) { return Math.min(1, 1.001 - Math.pow(2, -10 * x)); },
        smoothWheel: true
      });
      var loop = function (time) {
        S.lenis.raf(time);
        paint();                       // paint AFTER lenis has written scrollTop
        S.rafId = requestAnimationFrame(loop);
      };
      S.rafId = requestAnimationFrame(loop);
      if (el.badge) { el.badge.textContent = 'lenis: on'; el.badge.className = 'badge ok'; }
    } else {
      // Graceful degradation: plain native scrolling + rAF-throttled repaint.
      S.lenis = null;
      var onScroll = function () { queuePaint(); };
      global.addEventListener('scroll', onScroll, { passive: true });
      S.off.push(function () { global.removeEventListener('scroll', onScroll); });
      if (el.badge) {
        el.badge.textContent = S.reduce ? 'lenis: off (reduced motion)' : 'lenis: off (not loaded)';
        el.badge.className = 'badge';
      }
    }
    global.Spine.lenis = S.lenis;
  }

  function stopDriver() {
    if (S.rafId) { cancelAnimationFrame(S.rafId); S.rafId = 0; }
    if (S.lenis) { try { S.lenis.destroy(); } catch (e) {} S.lenis = null; }
    global.Spine.lenis = null;
  }

  /* --------------------------------------------- per-chapter bind / unbind */

  function unbindChapter() {
    while (S.obs.length) { try { S.obs.pop().disconnect(); } catch (e) {} }
    if (el.rail) el.rail.innerHTML = '';
    S.sects = []; S.segs = []; S.M = []; S.lastSent = null;
  }

  function bindChapter(body) {
    unbindChapter();                                   // never double-observe
    S.sects = $$('.sect', body);

    S.segs = S.sects.map(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg';
      var span = document.createElement('span');
      span.textContent = s.getAttribute('data-label') || '';
      b.appendChild(span);
      b.setAttribute('aria-label', 'Jump to ' + span.textContent);
      b.addEventListener('click', function () { scrollToSection(s); });
      el.rail.appendChild(b);
      return b;
    });

    // ResizeObserver per section, as required, plus one on the body for
    // reflows that change section positions without changing any one height.
    S.sects.forEach(function (s) {
      var ro = new ResizeObserver(scheduleRemeasure);
      ro.observe(s);
      S.obs.push(ro);
    });
    var bodyRO = new ResizeObserver(scheduleRemeasure);
    bodyRO.observe(body);
    S.obs.push(bodyRO);
  }

  /* --------------------------------------------------------------- views */

  function showBody(active) {
    $$('[data-chapter-body]', el.chapter).forEach(function (b) {
      var on = b === active;
      b.hidden = !on;
      b.style.display = on ? '' : 'none';   // inline, so no host CSS is required
    });
  }

  function openChapter(n) {
    var c = chapterByNumber(n);
    if (!c) return;                        // unknown chapter: do nothing, never fake one

    var body = bodyFor(c);
    if (!body) body = buildPlaceholder(c);           // honest, obvious placeholder
    c.written = !body.hasAttribute('data-generated');

    S.cur = c;
    showBody(body);
    document.body.dataset.view = 'chapter';

    paintIdentity(c);
    bindChapter(body);

    // Order matters: the view is visible, so layout is real. Reset scroll to
    // the top FIRST, then tell Lenis to re-read dimensions (its resize() also
    // re-syncs animatedScroll to the real scrollTop), then measure and paint.
    scrollToTopNow();
    measure();
    syncLenis();
    paint();
    // One more pass next frame: sticky/lazy layout (images, fonts) often
    // settles only after the first paint of a newly displayed subtree.
    scheduleRemeasure();

    if (S.cfg.onNavigate) S.cfg.onNavigate(c);
  }

  function goHome() {
    S.cur = null;
    document.body.dataset.view = 'home';
    unbindChapter();                       // drops every chapter observer
    paintIdentity(null);
    if (el.pct) el.pct.textContent = '';
    if (el.audit) el.audit.textContent = '—';
    scrollToTopNow();
    syncLenis();                           // document just SHRANK — critical
    S.lastSent = null;
    document.dispatchEvent(new CustomEvent('spine:section', {detail: {
      index: -1, total: 0, section: null, chapter: null, progress: 0
    }}));
    if (S.cfg.onNavigate) S.cfg.onNavigate(null);
  }

  /* ---------------------------------------------------------------- init */

  function init(config) {
    if (S.booted) return global.Spine;
    config = config || {};
    if (!config.chapters || !config.chapters.length) {
      throw new Error('Spine.init: config.chapters is required.');
    }

    S.cfg = {
      readingLine: config.readingLine != null ? config.readingLine : 0.35,
      topOffset: config.topOffset != null ? config.topOffset : 58,
      homeCrumb: config.homeCrumb,
      placeholderTemplateId: config.placeholderTemplateId != null
        ? config.placeholderTemplateId : 'chapPlaceholder',
      onNavigate: config.onNavigate || null
    };

    /* Per-key merge, so a caller can translate one string without restating
       the table — and so a key added here later still has a default. */
    S.str = {};
    for (var k in STRINGS) if (STRINGS.hasOwnProperty(k)) S.str[k] = STRINGS[k];
    if (config.strings) {
      for (var j in config.strings) {
        if (config.strings.hasOwnProperty(j) && typeof config.strings[j] === 'function') {
          S.str[j] = config.strings[j];
        }
      }
    }
    S.chapters = config.chapters.map(normaliseChapter);

    el.chapter = $('#chapter');
    el.mount = $('#chapter .wrap') || el.chapter;
    el.rail = $('#rail');
    el.pct = $('#pct');
    el.crumb = $('#crumbTxt');
    el.badge = $('#lenisBadge');
    el.audit = $('#audit');
    if (!el.chapter || !el.rail) {
      throw new Error('Spine.init: #chapter and #rail are required.');
    }

    startDriver();

    /* Delegated navigation. Works for markup generated after init (chapter
       cards, menu rows, end-cap buttons) and leaks nothing. */
    var onClick = function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var go = t.closest('[data-goto-chapter]');
      if (go) { e.preventDefault(); openChapter(go.getAttribute('data-goto-chapter')); return; }
      if (t.closest('[data-goto-home]')) { e.preventDefault(); goHome(); }
    };
    document.addEventListener('click', onClick);
    S.off.push(function () { document.removeEventListener('click', onClick); });

    /* <details> toggle. `toggle` does not bubble, but non-bubbling events do
       still run the CAPTURE phase on ancestors — so one capturing listener
       covers every <details> on the page, including ones swapped in with a
       different chapter body. Equivalent to "one listener each", minus the
       bookkeeping and the leak risk. */
    var onToggle = function (e) {
      if (e.target && e.target.tagName === 'DETAILS') scheduleRemeasure();
    };
    document.addEventListener('toggle', onToggle, true);
    S.off.push(function () { document.removeEventListener('toggle', onToggle, true); });

    var onResize = function () { scheduleRemeasure(); };
    global.addEventListener('resize', onResize);
    S.off.push(function () { global.removeEventListener('resize', onResize); });

    // Font swap changes every line box. Re-measure when webfonts settle.
    if (document.fonts) {
      try {
        document.fonts.ready.then(scheduleRemeasure);
        var onFonts = function () { scheduleRemeasure(); };
        document.fonts.addEventListener('loadingdone', onFonts);
        S.off.push(function () { document.fonts.removeEventListener('loadingdone', onFonts); });
      } catch (e) {}
    }

    // If the user flips reduced-motion at runtime, swap scroll drivers.
    try {
      var mq = global.matchMedia('(prefers-reduced-motion: reduce)');
      var onMQ = function () { startDriver(); scheduleRemeasure(); };
      if (mq.addEventListener) {
        mq.addEventListener('change', onMQ);
        S.off.push(function () { mq.removeEventListener('change', onMQ); });
      }
    } catch (e) {}

    S.booted = true;
    // Boot on the home view unless told otherwise.
    if (config.startChapter) openChapter(config.startChapter);
    else goHome();
    return global.Spine;
  }

  function destroy() {
    unbindChapter();
    stopDriver();
    while (S.off.length) { try { S.off.pop()(); } catch (e) {} }
    S.booted = false;
  }

  global.Spine = {
    init: init,
    openChapter: openChapter,
    goHome: goHome,
    remeasure: scheduleRemeasure,
    current: function () { return S.cur; },
    scrollToSection: scrollToSection,
    destroy: destroy,
    lenis: null
  };
})(window);
