/* =============================================================================
   25-tutorial.js — the inline two-pane tutorial widget

   Owns:      everything a chapter gets from writing one empty div — the panes,
              the controls, the .usda serialiser, the diff highlight, and the
              pointer/keyboard editing of the scene.
   Does NOT own: matrices, geometry or drawing. Those are 24-sandbox-gl.js, and
              there is deliberately no second renderer in this project.
   Depends on: window.SandboxGL (M4, V3, Geo, Renderer) and 25-tutorial.css.

   THE AUTHORING CONTRACT
   ----------------------
   A chapter writes exactly one element and nothing else:

       <div class="tut" data-tut="build"></div>
       <div class="tut" data-tut="edit"></div>

   Everything inside is generated here, including the title and the caption, so
   a chapter never has to keep prose in step with a control it cannot see.

   WHY INITIALISATION IS DEFERRED
   ------------------------------
   The reader is one document with all thirteen chapter bodies present at once;
   the twelve you are not reading are display:none. A canvas inside a
   display:none subtree has a client size of zero, so a Renderer built at load
   would size its drawing buffer to 0x0 (or to the 300x150 canvas default) and
   then draw a correct scene into a buffer nobody can see — and never resize,
   because nothing tells it to. So the GL context is created on the first
   intersection, resize() is called at that moment, and a ResizeObserver keeps
   it honest afterwards. This project has already been bitten by exactly this.

   WHY THERE IS NO ANIMATION LOOP
   ------------------------------
   Two of these widgets live on the page. A permanent requestAnimationFrame in
   each would burn a phone's battery to redraw two identical frames forever.
   Every visual change here is caused by an event — a click, a pointer move, a
   resize — so the draw happens on that event and stops. There is no idle
   frame, which also means there is nothing to stop when the widget scrolls
   away; the observer still tracks visibility so that a resize that happens
   while the chapter is hidden is applied when it comes back rather than
   thrown at a zero-sized canvas.
   ============================================================================= */

