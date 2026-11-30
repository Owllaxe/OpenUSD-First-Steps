/* =============================================================================
   24-sandbox-app.js — the sandbox application.

   Owns:      the camera and its USD-Composer-style navigation, the translate/
              rotate/scale manipulators, the stage tree, the layer stack, the
              property panel, the .usda pane, menus, keys and persistence.
   Depends on: 24-sandbox-gl.js (SandboxGL) and 24-sandbox-usd.js (SandboxUSD).

   The rule this file follows: the viewport never holds state. Everything you
   see is derived from the layer stack on every frame that matters, so muting a
   layer or retargeting an edit cannot leave the picture and the text
   disagreeing — which is the one thing a page about composition must get right.
   ========================================================================== */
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

/* Values the app also uses as state, or keeps in the layer stack, stay English
   in that role; only the copy shown on screen goes through t(). Layer notes are
   written into each .usda as its doc string, so they are translated here, at
   the panel, and never in the stored layer. */
var TOOL_LABEL  = { select: t('select'), move: t('move'), rotate: t('rotate'), scale: t('scale') };
var SPACE_LABEL = { local: t('local'), world: t('world') };
var ATTR_LABEL  = { Size: t('Size'), Radius: t('Radius'), Height: t('Height') };
var NOTE_LABEL  = { 'Colour and display opinions': t('Colour and display opinions'),
                    'Where things stand': t('Where things stand'),
                    'What exists at all': t('What exists at all'),
                    'Everything, for now': t('Everything, for now'),
                    'A new sublayer': t('A new sublayer') };
function shown(map, v) { return Object.prototype.hasOwnProperty.call(map, v) ? map[v] : v; }

var GL = global.SandboxGL, USD = global.SandboxUSD;
var M4 = GL.M4, V3 = GL.V3, Geo = GL.Geo;

var $  = function (id) { return doc.getElementById(id); };
var el = function (tag, cls, txt) {
  var e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined) e.textContent = txt;
  return e;
};

/* ---------------------------------------------------------------- prims ---
   Everything Create can make. `geo` names a builder in SandboxGL.Geo; `fit`
   turns the resolved schema attributes into the local scale that makes the
   unit geometry match them, which is how `radius = 0.4` in the panel becomes
   a sphere of that size in the viewport. */
var PRIMS = {
  Cube:     { geo:'cube',     label:'Cube',     key:'cube',
              fit:function (a) { var s = a.size; return [s,s,s]; } },
  Sphere:   { geo:'sphere',   label:'Sphere',   key:'sphere',
              fit:function (a) { var r = a.radius; return [r,r,r]; } },
  Cylinder: { geo:'cylinder', label:'Cylinder', key:'cylinder',
              fit:function (a) { return [a.radius, a.height, a.radius]; } },
  Cone:     { geo:'cone',     label:'Cone',     key:'cone',
              fit:function (a) { return [a.radius, a.height, a.radius]; } },
  Capsule:  { geo:'capsule',  label:'Capsule',
              key:function (a) { return 'capsule:' + (a.height / Math.max(a.radius, 1e-4)).toFixed(3); },
              build:function (a) {
                /* The hemispheres must stay round while the barrel stretches,
                   so a capsule cannot be one cached mesh scaled — it is built
                   per height/radius ratio and then scaled uniformly. */
                var ratio = a.height / Math.max(a.radius, 1e-4);
                return capsuleMesh(ratio);
              },
              fit:function (a) { var r = a.radius; return [r,r,r]; } },
  Mesh:     { geo:null, label:'Mesh', fit:function () { return [1,1,1]; } },
  Xform:    { geo:null, label:'Xform', fit:function () { return [1,1,1]; } },
  Scope:    { geo:null, label:'Scope', fit:function () { return [1,1,1]; } }
};

function capsuleMesh(ratio) {
  var saved = Geo.capsule();
  /* Geo.capsule builds radius 1 with a barrel of height 1. Stretch only the
     barrel: every vertex above the equator moves up, every one below moves
     down, and the hemispheres keep their shape. */
  var half = Math.max(ratio, 0) / 2, p = saved.pos;
  for (var i = 1; i < p.length; i += 3) {
    if (p[i] > 0.5001)       p[i] = p[i] - 0.5 + half;
    else if (p[i] < -0.5001) p[i] = p[i] + 0.5 - half;
    else                     p[i] = p[i] * (half / 0.5);
  }
  return saved;
}

function meshFromPoints(pts, counts, idx) {
  var faces = [], k = 0;
  for (var f = 0; f < counts.length; f++) {
    var face = [];
    for (var v = 0; v < counts[f]; v++) face.push(idx[k++]);
    faces.push(face);
  }
  var p = [], n = [], tri = [];
  function P(i) { return [pts[i*3], pts[i*3+1], pts[i*3+2]]; }
  for (f = 0; f < faces.length; f++) {
    var fc = faces[f], base = p.length / 3;
    if (fc.length < 3) continue;
    var a = P(fc[0]), b = P(fc[1]), c = P(fc[2]);
    var nr = V3.norm(V3.cross(V3.sub(b,a), V3.sub(c,a)));
    for (var v2 = 0; v2 < fc.length; v2++) {
      var q = P(fc[v2]);
      p.push(q[0], q[1], q[2]); n.push(nr[0], nr[1], nr[2]);
    }
    for (v2 = 1; v2 < fc.length - 1; v2++) tri.push(base, base+v2, base+v2+1);
  }
  return { pos:new Float32Array(p), nrm:new Float32Array(n), idx:new Uint16Array(tri) };
}

/* ---------------------------------------------------------------- state --- */
var stage = new USD.Stage();
var sel = null;                       /* selected prim path */
var tool = 'select';
var space = 'local';
var snap = false;
var showGrid = true;
var expanded = {};
var usdTab = 'composed';
var dock = 'stage';                   /* which right-hand tab is showing */
var search = '';                      /* the Stage / Layer search box */
var psearch = '';                     /* the Property search box */
var comp = null;
var renderer = null, canvas = null, view = null;
var needsDraw = true, fps = 0, lastT = 0, frames = 0, fpsT = 0;
var SAVEKEY = 'usd-sandbox:v1';

var cam = { target:[0, 0.9, 0], dist: 9.5, yaw: 0.72, pitch: 0.42, fov: 42 };

/* --------------------------------------------------------- sample stage ---
   Four layers with real disagreement in them, so the first thing the page
   can show is a value being won and lost rather than an empty grid. */
function sampleStage() {
  stage = new USD.Stage();
  var root   = stage.addLayer('stage.usda',  { root:true, note:'The root layer — its own opinions beat every sublayer' });
  var look   = stage.addLayer('look.usda',   { note:'Colour and display opinions' });
  var layout = stage.addLayer('layout.usda', { note:'Where things stand' });
  var set    = stage.addLayer('set.usda',    { note:'What exists at all' });

  function def(layer, path, type, attrs) {
    var s = stage.spec(layer.id, path, true);
    s.type = type;
    for (var k in attrs) s.attrs[k] = attrs[k];
  }
  function over(layer, path, attrs) {
    var s = stage.spec(layer.id, path, true);
    for (var k in attrs) s.attrs[k] = attrs[k];
  }

  def(set, '/World', 'Xform', {});
  def(set, '/World/Ground', 'Mesh', {
    points: [[-1,0,-1],[1,0,-1],[1,0,1],[-1,0,1]],
    faceVertexCounts: [4], faceVertexIndices: [0,3,2,1],
    'xformOp:scale': [7,1,7]
  });
  def(set, '/World/Pedestal', 'Cylinder', {
    radius: 0.9, height: 0.5, axis: 'Y',
    'xformOp:translate': [0, 0.25, 0]
  });
  def(set, '/World/Ball', 'Sphere', {
    radius: 0.55,
    'xformOp:translate': [0, 1.0, 0]
  });
  def(set, '/World/Marker', 'Cone', {
    radius: 0.3, height: 0.7, axis: 'Y',
    'xformOp:translate': [2.1, 0.35, -1.2]
  });

  /* layout.usda disagrees with set.usda about where the ball sits — and it
     is stronger, so it wins until you mute it. */
  over(layout, '/World/Ball',   { 'xformOp:translate': [0, 1.35, 0] });
  over(layout, '/World/Marker', { 'xformOp:translate': [2.1, 0.35, -1.2],
                                  'xformOp:rotateXYZ': [0, 25, 0] });

  over(look, '/World/Ground',   { 'primvars:displayColor': [[0.30,0.29,0.27]] });
  over(look, '/World/Pedestal', { 'primvars:displayColor': [[0.46,0.44,0.41]] });
  over(look, '/World/Ball',     { 'primvars:displayColor': [[0.82,0.68,0.33]] });
  over(look, '/World/Marker',   { 'primvars:displayColor': [[0.65,0.35,0.26]] });

  stage.editId = root.id;
  expanded = { '/World': true };
  sel = '/World/Ball';
  cam = { target:[0, 0.9, 0], dist: 9.5, yaw: 0.72, pitch: 0.42, fov: 42 };
}

/* ------------------------------------------------------------ scene walk ---
   One pass that turns the composed stage into draw items. Prims whose only
   `def` sits in a muted layer are not composed at all, so they simply are not
   here; prims a muted layer would have moved are here at their weaker value. */
function sceneItems() {
  var items = [], ids = {}, n = 0;
  Object.keys(comp.prims).forEach(function (path) {
    var p = comp.prims[path];
    if (!p.defined || p.pruned) return;
    var def = PRIMS[p.type];
    if (!def || (!def.geo && p.type !== 'Mesh')) return;

    var key, build;
    if (p.type === 'Mesh') {
      var pts = flat3(p.resolved.points), cnt = p.resolved.faceVertexCounts,
          fvi = p.resolved.faceVertexIndices;
      if (!pts.length || !cnt.length) return;
      key = 'mesh:' + path + ':' + pts.length + ':' + cnt.join(',') + ':' + fvi.join(',');
      build = function () { return meshFromPoints(pts, cnt, fvi); };
    } else if (typeof def.key === 'function') {
      key = def.key(p.resolved);
      build = (function (d, a) { return function () { return d.build(a); }; }(def, p.resolved));
    } else {
      key = def.key;
      build = Geo[def.geo];
    }

    var fit = def.fit(p.resolved);
    var world = stage.worldMatrix(comp, path);
    var m = M4.mul(world, M4.trs([0,0,0], [0,0,0], fit));
    /* A cylinder, cone or capsule authored on the Z axis genuinely points
       along Z — the sandbox does not quietly stand it up. */
    if (p.resolved.axis === 'Z') m = M4.mul(world, M4.mul(M4.trs([0,0,0],[90,0,0],[1,1,1]), M4.trs([0,0,0],[0,0,0],fit)));
    else if (p.resolved.axis === 'X') m = M4.mul(world, M4.mul(M4.trs([0,0,0],[0,0,-90],[1,1,1]), M4.trs([0,0,0],[0,0,0],fit)));

    var vis = p.resolved.visibility !== 'invisible';
    if (!vis && path !== sel) return;

    var col = colourOf(p);
    var id = ++n;
    ids[id] = path;
    items.push({ key:key, build:build, matrix:m, colour:col, selected: path === sel,
                 ghost: (p.active === false || !vis) ? 0.28 : 1, pickId:id, path:path });
  });
  return { items: items, ids: ids };
}

