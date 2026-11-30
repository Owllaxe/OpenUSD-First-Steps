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
       <div class="tut" data-tut="refs"></div>
       <div class="tut" data-tut="clean"></div>
       <div class="tut" data-tut="formats"></div>

   A preset is two panes — a listing and a viewport — unless it declares a
   `tree`, which adds a third, leftmost pane listing the files on disk, or a
   `card`, which adds a third pane between the listing and the viewport. The
   optional preset fields (`tree`, `card`, `ser`, `root`, `cam`, `steps`,
   `routes`, `merged`, `pathOf`, `nodrag`) are all read with a fallback, so a
   preset that declares none of them gets exactly the widget the first two
   presets have always got.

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

   The `clean` preset re-lays out four objects when the reader presses its one
   button, and glides them there over about four hundred milliseconds. That is
   a finite tween started by a click and ending on its own, not an idle loop:
   nothing is scheduled between presses, and a reader who has asked for
   reduced motion gets the new layout on the same frame as the listing.
   ============================================================================= */

(function (global, doc) {
  'use strict';

  /* ------------------------------------------------------------------ l10n ---
     Every string a reader sees goes through t(). With no dictionary loaded —
     the English pages load none — t() hands back exactly what it was given, so
     the English build behaves byte-for-byte as before. The Chinese pages load
     files/29-zh-*.js first, which fills global.L10N with English -> Chinese.
     Keys are the English literals themselves, so a sentence edited in English
     simply shows in English until its translation catches up; the build reports
     both missing and stale keys. {name} placeholders are filled from `vars`. */
  var L10N = (global.L10N && global.L10N.strings) || {};
  function t(s, vars) {
    var out = Object.prototype.hasOwnProperty.call(L10N, s) ? L10N[s] : s;
    if (vars) out = out.replace(/\{(\w+)\}/g, function (m, k) {
      return Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m;
    });
    return out;
  }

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

  /* Not from PALETTE: four identical wheels are the whole point of the refs
     preset, and a wheel in one of the six teaching colours would read as a
     choice the reader had made rather than as the same asset four times. */
  var WHEEL_COLOUR = [0.2, 0.2, 0.22];
  var WHEEL_R = 0.42;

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

  /* --------------------------------------------------------- serialiser 2 ---
     The `refs` preset writes a different document — a shot file whose prims are
     mostly empty and get their geometry from elsewhere — so it gets its own
     emitter rather than a pile of flags inside the one above. Same {id, text}
     contract, same key-derived ids, so the diff highlight works unchanged.

     Two pieces of syntax the first serialiser has no need for:
       - the `( ... )` metadata block, which sits between the prim declaration
         and its body and is where composition arcs live;
       - `references = @file.usd@`, the arc itself. The asset path is written
         with @-delimiters, which is why the highlighter needed an alternative.
     A prim whose only content is a reference has no `{ }` body at all, and
     that is the point being taught: /Car/Body is a reference and nothing
     else. */
  function serialiseRefs(st) {
    var out = [];
    function line(id, depth, text) { out.push({ id: id, text: indent(depth) + text }); }

    line('car:def', 0, 'def Xform "Car"');
    line('car:open', 0, '{');
    for (var i = 0; i < st.prims.length; i++) {
      var p = st.prims[i], k = 'p' + p.key + ':';
      if (i) line(k + 'gap', 0, '');
      /* No type name after `def`: the referenced layer supplies the type, and
         over-declaring one here would be a claim this stage cannot keep. */
      line(k + 'def', 1, 'def "' + p.name + '" (');
      line(k + 'ref', 2, 'references = @' + p.ref + '@');
      line(k + 'meta', 1, ')');
      if (p.fixed) continue;              /* referenced as-is, nothing overridden */
      line(k + 'open', 1, '{');
      line(k + 'xf', 2, 'double3 xformOp:translate = (' + triple(p.t) + ')');
      line(k + 'ord', 2, 'uniform token[] xformOpOrder = ["xformOp:translate"]');
      line(k + 'close', 1, '}');
    }
    line('car:close', 0, '}');
    return out;
  }

  /* --------------------------------------------------------- serialiser 3 ---
     The `clean` preset is the first to write a nested document: the whole
     lesson is that a hierarchy exists, so a flat emitter could not tell it.
     Again a separate function rather than a mode flag inside the two above —
     they emit a fixed shape and this one emits a different shape at each of
     its five states, and merging the two would have made both unreadable.

     What the ids are doing here matters more than usual, because every step
     rewrites most of the file. A part is emitted as an OUTER prim (the thing
     the parent sees, and the thing that authors the transform) and, when the
     step nests one, an INNER prim. So `p3:def` is the outer declaration at
     every step, whatever it happens to be called, and the line is marked as
     changed exactly when the reader changed it. The one exception is the
     absorbed inner prim of a body or a head at step 3: its lines stop being
     emitted, which is precisely what happened to it.

     `st.step` is the whole model of the progression; the prims carry both the
     scattered position and the tidy one and never more than one step's worth
     of state. */
  function serialiseClean(st) {
    var out = [], s = st.step || 0;
    function line(id, depth, text) { out.push({ id: id, text: indent(depth) + text }); }

    /* From step 1 on there is a root, and everything the loop writes sits one
       level deeper. That single offset is the whole of step 1. */
    var base = s >= 1 ? 1 : 0;
    if (s >= 1) {
      line('robot:def', 0, 'def Xform "Robot"');
      line('robot:open', 0, '{');
    }

    for (var i = 0; i < st.prims.length; i++) {
      var p = st.prims[i], k = 'p' + p.key + ':';
      if (i) line(k + 'gap', 0, '');

      /* Step 2 wraps every part in a grouping Xform. Step 3 keeps the wrapper
         only where the final name is an Xform — an arm, which will hold more
         than one mesh one day — and collapses the body and the head into the
         single Mesh they always were. */
      var grouped = s === 2 || (s >= 3 && p.finalType === 'Xform');
      var name = s <= 1 ? p.messName : (s === 2 ? p.group : p.finalName);
      var type = s <= 1 ? p.messType : (s === 2 ? 'Xform' : p.finalType);

      line(k + 'def', base, 'def ' + type + ' "' + name + '"');
      line(k + 'open', base, '{');
      /* The transform is authored by whichever prim is outermost, which is why
         it moves down the file at step 2 without changing its id: it is the
         same placement, said by the group instead of by the part. */
      line(k + 'xf', base + 1, 'double3 xformOp:translate = (' + triple(p.t) + ')');
      line(k + 'ord', base + 1, 'uniform token[] xformOpOrder = ["xformOp:translate"]');

      /* The right arm starts life as `def Xform "object"` — an empty prim with
         nothing in it, which is part of the mess. It has no colour to author
         until step 3 gives it geometry, and the viewport draws it as a ghost
         until then rather than inventing a shape the listing does not claim. */
      var geo = s >= 3 || p.hasGeo;

      if (grouped) {
        line(k + 'gap2', 0, '');
        line(k + 'idef', base + 1,
          'def ' + (s === 2 ? p.messType : 'Mesh') + ' "' +
          (s === 2 ? p.messName : 'Arm_Geo') + '"');
        line(k + 'iopen', base + 1, '{');
        if (geo) {
          line(k + 'col', base + 2,
            'color3f[] primvars:displayColor = [(' + triple(p.colour) + ')]');
        }
        line(k + 'iclose', base + 1, '}');
      } else if (geo) {
        line(k + 'col', base + 1,
          'color3f[] primvars:displayColor = [(' + triple(p.colour) + ')]');
      }
      line(k + 'close', base, '}');
    }

    if (s >= 1) line('robot:close', 0, '}');
    return out;
  }

  /* --------------------------------------------------------- serialiser 4 ---
     The `formats` preset does not emit a stage at all: it prints whichever of
     three files the reader has asked for, so that the pane says what that
     route's file is actually able to say. There is no state to walk and
     nothing to diff line by line — a different route is a different document,
     not an edit to this one — so the ids are simply positional within the
     chosen file, and the widget clears its diff map when the route changes.

     The three listings are deliberately not equivalents of each other. OBJ can
     write vertices, faces and the name of a material library; glTF writes a
     scene graph and a PBR material; only the .usda can say that a prim comes
     from somewhere else and that this layer holds a stronger opinion of it. */
  function serialiseFormats(st) {
    var f = FORMAT_FILES[st.route || 0], out = [];
    for (var i = 0; i < f.lines.length; i++) {
      out.push({ id: f.id + ':' + i, text: f.lines[i] });
    }
    return out;
  }

  /* ============================================================ highlighter ===
     One pass, one regex, alternation ordered so the greedier context wins:
     a quoted name is a string even when it contains a keyword. The listing is
     rebuilt from the source text every time rather than from the previous
     HTML — chaining .replace() over already-marked-up output is what made the
     highlighter in the sandbox re-match its own <span class="..."> attributes.

     The asset alternative is third, ahead of the keyword and type ones, for the
     same reason the string alternative is second: `@wheel.usd@` is one token
     and must not be re-entered and picked apart into a `float`-looking suffix
     or a number. Note that adding an alternative here means renumbering the
     positional ladder in paint() — every class below is chosen by which group
     matched, so an un-renumbered ladder mis-colours every token in every
     preset, not just the one that needed the new rule. `variants` and
     `string` are additions to the two word lists rather than new
     alternatives, which is exactly why the ladder below did not have to
     move. */
  var HL = new RegExp([
    '(#[^\\n]*)',                                                        /* 1 comment */
    '("[^"\\n]*")',                                                      /* 2 string  */
    '(@[^@\\n]*@)',                                                      /* 3 asset   */
    '\\b(def|over|class|uniform|custom|rel|add|prepend|append|delete|' +
      'references|variants)\\b',                                        /* 4 keyword */
    '\\b(Xform|Scope|Cube|Sphere|Cylinder|Cone|Capsule|Mesh|SphereLight|' +
      'DistantLight|double3|float3|color3f|point3f|token|int|double|float|' +
      'bool|asset|string)(\\[\\])?(?![A-Za-z0-9_])',                    /* 5,6 type  */
    '(-?\\d+\\.?\\d*(?:e-?\\d+)?)'                                       /* 7 number  */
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
      var cls = m[1] ? 'tut__c' : m[2] ? 'tut__s' : m[3] ? 'tut__a' :
                m[4] ? 'tut__k' : m[5] ? 'tut__t' : 'tut__n';
      out += '<span class="' + cls + '">' + esc(m[0]) + '</span>';
      last = m.index + m[0].length;
    }
    return out + esc(src.slice(last));
  }

  /* ============================================================ clean data ===
     The `clean` preset's five states, and the four objects that live through
     all of them. Declared above PRESETS because the preset literal names them.

     `label` is what the button will do next, not what the reader has just
     done, so the row's own words and the button's agree. The last row has no
     label: there is nothing further to do, and the button says so instead of
     sitting there doing nothing. */
  var CLEAN_STEPS = [
    { tag: t('Start — four prims, no structure'),
      label: t('Create a root') },
    { tag: t('Step 1 of 4 — one root'),
      label: t('Group parts'),
      say: t('Everything is under /Robot. One prim to move, hide, or reference.') },
    { tag: t('Step 2 of 4 — parts grouped'),
      label: t('Rename clearly'),
      say: t('Four groups, and each one places its part. The old prims are still inside, still badly named.') },
    { tag: t('Step 3 of 4 — names that say what things are'),
      label: t('Version it'),
      say: t('Body_Geo and Head_Geo are meshes. LeftArm and RightArm stay Xforms, because an arm holds geometry rather than being it.') },
    { tag: t('Step 4 of 4 — versioned on disk'),
      label: '',
      say: t('Nothing inside the file changed. Versioning is about the file, not its contents: robot_latest.usd now points at v002.') }
  ];

  /* One entry per object. `mess` and `home` are the two places it is ever
     drawn; `messName` and `finalName` the two things it is ever called. The
     right arm begins as `object`, an Xform with nothing in it — the prim in
     every real scene that nobody could delete because nobody knew what it
     was. It is the only one with no geometry of its own to start with. */
  var CLEAN_PARTS = [
    { key: 1, shape: 'cube', size: [1.5, 1.9, 1], ci: 1,
      messType: 'Cube', messName: 'cube1', group: 'Body',
      finalType: 'Mesh', finalName: 'Body_Geo',
      mess: [-2.6, 0.95, 1.5], home: [0, 1.25, 0] },
    { key: 2, shape: 'sphere', size: [0.55, 0.55, 0.55], ci: 2,
      messType: 'Sphere', messName: 'thing', group: 'Head',
      finalType: 'Mesh', finalName: 'Head_Geo',
      mess: [2.2, 0.55, -1.8], home: [0, 2.75, 0] },
    { key: 3, shape: 'cube', size: [0.45, 1.5, 0.45], ci: 3,
      messType: 'Cube', messName: 'cube2', group: 'Arm_L',
      finalType: 'Xform', finalName: 'LeftArm',
      mess: [0.4, 0.75, 2.6], home: [-1.15, 1.3, 0] },
    { key: 4, shape: 'cube', size: [0.45, 1.5, 0.45], ci: 3,
      messType: 'Xform', messName: 'object', group: 'Arm_R',
      finalType: 'Xform', finalName: 'RightArm',
      mess: [2.9, 0.75, 1.2], home: [1.15, 1.3, 0] }
  ];

  function cleanParts() {
    var out = [];
    for (var i = 0; i < CLEAN_PARTS.length; i++) {
      var c = CLEAN_PARTS[i];
      out.push({
        key: c.key, kind: 'prim', geo: 'part', shape: c.shape,
        size: c.size.slice(), colour: PALETTE[c.ci].slice(), ci: c.ci,
        messType: c.messType, messName: c.messName, group: c.group,
        finalType: c.finalType, finalName: c.finalName,
        hasGeo: c.messType !== 'Xform',
        mess: c.mess.slice(), home: c.home.slice(),
        /* `type` and `name` are what the rest of the widget reads — the
           status line, the fallback list — so they track the outer prim of
           the current step. `t` is the authored translate the listing prints
           and `a` is where the view is drawing it this frame; they differ
           only while a step is gliding into place. */
        type: c.messType, name: c.messName,
        t: c.mess.slice(), a: c.mess.slice(),
        ghost: c.messType === 'Xform' ? 0.4 : 1
      });
    }
    return out;
  }

  /* ============================================================== formats ===
     The `formats` preset's three routes, its scoreboard, and the one small
     model that takes all three trips. A lamp rather than a robot: four parts
     that are obviously separate things, so a route that stops knowing they
     are separate has something visible to lose.

     The three files are printed as written. They are short on purpose — the
     point is not to read an exporter's output but to see what each format's
     grammar is even able to say. */

  var FORMAT_ROUTES = [
    { id: 'obj', label: 'OBJ', file: 'model.obj',
      note: t('vertices, faces, one group'),
      say: t('The OBJ route. The shape arrives, and almost nothing else does.') },
    { id: 'gltf', label: 'glTF', file: 'model.gltf',
      note: t('a scene graph and PBR materials'),
      say: t('The glTF route. Named parts and real materials arrive; the structure behind them does not.') },
    { id: 'usd', label: 'USD', file: 'model.usda',
      note: t('the scene, and how it is put together'),
      say: t('The USD route. The structure arrives with the shape — references, overrides, variants and all.') }
  ];

  /* One row per thing a scene knows about itself, in the order the chapter
     reads them: geometry first, because every route carries it, and then the
     rows that separate the three. `v` is none / partial / intact per route,
     and `why` is the sentence that keeps the score honest — a bare word
     would let a reader conclude that OBJ has no materials at all, which is
     not true. */
  var FORMAT_ROWS = [
    { name: t('Geometry'), v: [2, 2, 2],
      why: [t('Points and faces, in full. This is all OBJ was ever for.'),
            t('Points and faces, in full, as buffers a viewer can draw at once.'),
            t('Points and faces on a UsdGeomMesh, in full.')] },
    { name: t('Materials'), v: [1, 2, 2],
      why: [t('A colour and a texture name in a sidecar .mtl. No shading graph, and no agreement on what the numbers mean.'),
            t('A physically based material — base colour, metallic, roughness and textures — that two viewers will agree on.'),
            t('A UsdShade network, bound by relationship and editable in place.')] },
    { name: t('Hierarchy'), v: [1, 2, 2],
      why: [t('Flat groups, with no transforms and no nesting. Most exporters write a single group and leave it there.'),
            t('A real scene graph: named nodes, children, and a transform on each of them.'),
            t('A namespace of prims, each with a path anything else can point at.')] },
    { name: t('Variants'), v: [0, 1, 2],
      why: [t('No notion of an alternative anywhere in the format.'),
            t('KHR_materials_variants can swap materials on a mesh, and that is the whole of it.'),
            t('Variant sets swap entire subtrees — geometry, materials and structure together.')] },
    { name: t('References and layers'), v: [0, 0, 2],
      why: [t('The .mtl sits beside it, but the scene itself is one file.'),
            t('Buffers and textures may sit beside the file; scene content cannot come from another one.'),
            t('A prim can be a reference, and opinions stack in layers above it.')] },
    { name: t('Collaboration'), v: [0, 1, 2],
      why: [t('One file, one author, re-exported whole every time.'),
            t('Assets can be split across files and shared, but nothing can override anyone else’s opinion, so changes are merged by exporting again.'),
            t('Separate layers over one scene, so two people can work on it at the same time without waiting for each other.')] }
  ];

  /* The three files. Positional ids, because a route change swaps the
     document rather than editing it; the widget clears its diff map instead
     of lighting every line at once. */
  var FORMAT_FILES = [
    { id: 'obj', lines: [
      '# model.obj',
      'mtllib model.mtl',
      '',
      'g model',
      'usemtl default',
      '',
      'v -0.48 0 -0.48',
      'v 0.48 0 -0.48',
      'v 0.48 0 0.48',
      'v -0.48 0 0.48',
      'v 0 2.9 0',
      '# 806 more vertices',
      '',
      'f 1 2 3 4',
      'f 1 2 5',
      'f 2 3 5',
      '# 1598 more faces',
      '',
      '# That is the file. No transform, no nesting, no',
      '# alternative, and nowhere for a second author to write.'
    ] },
    { id: 'gltf', lines: [
      '{',
      '  "asset": { "version": "2.0" },',
      '  "scenes": [ { "nodes": [0] } ],',
      '  "nodes": [',
      '    { "name": "Lamp",  "children": [1, 2, 3, 4] },',
      '    { "name": "Base",  "mesh": 0, "translation": [0, 0.12, 0] },',
      '    { "name": "Stem",  "mesh": 1, "translation": [0, 1.09, 0] },',
      '    { "name": "Bulb",  "mesh": 2, "translation": [0, 2.1, 0] },',
      '    { "name": "Shade", "mesh": 3, "translation": [0, 2.72, 0] }',
      '  ],',
      '  "materials": [',
      '    { "name": "Enamel",',
      '      "pbrMetallicRoughness": {',
      '        "baseColorFactor": [0.2, 0.45, 0.8, 1],',
      '        "metallicFactor": 0, "roughnessFactor": 0.4 } }',
      '  ],',
      '  "extensionsUsed": [ "KHR_materials_variants" ]',
      '}'
    ] },
    { id: 'usd', lines: [
      '#usda 1.0',
      '',
      'def Xform "Lamp" (',
      '    variants = {',
      '        string shade = "cone"',
      '    }',
      ')',
      '{',
      '    def Xform "Base"',
      '    {',
      '        double3 xformOp:translate = (0, 0.12, 0)',
      '        uniform token[] xformOpOrder = ["xformOp:translate"]',
      '',
      '        def Mesh "Base_Geo"',
      '        {',
      '            rel material:binding = </Lamp/Looks/Enamel>',
      '        }',
      '    }',
      '',
      '    # Stem and Bulb are the same shape, one level down.',
      '',
      '    def "Shade" (',
      '        references = @shade.usd@',
      '    )',
      '    {',
      '        double3 xformOp:translate = (0, 2.72, 0)',
      '        uniform token[] xformOpOrder = ["xformOp:translate"]',
      '',
      '        # A local opinion, stronger than the one shade.usd ships with.',
      '        color3f[] primvars:displayColor = [(0.8, 0.2, 0.1)]',
      '    }',
      '}'
    ] }
  ];

  /* Not from PALETTE, and that is the point: an OBJ arrives with no opinion
     about colour, so all four parts are drawn in one untinted grey. */
  var FORMAT_FLAT = [0.62, 0.6, 0.57];

  /* The shade as shade.usd ships it, drawn as a pale shell around the solid
     colour the layer above overrides it to. */
  var FORMAT_SHIP = [0.86, 0.82, 0.72];

  var FORMAT_PARTS = [
    { key: 1, shape: 'cylinder', size: [0.95, 0.24, 0.95], t: [0, 0.12, 0],
      ci: 1, part: 'Base' },
    { key: 2, shape: 'cube', size: [0.18, 1.7, 0.18], t: [0, 1.09, 0],
      ci: 5, part: 'Stem' },
    { key: 3, shape: 'sphere', size: [0.28, 0.28, 0.28], t: [0, 2.1, 0],
      ci: 2, part: 'Bulb' },
    { key: 4, shape: 'cone', size: [0.9, 0.95, 0.9], t: [0, 2.72, 0],
      ci: 0, part: 'Shade', ref: 'shade.usd' }
  ];

  /* The start state is the OBJ route, because it is the first button and
     because arriving at the poorest of the three makes the other two
     legible. */
  function formatParts() {
    var out = [];
    for (var i = 0; i < FORMAT_PARTS.length; i++) {
      var c = FORMAT_PARTS[i];
      out.push({
        key: c.key, kind: 'prim', geo: 'lamp', shape: c.shape,
        size: c.size.slice(), t: c.t.slice(), ci: c.ci,
        part: c.part, refFile: c.ref || null,
        /* Every part answers to the same name on the OBJ route, because an
           undifferentiated lump of geometry is what that route delivers. */
        type: 'group', name: 'model', colour: FORMAT_FLAT.slice()
      });
    }
    return out;
  }

  /* ================================================================ presets ===
     The presets differ in three things and nothing else: the stage they start
     from, the controls offered, and the words — plus, for the later ones, a
     handful of optional fields that are always read with a fallback.
     Everything below this object is shared. */
  var PRESETS = {

    build: {
      title: t('What can you do with OpenUSD today? Build a tiny scene.'),
      sub: t('Press a button. Watch the text on the left and the picture on the right change together — because they are the same thing.'),
      cap: t('The listing is the scene. Nothing is generated from the picture; the picture is drawn from the listing. The light is drawn as a marker where it sits — this preview lights the scene with a fixed studio rig rather than the light you authored.'),
      hint: t('Click a prim to select it, drag it to move it, drag the background to orbit.'),
      controls: ['addCube', 'addLight', 'move', 'colour', 'reset'],
      start: function () { return []; }
    },

    edit: {
      title: t('Edit one prim, three ways.'),
      sub: t('One cube, one transform, one colour. Move it, recolour it, rename it — and read what each edit does to the .usda.'),
      cap: t('Dragging the cube writes xformOp:translate. The name you type is the prim’s path component, so it must be a valid identifier: letters, digits and underscores, not starting with a digit.'),
      hint: t('Drag the cube to move it, or focus this view and use the arrow keys. Drag the background to orbit.'),
      controls: ['nudge', 'colour', 'rename', 'reset'],
      start: function () {
        return [{ key: 1, kind: 'prim', type: 'Cube', name: 'Box',
                  t: [0, 0, 0], colour: PALETTE[0].slice(), ci: 0 }];
      }
    },

    /* The third preset is the first to use the optional fields: `ser` swaps the
       emitter, `tree` opts the widget into a third pane, `root` renames the
       path shown over the viewport, and `cam` frames a car rather than a row
       of cubes. Every one of them is read with a fallback, so the two presets
       above are unaffected by their absence. */
    refs: {
      title: t('One wheel file, four wheels.'),
      sub: t('Add and move wheels. Watch which of the three files the edit lands in — it is always the same one.'),
      cap: t('Every wheel is the same asset, referenced four times. Adding or moving one rewrites shot.usda and nothing else: wheel.usd is never opened, never copied and never modified. Notice too that the wheel sits on the ground without shot.usda saying so — the height is geometry inside wheel.usd, and this file only says where each instance goes. /Car/Body authors no transform at all, so it is a reference and nothing else.'),
      hint: t('Click a wheel to select it and see which file it comes from. Drag it to move it; drag the background to orbit.'),
      controls: ['addWheel', 'moveWheel', 'reset'],
      ser: serialiseRefs,
      root: 'Car',
      cam: { yaw: 34, pitch: 20, dist: 8.4, target: [0, 0.5, 0] },
      tree: {
        name: t('files'),
        note: t('three files on disk'),
        edited: 'shot.usda',
        files: [
          { name: 'car_body.usd', role: 'ref' },
          { name: 'wheel.usd', role: 'ref' },
          { name: 'shot.usda', role: 'edit' }
        ]
      },
      start: function () {
        var out = [{ key: 1, kind: 'prim', geo: 'body', fixed: true, type: '',
                     name: 'Body', ref: 'car_body.usd', t: [0, 0, 0],
                     colour: PALETTE[1].slice(), ci: 1 }];
        for (var i = 0; i < 2; i++) out.push(wheelPrim(i, i + 2));
        return out;
      }
    },

    /* The fourth preset is driven by one button rather than by a menu of
       edits, so it declares `steps` — the list of states — and `nodrag`,
       because this chapter is about structure and a reader who dragged a part
       out of its group would be practising the previous chapter. `pathOf`
       exists because the path over the viewport is the lesson here: it grows
       a component at every step, and the flat `/root/name` the other presets
       want would have flattened exactly what is being taught. */
    clean: {
      title: t('Turn a messy scene into a clean asset.'),
      sub: t('Four prims, no structure and no useful names. Press Next step four times and watch the file and the view tidy up together.'),
      cap: t('Only grouping moves anything you can see; the other three steps leave the picture alone and change the file completely. That is the point: a scene that draws correctly is only half an asset. The other half is a shape someone else can read, names that say what things are, and a version on disk to come back to — which is what makes the file safe to reuse and safe to change.'),
      hint: t('Click a part to select it and read its path. Drag the background to orbit.'),
      controls: ['steps', 'reset'],
      ser: serialiseClean,
      steps: CLEAN_STEPS,
      nodrag: true,
      cam: { yaw: 26, pitch: 13, dist: 9.6, target: [0, 1.5, 0] },
      /* Before there is a root there is no root in the path either. Saying
         /Robot/cube1 at step 0 would be the widget claiming a hierarchy the
         listing beside it plainly does not have. */
      pathOf: function (st, p) {
        var s = st.step || 0;
        if (s === 0) return '/' + p.messName;
        if (s === 1) return '/Robot/' + p.messName;
        if (s === 2) return '/Robot/' + p.group + '/' + p.messName;
        return '/Robot/' + p.finalName +
               (p.finalType === 'Xform' ? '/Arm_Geo' : '');
      },
      tree: {
        name: t('files'),
        note: t('what is on disk'),
        edited: 'robot.usda',
        stageOf: function (st) { return (st.step || 0) >= 4 ? 1 : 0; },
        stages: [
          { foot: t('One working file, rewritten in place. Every step above lands here, and there is nothing to go back to.'),
            files: [{ name: 'robot.usda', role: 'edit' }] },
          { foot: t('The same asset under three names. A shot that references robot_latest.usd follows the newest version without being edited itself, and v001 is still there if this clean-up turns out to have broken something.'),
            files: [
              { name: 'robot_v001.usd', role: 'ref', tag: t('the messy one, kept') },
              { name: 'robot_v002.usd', role: 'ref', tag: t('this clean-up') },
              { name: 'robot_latest.usd', role: 'edit', tag: t('points at v002') }
            ] }
        ],
        files: [{ name: 'robot.usda', role: 'edit' }]
      },
      start: cleanParts
    },

    /* The fifth preset adds two optional fields and reads both with a
       fallback, like every one before it. `routes` is a set of mutually
       exclusive answers rather than a menu of edits, so its buttons stay lit
       instead of merely having been pressed; `card` opts the widget into a
       third pane, this time between the listing and the viewport rather than
       to the left of both, because the card is the argument and the two panes
       either side of it are the evidence.

       `merged` is the smallest thing that could say "this route lost the
       hierarchy": on the OBJ route there are not four parts to select, there
       is one lump, so selecting any of it selects all of it. */
    formats: {
      title: t('Import, compare, and inspect a model.'),
      sub: t('One small model, three ways out of the building. Pick a route and read what it carries — in the file on the left, on the card in the middle, and in the view on the right.'),
      cap: t('Every route delivers the geometry, which is why a poor import can look right at a glance. What separates them is everything underneath: whether the surface still knows what it is made of, whether the parts still know they belong together, whether the alternatives are still there to choose from, and whether anyone else can pick the scene up. Opening the file is the easy half. Carrying the meaning across is the half that decides whether the work survives the trip. On the USD route the pale shell around the shade is the asset as shade.usd ships it; the solid colour inside it is the opinion this layer holds instead.'),
      hint: t('Click a part to see what this route still knows about it. Drag the background to orbit.'),
      controls: ['routes'],
      ser: serialiseFormats,
      routes: FORMAT_ROUTES,
      card: { name: t('fidelity'), note: t('what this route carries'),
              rows: FORMAT_ROWS },
      /* Nothing here is about transforms, and a reader who dragged the shade
         off the stem would be practising the wrong chapter. */
      nodrag: true,
      merged: function (st) { return (st.route || 0) === 0; },
      cam: { yaw: 32, pitch: 12, dist: 7.8, target: [0, 1.5, 0] },
      /* One name for the whole thing on the route that kept no hierarchy,
         and a path on the two that did. The label over the viewport is the
         shortest statement of what each route kept. */
      pathOf: function (st, p) {
        if ((st.route || 0) === 0) return '/model';
        return '/Lamp/' + p.part;
      },
      start: formatParts
    }
  };

  /* The four named slots of a car, then anonymous ones beyond that — a reader
     who keeps pressing Add Wheel gets a visibly sillier vehicle rather than a
     stack of wheels in one spot. */
  var SLOTS = [
    { name: 'Wheel_FL', t: [-1, 0, 1] },
    { name: 'Wheel_FR', t: [1, 0, 1] },
    { name: 'Wheel_RL', t: [-1, 0, -1] },
    { name: 'Wheel_RR', t: [1, 0, -1] }
  ];

  function wheelPrim(n, key) {
    var s = SLOTS[n];
    var t = s ? s.t.slice() : [(n % 2 ? 1 : -1) * 1.9, 0, (n - 4) * 0.9 - 1];
    return { key: key, kind: 'prim', geo: 'wheel', type: '',
             name: s ? s.name : 'Wheel_' + n, ref: 'wheel.usd',
             t: t, colour: WHEEL_COLOUR.slice(), ci: 0 };
  }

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
    /* A preset may frame its own subject. Copied field by field so a preset
       that names only `dist` still gets the defaults for the rest, and so the
       preset object is never handed out as live mutable camera state. */
    if (preset.cam) {
      var ck = ['yaw', 'pitch', 'dist'];
      for (var ci = 0; ci < ck.length; ci++) {
        if (typeof preset.cam[ck[ci]] === 'number') this.cam[ck[ci]] = preset.cam[ck[ci]];
      }
      if (preset.cam.target) this.cam.target = preset.cam.target.slice();
    }
    this.edits = 0;                       /* refs preset: how often shot.usda changed */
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
    this.edits = 0;
    /* A stepped preset starts at its first state, and any glide still running
       belongs to prims that no longer exist. */
    /* A route is part of the state, not of the preset, so it is set here
       beside the step rather than left for build() to guess at. */
    if (this.p.routes) {
      this.st.route = 0;
      /* Nothing is selected to begin with. On the OBJ route a selection
         lights the whole lump, and a widget that arrived already lit would
         have spent its loudest mark before the reader did anything. */
      this.st.sel = -1;
    }
    if (this.p.steps) {
      this.st.step = 0;
      if (this.raf && global.cancelAnimationFrame) global.cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    if (!silent) {
      this.prev = null;                   /* a reset is not a diff worth marking */
      this.sync(t('Stage reset.'));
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

    var panes = el('div', 'tut__panes' +
      (this.p.tree || this.p.card ? ' tut__panes--tri' : ''));

    /* --- far left, only when the preset asks for it: the file tree ---
       Opt-in, and built before the other two so the presets that do not
       declare `tree` emit exactly the DOM they emitted before it existed.

       This pane is a diagram, not a file switcher: the listing beside it is
       always the shot file. Selecting a prim points at the file that prim
       came from, which is the whole lesson — the same wheel.usd, four times,
       untouched. So the rows are not buttons; there is nothing to click. */
    if (this.p.tree) this.buildTree(panes);

    /* --- left: the listing --- */
    var left = el('div', 'tut__pane');
    var lab = el('div', 'tut__label');
    /* Held on to, because a preset whose listing is a different file on every
       press has to be able to relabel the pane. */
    this.fileTag = el('b', null, this.fileName());
    lab.appendChild(this.fileTag);
    this.fileSay = el('span', null, this.fileNote());
    lab.appendChild(this.fileSay);
    left.appendChild(lab);
    this.pre = doc.createElement('pre');
    this.pre.className = 'tut__code';
    this.pre.setAttribute('role', 'region');
    this.pre.setAttribute('aria-label', t('{file} listing', { file: this.fileName() }));
    this.pre.setAttribute('tabindex', '0');   /* it scrolls, so it must be reachable */
    left.appendChild(this.pre);
    panes.appendChild(left);

    /* --- middle, only when the preset asks for it: the fidelity card ---
       Opt-in and built between the listing and the view, so the presets that
       do not declare `card` emit exactly the DOM they emitted before it
       existed. */
    if (this.p.card) this.buildCard(panes);

    /* --- right: the view --- */
    var right = el('div', 'tut__pane tut__view');
    var lab2 = el('div', 'tut__label');
    lab2.appendChild(el('b', null, t('viewport')));
    lab2.appendChild(el('span', null, t('the same scene, drawn')));
    right.appendChild(lab2);
    this.stage = el('div', 'tut__stage');
    this.canvas = doc.createElement('canvas');
    this.canvas.setAttribute('tabindex', '0');
    this.canvas.setAttribute('aria-label',
      t('Interactive 3D view of the stage. Arrow keys move the selected prim.'));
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

    if (has.addCube) ctl.appendChild(this.mkBtn('addCube', t('Add Cube'), function () { self.addCube(); }));
    if (has.addLight) ctl.appendChild(this.mkBtn('addLight', t('Add Light'), function () { self.addLight(); }));
    if (has.move) ctl.appendChild(this.mkBtn('move', t('Move Object'), function () { self.step(1, 0); }));
    if (has.nudge) {
      ctl.appendChild(this.mkBtn('nx-', t('Move −X'), function () { self.step(-0.5, 0); }));
      ctl.appendChild(this.mkBtn('nx+', t('Move +X'), function () { self.step(0.5, 0); }));
      ctl.appendChild(this.mkBtn('nz-', t('Move −Z'), function () { self.step(0, -0.5); }));
      ctl.appendChild(this.mkBtn('nz+', t('Move +Z'), function () { self.step(0, 0.5); }));
    }
    if (has.colour) {
      var b = this.mkBtn('colour', t('Change Color'), function () { self.cycleColour(); });
      this.swatch = el('span', 'tut__swatch');
      b.insertBefore(this.swatch, b.firstChild);
      b.style.display = 'inline-flex';
      b.style.alignItems = 'center';
      b.style.gap = '.4rem';
      ctl.appendChild(b);
    }
    if (has.rename) {
      var wrap = el('label', 'tut__field');
      wrap.appendChild(doc.createTextNode(t('Name')));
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
    /* One button and a place that says where the reader is. The label is
       written by paintSteps rather than here, because it names the next step
       and that is a fact about the state, not about the DOM. */
    if (has.steps) {
      ctl.appendChild(this.mkBtn('stepNext', this.p.steps[0].label,
        function () { self.nextStep(); }, 'tut__go'));
      this.stepTag = el('span', 'tut__stepn');
      ctl.appendChild(this.stepTag);
    }
    /* Three answers to one question, so they are drawn as a set and the
       chosen one stays lit. aria-pressed says the same thing to a reader who
       is not looking at the colour. */
    if (has.routes) {
      for (var ri = 0; ri < this.p.routes.length; ri++) {
        ctl.appendChild(this.mkBtn('route' + ri, this.p.routes[ri].label,
          routePick(this, ri), 'tut__route'));
      }
    }
    if (has.addWheel) ctl.appendChild(this.mkBtn('addWheel', t('Add Wheel'), function () { self.addWheel(); }));
    if (has.moveWheel) ctl.appendChild(this.mkBtn('moveWheel', t('Move Wheel'), function () { self.moveWheel(); }));
    if (has.reset) {
      ctl.appendChild(this.mkBtn('reset', t('Reset'), function () { self.reset(false); }, 'tut__reset'));
    }
    r.appendChild(ctl);

    r.appendChild(el('p', 'tut__cap', this.p.cap));

    this.status = el('p', 'tut__status');
    this.status.setAttribute('aria-live', 'polite');
    r.appendChild(this.status);

    this.bindPointer();
    this.paintAll();
  };

  /* ------------------------------------------------------------ file tree ---
     Pure DOM, no canvas and no renderer, so it needs nothing from ensure().
     It also sits outside the .tut__stage that failGL tears down, so the
     no-WebGL path leaves it standing and still correct: the tree is a claim
     about files, not about pixels. */
  Tut.prototype.buildTree = function (panes) {
    var tr = this.p.tree;
    var pane = el('div', 'tut__pane tut__files');
    var lab = el('div', 'tut__label');
    lab.appendChild(el('b', null, tr.name));
    lab.appendChild(el('span', null, tr.note));
    pane.appendChild(lab);

    this.treeUl = doc.createElement('ul');
    this.treeUl.className = 'tut__tree';
    pane.appendChild(this.treeUl);
    this.treeFoot = el('p', 'tut__treenote', tr.foot ||
      t('The two referenced files are inputs. Nothing on this page writes to them; every edit below lands in {file}.', { file: tr.edited }));
    pane.appendChild(this.treeFoot);
    panes.appendChild(pane);

    this.setFiles(tr.files);
  };

  /* The rows themselves. Split out from buildTree so a preset whose file list
     changes — the `clean` one, whose working file becomes three versioned
     ones at the last step — can hand over a new list without a second copy of
     this loop. A preset that never calls it again gets exactly the pane it
     had before the split. */
  Tut.prototype.setFiles = function (files, foot) {
    this.treeUl.innerHTML = '';
    this.rows = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var li = el('li', 'tut__file' + (f.role === 'edit' ? ' tut__file--edit' : ''));
      li.appendChild(el('span', 'tut__fname', f.name));
      var tag = el('span', 'tut__ftag',
        f.tag || (f.role === 'edit' ? t('edited here') : t('unchanged')));
      li.appendChild(tag);
      /* Why a row is lit, said in words rather than left to a colour. Present
         from the start and hidden by the stylesheet until its row is the one
         the selection came from, so nothing reflows when selection moves. */
      var why = el('span', 'tut__fwhy', t('selection comes from here'));
      li.appendChild(why);
      this.treeUl.appendChild(li);
      this.rows.push({ name: f.name, role: f.role, label: f.tag, li: li, tag: tag });
    }
    /* The note under the rows belongs to the list above it, so a caller that
       swaps the list may swap the note; one that does not, keeps the one
       buildTree wrote. */
    if (foot) this.treeFoot.textContent = foot;
  };

  /* Two things at once: which file the selection came from, and how many times
     the shot file has been rewritten while the referenced ones have not. The
     counter is the part that makes the lesson unmissable — it climbs on every
     edit and the two rows beside it stay at "unchanged" forever. */
  Tut.prototype.paintTree = function () {
    if (!this.rows) return;
    var p = this.sel(), from = p && p.ref;
    for (var i = 0; i < this.rows.length; i++) {
      var row = this.rows[i], on = !!from && row.name === from;
      row.li.className = 'tut__file' +
        (row.role === 'edit' ? ' tut__file--edit' : '') +
        (on ? ' tut__file--on' : '') +
        (this.hot && row.role === 'edit' ? ' tut__file--hot' : '');
      /* A row may name its own tag, and then it keeps it: the counter is a
         claim about a file being rewritten, and the last state of the `clean`
         preset is a file that has stopped being rewritten. */
      if (row.role === 'edit' && !row.label) {
        row.tag.textContent = this.edits ?
          t('rewritten {n}×', { n: this.edits }) : t('edited here');
      }
    }
  };

  /* --------------------------------------------------------- fidelity card ---
     A scoreboard, not a control: a row for each thing a scene knows about
     itself, and how much of it the chosen route carries. Built once and
     repainted, because the rows never change — only their answers do.

     Three states, said three ways at once. The bar is the glance, the word
     beside it is the reading, and the sentence under it is the accuracy;
     nothing here is left to a fill colour on its own. */
  Tut.prototype.buildCard = function (panes) {
    var c = this.p.card;
    var pane = el('div', 'tut__pane tut__card');
    var lab = el('div', 'tut__label');
    lab.appendChild(el('b', null, c.name));
    lab.appendChild(el('span', null, c.note));
    pane.appendChild(lab);

    var ul = doc.createElement('ul');
    ul.className = 'tut__rows';
    this.cardRows = [];
    for (var i = 0; i < c.rows.length; i++) {
      var li = el('li', 'tut__row');
      li.appendChild(el('span', 'tut__rname', c.rows[i].name));
      var meter = el('span', 'tut__meter');
      meter.appendChild(el('span', 'tut__bar'));
      li.appendChild(meter);
      var lvl = el('span', 'tut__lvl');
      li.appendChild(lvl);
      var why = el('span', 'tut__why');
      li.appendChild(why);
      ul.appendChild(li);
      this.cardRows.push({ row: c.rows[i], li: li, lvl: lvl, why: why });
    }
    pane.appendChild(ul);
    this.cardFoot = el('p', 'tut__cardnote');
    pane.appendChild(this.cardFoot);
    panes.appendChild(pane);
  };

  var LEVELS = ['none', 'partial', 'intact'];
  /* LEVELS doubles as a class-name suffix, so the words a reader sees are a
     separate list in the same order. */
  var LEVEL_WORDS = [t('none'), t('partial'), t('intact')];

  Tut.prototype.paintCard = function () {
    var ix = this.st.route || 0, kept = 0;
    for (var i = 0; i < this.cardRows.length; i++) {
      var c = this.cardRows[i], v = c.row.v[ix];
      if (v === 2) kept++;
      c.li.className = 'tut__row tut__row--' + LEVELS[v];
      c.lvl.textContent = LEVEL_WORDS[v];
      c.why.textContent = c.row.why[ix];
    }
    this.cardFoot.textContent = t('{route} carries {kept} of these {n} rows across intact.',
      { route: this.p.routes[ix].label, kept: kept, n: this.cardRows.length });
  };

  /* ------------------------------------------------------------- routes -----
     Which file the listing is showing, and which of the three buttons is the
     answer. A route change is a different document rather than an edit to
     this one, so the diff map is cleared instead of every line being marked. */
  function routePick(self, ix) {
    return function () { self.setRoute(ix); };
  }

  Tut.prototype.setRoute = function (ix) {
    var r = this.p.routes[ix];
    if (!r || ix === (this.st.route || 0)) return;
    this.st.route = ix;
    for (var i = 0; i < this.st.prims.length; i++) {
      var p = this.st.prims[i];
      p.name = ix === 0 ? 'model' : p.part;
      /* Three formats, three words for the same idea, which is the whole
         of the chapter before this widget. The USD listing declares these as
         Xforms, so that is what the no-WebGL listing calls them too. */
      p.type = ix === 0 ? 'group' : (ix === 1 ? 'node' : 'Xform');
      p.colour = ix === 0 ? FORMAT_FLAT.slice() : PALETTE[p.ci].slice();
      /* Only the USD route can say a prim comes from somewhere else. It
         says it twice: in words, which is what the no-WebGL listing reads,
         and as the pale shell the view draws around the override. */
      p.ref = (ix === 2 && p.refFile) ? p.refFile : null;
      p.shell = (ix === 2 && p.refFile) ? FORMAT_SHIP.slice() : null;
    }
    this.prev = null;
    this.fileTag.textContent = this.fileName();
    this.fileSay.textContent = this.fileNote();
    this.pre.setAttribute('aria-label', t('{file} listing', { file: this.fileName() }));
    this.sync(r.say);
  };

  Tut.prototype.paintRoutes = function () {
    for (var i = 0; i < this.p.routes.length; i++) {
      var b = this.btn['route' + i];
      if (!b) continue;
      var on = i === (this.st.route || 0);
      b.className = 'tut__route' + (on ? ' tut__route--on' : '');
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };

  /* What the listing pane is called, and why. A preset with routes answers
     for itself; every other preset gets exactly the two answers the label has
     always given. */
  Tut.prototype.fileName = function () {
    var r = this.p.routes && this.p.routes[this.st.route || 0];
    if (r) return r.file;
    return this.p.tree ? this.p.tree.edited : 'stage.usda';
  };

  Tut.prototype.fileNote = function () {
    var r = this.p.routes && this.p.routes[this.st.route || 0];
    if (r) return r.note;
    return this.p.tree ? t('the only file these controls write') : t('the scene, as text');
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
    this.sync(t('Added Cube {name}.', { name: name }));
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
    this.sync(t('Added SphereLight {name}.', { name: name }));
  };

  /* Another instance of the same asset. Nothing about wheel.usd is read,
     copied or duplicated: the new prim is three lines of shot.usda naming the
     same file and a different place to put it. */
  Tut.prototype.addWheel = function () {
    var n = 0, i;
    for (i = 0; i < this.st.prims.length; i++) if (this.st.prims[i].geo === 'wheel') n++;
    if (n >= 8) { this.announce(t('That is enough wheels.')); return; }
    var w = wheelPrim(n, this.st.nextKey++);
    this.st.prims.push(w);
    this.st.sel = this.st.prims.length - 1;
    this.sync(t('Added {name}. That is {n} references to the same wheel.usd, which is still unchanged.',
              { name: w.name, n: n + 1 }));
  };

  /* The Move Wheel button. Deliberately not `step`: the body authors no
     transform, so there is no line for a nudge to change and moving it would
     be a lie the listing could not tell. */
  Tut.prototype.moveWheel = function () {
    var p = this.sel();
    if (!p || p.fixed) return;
    p.t[0] = clamp(p.t[0] + 0.5);
    this.sync(t('{name} translate is now ({xyz}) — written in {file} only.',
              { name: p.name, xyz: triple(p.t), file: this.p.tree.edited }));
  };

  /* One nudge. In the `build` preset this is the Move Object button, which
     walks the selected prim along X and wraps, so pressing it repeatedly keeps
     producing a visible change instead of marching the prim off screen. */
  Tut.prototype.step = function (dx, dz) {
    var p = this.sel();
    if (!p || p.fixed) return;            /* nothing authored, nothing to nudge */
    /* A preset may teach structure rather than transforms, and then moving a
       part by hand is beside the point — and would undo the arrangement the
       step it is in exists to show. */
    if (this.p.nodrag) return;
    p.t[0] = clamp(p.t[0] + dx);
    p.t[2] = clamp(p.t[2] + dz);
    this.sync(t('{name} translate is now ({xyz}).', { name: p.name, xyz: triple(p.t) }));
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
    this.sync(t('{name} colour is now ({rgb}).', { name: p.name, rgb: triple(p.colour) }));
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
    this.sync(settle ? t('Prim renamed to {name}.', { name: clean }) : null);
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
    var lines = (this.p.ser || serialise)(this.st), html = '', i, changed = 0;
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
              t('# empty stage — press a button to author into it') + '</span>';
    }
    this.pre.innerHTML = html;
    this.prev = next;

    /* The mark is a reading aid, not decoration: it says "this is the line that
       just moved". Leaving it on would make the next change ambiguous. */
    if (changed) {
      var self = this;
      /* The tree pane flashes with the listing, on the one row that was
         written. A drag is one edit, not the forty repaints it takes, so the
         counter is left to the gesture's end; the flash still tracks frames. */
      this.hot = true;
      if (this.rows && !this.drag) this.edits++;
      if (this.hlT) global.clearTimeout(this.hlT);
      this.hlT = global.setTimeout(function () {
        var marked = self.pre.querySelectorAll('.tut__line.tut__hl');
        for (var j = 0; j < marked.length; j++) marked[j].className = 'tut__line';
        self.hlT = 0;
        self.hot = false;
        self.paintTree();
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
    /* A prim that authors no transform has nothing for a move to write, so the
       control says so instead of moving something the listing cannot show. */
    if (this.btn.moveWheel) this.btn.moveWheel.disabled = !some || !!p.fixed;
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
    this.nameTag.textContent = p ? (this.path(p)) : '';
    if (this.p.steps) this.paintSteps();     /* may hand the tree a new list */
    if (this.p.routes) this.paintRoutes();
    if (this.cardRows) this.paintCard();
    this.paintTree();
    if (this.glDead) this.paintFallback();
  };

  /* The stage root is `World` unless a preset says otherwise; the refs preset
     authors a `Car`, and a label reading /World/Wheel_FL over a listing that
     says /Car/Wheel_FL would be the widget contradicting itself. */
  Tut.prototype.path = function (p) {
    /* A nested stage cannot be described by root plus name, and one whose
       hierarchy changes under the reader cannot be described by a constant at
       all, so a preset may answer for itself. */
    if (this.p.pathOf) return this.p.pathOf(this.st, p);
    return '/' + (this.p.root || 'World') + '/' + p.name;
  };

  /* ---------------------------------------------------------- stepped ------
     Everything the `steps` field adds. The button names the next step, the
     tag says where the reader is, and at the end the button stops offering
     something it cannot do and says so instead. */
  Tut.prototype.paintSteps = function () {
    var steps = this.p.steps, i = this.st.step || 0, last = i >= steps.length - 1;
    if (this.btn.stepNext) {
      this.btn.stepNext.textContent = last ?
        t('Done — the asset is clean') : t('Next step — {label}', { label: steps[i].label });
      this.btn.stepNext.disabled = last;
    }
    if (this.stepTag) this.stepTag.textContent = steps[i].tag;
    /* The file pane follows the step, and is rebuilt only when the list it
       should be showing actually changes — not on every repaint. */
    var tr = this.p.tree;
    if (tr && tr.stages) {
      var ix = tr.stageOf(this.st);
      if (ix !== this.treeStage) {
        this.treeStage = ix;
        this.setFiles(tr.stages[ix].files, tr.stages[ix].foot);
      }
    }
  };

  Tut.prototype.nextStep = function () {
    var steps = this.p.steps;
    if (!steps || this.st.step >= steps.length - 1) return;
    this.st.step++;
    var s = steps[this.st.step];
    for (var i = 0; i < this.st.prims.length; i++) {
      var p = this.st.prims[i], to = this.st.step >= 2 ? p.home : p.mess;
      p.t = to.slice();
      p.type = this.st.step <= 1 ? p.messType :
               (this.st.step === 2 ? 'Xform' : p.finalType);
      p.name = this.st.step <= 1 ? p.messName :
               (this.st.step === 2 ? p.group : p.finalName);
      /* The empty Xform is drawn as a ghost until the step that gives it a
         mesh, so the view never shows a solid the listing has not authored. */
      p.ghost = (this.st.step >= 3 || p.hasGeo) ? 1 : 0.4;
    }
    this.glide();
    this.sync(s.say || null);
  };

  /* A finite tween, started by the click that caused it and stopping on its
     own — see the note at the top of the file about why there is no idle
     loop. The listing prints the authored translate immediately; only the
     drawn position `a` is interpolated, so text and picture agree the moment
     the glide lands, and agree instantly for a reader who asked for less
     motion. */
  Tut.prototype.glide = function () {
    var self = this, prims = this.st.prims, i, j;
    var snap = this.reduced || !global.requestAnimationFrame;
    if (snap) {
      for (i = 0; i < prims.length; i++) prims[i].a = prims[i].t.slice();
      return;
    }
    var from = [], to = [];
    for (i = 0; i < prims.length; i++) { from.push(prims[i].a.slice()); to.push(prims[i].t.slice()); }
    if (this.raf) global.cancelAnimationFrame(this.raf);
    var t0 = 0, dur = 420;
    this.raf = global.requestAnimationFrame(function frame(now) {
      if (!t0) t0 = now;
      var k = Math.min(1, (now - t0) / dur);
      var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      for (j = 0; j < prims.length; j++) {
        for (var c = 0; c < 3; c++) {
          prims[j].a[c] = from[j][c] + (to[j][c] - from[j][c]) * e;
        }
      }
      self.drawNow();
      self.raf = k < 1 ? global.requestAnimationFrame(frame) : 0;
    });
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
    if (!GL || !GL.Renderer) { this.failGL(t('The 3D view could not load its renderer.')); return; }
    try {
      this.r = new GL.Renderer(this.canvas);
    } catch (e) {
      this.failGL(t('This browser could not create a WebGL context.'));
      return;
    }
    var self = this;
    this.canvas.addEventListener('webglcontextlost', function (ev) {
      ev.preventDefault();
      self.r = null;
      self.failGL(t('The browser dropped this page’s WebGL context.'));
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
      t('The 3D view needs WebGL, so it is not drawn here. The listing on the left is the whole scene, and every control still works — the result of each one is written out below.')));
    this.list = doc.createElement('ul');
    this.fallback.appendChild(this.list);
    this.stage.appendChild(this.fallback);
    this.paintFallback();
  };

  Tut.prototype.paintFallback = function () {
    if (!this.list) return;
    this.list.innerHTML = '';
    for (var i = 0; i < this.st.prims.length; i++) {
      var p = this.st.prims[i], sfx = (i === this.st.sel ? t(' — selected') : '');
      /* A referenced prim has no type and no colour of its own to report; what
         it has is the file it came from, so that is what the words say. */
      if (p.ref) {
        this.list.appendChild(el('li', null,
          (p.fixed ?
            t('{path} references @{ref}@', { path: this.path(p), ref: p.ref }) :
            t('{path} references @{ref}@ at ({xyz})',
              { path: this.path(p), ref: p.ref, xyz: triple(p.t) })) + sfx));
        continue;
      }
      /* this.path() rather than a literal /World: it returns exactly that for
         the two presets that always had one, and the truth for a preset whose
         hierarchy the reader is rearranging. */
      this.list.appendChild(el('li', null,
        t('{type} {path} at ({xyz}), colour ({rgb})',
          { type: p.type, path: this.path(p), xyz: triple(p.t), rgb: triple(p.colour) }) + sfx));
    }
    if (!this.st.prims.length) this.list.appendChild(el('li', null, t('the stage is empty')));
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
      var key = p.kind === 'light' ? 'sphere' : 'cube';
      var build = p.kind === 'light' ? Geo.sphere : Geo.cube;
      var mat = M4.trs(p.t, [0, 0, 0], [s, s, s]);
      /* `geo` is how the refs preset says "this prim's shape comes from the
         file it references". The y offset and the rotation are that file's
         business, not shot.usda's: the listing authors x and z, and the wheel
         still stands on the ground and still points the right way, which is
         precisely what a reference buys you. */
      if (p.geo === 'wheel') {
        key = 'refWheel'; build = Geo.cylinder;
        mat = M4.trs([p.t[0], p.t[1] + WHEEL_R, p.t[2]], [0, 0, 90],
                     [WHEEL_R, 0.3, WHEEL_R]);
      } else if (p.geo === 'body') {
        key = 'refBody'; build = Geo.meshWedge;
        mat = M4.trs([p.t[0], p.t[1] + 0.34, p.t[2]], [0, 0, 0], [0.92, 0.8, 1.85]);
      } else if (p.geo === 'lamp') {
        /* The `formats` model. One set of shapes for all three routes: the
           reader is meant to watch a single thing lose parts of what it
           means, not three unrelated scenes. */
        key = 'fmt:' + p.shape;
        build = p.shape === 'cone' ? Geo.cone :
                p.shape === 'cylinder' ? Geo.cylinder :
                p.shape === 'sphere' ? Geo.sphere : Geo.cube;
        mat = M4.trs(p.t, [0, 0, 0], p.size);
      } else if (p.geo === 'part') {
        /* The clean preset's four objects. They are drawn at `a`, which is
           where the current re-layout has got to; every other preset has no
           `a` and is drawn at the translate it authored, as before. Geo.cube
           is a unit cube and Geo.sphere a unit radius, so `size` is an edge
           length and a radius respectively — the schema's own units. */
        key = 'part:' + p.shape;
        build = p.shape === 'sphere' ? Geo.sphere : Geo.cube;
        mat = M4.trs(p.a || p.t, [0, 0, 0], p.size);
      }
      items.push({
        key: key,
        build: build,
        matrix: mat,
        colour: p.colour,
        /* A route that lost the hierarchy delivers one object rather than
           four, so selecting any of it lights all of it. Nothing but the
           `formats` preset's OBJ route declares `merged`. */
        selected: (this.p.merged && this.p.merged(this.st)) ?
          this.st.sel >= 0 : i === this.st.sel,
        /* A prim that authors no geometry is drawn see-through rather than
           solid. Nothing sets `ghost` except the clean preset's empty Xform,
           so every other prim reads 1, exactly as the literal did. */
        ghost: p.ghost || 1,
        pickId: i + 1
      });
      /* A referenced prim, drawn as one: the pale shell is the asset as its
         own file ships it, and the solid inside is the opinion this layer
         holds of it. Not pickable, because it is not a second object — it is
         the same one, seen from underneath the override. Nothing but the
         `formats` preset's USD route sets `shell`. */
      if (p.shell) {
        items.push({
          key: key, build: build,
          matrix: M4.trs(p.t, [0, 0, 0],
            [p.size[0] * 1.14, p.size[1] * 1.14, p.size[2] * 1.14]),
          colour: p.shell, selected: false, ghost: 0.28, pickId: 0
        });
      }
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
        /* A prim with no authored transform can be selected but not dragged:
           there is no line in the listing for the drag to write, and a shape
           that slid without the text changing would teach the opposite of
           what this widget exists to show. */
        self.drag = (p.fixed || self.p.nodrag) ? { mode: 'none' } :
          { mode: 'move', off: hit ? GL.V3.sub(p.t, hit) : [0, 0, 0] };
        self.sync(p.fixed ?
          t('{name} selected. It authors no transform, so it cannot be moved.', { name: p.name }) :
          t('{name} selected.', { name: p.name }));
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
      if (self.drag.mode !== 'move') return;
      var p = self.sel();
      if (!p) return;
      var rect = cv.getBoundingClientRect();
      var hit = self.groundAt(self.scene(), ev.clientX - rect.left, ev.clientY - rect.top, p.t[1]);
      if (!hit) return;
      p.t[0] = clamp(hit[0] + self.drag.off[0]);
      p.t[2] = clamp(hit[2] + self.drag.off[2]);
      self.drag.dirty = true;
      /* No message: a drag is not worth announcing until it settles. */
      self.sync(null);
    });

    function end(ev) {
      if (!self.drag) return;
      var moved = self.drag.mode === 'move', dirty = !!self.drag.dirty, p = self.sel();
      self.drag = null;
      try { cv.releasePointerCapture(ev.pointerId); } catch (e) {}
      /* One gesture, one edit. paintCode deliberately does not count while a
         drag is live, so the whole drag is charged to the file here. */
      if (moved && dirty && self.rows) { self.edits++; self.paintTree(); }
      if (moved && p) self.announce(t('{name} translate is now ({xyz}).', { name: p.name, xyz: triple(p.t) }));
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
        self.sync(t('{name} selected.', { name: self.st.prims[self.st.sel].name }));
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
          t('Unknown tutorial preset "{name}".', { name: n.getAttribute('data-tut') })));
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