(function (global, doc) {
  'use strict';

  var GL = global.SandboxGL;

  /* ---------------------------------------------------------------- palette ---
     Six colours a reader can cycle through. Deliberately saturated and clearly
     distinct from each other: the point of the control is to see the number in
     the listing and the pixel in the view change together, which a set of
     tasteful near-neutrals would hide. The first is the one Chapter 2's
     starting stage authors. */
  var PALETTE = [
    [0.8, 0.2, 0.1],
    [0.2, 0.45, 0.8],
    [0.9, 0.72, 0.2],
    [0.25, 0.6, 0.35],
    [0.55, 0.3, 0.7],
    [0.78, 0.78, 0.8]
  ];

  var LIGHT_COLOUR = [1, 0.9, 0.68];

  /* Placement for successively added cubes: a 3-wide row, then another behind
     it. A cube authored with no `size` is 2 units on a side, so 2.5 leaves a
     visible gap without pushing the far ones out of frame. */
  var STEP = 2.5;

  /* ============================================================== formatting === */

  /* USD writes 0 as `0`, not `0.00`, and the listing is being read as text, so
     trailing noise matters more here than it would in a debug dump. */
  function num(v) {
    var s = (Math.round(v * 100) / 100).toFixed(2).replace(/\.?0+$/, '');
    return (s === '-0' || s === '') ? '0' : s;
  }
  function triple(v) { return num(v[0]) + ', ' + num(v[1]) + ', ' + num(v[2]); }
  function indent(n) { return new Array(n * 4 + 1).join(' '); }

  /* ============================================================= serialiser ===
     Emits the stage as an array of {id, text}. The id is a stable identity for
     the line — derived from the prim's key, never from its name — so renaming a
     prim marks exactly the one line whose text changed, and adding a prim marks
     only its own lines. Diffing rendered strings would have marked everything
     below an insertion instead. */
  function serialise(st) {
    var out = [];
    function line(id, depth, text) { out.push({ id: id, text: indent(depth) + text }); }

    line('world:def', 0, 'def Xform "World"');
    line('world:open', 0, '{');
    for (var i = 0; i < st.prims.length; i++) {
      var p = st.prims[i], k = 'p' + p.key + ':';
      line(k + 'def', 1, 'def ' + p.type + ' "' + p.name + '"');
      line(k + 'open', 1, '{');
      /* USD composes transform ops in the order xformOpOrder names, and a
         translate that is not in that list does nothing at all. Chapter 6
         teaches this; a widget that quietly omitted it would be teaching the
         opposite two chapters early. */
      line(k + 'xf', 2, 'double3 xformOp:translate = (' + triple(p.t) + ')');
      line(k + 'ord', 2, 'uniform token[] xformOpOrder = ["xformOp:translate"]');
      if (p.kind === 'light') {
        line(k + 'col', 2, 'color3f inputs:color = (' + triple(p.colour) + ')');
        line(k + 'int', 2, 'float inputs:intensity = 800');
        line(k + 'rad', 2, 'float inputs:radius = 0.5');
      } else {
        line(k + 'col', 2, 'color3f[] primvars:displayColor = [(' + triple(p.colour) + ')]');
      }
      line(k + 'close', 1, '}');
    }
    line('world:close', 0, '}');
    return out;
  }

  /* ============================================================ highlighter ===
     One pass, one regex, alternation ordered so the greedier context wins:
     a quoted name is a string even when it contains a keyword. The listing is
     rebuilt from the source text every time rather than from the previous
     HTML — chaining .replace() over already-marked-up output is what made the
     highlighter in the sandbox re-match its own <span class="..."> attributes. */
  var HL = new RegExp([
    '(#[^\\n]*)',                                                        /* 1 comment */
    '("[^"\\n]*")',                                                      /* 2 string  */
    '\\b(def|over|class|uniform|custom|rel|add|prepend|append|delete)\\b',/* 3 keyword */
    '\\b(Xform|Scope|Cube|Sphere|Cylinder|Cone|Capsule|Mesh|SphereLight|' +
      'DistantLight|double3|float3|color3f|point3f|token|int|double|float|' +
      'bool|asset)(\\[\\])?(?![A-Za-z0-9_])',                            /* 4,5 type  */
    '(-?\\d+\\.?\\d*(?:e-?\\d+)?)'                                       /* 6 number  */
  ].join('|'), 'g');

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* The negative lookahead on the type alternative is doing real work: without
     it `int` matches the front of `intensity`, and with a trailing \b instead
     `color3f[]` loses its brackets, because `]` and a space are both non-word
     and there is no boundary between them.

     EVERY class name emitted here is prefixed `tut__`. The first cut used the
     bare initials — c, s, k, t, n — and on a standalone page that was fine.
     On the reader they are other people's selectors: 07-tiles.css owns `.t`
     (the tile: display:flex, flex-direction:column) and 02-layout.css owns
     `pre .k`. A tile-shaped type token turns every line of the listing into a
     flex column and the pane becomes unreadable. Do not shorten these. */
  function paint(src) {
    var out = '', last = 0, m;
    HL.lastIndex = 0;
    while ((m = HL.exec(src)) !== null) {
      out += esc(src.slice(last, m.index));
      var cls = m[1] ? 'tut__c' : m[2] ? 'tut__s' : m[3] ? 'tut__k' :
                m[4] ? 'tut__t' : 'tut__n';
      out += '<span class="' + cls + '">' + esc(m[0]) + '</span>';
      last = m.index + m[0].length;
    }
    return out + esc(src.slice(last));
  }

  /* ================================================================ presets ===
     The two presets differ in three things and nothing else: the stage they
     start from, the controls offered, and the words. Everything below this
     object is shared. */
  var PRESETS = {

    build: {
      title: 'What can you do with OpenUSD today? Build a tiny scene.',
      sub: 'Press a button. Watch the text on the left and the picture on the ' +
           'right change together — because they are the same thing.',
      cap: 'The listing is the scene. Nothing is generated from the picture; ' +
           'the picture is drawn from the listing. The light is drawn as a ' +
           'marker where it sits — this preview lights the scene with a fixed ' +
           'studio rig rather than the light you authored.',
      hint: 'Click a prim to select it, drag it to move it, drag the ' +
            'background to orbit.',
      controls: ['addCube', 'addLight', 'move', 'colour', 'reset'],
      start: function () { return []; }
    },

    edit: {
      title: 'Edit one prim, three ways.',
      sub: 'One cube, one transform, one colour. Move it, recolour it, rename ' +
           'it — and read what each edit does to the .usda.',
      cap: 'Dragging the cube writes xformOp:translate. The name you type is ' +
           'the prim’s path component, so it must be a valid identifier: ' +
           'letters, digits and underscores, not starting with a digit.',
      hint: 'Drag the cube to move it, or focus this view and use the arrow ' +
            'keys. Drag the background to orbit.',
      controls: ['nudge', 'colour', 'rename', 'reset'],
      start: function () {
        return [{ key: 1, kind: 'prim', type: 'Cube', name: 'Box',
                  t: [0, 0, 0], colour: PALETTE[0].slice(), ci: 0 }];
      }
    }
  };

  /* ================================================================= widget === */

  function Tut(root, preset) {
    this.root = root;
    this.p = preset;
    this.st = null;
    this.prev = null;                     /* id -> text of the last listing */
    this.r = null;                        /* the Renderer, once it exists   */
    this.glDead = false;
    this.visible = false;
    this.cam = { yaw: 38, pitch: 20, dist: 10.5, target: [0, 0.4, 0] };
    this.drag = null;
    this.announceT = 0;
    this.hlT = 0;
    this.reduced = false;
    try {
      this.reduced = !!(global.matchMedia &&
        global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {}
    this.reset(true);
    this.build();
    this.observe();
  }

  Tut.prototype.reset = function (silent) {
    var prims = this.p.start();
    var maxKey = 0;
    for (var i = 0; i < prims.length; i++) maxKey = Math.max(maxKey, prims[i].key);
    this.st = { prims: prims, nextKey: maxKey + 1, sel: prims.length ? 0 : -1 };
    if (!silent) {
      this.prev = null;                   /* a reset is not a diff worth marking */
      this.sync('Stage reset.');
    }
  };

  /* ------------------------------------------------------------------ DOM --- */

  Tut.prototype.build = function () {
    var self = this, r = this.root;
    r.innerHTML = '';
    r.setAttribute('data-tut-ready', '1');

    var head = el('div', 'tut__head');
    head.appendChild(el('h3', 'tut__title', this.p.title));
    head.appendChild(el('p', 'tut__sub', this.p.sub));
    r.appendChild(head);

    var panes = el('div', 'tut__panes');

    /* --- left: the listing --- */
    var left = el('div', 'tut__pane');
    var lab = el('div', 'tut__label');
    lab.appendChild(el('b', null, 'stage.usda'));
    lab.appendChild(el('span', null, 'the scene, as text'));
    left.appendChild(lab);
    this.pre = doc.createElement('pre');
    this.pre.className = 'tut__code';
    this.pre.setAttribute('role', 'region');
    this.pre.setAttribute('aria-label', 'stage.usda listing');
    this.pre.setAttribute('tabindex', '0');   /* it scrolls, so it must be reachable */
    left.appendChild(this.pre);
    panes.appendChild(left);

    /* --- right: the view --- */
    var right = el('div', 'tut__pane tut__view');
    var lab2 = el('div', 'tut__label');
    lab2.appendChild(el('b', null, 'viewport'));
    lab2.appendChild(el('span', null, 'the same scene, drawn'));
    right.appendChild(lab2);
    this.stage = el('div', 'tut__stage');
    this.canvas = doc.createElement('canvas');
    this.canvas.setAttribute('tabindex', '0');
    this.canvas.setAttribute('aria-label',
      'Interactive 3D view of the stage. Arrow keys move the selected prim.');
    this.stage.appendChild(this.canvas);
    this.nameTag = el('span', 'tut__name');
    this.stage.appendChild(this.nameTag);
    this.hintEl = el('p', 'tut__hint', this.p.hint);
    this.stage.appendChild(this.hintEl);
    right.appendChild(this.stage);
    panes.appendChild(right);
    r.appendChild(panes);

    /* --- controls --- */
    var ctl = el('div', 'tut__ctl');
    this.btn = {};
    var has = {};
    for (var i = 0; i < this.p.controls.length; i++) has[this.p.controls[i]] = true;

    if (has.addCube) ctl.appendChild(this.mkBtn('addCube', 'Add Cube', function () { self.addCube(); }));
    if (has.addLight) ctl.appendChild(this.mkBtn('addLight', 'Add Light', function () { self.addLight(); }));
    if (has.move) ctl.appendChild(this.mkBtn('move', 'Move Object', function () { self.step(1, 0); }));
    if (has.nudge) {
      ctl.appendChild(this.mkBtn('nx-', 'Move −X', function () { self.step(-0.5, 0); }));
      ctl.appendChild(this.mkBtn('nx+', 'Move +X', function () { self.step(0.5, 0); }));
      ctl.appendChild(this.mkBtn('nz-', 'Move −Z', function () { self.step(0, -0.5); }));
      ctl.appendChild(this.mkBtn('nz+', 'Move +Z', function () { self.step(0, 0.5); }));
    }
    if (has.colour) {
      var b = this.mkBtn('colour', 'Change Color', function () { self.cycleColour(); });
      this.swatch = el('span', 'tut__swatch');
      b.insertBefore(this.swatch, b.firstChild);
      b.style.display = 'inline-flex';
      b.style.alignItems = 'center';
      b.style.gap = '.4rem';
      ctl.appendChild(b);
    }
    if (has.rename) {
      var wrap = el('label', 'tut__field');
      wrap.appendChild(doc.createTextNode('Name'));
      this.input = doc.createElement('input');
      this.input.type = 'text';
      this.input.value = 'Box';
      this.input.setAttribute('spellcheck', 'false');
      this.input.setAttribute('autocomplete', 'off');
      this.input.setAttribute('maxlength', '24');
      wrap.appendChild(this.input);
      ctl.appendChild(wrap);
      this.input.addEventListener('input', function () { self.rename(self.input.value, false); });
      this.input.addEventListener('change', function () { self.rename(self.input.value, true); });
    }
    if (has.reset) {
      ctl.appendChild(this.mkBtn('reset', 'Reset', function () { self.reset(false); }, 'tut__reset'));
    }
    r.appendChild(ctl);

    r.appendChild(el('p', 'tut__cap', this.p.cap));

    this.status = el('p', 'tut__status');
    this.status.setAttribute('aria-live', 'polite');
    r.appendChild(this.status);

    this.bindPointer();
    this.paintAll();
  };

  Tut.prototype.mkBtn = function (key, label, fn, cls) {
    var b = doc.createElement('button');
    b.type = 'button';
    if (cls) b.className = cls;
    b.appendChild(doc.createTextNode(label));
    b.addEventListener('click', fn);
    this.btn[key] = b;
    return b;
  };

  function el(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.appendChild(doc.createTextNode(text));
    return n;
  }

  /* -------------------------------------------------------------- edits ---- */

  Tut.prototype.sel = function () {
    return this.st.sel >= 0 ? this.st.prims[this.st.sel] : null;
  };

  Tut.prototype.addCube = function () {
    var n = 0, i;
    for (i = 0; i < this.st.prims.length; i++) if (this.st.prims[i].kind === 'prim') n++;
    var name = n === 0 ? 'Box' : 'Box_' + n;
    this.st.prims.push({
      key: this.st.nextKey++, kind: 'prim', type: 'Cube', name: name,
      t: [(n % 3) * STEP - STEP, 0, -Math.floor(n / 3) * STEP],
      colour: PALETTE[n % PALETTE.length].slice(), ci: n % PALETTE.length
    });
    this.st.sel = this.st.prims.length - 1;
    this.sync('Added Cube ' + name + '.');
  };

  Tut.prototype.addLight = function () {
    var n = 0, i;
    for (i = 0; i < this.st.prims.length; i++) if (this.st.prims[i].kind === 'light') n++;
    var name = n === 0 ? 'Key' : 'Key_' + n;
    this.st.prims.push({
      key: this.st.nextKey++, kind: 'light', type: 'SphereLight', name: name,
      t: [2 + n, 3, 2 - n], colour: LIGHT_COLOUR.slice(), ci: 0
    });
    this.st.sel = this.st.prims.length - 1;
    this.sync('Added SphereLight ' + name + '.');
  };

  /* One nudge. In the `build` preset this is the Move Object button, which
     walks the selected prim along X and wraps, so pressing it repeatedly keeps
     producing a visible change instead of marching the prim off screen. */
  Tut.prototype.step = function (dx, dz) {
    var p = this.sel();
    if (!p) return;
    p.t[0] = clamp(p.t[0] + dx);
    p.t[2] = clamp(p.t[2] + dz);
    this.sync(p.name + ' translate is now (' + triple(p.t) + ').');
  };

  function clamp(v) {
    if (v > 6) return -6;
    if (v < -6) return 6;
    return Math.round(v * 100) / 100;
  }

  Tut.prototype.cycleColour = function () {
    var p = this.sel();
    if (!p) return;
    p.ci = (p.ci + 1) % PALETTE.length;
    p.colour = PALETTE[p.ci].slice();
    this.sync(p.name + ' colour is now (' + triple(p.colour) + ').');
  };

  /* A prim name is a path component, so USD only accepts an identifier. We
     sanitise on every keystroke but only write the cleaned value back into the
     field on `change` — rewriting the input mid-word moves the caret and makes
     the field feel broken. */
  Tut.prototype.rename = function (raw, settle) {
    var p = this.sel() || this.st.prims[0];
    if (!p) return;
    var clean = String(raw).replace(/[^A-Za-z0-9_]/g, '');
    if (/^\d/.test(clean)) clean = '_' + clean;
    if (!clean) clean = 'Box';
    p.name = clean;
    if (settle && this.input && this.input.value !== clean) this.input.value = clean;
    this.sync(settle ? ('Prim renamed to ' + clean + '.') : null);
  };

  /* -------------------------------------------------------------- render --- */

  /* One entry point for "the model changed": repaint the listing with the diff
     marked, repaint the view, refresh the controls, and queue an announcement.
     A null message means "too transient to announce" — a drag frame. */
  Tut.prototype.sync = function (msg) {
    this.paintCode();
    this.paintChrome();
    this.drawNow();
    if (msg) this.announce(msg);
  };

  Tut.prototype.paintAll = function () {
    this.paintCode();
    this.paintChrome();
    this.drawNow();
  };

  Tut.prototype.paintCode = function () {
    var lines = serialise(this.st), html = '', i, changed = 0;
    var prev = this.prev, next = {};
    for (i = 0; i < lines.length; i++) {
      var ln = lines[i];
      next[ln.id] = ln.text;
      var isNew = prev && (!(ln.id in prev) || prev[ln.id] !== ln.text);
      if (isNew) changed++;
      /* No literal newline between the spans: they are display:block, so a
         newline text node would render a second, empty line for every line of
         the listing. Copying a block still yields a line break. */
      html += '<span class="tut__line' + (isNew ? ' tut__hl' : '') + '">' +
              paint(ln.text) + '</span>';
    }
    if (!this.st.prims.length) {
      html += '<span class="tut__line tut__empty">' +
              '# empty stage — press a button to author into it</span>';
    }
    this.pre.innerHTML = html;
    this.prev = next;

    /* The mark is a reading aid, not decoration: it says "this is the line that
       just moved". Leaving it on would make the next change ambiguous. */
    if (changed) {
      var self = this;
      if (this.hlT) global.clearTimeout(this.hlT);
      this.hlT = global.setTimeout(function () {
        var marked = self.pre.querySelectorAll('.tut__line.tut__hl');
        for (var j = 0; j < marked.length; j++) marked[j].className = 'tut__line';
        self.hlT = 0;
      }, this.reduced ? 1600 : 1200);
    }
  };

  /* Buttons that cannot do anything must say so rather than fail silently: with
     an empty stage there is nothing to move and nothing to recolour. */
  Tut.prototype.paintChrome = function () {
    var p = this.sel(), some = !!p;
    var keys = ['move', 'colour', 'nx-', 'nx+', 'nz-', 'nz+'];
    for (var i = 0; i < keys.length; i++) {
      if (this.btn[keys[i]]) this.btn[keys[i]].disabled = !some;
    }
    if (this.btn.reset) this.btn.reset.hidden = !this.st.prims.length;
    if (this.input) {
      this.input.disabled = !some;
      /* Reset and selection both change which name the field is editing, but
         never while the reader is typing into it. */
      if (p && doc.activeElement !== this.input && this.input.value !== p.name) {
        this.input.value = p.name;
      }
    }
    if (this.swatch) {
      this.swatch.style.background = p ? rgb(p.colour) : 'transparent';
    }
    this.nameTag.textContent = p ? ('/World/' + p.name) : '';
    if (this.glDead) this.paintFallback();
  };

  function rgb(c) {
    return 'rgb(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' +
           Math.round(c[2] * 255) + ')';
  }

  /* Announcements are debounced, not fired per change. A drag produces dozens
     of translate values a second and a screen reader reading all of them is
     worse than silence; what matters is where it ended up. */
  Tut.prototype.announce = function (msg) {
    var self = this;
    if (this.announceT) global.clearTimeout(this.announceT);
    this.announceT = global.setTimeout(function () {
      self.status.textContent = msg;
      self.announceT = 0;
    }, 400);
  };

  /* ------------------------------------------------------------- WebGL ----- */

  Tut.prototype.observe = function () {
    var self = this;

    if (!global.IntersectionObserver) {
      /* No observer: the widget cannot know when it is shown, so initialise on
         the first pointer or focus that reaches it. Still never at load. */
      var wake = function () { self.visible = true; self.ensure(); };
      this.root.addEventListener('pointerenter', wake);
      this.root.addEventListener('focusin', wake);
      return;
    }

    this.io = new global.IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        var vis = entries[i].isIntersecting;
        if (vis === self.visible) continue;
        self.visible = vis;
        /* Coming back into view is the only moment at which a resize that
           happened while the chapter was display:none can be applied. */
        if (vis) { self.ensure(); self.drawNow(); }
      }
    }, { rootMargin: '160px 0px' });
    this.io.observe(this.root);

    if (global.ResizeObserver) {
      this.ro = new global.ResizeObserver(function () {
        if (self.visible) self.drawNow();
      });
      this.ro.observe(this.stage);
    } else {
      global.addEventListener('resize', function () { if (self.visible) self.drawNow(); });
    }
  };

  /* Create the context once, on demand. A failure here is not fatal to the
     page: it converts the right-hand pane into a written description of the
     same scene and leaves every control working. */
  Tut.prototype.ensure = function () {
    if (this.r || this.glDead) return;
    if (!GL || !GL.Renderer) { this.failGL('The 3D view could not load its renderer.'); return; }
    try {
      this.r = new GL.Renderer(this.canvas);
    } catch (e) {
      this.failGL('This browser could not create a WebGL context.');
      return;
    }
    var self = this;
    this.canvas.addEventListener('webglcontextlost', function (ev) {
      ev.preventDefault();
      self.r = null;
      self.failGL('The browser dropped this page’s WebGL context.');
    });
    this.r.resize();
    this.drawNow();
  };

  Tut.prototype.failGL = function (why) {
    this.glDead = true;
    this.r = null;
    /* The overlays belong to a viewport that no longer exists: a path label
       floating over a paragraph, and an instruction to drag something that is
       not drawn. Both go. */
    var gone = [this.canvas, this.nameTag, this.hintEl];
    for (var i = 0; i < gone.length; i++) {
      if (gone[i] && gone[i].parentNode) gone[i].parentNode.removeChild(gone[i]);
    }
    this.nameTag = doc.createElement('span');   /* detached sink: paintChrome
                                                   still writes to it, harmlessly */
    this.stage.style.aspectRatio = 'auto';
    this.fallback = el('div', 'tut__nogl');
    this.fallback.appendChild(el('b', null, why));
    this.fallback.appendChild(el('p', null,
      'The 3D view needs WebGL, so it is not drawn here. The listing on the ' +
      'left is the whole scene, and every control still works — the result of ' +
      'each one is written out below.'));
    this.list = doc.createElement('ul');
    this.fallback.appendChild(this.list);
    this.stage.appendChild(this.fallback);
    this.paintFallback();
  };

  Tut.prototype.paintFallback = function () {
    if (!this.list) return;
    this.list.innerHTML = '';
    for (var i = 0; i < this.st.prims.length; i++) {
      var p = this.st.prims[i];
      this.list.appendChild(el('li', null,
        p.type + ' /World/' + p.name + ' at (' + triple(p.t) + '), colour (' +
        triple(p.colour) + ')' + (i === this.st.sel ? ' — selected' : '')));
    }
    if (!this.st.prims.length) this.list.appendChild(el('li', null, 'the stage is empty'));
  };

  /* ---------------------------------------------------------------- scene --- */

  Tut.prototype.scene = function () {
    var M4 = GL.M4, Geo = GL.Geo;
    var aspect = this.r ? this.r.resize() : 1;
    var c = this.cam, d = Math.PI / 180;
    var eye = [
      c.target[0] + c.dist * Math.cos(c.pitch * d) * Math.sin(c.yaw * d),
      c.target[1] + c.dist * Math.sin(c.pitch * d),
      c.target[2] + c.dist * Math.cos(c.pitch * d) * Math.cos(c.yaw * d)
    ];
    var items = [];
    for (var i = 0; i < this.st.prims.length; i++) {
      var p = this.st.prims[i];
      /* A UsdGeomCube with no authored `size` is two units on a side, and
         Geo.cube builds a unit cube, so the scale is the schema default made
         visible rather than an arbitrary fudge. A SphereLight marker is drawn
         at its authored inputs:radius. */
      var s = p.kind === 'light' ? 0.5 : 2;
      items.push({
        key: p.kind === 'light' ? 'sphere' : 'cube',
        build: p.kind === 'light' ? Geo.sphere : Geo.cube,
        matrix: M4.trs(p.t, [0, 0, 0], [s, s, s]),
        colour: p.colour,
        selected: i === this.st.sel,
        ghost: 1,
        pickId: i + 1
      });
    }
    return {
      proj: M4.perspective(38, aspect, 0.1, 200),
      view: M4.lookAt(eye, c.target, [0, 1, 0]),
      eye: eye,
      showGrid: true,
      items: items,
      lines: [],
      overlay: []
    };
  };

  Tut.prototype.drawNow = function () {
    if (this.glDead) { this.paintFallback(); return; }
    if (!this.r || !this.visible) return;
    if (!this.canvas.clientWidth) return;   /* still laid out at zero: try later */
    this.r.draw(this.scene());
  };

  /* --------------------------------------------------------------- input --- */

  /* Screen point to a point on the horizontal plane through the prim being
     dragged. Unprojecting both ends of the pixel's view ray and intersecting
     the plane keeps the grabbed face under the pointer at any camera angle,
     which screen-delta dragging does not. */
  function unproject(invVP, nx, ny, nz) {
    var x = invVP[0] * nx + invVP[4] * ny + invVP[8] * nz + invVP[12];
    var y = invVP[1] * nx + invVP[5] * ny + invVP[9] * nz + invVP[13];
    var z = invVP[2] * nx + invVP[6] * ny + invVP[10] * nz + invVP[14];
    var w = invVP[3] * nx + invVP[7] * ny + invVP[11] * nz + invVP[15];
    if (!w) w = 1;
    return [x / w, y / w, z / w];
  }

  Tut.prototype.groundAt = function (sc, px, py, planeY) {
    var M4 = GL.M4, V3 = GL.V3;
    var rect = this.canvas.getBoundingClientRect();
    var nx = (px / Math.max(1, rect.width)) * 2 - 1;
    var ny = 1 - (py / Math.max(1, rect.height)) * 2;
    var inv = M4.invert(M4.mul(sc.proj, sc.view));
    var a = unproject(inv, nx, ny, -1), b = unproject(inv, nx, ny, 1);
    var dir = V3.sub(b, a);
    if (Math.abs(dir[1]) < 1e-6) return null;
    var t = (planeY - a[1]) / dir[1];
    if (t < 0) return null;
    return V3.add(a, V3.mul(dir, t));
  };

  Tut.prototype.bindPointer = function () {
    var self = this, cv = this.canvas;

    cv.addEventListener('pointerdown', function (ev) {
      if (!self.r) return;
      cv.focus();
      var rect = cv.getBoundingClientRect();
      var px = ev.clientX - rect.left, py = ev.clientY - rect.top;
      var sc = self.scene();
      var id = self.r.pick(sc, px, py, 0);
      cv.setPointerCapture(ev.pointerId);
      if (id > 0 && id <= self.st.prims.length) {
        self.st.sel = id - 1;
        var p = self.st.prims[self.st.sel];
        var hit = self.groundAt(sc, px, py, p.t[1]);
        self.drag = { mode: 'move', off: hit ? GL.V3.sub(p.t, hit) : [0, 0, 0] };
        self.sync(p.name + ' selected.');
      } else {
        /* Nothing under the pointer: the gesture is a camera orbit. A reader
           who cannot see the far side of the scene cannot check that the
           listing describes it. */
        self.drag = { mode: 'orbit', x: ev.clientX, y: ev.clientY };
      }
      ev.preventDefault();
    });

    cv.addEventListener('pointermove', function (ev) {
      if (!self.drag || !self.r) return;
      if (self.drag.mode === 'orbit') {
        self.cam.yaw -= (ev.clientX - self.drag.x) * 0.4;
        self.cam.pitch = Math.max(-5, Math.min(78, self.cam.pitch + (ev.clientY - self.drag.y) * 0.3));
        self.drag.x = ev.clientX; self.drag.y = ev.clientY;
        self.drawNow();
        return;
      }
      var p = self.sel();
      if (!p) return;
      var rect = cv.getBoundingClientRect();
      var hit = self.groundAt(self.scene(), ev.clientX - rect.left, ev.clientY - rect.top, p.t[1]);
      if (!hit) return;
      p.t[0] = clamp(hit[0] + self.drag.off[0]);
      p.t[2] = clamp(hit[2] + self.drag.off[2]);
      /* No message: a drag is not worth announcing until it settles. */
      self.sync(null);
    });

    function end(ev) {
      if (!self.drag) return;
      var moved = self.drag.mode === 'move', p = self.sel();
      self.drag = null;
      try { cv.releasePointerCapture(ev.pointerId); } catch (e) {}
      if (moved && p) self.announce(p.name + ' translate is now (' + triple(p.t) + ').');
    }
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);

    /* Keyboard parity for the drag. Only swallow the key when it did something,
       so a reader tabbing through the page can still scroll it. */
    cv.addEventListener('keydown', function (ev) {
      var d = ev.shiftKey ? 0.1 : 0.5, dx = 0, dz = 0;
      if (ev.key === 'ArrowLeft') dx = -d;
      else if (ev.key === 'ArrowRight') dx = d;
      else if (ev.key === 'ArrowUp') dz = -d;
      else if (ev.key === 'ArrowDown') dz = d;
      else if (ev.key === 'Tab' || !self.st.prims.length) return;
      else if (ev.key === ' ' || ev.key === 'Enter') {
        self.st.sel = (self.st.sel + 1) % self.st.prims.length;
        self.sync(self.st.prims[self.st.sel].name + ' selected.');
        ev.preventDefault();
        return;
      } else return;
      if (!self.sel()) return;
      self.step(dx, dz);
      ev.preventDefault();
    });
  };

  /* ================================================================== boot === */

  function scan() {
    var nodes = doc.querySelectorAll('.tut[data-tut]');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.getAttribute('data-tut-ready')) continue;
      var preset = PRESETS[n.getAttribute('data-tut')];
      /* An unknown preset name is an authoring mistake, not a runtime state:
         say so in place rather than leaving an empty div on the page. */
      if (!preset) {
        n.setAttribute('data-tut-ready', '1');
        n.appendChild(el('p', 'tut__cap',
          'Unknown tutorial preset "' + n.getAttribute('data-tut') + '".'));
        continue;
      }
      try { new Tut(n, preset); } catch (e) {
        n.setAttribute('data-tut-ready', '1');
      }
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', scan);
  else scan();

  global.Tutorial = { scan: scan, presets: PRESETS };

}(window, document));