function flat3(v) {
  if (!v || !v.length) return [];
  if (Array.isArray(v[0])) {
    var o = [];
    v.forEach(function (p) { o.push(p[0], p[1], p[2]); });
    return o;
  }
  return v.slice();
}

function colourOf(p) {
  var c = p.resolved['primvars:displayColor'];
  if (c && c.length && c[0] && c[0].length === 3) return new Float32Array(c[0]);
  return new Float32Array([0.55, 0.55, 0.58]);
}

/* ---------------------------------------------------------------- camera --- */
function camEye() {
  var cp = Math.cos(cam.pitch);
  return V3.add(cam.target, [cam.dist * cp * Math.sin(cam.yaw),
                             cam.dist * Math.sin(cam.pitch),
                             cam.dist * cp * Math.cos(cam.yaw)]);
}
function camView() { return M4.lookAt(camEye(), cam.target, [0,1,0]); }
function camProj(aspect) { return M4.perspective(cam.fov, aspect, 0.02, 800); }

function camBasis() {
  var v = camView();
  return { right:[v[0], v[4], v[8]], up:[v[1], v[5], v[9]], fwd:[-v[2], -v[6], -v[10]] };
}

/* A ray through a viewport pixel, in world space. */
function rayAt(px, py) {
  var w = canvas.clientWidth, h = canvas.clientHeight;
  var ndcX = (px / w) * 2 - 1, ndcY = 1 - (py / h) * 2;
  var t = Math.tan(cam.fov * Math.PI / 360), aspect = w / Math.max(1, h);
  var b = camBasis(), eye = camEye();
  var dir = V3.norm(V3.add(V3.add(V3.mul(b.right, ndcX * t * aspect),
                                  V3.mul(b.up, ndcY * t)), b.fwd));
  return { o: eye, d: dir };
}

function rayPlane(ray, pt, nrm) {
  var dn = V3.dot(ray.d, nrm);
  if (Math.abs(dn) < 1e-6) return null;
  var t = V3.dot(V3.sub(pt, ray.o), nrm) / dn;
  if (t < 0) return null;
  return V3.add(ray.o, V3.mul(ray.d, t));
}

/* Closest point on an infinite axis to the mouse ray — the standard way a
   one-axis translate handle turns 2D motion into 1D. */
function rayAxis(ray, orig, axis) {
  /* Standard closest-approach of two lines. w0 runs from the axis origin to
     the ray origin — the other way round flips the sign of the returned
     parameter, and the handle then drags backwards. */
  var w0 = V3.sub(ray.o, orig);
  var a = V3.dot(ray.d, ray.d), b = V3.dot(ray.d, axis), c = V3.dot(axis, axis);
  var d = V3.dot(ray.d, w0), e = V3.dot(axis, w0);
  var den = a * c - b * b;
  if (Math.abs(den) < 1e-9) return 0;
  return (a * e - b * d) / den;
}

function frame(paths) {
  if (!renderer) return;
  var lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9], any = false;
  var scene = sceneItems();
  scene.items.forEach(function (it) {
    if (paths && paths.indexOf(it.path) < 0) return;
    var buf = renderer.geometry(it.key, it.build), pos = buf.raw.pos;
    for (var i = 0; i < pos.length; i += 3) {
      var p = M4.xformPoint(it.matrix, [pos[i], pos[i+1], pos[i+2]]);
      for (var k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
      any = true;
    }
  });
  if (!any) { cam.target = [0,0.9,0]; cam.dist = 9.5; needsDraw = true; return; }
  var c = [(lo[0]+hi[0])/2, (lo[1]+hi[1])/2, (lo[2]+hi[2])/2];
  var r = Math.max(V3.len(V3.sub(hi, c)), 0.35);
  cam.target = c;
  /* r/sin(fov/2) is the distance at which the bounding sphere exactly fills
     the frame; a little over that leaves a margin without pushing the subject
     into the distance. */
  cam.dist = Math.min(300, r / Math.sin(cam.fov * Math.PI / 360) * 1.12);
  needsDraw = true;
}

/* ---------------------------------------------------------------- gizmo ---
   Handles are pickable through the same colour pass as the prims, using ids
   far above any prim id so the two can never collide. */
var B = GL.Renderer.OVERLAY_MIN;
var HID = { X:B+1, Y:B+2, Z:B+3, XY:B+11, YZ:B+12, XZ:B+13,
            RX:B+21, RY:B+22, RZ:B+23, SX:B+31, SY:B+32, SZ:B+33,
            ALL:B+41 };
var AXCOL = { x:[0.85,0.34,0.34], y:[0.48,0.75,0.36], z:[0.33,0.55,0.88] };
var HOT = [1.0, 0.80, 0.28];

var drag = null, hover = 0, hoverT = 0;

function gizmoFrame() {
  if (!sel || !comp.prims[sel] || tool === 'select') return null;
  var p = comp.prims[sel];
  if (!p.defined || p.pruned) return null;
  var world = stage.worldMatrix(comp, sel);
  var origin = [world[12], world[13], world[14]];
  var rot = M4.ident();
  if (space === 'local') {
    var ax = V3.norm([world[0], world[1], world[2]]);
    var ay = V3.norm([world[4], world[5], world[6]]);
    var az = V3.norm([world[8], world[9], world[10]]);
    rot = new Float32Array([ax[0],ax[1],ax[2],0, ay[0],ay[1],ay[2],0, az[0],az[1],az[2],0, 0,0,0,1]);
  }
  var k = V3.len(V3.sub(camEye(), origin)) * Math.tan(cam.fov * Math.PI / 360) * 0.30;
  return { origin: origin, rot: rot, k: k };
}

function gizmoItems() {
  var g = gizmoFrame();
  if (!g) return [];
  var out = [];
  /* One placement rule for every handle: build it in the handle's own frame
     (offset along +Y, then scaled), swing +Y onto the axis, then put the whole
     manipulator at the prim in its chosen space at a constant screen size. */
  function place(rotEuler, offset, scale) {
    var local = M4.mul(M4.trs([0,0,0], rotEuler, [1,1,1]),
                       M4.trs(offset || [0,0,0], [0,0,0], scale || [1,1,1]));
    return M4.mul(M4.trs(g.origin, [0,0,0], [g.k, g.k, g.k]), M4.mul(g.rot, local));
  }
  function push(key, build, rotEuler, id, col, offset, scale) {
    out.push({ key:key, build:build, matrix:place(rotEuler, offset, scale),
               colour: new Float32Array(hover === id || (drag && drag.id === id) ? HOT : col),
               selected:false, ghost:1, pickId:id });
  }
  var AXES = [ ['x', [0,0,-90], HID.X, HID.RX, HID.SX],
               ['y', [0,0,0],   HID.Y, HID.RY, HID.SY],
               ['z', [90,0,0],  HID.Z, HID.RZ, HID.SZ] ];

  if (tool === 'move') {
    AXES.forEach(function (a) {
      push('gz-shaft', Geo.arrowShaft, a[1], a[2], AXCOL[a[0]]);
      push('gz-head',  Geo.arrowHead,  a[1], a[2], AXCOL[a[0]]);
    });
    push('gz-quad', Geo.planeQuad, [0,0,0],   HID.XZ, AXCOL.y);
    push('gz-quad', Geo.planeQuad, [-90,0,0], HID.XY, AXCOL.z);
    push('gz-quad', Geo.planeQuad, [0,0,90],  HID.YZ, AXCOL.x);
  } else if (tool === 'rotate') {
    AXES.forEach(function (a) { push('gz-ring', Geo.ringSeg, a[1], a[3], AXCOL[a[0]]); });
  } else if (tool === 'scale') {
    AXES.forEach(function (a) {
      push('gz-shaft', Geo.arrowShaft, a[1], a[4], AXCOL[a[0]]);
      push('gz-cube',  Geo.cube, a[1], a[4], AXCOL[a[0]], [0, 0.78, 0], [0.11, 0.11, 0.11]);
    });
    push('gz-cube', Geo.cube, [0,0,0], HID.ALL, [0.85,0.85,0.85], [0,0,0], [0.13, 0.13, 0.13]);
  }
  return out;
}

/* ------------------------------------------------------------ drag start --- */
function beginDrag(id, ev) {
  var g = gizmoFrame();
  if (!g) return;
  var p = comp.prims[sel];
  var axIdx = { }; axIdx[HID.X] = 0; axIdx[HID.Y] = 1; axIdx[HID.Z] = 2;
  axIdx[HID.RX] = 0; axIdx[HID.RY] = 1; axIdx[HID.RZ] = 2;
  axIdx[HID.SX] = 0; axIdx[HID.SY] = 1; axIdx[HID.SZ] = 2;

  function axisWorld(i) {
    var c = i * 4;
    return V3.norm([g.rot[c], g.rot[c+1], g.rot[c+2]]);
  }

  var ray = rayAt(ev.x, ev.y);
  drag = { id:id, g:g, start: {
    t: (p.resolved['xformOp:translate'] || [0,0,0]).slice(),
    r: (p.resolved['xformOp:rotateXYZ'] || [0,0,0]).slice(),
    s: (p.resolved['xformOp:scale'] || [1,1,1]).slice()
  }, path: sel, before: stage.snapshot(), moved:false };

  if (id === HID.X || id === HID.Y || id === HID.Z) {
    drag.kind = 'axis'; drag.axis = axisWorld(axIdx[id]); drag.i = axIdx[id];
    drag.u0 = rayAxis(ray, g.origin, drag.axis);
  } else if (id === HID.XY || id === HID.YZ || id === HID.XZ) {
    drag.kind = 'plane';
    var nrmI = id === HID.XY ? 2 : (id === HID.YZ ? 0 : 1);
    drag.nrm = axisWorld(nrmI);
    drag.p0 = rayPlane(ray, g.origin, drag.nrm) || g.origin;
  } else if (id === HID.RX || id === HID.RY || id === HID.RZ) {
    drag.kind = 'rot'; drag.i = axIdx[id]; drag.nrm = axisWorld(axIdx[id]);
    var hit = rayPlane(ray, g.origin, drag.nrm);
    drag.a0 = hit ? ringAngle(V3.sub(hit, g.origin), drag.nrm) : 0;
    drag.acc = 0;
  } else if (id === HID.SX || id === HID.SY || id === HID.SZ) {
    drag.kind = 'scale'; drag.i = axIdx[id]; drag.axis = axisWorld(axIdx[id]);
    drag.u0 = rayAxis(ray, g.origin, drag.axis);
    drag.base = Math.max(Math.abs(drag.u0), 0.15);
  } else if (id === HID.ALL) {
    drag.kind = 'uniform'; drag.y0 = ev.y;
  }
}

/* Dragging the prim itself. The drag plane is the ground unless the camera is
   nearly level with it, where a ground drag would send the prim to the horizon
   on a few pixels of mouse travel — then it falls back to the plane facing the
   camera, which always behaves. */
