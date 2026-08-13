/* =============================================================================
   24-sandbox-usd.js — the USD model the sandbox simulates.

   Owns:      layers and their prim specs, the composition pass that turns a
              layer stack into a resolved stage, the schema fallback table,
              and .usda serialisation of both a single layer and the
              flattened result.
   Does NOT own: rendering, the DOM, or camera state.

   What is real here: the layer stack, strength ordering, def/over specs,
   opinion resolution strongest-wins, layer muting, deactivation, and the
   .usda text. What is left out: references, payloads, variants, value
   clips, and time samples — Chapter 3 covers those, and a live editor for
   them would teach the arcs badly rather than well.
   ========================================================================== */
(function (global) {
'use strict';

/* ---------------------------------------------------------------- schema ---
   Schema fallbacks, taken from UsdGeom. A property with no opinion in any
   layer still has this value — that is what "fallback" means in usdview's
   property panel, and the panel here labels it the same way. */
var SCHEMA = {
  Xform:    { attrs: {} },
  Scope:    { attrs: {} },
  Cube:     { attrs: { size:   { t:'double', v: 2 } } },
  Sphere:   { attrs: { radius: { t:'double', v: 1 } } },
  Cylinder: { attrs: { radius: { t:'double', v: 1 }, height: { t:'double', v: 2 },
                       axis:   { t:'uniform token', v: 'Z' } } },
  Cone:     { attrs: { radius: { t:'double', v: 1 }, height: { t:'double', v: 2 },
                       axis:   { t:'uniform token', v: 'Z' } } },
  Capsule:  { attrs: { radius: { t:'double', v: 0.5 }, height: { t:'double', v: 1 },
                       axis:   { t:'uniform token', v: 'Z' } } },
  Mesh:     { attrs: { points: { t:'point3f[]', v: [] },
                       faceVertexCounts:  { t:'int[]', v: [] },
                       faceVertexIndices: { t:'int[]', v: [] } } }
};

/* Xformable applies to every one of them, so its properties are appended
   rather than repeated in each row above. */
var XFORM_ATTRS = {
  'xformOp:translate': { t:'double3', v: [0,0,0] },
  'xformOp:rotateXYZ': { t:'float3',  v: [0,0,0] },
  'xformOp:scale':     { t:'float3',  v: [1,1,1] }
};

var COMMON_ATTRS = {
  'primvars:displayColor': { t:'color3f[]', v: [[0.55,0.55,0.58]] },
  'visibility':            { t:'uniform token', v: 'inherited' }
};

function schemaAttrs(type) {
  var s = SCHEMA[type] || { attrs: {} }, out = {};
  var k;
  for (k in s.attrs) out[k] = s.attrs[k];
  if (type !== 'Scope') for (k in XFORM_ATTRS) out[k] = XFORM_ATTRS[k];
  if (type !== 'Xform' && type !== 'Scope') for (k in COMMON_ATTRS) out[k] = COMMON_ATTRS[k];
  return out;
}

/* ----------------------------------------------------------------- paths --- */
function parentPath(p) { var i = p.lastIndexOf('/'); return i <= 0 ? '/' : p.slice(0, i); }
function leafName(p)   { return p.slice(p.lastIndexOf('/') + 1); }
function ancestors(p) {
  var out = [], parts = p.split('/').filter(Boolean), cur = '';
  for (var i = 0; i < parts.length - 1; i++) { cur += '/' + parts[i]; out.push(cur); }
  return out;
}

/* ----------------------------------------------------------------- stage --- */
function Stage() {
  this.layers = [];          /* index 0 is the STRONGEST layer */
  this.editId = null;
  this._seq = 0;
  this._listeners = [];
  this._undo = [];
  this._redo = [];
}

Stage.prototype.on = function (fn) { this._listeners.push(fn); };
Stage.prototype.emit = function (what) {
  var self = this;
  this._listeners.forEach(function (fn) { fn(what, self); });
};

Stage.prototype.layer = function (id) {
  for (var i = 0; i < this.layers.length; i++) if (this.layers[i].id === id) return this.layers[i];
  return null;
};
Stage.prototype.editLayer = function () { return this.layer(this.editId) || this.layers[0]; };

Stage.prototype.addLayer = function (name, opts) {
  opts = opts || {};
  var l = { id: 'L' + (++this._seq), name: name, muted: false, root: !!opts.root,
            note: opts.note || '', specs: {} };
  if (opts.at === undefined) this.layers.push(l); else this.layers.splice(opts.at, 0, l);
  return l;
};

/* ------------------------------------------------------------- mutations ---
   Every mutation goes through here so undo, the dirty flag and the redraw
   all happen in one place. */
Stage.prototype.snapshot = function () {
  return JSON.stringify({ layers: this.layers, editId: this.editId, seq: this._seq });
};
Stage.prototype.restore = function (json) {
  var s = JSON.parse(json);
  this.layers = s.layers; this.editId = s.editId; this._seq = s.seq;
};
Stage.prototype.edit = function (label, fn) {
  var before = this.snapshot();
  var r = fn();
  if (this.snapshot() === before) return r;
  this._undo.push({ label: label, state: before });
  if (this._undo.length > 80) this._undo.shift();
  this._redo.length = 0;
  this.emit(label);
  return r;
};
/* For interactions that cannot be wrapped in edit() because they run over
   many frames — a gizmo drag, a scrubbed number field — snapshot first, then
   push the snapshot once the gesture ends. */
Stage.prototype.pushUndo = function (label, state) {
  if (state === this.snapshot()) return;
  this._undo.push({ label: label, state: state });
  if (this._undo.length > 80) this._undo.shift();
  this._redo.length = 0;
};
Stage.prototype.undo = function () {
  if (!this._undo.length) return null;
  var e = this._undo.pop();
  this._redo.push({ label: e.label, state: this.snapshot() });
  this.restore(e.state);
  this.emit('undo');
  return e.label;
};
Stage.prototype.redo = function () {
  if (!this._redo.length) return null;
  var e = this._redo.pop();
  this._undo.push({ label: e.label, state: this.snapshot() });
  this.restore(e.state);
  this.emit('redo');
  return e.label;
};
Stage.prototype.canUndo = function () { return this._undo.length > 0; };
Stage.prototype.canRedo = function () { return this._redo.length > 0; };

/* A spec is this layer's opinion about one prim: a `def` if it declares the
   type, an `over` if it only carries property opinions. */
Stage.prototype.spec = function (layerId, path, create) {
  var l = this.layer(layerId);
  if (!l) return null;
  if (!l.specs[path] && create) l.specs[path] = { type: null, attrs: {}, meta: {} };
  return l.specs[path] || null;
};

Stage.prototype.definePrim = function (path, type, layerId) {
  var s = this.spec(layerId || this.editId, path, true);
  s.type = type;
  return s;
};

Stage.prototype.setAttr = function (path, name, value, layerId) {
  var s = this.spec(layerId || this.editId, path, true);
  s.attrs[name] = value;
};

Stage.prototype.clearAttr = function (path, name, layerId) {
  var s = this.spec(layerId || this.editId, path, false);
  if (!s) return;
  delete s.attrs[name];
  if (!s.type && !Object.keys(s.attrs).length && !Object.keys(s.meta || {}).length)
    delete this.layer(layerId || this.editId).specs[path];
};

/* Deleting a prim from a layer that did not define it is not possible in
   USD — a weaker `def` cannot be erased by a stronger layer, only shut off
   with `active = false`. The UI reports which of the two happened. */
Stage.prototype.removePrim = function (path) {
  var l = this.editLayer(), own = l.specs[path] && l.specs[path].type;
  var self = this, touched = [];
  Object.keys(l.specs).forEach(function (p) {
    if (p === path || p.indexOf(path + '/') === 0) { delete l.specs[p]; touched.push(p); }
  });
  var definedElsewhere = this.layers.some(function (o) {
    return o.id !== l.id && o.specs[path] && o.specs[path].type;
  });
  if (definedElsewhere) {
    var s = this.spec(l.id, path, true);
    s.meta = s.meta || {};
    s.meta.active = false;
    return 'deactivated';
  }
  return own ? 'removed' : (touched.length ? 'removed' : 'none');
};

Stage.prototype.reactivate = function (path) {
  var self = this;
  this.layers.forEach(function (l) {
    var s = l.specs[path];
    if (s && s.meta && s.meta.active === false) {
      delete s.meta.active;
      if (!s.type && !Object.keys(s.attrs).length && !Object.keys(s.meta).length) delete l.specs[path];
    }
  });
};

Stage.prototype.uniqueName = function (parent, base) {
  var used = {}, self = this;
  this.layers.forEach(function (l) {
    Object.keys(l.specs).forEach(function (p) {
      if (parentPath(p) === parent) used[leafName(p)] = 1;
    });
  });
  if (!used[base]) return base;
  for (var i = 1; i < 999; i++) if (!used[base + '_' + String(i).padStart(2,'0')]) return base + '_' + String(i).padStart(2,'0');
  return base + '_x';
};

/* --------------------------------------------------------------- compose ---
   The whole point of the page. Walk the layer stack strongest to weakest;
   the first opinion found wins, and everything weaker is still recorded so
   the property panel can show the losers too. */
Stage.prototype.compose = function () {
  var live = this.layers.filter(function (l) { return !l.muted; });
  var prims = {}, order = [];

  function touch(path) {
    if (!prims[path]) {
      prims[path] = { path: path, name: leafName(path), parent: parentPath(path),
                      type: null, typeLayer: null, active: true, activeLayer: null,
                      attrs: {}, opinions: {}, children: [], defined: false };
      order.push(path);
    }
    return prims[path];
  }

  /* Strongest first, so `if (!set) set` is exactly strongest-wins. */
  live.forEach(function (l) {
    Object.keys(l.specs).forEach(function (path) {
      var s = l.specs[path], p = touch(path);
      if (s.type && !p.type) { p.type = s.type; p.typeLayer = l.id; }
      if (s.type) p.defined = true;
      if (s.meta && s.meta.active === false && p.activeLayer === null) { p.active = false; p.activeLayer = l.id; }
      else if (s.meta && s.meta.active === true && p.activeLayer === null) { p.active = true; p.activeLayer = l.id; }
      Object.keys(s.attrs).forEach(function (a) {
        (p.opinions[a] = p.opinions[a] || []).push({ layer: l.id, value: s.attrs[a] });
        if (!(a in p.attrs)) p.attrs[a] = { value: s.attrs[a], layer: l.id };
      });
    });
  });

  /* Muted layers still hold opinions; record them, flagged, so muting a
     layer visibly moves a value from "winning" to "not composed". */
  var self = this;
  this.layers.filter(function (l) { return l.muted; }).forEach(function (l) {
    Object.keys(l.specs).forEach(function (path) {
      var p = prims[path];
      if (!p) return;
      var s = l.specs[path];
      Object.keys(s.attrs).forEach(function (a) {
        (p.opinions[a] = p.opinions[a] || []).push({ layer: l.id, value: s.attrs[a], muted: true });
      });
    });
  });
  /* Opinion lists must read in stack order regardless of which pass added
     them, or the strength column in the panel would be a lie. */
  var rank = {};
  this.layers.forEach(function (l, i) { rank[l.id] = i; });
  Object.keys(prims).forEach(function (path) {
    var op = prims[path].opinions;
    Object.keys(op).forEach(function (a) { op[a].sort(function (x, y) { return rank[x.layer] - rank[y.layer]; }); });
  });

  /* A prim with no `def` anywhere is an orphan `over` — real, addressable,
     and invisible. usdview shows those greyed out; so does the tree here. */
  var resolved = {};
  order.forEach(function (path) {
    var p = prims[path];
    p.schema = schemaAttrs(p.type || 'Xform');
    p.resolved = {};
    Object.keys(p.schema).forEach(function (a) {
      p.resolved[a] = (a in p.attrs) ? p.attrs[a].value : p.schema[a].v;
    });
    resolved[path] = p;
  });

  /* Inactive prims prune their whole subtree — the children are not
     composed at all, which is why deactivation is cheap. */
  order.forEach(function (path) {
    var p = resolved[path];
    p.pruned = ancestors(path).some(function (a) {
      return resolved[a] && resolved[a].active === false;
    });
  });

  order.forEach(function (path) {
    var p = resolved[path], par = resolved[p.parent];
    if (par) par.children.push(path);
  });
  Object.keys(resolved).forEach(function (path) {
    resolved[path].children.sort();
  });

  var roots = order.filter(function (path) { return !resolved[resolved[path].parent]; }).sort();
  return { prims: resolved, order: order, roots: roots };
};

/* ------------------------------------------------------------ world xform --- */
Stage.prototype.worldMatrix = function (comp, path) {
  var M4 = global.SandboxGL.M4;
  var chain = ancestors(path).concat([path]), m = M4.ident();
  for (var i = 0; i < chain.length; i++) {
    var p = comp.prims[chain[i]];
    if (!p) continue;
    var t = p.resolved['xformOp:translate'] || [0,0,0];
    var r = p.resolved['xformOp:rotateXYZ'] || [0,0,0];
    var s = p.resolved['xformOp:scale'] || [1,1,1];
    m = M4.mul(m, M4.trs(t, r, s));
  }
  return m;
};

/* --------------------------------------------------------- .usda writing ---
   The text is generated from the same specs the viewport reads, so what the
   panel shows is genuinely what the layer holds. Formatting follows usdcat
   closely enough that pasting it into a real .usda file parses. */
function fmtNum(n) {
  if (typeof n !== 'number') return String(n);
  if (!isFinite(n)) return '0';
  var r = Math.round(n * 1e6) / 1e6;
  return (Math.abs(r) < 1e-9 ? 0 : r).toString();
}

function fmtValue(v, type) {
  if (type === 'uniform token' || type === 'token') return '"' + v + '"';
  if (typeof v === 'string') return '"' + v + '"';
  if (typeof v === 'number') return fmtNum(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (Array.isArray(v)) {
    if (v.length && Array.isArray(v[0]))
      return '[' + v.map(function (x) { return '(' + x.map(fmtNum).join(', ') + ')'; }).join(', ') + ']';
    if (type && type.slice(-2) === '[]') return '[' + v.map(fmtNum).join(', ') + ']';
    return '(' + v.map(fmtNum).join(', ') + ')';
  }
  return String(v);
}

function attrType(primType, name) {
  var s = schemaAttrs(primType || 'Xform');
  return (s[name] && s[name].t) || 'double3';
}

function writeSpec(stage, layer, path, spec, depth, comp) {
  var pad = '    '.repeat(depth), out = [];
  var kw = spec.type ? 'def ' + spec.type : 'over';
  var head = pad + kw + ' "' + leafName(path) + '"';
  var meta = [];
  if (spec.meta && spec.meta.active === false) meta.push(pad + '    active = false');
  if (meta.length) head += '\n' + pad + '(\n' + meta.join('\n') + '\n' + pad + ')';
  out.push(head);
  out.push(pad + '{');

  var type = spec.type || (comp && comp.prims[path] ? comp.prims[path].type : null);
  var names = Object.keys(spec.attrs);
  /* xformOpOrder is emitted last, after the ops it names, exactly as
     usdcat writes it — the order token list is what actually applies them. */
  var ops = names.filter(function (n) { return n.indexOf('xformOp:') === 0; });
  var rest = names.filter(function (n) { return n.indexOf('xformOp:') !== 0; });
  rest.sort();
  var ORDER = ['xformOp:translate', 'xformOp:rotateXYZ', 'xformOp:scale'];
  ops.sort(function (a, b) { return ORDER.indexOf(a) - ORDER.indexOf(b); });

  rest.concat(ops).forEach(function (n) {
    out.push(pad + '    ' + attrType(type, n) + ' ' + n + ' = ' + fmtValue(spec.attrs[n], attrType(type, n)));
  });
  if (ops.length)
    out.push(pad + '    uniform token[] xformOpOrder = [' + ops.map(function (n) { return '"' + n + '"'; }).join(', ') + ']');
  return { head: out, close: pad + '}' };
}

/* Emit one layer as .usda. Ancestors the layer does not itself have a spec
   for are emitted as bare `over` blocks, because a nested spec cannot exist
   in a file without its parents. */
Stage.prototype.toUsda = function (layerId, comp) {
  var l = this.layer(layerId);
  if (!l) return '';
  var self = this, paths = Object.keys(l.specs).slice();
  var needed = {};
  paths.forEach(function (p) {
    needed[p] = 1;
    ancestors(p).forEach(function (a) { if (!needed[a]) needed[a] = 0; });
  });
  var all = Object.keys(needed).sort();

  var head = ['#usda 1.0', '('];
  if (l.root) {
    head.push('    defaultPrim = "World"');
    head.push('    metersPerUnit = 1');
    head.push('    upAxis = "Y"');
    var subs = this.layers.filter(function (x) { return !x.root; });
    if (subs.length) {
      head.push('    subLayers = [');
      head.push(subs.map(function (x) { return '        @./' + x.name + '@'; }).join(',\n'));
      head.push('    ]');
    }
  } else {
    head.push('    doc = "' + (l.note || 'Sandbox layer') + '"');
  }
  head.push(')', '');

  var body = [], open = [];
  all.forEach(function (p) {
    var depth = p.split('/').length - 2;
    while (open.length > depth) body.push(open.pop());
    var spec = l.specs[p] || { type: null, attrs: {}, meta: {} };
    var w = writeSpec(self, l, p, spec, depth, comp);
    body = body.concat(w.head);
    open.push(w.close);
  });
  while (open.length) body.push(open.pop());

  if (!all.length) body.push('# (this layer is empty — nothing has been authored into it yet)');
  return head.concat(body).join('\n') + '\n';
};

/* The flattened stage: every winning opinion, no layer structure left. This
   is what `usdcat --flatten` gives you, and what a renderer actually sees. */
Stage.prototype.toFlattened = function (comp) {
  var lines = ['#usda 1.0', '(', '    defaultPrim = "World"', '    metersPerUnit = 1',
               '    upAxis = "Y"', '    doc = "Flattened — the composed result, layer structure gone"', ')', ''];
  var self = this;

  function emit(path, depth) {
    var p = comp.prims[path];
    if (!p || p.pruned) return;
    var pad = '    '.repeat(depth);
    if (!p.defined) return;
    var head = pad + 'def ' + (p.type || 'Xform') + ' "' + p.name + '"';
    if (!p.active) head += '\n' + pad + '(\n' + pad + '    active = false\n' + pad + ')';
    lines.push(head, pad + '{');
    var authored = Object.keys(p.attrs);
    var ops = authored.filter(function (n) { return n.indexOf('xformOp:') === 0; });
    var rest = authored.filter(function (n) { return n.indexOf('xformOp:') !== 0; }).sort();
    var ORDER = ['xformOp:translate', 'xformOp:rotateXYZ', 'xformOp:scale'];
    ops.sort(function (a, b) { return ORDER.indexOf(a) - ORDER.indexOf(b); });
    rest.concat(ops).forEach(function (n) {
      var t = attrType(p.type, n);
      lines.push(pad + '    ' + t + ' ' + n + ' = ' + fmtValue(p.attrs[n].value, t));
    });
    if (ops.length)
      lines.push(pad + '    uniform token[] xformOpOrder = [' + ops.map(function (n) { return '"' + n + '"'; }).join(', ') + ']');
    p.children.forEach(function (c) { emit(c, depth + 1); });
    lines.push(pad + '}');
  }
  comp.roots.forEach(function (r) { emit(r, 0); });
  return lines.join('\n') + '\n';
};

global.SandboxUSD = {
  Stage: Stage, SCHEMA: SCHEMA, schemaAttrs: schemaAttrs,
  parentPath: parentPath, leafName: leafName, ancestors: ancestors,
  fmtValue: fmtValue, fmtNum: fmtNum, attrType: attrType
};

}(window));