function beginBodyDrag(ev) {
  if (!sel || !comp.prims[sel]) return;
  var p = comp.prims[sel];
  if (!p.defined || p.pruned) return;
  var world = stage.worldMatrix(comp, sel);
  var origin = [world[12], world[13], world[14]];
  var nrm = Math.abs(Math.sin(cam.pitch)) > 0.21 ? [0,1,0] : V3.norm(V3.sub(camEye(), origin));
  var ray = rayAt(ev.x, ev.y);
  var hit = rayPlane(ray, origin, nrm);
  if (!hit) return;
  drag = { id:0, kind:'plane', nrm:nrm, p0:hit, path:sel, moved:false,
           g:{ origin:origin }, before: stage.snapshot(),
           start: { t:(p.resolved['xformOp:translate'] || [0,0,0]).slice(),
                    r:(p.resolved['xformOp:rotateXYZ'] || [0,0,0]).slice(),
                    s:(p.resolved['xformOp:scale'] || [1,1,1]).slice() } };
}

function ringAngle(v, nrm) {
  var ref = Math.abs(nrm[1]) > 0.9 ? [1,0,0] : [0,1,0];
  var a = V3.norm(V3.cross(nrm, ref)), b = V3.cross(nrm, a);
  return Math.atan2(V3.dot(v, b), V3.dot(v, a));
}

/* Euler XYZ out of a rotation matrix, matching the R = Rz*Ry*Rx that
   M4.trs builds for xformOp:rotateXYZ. */
function eulerOf(m) {
  var d = 180 / Math.PI;
  var sy = -m[2];
  sy = Math.max(-1, Math.min(1, sy));
  var y = Math.asin(sy), x, z;
  if (Math.abs(Math.cos(y)) > 1e-5) { x = Math.atan2(m[6], m[10]); z = Math.atan2(m[1], m[0]); }
  else { x = Math.atan2(-m[9], m[5]); z = 0; }
  return [x * d, y * d, z * d];
}

function axisAngleMat(axis, ang) {
  var a = V3.norm(axis), c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  var x = a[0], y = a[1], z = a[2];
  return new Float32Array([
    t*x*x + c,   t*x*y + s*z, t*x*z - s*y, 0,
    t*x*y - s*z, t*y*y + c,   t*y*z + s*x, 0,
    t*x*z + s*y, t*y*z - s*x, t*z*z + c,   0,
    0,0,0,1]);
}

function parentRot(path) {
  var par = USD.parentPath(path);
  if (!comp.prims[par]) return M4.ident();
  var w = stage.worldMatrix(comp, par);
  var ax = V3.norm([w[0],w[1],w[2]]), ay = V3.norm([w[4],w[5],w[6]]), az = V3.norm([w[8],w[9],w[10]]);
  return new Float32Array([ax[0],ax[1],ax[2],0, ay[0],ay[1],ay[2],0, az[0],az[1],az[2],0, 0,0,0,1]);
}

function moveDrag(ev) {
  if (!drag || !sel) return;
  var ray = rayAt(ev.x, ev.y), g = drag.g;
  var doSnap = ev.ctrl ? !snap : snap;               /* Ctrl inverts the toggle */
  var out;

  if (drag.kind === 'axis') {
    var u = rayAxis(ray, g.origin, drag.axis);
    var dw = V3.mul(drag.axis, u - drag.u0);
    out = applyWorldTranslate(drag.start.t, dw, doSnap);
    stage.setAttr(sel, 'xformOp:translate', out);
  } else if (drag.kind === 'plane') {
    var hit = rayPlane(ray, g.origin, drag.nrm);
    if (!hit) return;
    out = applyWorldTranslate(drag.start.t, V3.sub(hit, drag.p0), doSnap);
    stage.setAttr(sel, 'xformOp:translate', out);
  } else if (drag.kind === 'rot') {
    var h2 = rayPlane(ray, g.origin, drag.nrm);
    if (!h2) return;
    var a = ringAngle(V3.sub(h2, g.origin), drag.nrm);
    var da = a - drag.a0;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (doSnap) da = Math.round(da / (Math.PI / 12)) * (Math.PI / 12);
    var pr = parentRot(sel);
    var R0 = M4.trs([0,0,0], drag.start.r, [1,1,1]);
    var D  = axisAngleMat(drag.nrm, da);
    var L  = M4.mul(M4.invert(pr), M4.mul(D, M4.mul(pr, R0)));
    stage.setAttr(sel, 'xformOp:rotateXYZ', eulerOf(L).map(round4));
  } else if (drag.kind === 'scale') {
    var u2 = rayAxis(ray, g.origin, drag.axis);
    var f = (u2 - drag.u0) / drag.base;
    var s = drag.start.s.slice();
    s[drag.i] = Math.max(0.01, drag.start.s[drag.i] * (1 + f));
    if (doSnap) s[drag.i] = Math.round(s[drag.i] * 10) / 10;
    stage.setAttr(sel, 'xformOp:scale', s.map(round4));
  } else if (drag.kind === 'uniform') {
    var f2 = 1 - (ev.y - drag.y0) / 180;
    var s2 = drag.start.s.map(function (v) { return Math.max(0.01, round4(v * Math.max(0.02, f2))); });
    if (doSnap) s2 = s2.map(function (v) { return Math.round(v * 10) / 10; });
    stage.setAttr(sel, 'xformOp:scale', s2);
  }
  drag.moved = true;
  recompose(true);
}

function applyWorldTranslate(startT, deltaWorld, doSnap) {
  var pr = parentRot(sel);
  var d = M4.xformDir(M4.invert(pr), deltaWorld);
  var out = [startT[0] + d[0], startT[1] + d[1], startT[2] + d[2]];
  if (doSnap) out = out.map(function (v) { return Math.round(v / 0.25) * 0.25; });
  return out.map(round4);
}

function round4(v) { return Math.round(v * 10000) / 10000; }

function endDrag() {
  if (drag && drag.moved) {
    stage.pushUndo(t('Transform {name}', { name: USD.leafName(drag.path) }), drag.before);
    save();
    refreshPanels();
  }
  drag = null;
}

/* ============================================================ interaction === */
function initViewport() {
  canvas = $('gl'); view = $('view');
  try {
    renderer = new GL.Renderer(canvas);
  } catch (err) {
    var n = el('div', 'nogl');
    n.innerHTML = '<div>' + t('<b>This viewport needs WebGL.</b><br>Your browser reports it is unavailable, so the 3D view cannot start. The stage tree, the layer stack and the .usda text on this page all still work — they never needed the GPU.') + '</div>';
    view.appendChild(n);
    return false;
  }

  var pressed = { btn:-1, x:0, y:0, mode:null };

  view.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  canvas.addEventListener('pointerdown', function (e) {
    canvas.setPointerCapture(e.pointerId);
    var r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    pressed.btn = e.button; pressed.x = e.clientX; pressed.y = e.clientY; pressed.mode = null;

    if (e.button === 0 && e.altKey)      pressed.mode = 'orbit';
    else if (e.button === 1)             pressed.mode = e.altKey ? 'pan' : 'pan';
    else if (e.button === 2)             pressed.mode = e.altKey ? 'dolly' : 'look';
    else if (e.button === 0) {
      var hit = renderer.pick(currentScene(), x, y, 7);
      if (hit >= GL.Renderer.OVERLAY_MIN) { beginDrag(hit, { x:x, y:y }); pressed.mode = 'gizmo'; }
      else {
        var path = hit ? currentIds()[hit] : null;
        if (path !== sel) selectPath(path);
        /* Grabbing a 3px arrow is a skill; grabbing the prim is not. With Move
           active, dragging the body itself slides the prim across the ground —
           the handles stay the only way to constrain to one axis. */
        if (path && tool === 'move') { beginBodyDrag({ x:x, y:y }); pressed.mode = 'gizmo'; }
        else pressed.mode = 'click';
      }
    }
    if (pressed.mode === 'orbit') view.classList.add('orbiting');
    e.preventDefault();
  });

  canvas.addEventListener('pointermove', function (e) {
    var r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    var dx = e.clientX - pressed.x, dy = e.clientY - pressed.y;
    var slow = e.shiftKey ? 0.25 : 1;

    if (pressed.mode === 'gizmo') { moveDrag({ x:x, y:y, ctrl:e.ctrlKey || e.metaKey }); return; }
    if (pressed.mode === 'orbit') {
      cam.yaw -= dx * 0.0072 * slow;
      cam.pitch = Math.max(-1.53, Math.min(1.53, cam.pitch + dy * 0.0072 * slow));
      pressed.x = e.clientX; pressed.y = e.clientY; needsDraw = true; return;
    }
    if (pressed.mode === 'pan') {
      var b = camBasis();
      var k = cam.dist * Math.tan(cam.fov * Math.PI / 360) * 2 / Math.max(1, canvas.clientHeight) * slow;
      cam.target = V3.add(cam.target, V3.add(V3.mul(b.right, -dx * k), V3.mul(b.up, dy * k)));
      pressed.x = e.clientX; pressed.y = e.clientY; needsDraw = true; return;
    }
    if (pressed.mode === 'dolly') {
      cam.dist = Math.max(0.12, Math.min(400, cam.dist * Math.exp((dy + dx) * 0.006 * slow)));
      pressed.x = e.clientX; pressed.y = e.clientY; needsDraw = true; return;
    }
    if (pressed.mode === 'look') {
      /* Free look keeps the eye still and swings the point of interest, so
         the camera turns in place the way Composer's RMB does. */
      var eye = camEye();
      cam.yaw += dx * 0.0072 * slow;
      cam.pitch = Math.max(-1.53, Math.min(1.53, cam.pitch - dy * 0.0072 * slow));
      var cp = Math.cos(cam.pitch);
      cam.target = V3.sub(eye, [cam.dist * cp * Math.sin(cam.yaw), cam.dist * Math.sin(cam.pitch), cam.dist * cp * Math.cos(cam.yaw)]);
      pressed.x = e.clientX; pressed.y = e.clientY; needsDraw = true; return;
    }
    /* Hover feedback costs a readPixels, so it is throttled rather than run
       on every pointermove. */
    if (pressed.btn < 0 && tool !== 'select' && sel) {
      var now = (global.performance && performance.now()) || Date.now();
      if (now - hoverT > 55) {
        hoverT = now;
        var h = renderer.pick(currentScene(), x, y, 7);
        var nh = h >= GL.Renderer.OVERLAY_MIN ? h : 0;
        if (nh !== hover) { hover = nh; needsDraw = true; }
        canvas.style.cursor = nh ? 'grab' : 'default';
      }
    }
  });

  function release(e) {
    if (pressed.mode === 'gizmo') endDrag();
    pressed.btn = -1; pressed.mode = null;
    view.classList.remove('orbiting');
    if (e && canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    var k = e.deltaMode === 1 ? 18 : 1;
    cam.dist = Math.max(0.12, Math.min(400, cam.dist * Math.exp(e.deltaY * k * 0.0011)));
    needsDraw = true;
  }, { passive:false });

  return true;
}

var _scene = null, _ids = null;
function currentScene() {
  if (!_scene) {
    var s = sceneItems();
    _ids = s.ids;
    _scene = { view: camView(), proj: camProj(canvas.clientWidth / Math.max(1, canvas.clientHeight)),
               eye: new Float32Array(camEye()), items: s.items, overlay: gizmoItems(),
               showGrid: showGrid, lines: [] };
  } else {
    _scene.view = camView();
    _scene.proj = camProj(canvas.clientWidth / Math.max(1, canvas.clientHeight));
    _scene.eye = new Float32Array(camEye());
    _scene.overlay = gizmoItems();
  }
  return _scene;
}
function currentIds() { return _ids || {}; }
function invalidateScene() { _scene = null; needsDraw = true; }

/* ------------------------------------------------------------------ loop --- */
function loop(t) {
  requestAnimationFrame(loop);
  if (!renderer) return;
  frames++;
  if (t - fpsT > 500) { fps = Math.round(frames * 1000 / (t - fpsT)); frames = 0; fpsT = t; needsDraw = true; }
  var aspect = renderer.resize();
  if (!needsDraw) return;
  needsDraw = false;

  var scene = currentScene();
  scene.proj = camProj(aspect);
  scene.lines = selectionBox();
  renderer.draw(scene);
  drawAxisGizmo();
  updateHud();
}

/* A wire box round the selection: cheap, unambiguous, and it survives the
   prim being hidden behind something else because it is drawn on top. */
function selectionBox() {
  if (!sel || !_scene) return [];
  var it = null;
  _scene.items.forEach(function (x) { if (x.path === sel) it = x; });
  if (!it) return [];
  var buf = renderer.geometry(it.key, it.build), pos = buf.raw.pos;
  var lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9];
  for (var i = 0; i < pos.length; i += 3)
    for (var k = 0; k < 3; k++) {
      if (pos[i+k] < lo[k]) lo[k] = pos[i+k];
      if (pos[i+k] > hi[k]) hi[k] = pos[i+k];
    }
  var c = [], E = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
  var V = [[lo[0],lo[1],lo[2]],[hi[0],lo[1],lo[2]],[hi[0],lo[1],hi[2]],[lo[0],lo[1],hi[2]],
           [lo[0],hi[1],lo[2]],[hi[0],hi[1],lo[2]],[hi[0],hi[1],hi[2]],[lo[0],hi[1],hi[2]]];
  var W = V.map(function (v) { return M4.xformPoint(it.matrix, v); });
  E.forEach(function (e) { c.push(W[e[0]][0],W[e[0]][1],W[e[0]][2], W[e[1]][0],W[e[1]][1],W[e[1]][2]); });
  return [{ pos:new Float32Array(c), colour:new Float32Array([0.82,0.68,0.33]), alpha:0.85, width:1 }];
}

function drawAxisGizmo() {
  var svg = $('axisGizmo');
  if (!svg) return;
  var b = camBasis(), out = '';
  var axes = [ [[1,0,0], '#D96A6A', 'X'], [[0,1,0], '#8FBF6A', 'Y'], [[0,0,1], '#6A94D9', 'Z'] ];
  var proj = axes.map(function (a) {
    return { x: V3.dot(a[0], b.right) * 34, y: -V3.dot(a[0], b.up) * 34,
             z: V3.dot(a[0], b.fwd), col:a[1], lab:a[2] };
  }).sort(function (p, q) { return q.z - p.z; });
  proj.forEach(function (p) {
    var o = p.z > 0 ? 0.4 : 1;
    out += '<line x1="0" y1="0" x2="' + p.x.toFixed(1) + '" y2="' + p.y.toFixed(1) +
           '" stroke="' + p.col + '" stroke-width="1.6" opacity="' + o + '"/>' +
           '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="6.5" fill="' + p.col + '" opacity="' + o + '"/>' +
           '<text x="' + p.x.toFixed(1) + '" y="' + (p.y + 2.6).toFixed(1) + '" text-anchor="middle" ' +
           'font-size="8" font-family="monospace" fill="#151413" opacity="' + o + '">' + p.lab + '</text>';
  });
  svg.innerHTML = out;
}

function updateHud() {
  var e = camEye();
  $('hudLeft').textContent =
    'eye    ' + e.map(f2).join(', ') + '\n' +
    'target ' + cam.target.map(f2).join(', ') + '\n' +
    'dist   ' + f2(cam.dist) + ' m   fov ' + cam.fov + '°';
  var n = 0, tris = 0;
  if (_scene) _scene.items.forEach(function (it) {
    n++; tris += renderer.geometry(it.key, it.build).count / 3;
  });
  $('stats').textContent =
    fps + ' fps\n' + t('{n} gprims · {tris} tris', { n: n, tris: Math.round(tris).toLocaleString() }) + '\n' +
    t('space {space} · snap {snap}', { space: shown(SPACE_LABEL, space), snap: snap ? t('on') : t('off') });
  $('hint').style.display = sel ? 'none' : '';
  $('tipHint').innerHTML = tipFor();
}

/* The line under the viewport: what this tool will do to this selection, in
   one sentence, so nobody has to guess why a drag did nothing. */
function tipFor() {
  if (!sel || !comp.prims[sel]) return '';
  var name = USD.leafName(sel);
  if (tool === 'select')
    return t('<kbd>W</kbd> move · <kbd>R</kbd> rotate · <kbd>S</kbd> scale &nbsp;—&nbsp; {name} selected', { name: escape_(name) });
  if (tool === 'move')
    return t('Drag an arrow for one axis, a square for a plane, or drag {name} itself to slide it along the ground', { name: escape_(name) });
  if (tool === 'rotate') return t('Drag a ring to rotate {name} about that axis', { name: escape_(name) });
  return t('Drag a handle to scale {name} along that axis, or the centre cube for all three', { name: escape_(name) });
}
function f2(v) { return (Math.round(v * 100) / 100).toFixed(2); }

/* ============================================================== authoring === */
function recompose(light) {
  comp = stage.compose();
  invalidateScene();
  if (!light) refreshPanels();
  else { renderProps(); renderUsd(); }
}

function selectPath(path) {
  sel = path && comp.prims[path] ? path : null;
  invalidateScene();
  refreshPanels();
}

function createPrim(type, preset) {
  /* A new prim goes inside the selection only when the selection is a group.
     Parenting a cube under a sphere is legal USD and almost never what
     anyone meant — Composer puts it beside instead, and so does this. */
  var parent = '/World';
  var s = sel && comp.prims[sel];
  if (s && s.defined) parent = (s.type === 'Xform' || s.type === 'Scope') ? sel : s.parent;
  if (!comp.prims[parent] && parent !== '/World') parent = '/World';
  var base = preset || type;
  var name = stage.uniqueName(parent === '/' ? '' : parent, base);
  var path = (parent === '/' ? '' : parent) + '/' + name;

  stage.edit(t('Create {name}', { name: base }), function () {
    if (!comp.prims['/World']) stage.definePrim('/World', 'Xform');
    stage.definePrim(path, type);
    var attrs = {};
    if (type === 'Mesh') {
      /* A Mesh carries its geometry as three arrays — shared points, how many
         corners each face has, and which point each corner uses. Nothing about
         the shape lives in the schema, which is exactly the difference between
         Mesh and the gprims above it. */
      var raw = MESH_SOURCE[preset || 'Plane'];
      attrs.points = JSON.parse(JSON.stringify(raw.points));
      attrs.faceVertexCounts = raw.counts.slice();
      attrs.faceVertexIndices = raw.indices.slice();
    }
    if (type === 'Cylinder' || type === 'Cone' || type === 'Capsule') attrs.axis = 'Y';
    /* Drop it where the camera is looking, on the ground plane, so it is
       never created behind you. */
    var t = [round4(cam.target[0]), 0, round4(cam.target[2])];
    if (type === 'Cube') t[1] = 0.5;
    if (type === 'Sphere') t[1] = 1;
    if (type === 'Cylinder' || type === 'Cone') t[1] = 1;
    if (type === 'Capsule') t[1] = 1;
    attrs['xformOp:translate'] = t;
    if (type !== 'Xform' && type !== 'Scope')
      attrs['primvars:displayColor'] = [[0.55, 0.55, 0.58]];
    Object.keys(attrs).forEach(function (k) { stage.setAttr(path, k, attrs[k]); });
  });
  recompose();
  selectPath(path);
  toast(t('Created <b>{path}</b> in <b>{layer}</b>. A prim is only defined in the layer you were editing.', { path: path, layer: stage.editLayer().name }));
  save();
}

var MESH_SOURCE = {
  Plane:   { points:[[-1,0,-1],[1,0,-1],[1,0,1],[-1,0,1]], counts:[4], indices:[0,3,2,1] },
  Pyramid: { points:[[-0.7,0,-0.7],[0.7,0,-0.7],[0.7,0,0.7],[-0.7,0,0.7],[0,1.1,0]],
             counts:[4,3,3,3,3], indices:[0,3,2,1, 0,1,4, 1,2,4, 2,3,4, 3,0,4] },
  Wedge:   { points:[[-0.7,0,-0.7],[0.7,0,-0.7],[0.7,0,0.7],[-0.7,0,0.7],[-0.7,1,-0.7],[0.7,1,-0.7]],
             counts:[4,4,3,3,4], indices:[0,3,2,1, 0,1,5,4, 1,2,5, 3,0,4, 2,3,4,5] }
};

function duplicateSel() {
  if (!sel) return;
  var p = comp.prims[sel];
  if (!p) return;
  var parent = USD.parentPath(sel);
  var name = stage.uniqueName(parent, p.name.replace(/_\d+$/, ''));
  var np = (parent === '/' ? '' : parent) + '/' + name;
  stage.edit(t('Duplicate {name}', { name: p.name }), function () {
    stage.definePrim(np, p.type);
    Object.keys(p.resolved).forEach(function (a) {
      if (a in p.attrs) stage.setAttr(np, a, JSON.parse(JSON.stringify(p.attrs[a].value)));
    });
    var t = (p.resolved['xformOp:translate'] || [0,0,0]).slice();
    stage.setAttr(np, 'xformOp:translate', [round4(t[0] + 1.2), t[1], t[2]]);
    /* Duplicating flattens: the copy carries the composed values as its own
       opinions in the edit layer, because there is nowhere else to put them. */
  });
  recompose(); selectPath(np);
  toast(t('Duplicated into <b>{layer}</b> — the copy carries the <i>composed</i> values as its own opinions.', { layer: stage.editLayer().name }));
  save();
}

function groupSel() {
  if (!sel) return;
  var p = comp.prims[sel], parent = USD.parentPath(sel);
  var gname = stage.uniqueName(parent, 'Group');
  var gpath = (parent === '/' ? '' : parent) + '/' + gname;
  toast(t('Grouping re-paths a prim, which is a different operation from authoring an opinion — so it is done here by defining <b>{path}</b> and moving the prim under it in the edit layer only.', { path: gpath }));
  stage.edit(t('Group {name}', { name: p.name }), function () {
    stage.definePrim(gpath, 'Xform');
    var t = (p.resolved['xformOp:translate'] || [0,0,0]).slice();
    stage.setAttr(gpath, 'xformOp:translate', t);
    var np = gpath + '/' + p.name;
    stage.definePrim(np, p.type);
    Object.keys(p.attrs).forEach(function (a) {
      stage.setAttr(np, a, JSON.parse(JSON.stringify(p.attrs[a].value)));
    });
    stage.setAttr(np, 'xformOp:translate', [0,0,0]);
    stage.removePrim(sel);
    sel = np;
  });
  recompose(); refreshPanels(); save();
}

function deleteSel() {
  if (!sel) return;
  var name = USD.leafName(sel), r;
  stage.edit(t('Delete {name}', { name: name }), function () { r = stage.removePrim(sel); });
  if (r === 'deactivated')
    toast(t('<b>{name}</b> is defined in a weaker layer, so <b>{layer}</b> cannot erase it. USD\'s answer is <b>active = false</b> — the prim is still authored, just not composed. Unmute or clear that opinion to bring it back.',
          { name: name, layer: stage.editLayer().name }));
  else if (r === 'none')
    toast(t('Nothing to delete in <b>{layer}</b> — this prim has no spec there.', { layer: stage.editLayer().name }));
  else
    toast(t('Removed the spec for <b>{name}</b> from <b>{layer}</b>.', { name: name, layer: stage.editLayer().name }));
  recompose(); selectPath(null); save();
}

function setAttrUndoable(path, name, value, label) {
  stage.edit(label || t('Set {name}', { name: name }), function () { stage.setAttr(path, name, value); });
  recompose(); save();
}

/* ================================================================= panels === */
function refreshPanels() {
  renderTree(); renderLayers(); renderProps(); renderUsd(); updateChrome();
  needsDraw = true;
}

function updateChrome() {
  var n = 0, o = 0;
  Object.keys(comp.prims).forEach(function (p) {
    if (comp.prims[p].pruned) return;
    if (comp.prims[p].defined) n++; else o++;
  });
  var live = stage.layers.filter(function (l) { return !l.muted; }).length;
  $('stPrims').textContent = (n === 1 ? t('{n} prim', { n: n }) : t('{n} prims', { n: n })) +
    (o ? ' · ' + t('{o} orphan over', { o: o }) : '') + ' · ' +
    t('{live}/{total} layers composed', { live: live, total: stage.layers.length });
  $('stEdit').innerHTML = t('edit layer') + ' <b>' + escape_(stage.editLayer().name) + '</b>';
  $('editPill').innerHTML = '<em>' + t('edit layer') + '</em> <b>' + escape_(stage.editLayer().name) + '</b>';
  $('toolName').innerHTML = '<em>' + t('tool') + '</em> <b>' + shown(TOOL_LABEL, tool) + '</b>';
  $('tipHint').innerHTML = tipFor();
}

/* ----------------------------------------------------------------- tree --- */
function renderTree() {
  var host = $('tree'), q = search.trim().toLowerCase();
  host.innerHTML = '';

  /* A search hit has to drag its ancestors on screen with it, or the result
     is a flat list with no idea where anything sits. */
  var show = null;
  if (q) {
    show = {};
    Object.keys(comp.prims).forEach(function (path) {
      var p = comp.prims[path];
      if (p.name.toLowerCase().indexOf(q) < 0 && String(p.type).toLowerCase().indexOf(q) < 0) return;
      show[path] = 1;
      USD.ancestors(path).forEach(function (a) { show[a] = show[a] || 2; });
    });
  }

  comp.roots.forEach(function (r) { row(r, 0); });
  if (q && !host.childNodes.length) {
    var none = el('div', 'sel-empty', t('No prim matches “{q}”.', { q: search }));
    host.appendChild(none);
  }

  function row(path, depth) {
    if (show && !show[path]) return;
    var p = comp.prims[path];
    var kids = p.children;
    var open = q ? true : (expanded[path] !== false && (expanded[path] || depth < 1));
    var hidden = p.resolved.visibility === 'invisible';
    var r = el('div', 'tr' + (path === sel ? ' sel' : '') +
                       (p.active === false ? ' off' : '') +
                       (p.pruned ? ' ghost' : '') +
                       (hidden ? ' hid' : '') +
                       (!p.defined ? ' orphan' : ''));
    r.style.paddingLeft = (depth * 12 + 4) + 'px';
    r.title = path + '  ·  ' + (p.defined ? t('def {type} in {layer}', { type: p.type, layer: nameOf(p.typeLayer) })
                                         : t('an over with no def — invisible, but addressable'));

    var tw = el('span', 'tw', kids.length ? (open ? '▾' : '▸') : '');
    tw.onclick = function (e) { e.stopPropagation(); expanded[path] = !open; renderTree(); };
    r.appendChild(tw);

    if (p.defined && PRIMS[p.type] && PRIMS[p.type].geo !== null) {
      var c = colourOf(p), sw = el('span', 'sw');
      sw.style.background = 'rgb(' + c.map(function (v) { return Math.round(v * 255); }).join(',') + ')';
      r.appendChild(sw);
    }
    r.appendChild(el('span', 'nm', p.name));
    r.appendChild(el('span', 'ty', p.defined ? p.type : 'over'));

    if (p.defined && p.type !== 'Xform' && p.type !== 'Scope') {
      var eye = el('button', 'ey', hidden ? '◌' : '◉');
      eye.title = hidden ? t('visibility = invisible — click to show') : t('visible — click to hide');
      eye.onclick = function (e) {
        e.stopPropagation();
        setAttrUndoable(path, 'visibility', hidden ? 'inherited' : 'invisible', t('Set {name}', { name: 'visibility' }));
      };
      r.appendChild(eye);
    }

    r.onclick = function () { selectPath(path); };
    r.ondblclick = function () { frame([path]); };
    host.appendChild(r);
    if (open) kids.forEach(function (k) { row(k, depth + 1); });
  }
}

function nameOf(layerId) { var l = stage.layer(layerId); return l ? l.name : '—'; }

/* --------------------------------------------------------------- layers --- */
function renderLayers() {
  var host = $('layers'), q = dock === 'layer' ? search.trim().toLowerCase() : '';
  host.innerHTML = '';
  stage.layers.forEach(function (l, i) {
    if (q && l.name.toLowerCase().indexOf(q) < 0) return;
    var r = el('div', 'lyr' + (l.id === stage.editId ? ' edit' : '') +
                      (l.muted ? ' muted' : '') + (l.root ? ' root' : ''));
    r.title = (l.root ? t('Root layer — stronger than every sublayer.') : shown(NOTE_LABEL, l.note)) +
              '\n' + t('Click to make this the edit target.');
    r.appendChild(el('span', 'pen', l.id === stage.editId ? '✎' : ''));
    var nm = el('span', 'nm', l.name);
    r.appendChild(nm);

    var acts = el('span', 'acts');
    acts.appendChild(mini(l.muted ? 'U' : 'M', l.muted ? t('Unmute this layer') : t('Mute this layer'), function (e) {
      e.stopPropagation();
      stage.edit(l.muted ? t('Unmute {name}', { name: l.name }) : t('Mute {name}', { name: l.name }),
                 function () { l.muted = !l.muted; });
      recompose();
      toast(l.muted
        ? t('<b>{name}</b> is muted. Its opinions still exist in the file — they are simply not composed.', { name: l.name })
        : t('<b>{name}</b> is composed again.', { name: l.name }));
      save();
    }));
    if (!l.root) {
      acts.appendChild(mini('▲', t('Make stronger'), function (e) {
        e.stopPropagation();
        if (i <= 1) return;
        stage.edit(t('Reorder {name}', { name: l.name }), function () {
          stage.layers.splice(i, 1); stage.layers.splice(i - 1, 0, l);
        });
        recompose(); save();
        toast(t('<b>{name}</b> is now stronger than <b>{other}</b>. In the root layer\'s <b>subLayers</b> list, earlier means stronger.',
              { name: l.name, other: stage.layers[i].name }));
      }));
      acts.appendChild(mini('▼', t('Make weaker'), function (e) {
        e.stopPropagation();
        if (i >= stage.layers.length - 1) return;
        stage.edit(t('Reorder {name}', { name: l.name }), function () {
          stage.layers.splice(i, 1); stage.layers.splice(i + 1, 0, l);
        });
        recompose(); save();
      }));
      acts.appendChild(mini('✕', t('Remove this layer and everything authored in it'), function (e) {
        e.stopPropagation();
        if (stage.layers.length <= 2) { toast(t('A stage needs at least one sublayer to demonstrate anything.')); return; }
        stage.edit(t('Remove {name}', { name: l.name }), function () {
          stage.layers.splice(stage.layers.indexOf(l), 1);
          if (stage.editId === l.id) stage.editId = stage.layers[0].id;
        });
        recompose(); save();
      }));
    }
    r.appendChild(acts);
    r.appendChild(el('span', 'n', String(Object.keys(l.specs).length)));
    r.onclick = function () {
      stage.editId = l.id;
      renderLayers(); updateBar(); renderProps();
      toast(t('Edits now go into <b>{name}</b>.', { name: l.name }));
      save();
    };
    host.appendChild(r);
  });
}

function mini(txt, title, fn) {
  var b = el('button', 'iconbtn', txt);
  b.title = title; b.onclick = fn;
  return b;
}

/* ------------------------------------------------------------ properties --- */
function renderProps() {
  if (_typing) return;
  var host = $('props'), head = $('selPath');
  host.innerHTML = '';
  if (!sel || !comp.prims[sel]) {
    head.innerHTML = '<span style="color:var(--ink3)">' + t('no selection') + '</span>';
    var e = el('div', 'sel-empty');
    e.innerHTML = t('Select a prim in the viewport or the stage tree.<br><br>Its properties appear here with the layer that won each one — click a layer name to see every opinion in the stack.');
    host.appendChild(e);
    return;
  }
  var p = comp.prims[sel];
  head.innerHTML = escape_(sel) + '<s>' + (p.defined
      ? t('def {type} — defined in {layer}', { type: p.type, layer: escape_(nameOf(p.typeLayer)) })
      : t('over only — no def anywhere, so it is not on the stage')) + '</s>';

  /* --- transform ------------------------------------------------------- */
  if (p.type !== 'Scope') {
    var g1 = group(t('Transform'), true);
    vecRow(g1, t('Translate'), 'xformOp:translate', p, 0.05);
    vecRow(g1, t('Rotate'),    'xformOp:rotateXYZ', p, 1);
    vecRow(g1, t('Scale'),     'xformOp:scale',     p, 0.02);
    var note = el('p');
    note.style.cssText = 'margin:.5rem 0 0;font-size:.65rem;color:var(--ink3);line-height:1.5';
    note.innerHTML = 'xformOpOrder: <span style="font-family:var(--mono)">translate → rotateXYZ → scale</span>';
    g1.appendChild(note);
    host.appendChild(g1.parentNode);
  }

  /* --- geometry -------------------------------------------------------- */
  var schema = p.schema, geoNames = Object.keys(schema).filter(function (a) {
    return a.indexOf('xformOp') !== 0 && a.indexOf('primvars') !== 0 && a !== 'visibility';
  });
  if (geoNames.length) {
    var g2 = group(t('{type} attributes', { type: p.type }), true);
    geoNames.forEach(function (a) {
      if (a === 'points' || a === 'faceVertexCounts' || a === 'faceVertexIndices') {
        arrayRow(g2, a, p);
      } else if (a === 'axis') {
        tokenRow(g2, t('Axis'), a, p, ['X','Y','Z']);
      } else {
        numRow(g2, shown(ATTR_LABEL, cap(a)), a, p, 0.02);
      }
    });
    host.appendChild(g2.parentNode);
  }

  /* --- display --------------------------------------------------------- */
  if (p.type !== 'Xform' && p.type !== 'Scope') {
    var g3 = group(t('Display'), true);
    colourRow(g3, p);
    tokenRow(g3, t('Visibility'), 'visibility', p, ['inherited','invisible']);
    host.appendChild(g3.parentNode);
  }

  /* --- composition ----------------------------------------------------- */
  var g4 = group(t('Composition'), true);
  var tbl = el('div');
  tbl.style.cssText = 'font-size:.7rem;color:var(--ink2);line-height:1.7';
  var specs = stage.layers.map(function (l) {
    var s = l.specs[sel];
    if (!s) return null;
    return { l:l, kind: s.type ? 'def ' + s.type : 'over',
             n: Object.keys(s.attrs).length, muted: l.muted,
             deact: s.meta && s.meta.active === false };
  }).filter(Boolean);
  tbl.innerHTML = '<div style="font-size:.62rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink3);margin-bottom:.25rem">' + t('Specs, strongest first') + '</div>' +
    specs.map(function (s) {
      return '<div style="display:flex;gap:.4rem;' + (s.muted ? 'opacity:.45;text-decoration:line-through' : '') + '">' +
        '<span style="font-family:var(--mono);color:' + (s.kind.indexOf('def') === 0 ? 'var(--acc)' : 'var(--ink3)') + '">' +
        escape_(s.kind) + '</span>' +
        '<span style="font-family:var(--mono);margin-left:auto">' + escape_(s.l.name) + '</span>' +
        '<span style="color:var(--ink3);font-family:var(--mono)">' + s.n + '</span></div>' +
        (s.deact ? '<div style="color:var(--warn);font-size:.65rem">active = false</div>' : '');
    }).join('');
  g4.appendChild(tbl);

  if (p.active === false) {
    var rb = el('button', 'pill', t('reactivate this prim'));
    rb.style.marginTop = '.5rem';
    rb.onclick = function () {
      stage.edit(t('Reactivate'), function () { stage.reactivate(sel); });
      recompose(); save();
    };
    g4.appendChild(rb);
  }
  host.appendChild(g4.parentNode);
  filterProps();
}

/* The Property panel's own search, as in Composer: hide any row whose
   property name does not match, and any group left with nothing in it. */
function filterProps() {
  var q = psearch.trim().toLowerCase();
  var host = $('props');
  Array.prototype.forEach.call(host.querySelectorAll('.grp'), function (g) {
    var any = false;
    /* A property is a .rowhead plus everything up to the next .rowhead, so
       hide the run rather than guessing at the shape of the control. */
    var heads = g.querySelectorAll('.rowhead');
    Array.prototype.forEach.call(heads, function (head) {
      var label = head.firstChild ? head.firstChild.textContent : '';
      var hit = !q || label.toLowerCase().indexOf(q) >= 0;
      head.hidden = !hit;
      for (var n = head.nextElementSibling; n && !n.classList.contains('rowhead'); n = n.nextElementSibling)
        n.hidden = !hit;
      if (hit) any = true;
    });
    /* A group with no .rowhead at all — Composition — has nothing to match on,
       so it only survives an empty query. */
    g.hidden = q ? !any : false;
  });
}

function group(title, open) {
  var g = el('div', 'grp');
  g.dataset.open = open ? '1' : '0';
  var h = el('h3');
  h.appendChild(el('span', 'tw', open ? '▾' : '▸'));
  h.appendChild(el('span', null, title));
  h.onclick = function () {
    var on = g.dataset.open === '1';
    g.dataset.open = on ? '0' : '1';
    h.firstChild.textContent = on ? '▸' : '▾';
  };
  g.appendChild(h);
  var b = el('div', 'gb');
  g.appendChild(b);
  return b;
}

function badgeFor(p, attr, host) {
  var op = p.opinions[attr] || [];
  var live = op.filter(function (o) { return !o.muted; });
  var b = el('button', 'badge ' + (live.length ? 'wins' : 'fallback'),
             live.length ? nameOf(live[0].layer) : t('fallback'));
  b.title = live.length
    ? (op.length > 1
        ? t('Won by {layer} — {n} opinions in the stack. Click for the stack.', { layer: nameOf(live[0].layer), n: op.length })
        : t('Won by {layer}. Click for the stack.', { layer: nameOf(live[0].layer) }))
    : t('No opinion anywhere — this is the schema fallback. Click for detail.');
  b.onclick = function (e) { showOpinions(e.currentTarget, p, attr); };
  host.appendChild(b);
  return b;
}

function rowHead(host, label, p, attr) {
  var h = el('div', 'rowhead');
  h.appendChild(el('span', null, attr));
  badgeFor(p, attr, h);
  var authoredHere = stage.editLayer().specs[sel] && (attr in stage.editLayer().specs[sel].attrs);
  if (authoredHere) {
    var c = el('button', 'clear', t('clear'));
    c.title = t('Remove this opinion from {layer} and let the next layer win', { layer: stage.editLayer().name });
    c.onclick = function () {
      stage.edit(t('Clear {name}', { name: attr }), function () { stage.clearAttr(sel, attr); });
      recompose(); save();
      toast(t('Cleared <b>{attr}</b> from <b>{layer}</b>. Whatever the next layer says now wins.',
              { attr: attr, layer: stage.editLayer().name }));
    };
    h.appendChild(c);
  }
  host.appendChild(h);
  return h;
}

function vecRow(host, label, attr, p, step) {
  rowHead(host, label, p, attr);
  var r = el('div', 'row');
  r.appendChild(el('label', null, label));
  var v3 = el('div', 'v3'), val = (p.resolved[attr] || [0,0,0]).slice();
  ['X','Y','Z'].forEach(function (ax, i) {
    v3.appendChild(numField(val[i], step, 'a' + ax.toLowerCase(), ax, function (nv) {
      var out = (comp.prims[sel].resolved[attr] || [0,0,0]).slice();
      out[i] = nv;
      stage.setAttr(sel, attr, out.map(round4));
      recompose(true);
    }, function () { commit(t('Set {name}', { name: attr })); }));
  });
  r.appendChild(v3);
  host.appendChild(r);
}

function numRow(host, label, attr, p, step) {
  rowHead(host, label, p, attr);
  var r = el('div', 'row');
  r.appendChild(el('label', null, label));
  var wrap = el('div');
  wrap.appendChild(numField(p.resolved[attr], step, '', '↔', function (nv) {
    stage.setAttr(sel, attr, round4(Math.max(0.001, nv)));
    recompose(true);
  }, function () { commit(t('Set {name}', { name: attr })); }));
  r.appendChild(wrap);
  host.appendChild(r);
}

var _pending = null, _typing = false;
function commit(label) {
  _typing = false;
  if (!_pending) return;
  stage.pushUndo(label, _pending);
  _pending = null;
  save(); refreshPanels();
}

function numField(value, step, cls, axLabel, onInput, onCommit) {
  var w = el('div', 'num ' + cls);
  if (axLabel) w.appendChild(el('i', null, axLabel));
  var inp = doc.createElement('input');
  inp.type = 'text';
  inp.value = String(Math.round((value === undefined ? 0 : value) * 10000) / 10000);
  w.appendChild(inp);

  function read() { var v = parseFloat(inp.value); return isFinite(v) ? v : 0; }
  /* While a field has focus the property panel must not rebuild itself under
     the cursor — the viewport still updates on every keystroke. */
  inp.onfocus = function () { _typing = true; if (!_pending) _pending = stage.snapshot(); inp.select(); };
  inp.oninput = function () { if (!_pending) _pending = stage.snapshot(); onInput(read()); };
  inp.onblur   = function () { onCommit(); };
  inp.onkeydown = function (e) {
    if (e.key === 'Enter') { inp.blur(); e.preventDefault(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (!_pending) _pending = stage.snapshot();
      var k = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
      inp.value = String(round4(read() + k));
      onInput(read());
    }
    e.stopPropagation();
  };

  /* Drag the axis letter to scrub, the way every DCC numeric field works. */
  var lab = w.firstChild;
  if (lab && lab.tagName === 'I') {
    lab.title = t('Drag to scrub — hold Shift for fine control');
    lab.onpointerdown = function (e) {
      lab.setPointerCapture(e.pointerId);
      var x0 = e.clientX, v0 = read();
      _typing = true;
      if (!_pending) _pending = stage.snapshot();
      lab.onpointermove = function (m) {
        var nv = round4(v0 + (m.clientX - x0) * step * (m.shiftKey ? 0.1 : 1));
        inp.value = String(nv); onInput(nv);
      };
      lab.onpointerup = function () { lab.onpointermove = null; lab.onpointerup = null; onCommit(); };
      e.preventDefault();
    };
  }
  return w;
}

function tokenRow(host, label, attr, p, opts) {
  rowHead(host, label, p, attr);
  var r = el('div', 'row');
  r.appendChild(el('label', null, label));
  var s = doc.createElement('select');
  s.style.cssText = 'background:var(--sunk);border:1px solid var(--line);border-radius:3px;' +
                    'padding:.14rem .2rem;font-size:.72rem;font-family:var(--mono);width:100%';
  opts.forEach(function (o) {
    var op = doc.createElement('option');
    op.value = o; op.textContent = o;
    if (p.resolved[attr] === o) op.selected = true;
    s.appendChild(op);
  });
  s.onchange = function () { setAttrUndoable(sel, attr, s.value, t('Set {name}', { name: attr })); };
  r.appendChild(s);
  host.appendChild(r);
}

var SWATCHES = [[0.82,0.68,0.33],[0.65,0.35,0.26],[0.46,0.44,0.41],[0.30,0.29,0.27],
                [0.72,0.70,0.66],[0.40,0.50,0.42],[0.36,0.42,0.55],[0.55,0.45,0.55],
                [0.88,0.86,0.80],[0.18,0.18,0.19]];

function colourRow(host, p) {
  rowHead(host, 'Display colour', p, 'primvars:displayColor');
  var cur = colourOf(p), sw = el('div', 'swatches');
  SWATCHES.forEach(function (c) {
    var b = el('button');
    b.style.background = 'rgb(' + c.map(function (v) { return Math.round(v * 255); }).join(',') + ')';
    var same = Math.abs(c[0]-cur[0]) < 0.01 && Math.abs(c[1]-cur[1]) < 0.01 && Math.abs(c[2]-cur[2]) < 0.01;
    b.setAttribute('aria-pressed', same ? 'true' : 'false');
    b.title = 'color3f[] primvars:displayColor = [(' + c.join(', ') + ')]';
    b.onclick = function () { setAttrUndoable(sel, 'primvars:displayColor', [c.slice()], t('Set display colour')); };
    sw.appendChild(b);
  });
  host.appendChild(sw);
}

function arrayRow(host, attr, p) {
  var v = p.resolved[attr] || [];
  var h = el('div', 'rowhead');
  h.appendChild(el('span', null, attr));
  badgeFor(p, attr, h);
  host.appendChild(h);
  var d = el('div');
  d.style.cssText = 'font-family:var(--mono);font-size:.66rem;color:var(--ink3);' +
                    'max-height:5.4rem;overflow:auto;background:var(--sunk);border:1px solid var(--line);' +
                    'border-radius:3px;padding:.25rem .35rem;white-space:pre-wrap;word-break:break-all';
  d.textContent = USD.fmtValue(v, USD.attrType(p.type, attr));
  host.appendChild(d);
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function escape_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ------------------------------------------------------- opinion popover --- */
function showOpinions(anchor, p, attr) {
  var box = $('opin'), op = (p.opinions[attr] || []);
  var ty = USD.attrType(p.type, attr);
  var fb = p.schema[attr] ? USD.fmtValue(p.schema[attr].v, ty) : t('(no schema fallback)');
  var winner = op.filter(function (o) { return !o.muted; })[0];
  var html = '<h4>' + t('Opinions for <b>{attr}</b>', { attr: escape_(attr) }) + '</h4><ol>';
  if (!op.length) {
    html += '<li class="win"><em>' + t('schema fallback') + '</em><b>' + escape_(fb) +
            '</b><s>' + t('No layer says anything, so the schema\'s own default applies.') + '</s></li>';
  } else {
    op.forEach(function (o) {
      var win = winner && o === winner;
      html += '<li class="' + (win ? 'win' : '') + (o.muted ? ' mute' : '') + '">' +
              '<em>' + escape_(nameOf(o.layer)) + '</em>' +
              '<b>' + escape_(USD.fmtValue(o.value, ty)) + '</b><s>' + (win ? t('Strongest opinion — this is the composed value.') :
               o.muted ? t('In a muted layer, so it takes no part in composition.') :
                         t('Present, but a stronger layer already answered.')) + '</s>' +
              '</li>';
    });
    if (winner) html += '<li><em>' + t('schema fallback') + '</em><b>' + escape_(fb) +
                        '</b><s>' + t('What you would get if every opinion above went away.') + '</s></li>';
  }
  html += '</ol><p>' + t('Layers are listed strongest first. Value resolution stops at the first opinion it finds — it never blends them.') + '</p>';
  box.innerHTML = html;
  box.classList.add('open');
  var r = anchor.getBoundingClientRect();
  var w = box.offsetWidth, h = box.offsetHeight;
  box.style.left = Math.max(8, Math.min(global.innerWidth - w - 8, r.left - w + r.width)) + 'px';
  box.style.top  = Math.max(8, Math.min(global.innerHeight - h - 8, r.bottom + 6)) + 'px';
}
doc.addEventListener('pointerdown', function (e) {
  var box = $('opin');
  if (box && box.classList.contains('open') && !box.contains(e.target) && !/badge/.test(e.target.className))
    box.classList.remove('open');
}, true);

/* -------------------------------------------------------------- usd pane --- */
function renderUsd() {
  var tabs = $('usdTabs');
  /* Rebuild only the tab buttons, never the trailing controls. */
  Array.prototype.slice.call(tabs.querySelectorAll('.tab')).forEach(function (t) { t.remove(); });
  var first = tabs.firstChild;
  function addTab(id, label, muted) {
    var b = el('button', 'tab' + (muted ? ' muted' : ''), label);
    b.setAttribute('aria-selected', usdTab === id ? 'true' : 'false');
    b.onclick = function () { usdTab = id; renderUsd(); };
    tabs.insertBefore(b, first);
  }
  stage.layers.forEach(function (l) { addTab(l.id, l.name, l.muted); });
  addTab('composed', t('composed'), false);

  var text = usdTab === 'composed' ? stage.toFlattened(comp) : stage.toUsda(usdTab, comp);
  $('usdText').innerHTML = highlight(text);
}

/* A deliberately small highlighter. One pass, one regex: chained replaces
   would re-scan the markup they had just inserted and start highlighting the
   class names inside their own spans. Every captured token is escaped before
   it goes back into the string, so the source can never inject markup. */
var HL = new RegExp([
  '(#[^\\n]*)',                                                   /* 1 comment */
  '("[^"\\n]*")',                                                 /* 2 string  */
  '(@[^@\\n]*@)',                                                 /* 3 asset   */
  '\\b(def|over|class|uniform|custom|rel|add|prepend|append|delete)\\b',   /* 4 */
  '\\b(Xform|Scope|Cube|Sphere|Cylinder|Cone|Capsule|Mesh|double3|float3|' +
    'color3f|point3f|token|int|double|float|bool|asset)(\\[\\])?\\b',      /* 5,6 */
  '(-?\\d+\\.?\\d*(?:e-?\\d+)?)'                                  /* 7 number  */
].join('|'), 'g');

function highlight(src) {
  var out = '', last = 0, m;
  HL.lastIndex = 0;
  while ((m = HL.exec(src)) !== null) {
    out += escape_(src.slice(last, m.index));
    var cls = m[1] ? 'c' : m[2] ? 's' : m[3] ? 's' : m[4] ? 'k' : m[5] ? 't' : 'n';
    out += '<span class="' + cls + '">' + escape_(m[0]) + '</span>';
    last = m.index + m[0].length;
  }
  return out + escape_(src.slice(last));
}

/* ================================================================== menus === */
function menu(btnId, dropId, build) {
  var btn = $(btnId), drop = $(dropId);
  btn.onclick = function (e) {
    e.stopPropagation();
    var open = drop.classList.contains('open');
    closeMenus();
    if (open) return;
    drop.innerHTML = '';
    build(drop);
    drop.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
    var r = btn.getBoundingClientRect();
    drop.style.left = Math.min(r.left, global.innerWidth - drop.offsetWidth - 8) + 'px';
    drop.style.top = (r.bottom + 2) + 'px';
  };
}
function closeMenus() {
  ['dropCreate','dropEdit','dropLayer','dropCam','dropScene'].forEach(function (id) {
    $(id).classList.remove('open');
  });
  ['mCreate','mEdit','mLayer','mCam','mScene'].forEach(function (id) {
    $(id).setAttribute('aria-expanded', 'false');
  });
}
doc.addEventListener('pointerdown', function (e) {
  if (!e.target.closest || (!e.target.closest('.drop') && !e.target.closest('.mbtn'))) closeMenus();
});

function item(drop, icon, label, key, fn, disabled) {
  var b = el('button');
  b.appendChild(el('em', null, icon));
  b.appendChild(el('span', null, label));
  if (key) b.appendChild(el('s', null, key));
  b.disabled = !!disabled;
  if (disabled) b.style.opacity = '.4';
  b.onclick = function () { closeMenus(); if (!disabled) fn(); };
  drop.appendChild(b);
  return b;
}
function sec(drop, label) { drop.appendChild(el('div', 'dsec', label)); }

function buildMenus() {
  menu('mCreate', 'dropCreate', function (d) {
    sec(d, t('Gprims — geometry the schema describes'));
    item(d, '◻', 'Cube',     '', function () { createPrim('Cube'); });
    item(d, '●', 'Sphere',   '', function () { createPrim('Sphere'); });
    item(d, '▮', 'Cylinder', '', function () { createPrim('Cylinder'); });
    item(d, '▲', 'Cone',     '', function () { createPrim('Cone'); });
    item(d, '◍', 'Capsule',  '', function () { createPrim('Capsule'); });
    sec(d, t('Mesh — geometry you supply point by point'));
    item(d, '▭', 'Mesh · Plane',   '', function () { createPrim('Mesh', 'Plane'); });
    item(d, '◭', 'Mesh · Pyramid', '', function () { createPrim('Mesh', 'Pyramid'); });
    item(d, '◪', 'Mesh · Wedge',   '', function () { createPrim('Mesh', 'Wedge'); });
    sec(d, t('Structure'));
    item(d, '⊞', t('Xform — a transformable group'), '', function () { createPrim('Xform'); });
    item(d, '⊟', t('Scope — a group with no transform'), '', function () { createPrim('Scope'); });
  });

  menu('mEdit', 'dropEdit', function (d) {
    item(d, '↶', t('Undo'), 'Ctrl Z', function () { doUndo(); }, !stage.canUndo());
    item(d, '↷', t('Redo'), 'Ctrl Y', function () { doRedo(); }, !stage.canRedo());
    d.appendChild(el('hr'));
    item(d, '⧉', t('Duplicate'), 'Ctrl D', duplicateSel, !sel);
    item(d, '⊞', t('Group under a new Xform'), 'G', groupSel, !sel);
    item(d, '␡', t('Delete'), 'Del', deleteSel, !sel);
    d.appendChild(el('hr'));
    item(d, '⌖', t('Reset transform'), '', function () {
      if (!sel) return;
      stage.edit(t('Reset transform'), function () {
        stage.setAttr(sel, 'xformOp:translate', [0,0,0]);
        stage.setAttr(sel, 'xformOp:rotateXYZ', [0,0,0]);
        stage.setAttr(sel, 'xformOp:scale', [1,1,1]);
      });
      recompose(); save();
    }, !sel);
    item(d, '⊘', t('Deselect'), 'Esc', function () { selectPath(null); }, !sel);
  });

  menu('mLayer', 'dropLayer', function (d) {
    sec(d, t('Edit target — where new opinions go'));
    stage.layers.forEach(function (l, i) {
      item(d, l.id === stage.editId ? '✎' : ' ', l.name, String(i + 1), function () {
        stage.editId = l.id; refreshPanels(); save();
        toast(t('Edits now go into <b>{name}</b>.', { name: l.name }));
      });
    });
    d.appendChild(el('hr'));
    item(d, '＋', t('New sublayer'), '', newLayer);
    item(d, '◑', stage.editLayer().muted ? t('Unmute {name}', { name: stage.editLayer().name })
                                       : t('Mute {name}', { name: stage.editLayer().name }), '', function () {
      var l = stage.editLayer();
      stage.edit(t('Mute'), function () { l.muted = !l.muted; });
      recompose(); save();
    });
    d.appendChild(el('hr'));
    item(d, '⇩', t('Show the flattened stage'), '', function () {
      usdTab = 'composed'; renderUsd(); $('usdPane').classList.remove('collapsed');
      toast(t('This is what <b>usdcat --flatten</b> gives you: every winning opinion, and no trace of which layer said it.'));
    });
  });

  menu('mCam', 'dropCam', function (d) {
    sec(d, t('Standard views'));
    item(d, '⬔', t('Perspective'), '', function () { cam.yaw = 0.72; cam.pitch = 0.42; needsDraw = true; });
    item(d, '⬒', t('Top'),   '', function () { cam.yaw = 0; cam.pitch = 1.52; needsDraw = true; });
    item(d, '⬓', t('Front'), '', function () { cam.yaw = 0; cam.pitch = 0; needsDraw = true; });
    item(d, '◨', t('Right'), '', function () { cam.yaw = Math.PI / 2; cam.pitch = 0; needsDraw = true; });
    d.appendChild(el('hr'));
    item(d, '⛶', t('Frame selection'), 'F', function () { frame(sel ? [sel] : null); }, !sel);
    item(d, '⛶', t('Frame all'), 'A', function () { frame(null); });
    d.appendChild(el('hr'));
    sec(d, t('Focal length'));
    [[t('Wide — 24 mm'), 62], [t('Normal — 35 mm'), 47], [t('Long — 50 mm'), 34]].forEach(function (f) {
      item(d, cam.fov === f[1] ? '•' : ' ', f[0], '', function () { cam.fov = f[1]; needsDraw = true; });
    });
  });

  menu('mScene', 'dropScene', function (d) {
    item(d, '▤', t('Save into this browser'), 'Ctrl S', function () { save(true); });
    item(d, '↺', t('Reload the saved stage'), '', function () {
      if (load()) { recompose(); refreshPanels(); toast(t('Loaded the stage saved in this browser.')); }
      else toast(t('Nothing saved yet.'));
    });
    d.appendChild(el('hr'));
    item(d, '⌫', t('Reset to the sample stage'), '', function () {
      sampleStage(); recompose(); refreshPanels(); frame(null); save();
      toast(t('Back to the sample stage — four layers, and a ball two of them disagree about.'));
    });
    item(d, '␀', t('Empty stage'), '', function () {
      stage = new USD.Stage();
      var root = stage.addLayer('stage.usda', { root:true });
      stage.addLayer('main.usda', { note:'Everything, for now' });
      stage.editId = stage.layers[1].id;
      stage.definePrim('/World', 'Xform', stage.layers[1].id);
      expanded = { '/World': true }; sel = null;
      recompose(); refreshPanels(); save();
    });
    d.appendChild(el('hr'));
    item(d, '⤓', t('Download the composed .usda'), '', function () { download('stage.usda', stage.toFlattened(comp)); });
    item(d, '⤓', t('Download the edit layer'), '', function () {
      var l = stage.editLayer();
      download(l.name, stage.toUsda(l.id, comp));
    });
  });

  $('mHelp').onclick = function () { $('sheet').classList.add('open'); };
  $('sheetClose').onclick = function () { $('sheet').classList.remove('open'); };
  $('sheet').onclick = function (e) { if (e.target === $('sheet')) $('sheet').classList.remove('open'); };
}

function newLayer() {
  var n = stage.layers.length;
  stage.edit(t('New sublayer'), function () {
    var l = stage.addLayer('layer' + n + '.usda', { at: 1, note:'A new sublayer' });
    stage.editId = l.id;
  });
  recompose(); save();
  toast(t('New sublayer, inserted just under the root layer — so it is stronger than everything below it, and edits now go there.'));
}

function download(name, text) {
  var b = new Blob([text], { type:'text/plain' });
  var a = doc.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = name;
  doc.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
}

/* ================================================================= chrome === */
function bindChrome() {
  Array.prototype.forEach.call(doc.querySelectorAll('.tool[data-tool]'), function (b) {
    b.onclick = function () { setTool(b.dataset.tool); };
  });
  $('spaceBtn').onclick = function () {
    space = space === 'local' ? 'world' : 'local';
    $('spaceBtn').querySelector('s').textContent = shown(SPACE_LABEL, space);
    $('spaceBtn').setAttribute('aria-pressed', space === 'local' ? 'true' : 'false');
    invalidateScene(); updateChrome();
  };
  $('snapBtn').onclick = function () {
    snap = !snap;
    $('snapBtn').querySelector('s').textContent = snap ? '.25' : t('snap');
    $('snapBtn').setAttribute('aria-pressed', snap ? 'true' : 'false');
    needsDraw = true;
  };
  $('gridBtn').onclick = function () {
    showGrid = !showGrid;
    $('gridBtn').setAttribute('aria-pressed', showGrid ? 'true' : 'false');
    if (_scene) _scene.showGrid = showGrid;
    needsDraw = true;
  };
  $('frameBtn').onclick = function () { frame(sel ? [sel] : null); };
  $('camPick').onclick = function (e) { e.stopPropagation(); $('mCam').click(); };

  /* right dock tabs -------------------------------------------------- */
  Array.prototype.forEach.call(doc.querySelectorAll('.dtab[data-dock]'), function (b) {
    b.onclick = function () { setDock(b.dataset.dock); };
  });
  $('dq').oninput = function () {
    search = this.value;
    if (dock === 'stage') renderTree(); else if (dock === 'layer') renderLayers();
  };
  $('dq').onkeydown = function (e) {
    if (e.key === 'Escape') { this.value = ''; this.dispatchEvent(new Event('input')); this.blur(); }
    e.stopPropagation();
  };
  $('pq').oninput = function () { psearch = this.value; filterProps(); };
  $('pq').onkeydown = function (e) {
    if (e.key === 'Escape') { this.value = ''; psearch = ''; filterProps(); this.blur(); }
    e.stopPropagation();
  };

  $('foldUsd').onclick = function () {
    var p = $('usdPane'), on = p.classList.toggle('collapsed');
    $('foldUsd').textContent = on ? '▴' : '▾';
    needsDraw = true;
  };
  $('copyUsd').onclick = function () {
    var txt = usdTab === 'composed' ? stage.toFlattened(comp) : stage.toUsda(usdTab, comp);
    if (global.navigator.clipboard) global.navigator.clipboard.writeText(txt).then(
      function () { toast(t('Copied — it will parse as a real <b>.usda</b> file.')); },
      function () { toast(t('The browser refused clipboard access. Select the text instead.')); });
    else toast(t('This browser has no clipboard API. Select the text instead.'));
  };
  $('addLayer').onclick = newLayer;
}

function setTool(t) {
  tool = t;
  Array.prototype.forEach.call(doc.querySelectorAll('.tool[data-tool]'), function (b) {
    b.setAttribute('aria-pressed', b.dataset.tool === t ? 'true' : 'false');
  });
  invalidateScene(); updateChrome();
}

function setDock(which) {
  dock = which;
  Array.prototype.forEach.call(doc.querySelectorAll('.dtab[data-dock]'), function (b) {
    b.setAttribute('aria-selected', b.dataset.dock === which ? 'true' : 'false');
  });
  Array.prototype.forEach.call(doc.querySelectorAll('.dock[data-dock]'), function (d) {
    d.hidden = d.dataset.dock !== which;
  });
  var q = $('dq');
  q.placeholder = which === 'stage' ? t('Search prims') : which === 'layer' ? t('Search layers') : t('Search');
  q.parentNode.hidden = which === 'render';
  if (which === 'stage') renderTree(); else if (which === 'layer') renderLayers();
  else renderRenderDock();
}

/* Render Settings. Composer puts RTX here; this page has one renderer and no
   business pretending otherwise, so the panel carries the display controls it
   really does have and says plainly what is missing. */
function renderRenderDock() {
  var host = $('renderDock');
  host.innerHTML = '';
  var d = el('div', 'rset');
  d.innerHTML =
    '<h4>' + t('Renderer') + '</h4><p>' + t('Plain WebGL, solid shading, two keys and a bounce. USD Composer would list RTX&nbsp;Real-Time, RTX&nbsp;Interactive and Iray here; none of them fits in a browser tab, and pretending otherwise would teach you something false.') + '</p><h4>' + t('Viewport') + '</h4>';
  host.appendChild(d);

  d.appendChild(toggle(t('Ground grid'), showGrid, function (v) {
    showGrid = v; if (_scene) _scene.showGrid = showGrid; needsDraw = true;
  }));
  d.appendChild(slider(t('Focal — field of view'), cam.fov, 18, 90, 1, '°', function (v) {
    cam.fov = v; needsDraw = true;
  }));

  var h = el('h4', null, t('Stage'));
  d.appendChild(h);
  var info = el('p');
  info.innerHTML = 'upAxis <b style="color:var(--acc)">Y</b> · metersPerUnit ' +
    '<b style="color:var(--acc)">1</b> · defaultPrim ' +
    '<b style="color:var(--acc)">/World</b><br>' + t('Set in the root layer\'s metadata — see the <code>stage.usda</code> tab below.');
  d.appendChild(info);
}

function toggle(label, value, fn) {
  var l = el('label');
  var i = doc.createElement('input');
  i.type = 'checkbox'; i.checked = !!value;
  i.onchange = function () { fn(i.checked); };
  l.appendChild(i);
  l.appendChild(el('span', null, label));
  return l;
}

function slider(label, value, lo, hi, step, unit, fn) {
  var wrap = el('div');
  var l = el('label');
  l.appendChild(el('span', null, label));
  wrap.appendChild(l);
  var r = el('label');
  var i = doc.createElement('input');
  i.type = 'range'; i.min = lo; i.max = hi; i.step = step; i.value = value;
  var out = el('span', 'val', value + unit);
  i.oninput = function () { out.textContent = i.value + unit; fn(parseFloat(i.value)); };
  r.appendChild(i); r.appendChild(out);
  wrap.appendChild(r);
  return wrap;
}

var toastT = null;
function toast(html) {
  var el2 = $('toast');
  el2.innerHTML = html;
  el2.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(function () { el2.classList.remove('on'); }, 6500);
}

function doUndo() { var l = stage.undo(); if (l) { recompose(); refreshPanels(); toast(t('Undid <b>{label}</b>.', { label: escape_(l) })); save(); } }
function doRedo() { var l = stage.redo(); if (l) { recompose(); refreshPanels(); toast(t('Redid <b>{label}</b>.', { label: escape_(l) })); save(); } }

function bindKeys() {
  doc.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    var k = e.key;

    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); return doUndo(); }
    if ((e.ctrlKey || e.metaKey) && (k.toLowerCase() === 'y' ||
        (k.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); return doRedo(); }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'd') { e.preventDefault(); return duplicateSel(); }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 's') { e.preventDefault(); return save(true); }
    if (e.ctrlKey || e.metaKey) return;

    /* Q W R S, as asked for. E is kept as a second binding for rotate so the
       W E R muscle memory Composer itself installs still lands somewhere
       sensible rather than doing nothing. */
    if (k === 'q' || k === 'Q') setTool('select');
    else if (k === 'w' || k === 'W') setTool('move');
    else if (k === 'r' || k === 'R' || k === 'e' || k === 'E') setTool('rotate');
    else if (k === 's' || k === 'S') setTool('scale');
    else if (k === 'x' || k === 'X') $('spaceBtn').onclick();
    else if (k === 'f' || k === 'F') frame(sel ? [sel] : null);
    else if (k === 'a' || k === 'A') frame(null);
    else if (k === 'g' || k === 'G') groupSel();
    else if (k === 'Delete' || k === 'Backspace') deleteSel();
    else if (k === 'Escape') { selectPath(null); $('sheet').classList.remove('open'); closeMenus(); }
    else if (k === 'F1' || k === '?') { e.preventDefault(); $('sheet').classList.toggle('open'); }
    else if (k >= '1' && k <= '9') {
      var l = stage.layers[parseInt(k, 10) - 1];
      if (l) { stage.editId = l.id; refreshPanels(); save(); toast(t('Edits now go into <b>{name}</b>.', { name: l.name })); }
    } else return;
    e.preventDefault();
  });
}

/* ------------------------------------------------------------ persistence --- */
var saveT = null;
function save(loud) {
  clearTimeout(saveT);
  saveT = setTimeout(function () {
    try {
      global.localStorage.setItem(SAVEKEY, JSON.stringify({
        v: 1, layers: stage.layers, editId: stage.editId, seq: stage._seq,
        sel: sel, cam: cam, expanded: expanded
      }));
      if (loud) toast(t('Saved into this browser. Nothing left your machine.'));
    } catch (err) {
      if (loud) toast(t('The browser refused to store the stage — private mode, most likely.'));
    }
  }, loud ? 0 : 400);
}

function load() {
  try {
    var raw = global.localStorage.getItem(SAVEKEY);
    if (!raw) return false;
    var s = JSON.parse(raw);
    if (!s || !s.layers || !s.layers.length) return false;
    stage = new USD.Stage();
    stage.layers = s.layers; stage.editId = s.editId; stage._seq = s.seq || s.layers.length;
    sel = s.sel || null;
    if (s.cam) cam = s.cam;
    expanded = s.expanded || { '/World': true };
    return true;
  } catch (err) { return false; }
}

/* =================================================================== boot === */
function boot() {
  if (!load()) sampleStage();
  comp = stage.compose();
  var ok = initViewport();
  buildMenus(); bindChrome(); bindKeys();
  setDock('stage');
  refreshPanels();
  if (ok) {
    requestAnimationFrame(loop);
    global.addEventListener('resize', function () { needsDraw = true; });
    setTimeout(function () {
      toast(t('Two layers disagree about where <b>/World/Ball</b> sits. Select it, then click the <b>layout.usda</b> badge next to Translate — or mute that layer in the <b>Layer</b> tab and watch it drop.'));
    }, 900);
  }
}

if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
else boot();

}(window, document));
