/* =============================================================================
   24-sandbox-gl.js — math, geometry and the WebGL renderer for the sandbox.

   Owns:      mat4/vec3 helpers, the prim geometry builders, the draw loop,
              the colour-id pick pass, the grid and the manipulator overlay.
   Does NOT own: anything about USD, layers, or the DOM. It is handed a flat
              list of {id, kind, matrix, colour, geo} and draws it.
   Depends on: nothing. Raw WebGL 1, no libraries.

   Conventions: right-handed, Y up, metres. Column-vector matrices in
   column-major storage, so v' = M * v and a composite is written
   M = T * R * S, exactly as USD's xformOpOrder reads left to right.
   ========================================================================== */
(function (global) {
'use strict';

/* ------------------------------------------------------------------ mat4 --- */
var M4 = {
  ident: function () {
    return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  },
  mul: function (a, b, out) {
    out = out || new Float32Array(16);
    var t = M4._t;
    for (var c = 0; c < 4; c++) {
      var b0 = b[c*4], b1 = b[c*4+1], b2 = b[c*4+2], b3 = b[c*4+3];
      t[c*4  ] = a[0]*b0 + a[4]*b1 + a[8 ]*b2 + a[12]*b3;
      t[c*4+1] = a[1]*b0 + a[5]*b1 + a[9 ]*b2 + a[13]*b3;
      t[c*4+2] = a[2]*b0 + a[6]*b1 + a[10]*b2 + a[14]*b3;
      t[c*4+3] = a[3]*b0 + a[7]*b1 + a[11]*b2 + a[15]*b3;
    }
    out.set(t);
    return out;
  },
  _t: new Float32Array(16),

  perspective: function (fovyDeg, aspect, near, far) {
    var f = 1 / Math.tan(fovyDeg * Math.PI / 360), nf = 1 / (near - far);
    return new Float32Array([
      f/aspect,0,0,0,  0,f,0,0,  0,0,(far+near)*nf,-1,  0,0,2*far*near*nf,0]);
  },

  lookAt: function (eye, at, up) {
    var z = V3.norm(V3.sub(eye, at));
    if (V3.len(z) < 1e-9) z = [0,0,1];
    var x = V3.norm(V3.cross(up, z));
    if (V3.len(x) < 1e-9) x = V3.norm(V3.cross([0,0,1], z));
    var y = V3.cross(z, x);
    return new Float32Array([
      x[0],y[0],z[0],0,
      x[1],y[1],z[1],0,
      x[2],y[2],z[2],0,
      -V3.dot(x,eye), -V3.dot(y,eye), -V3.dot(z,eye), 1]);
  },

  /* USD's rotateXYZ rotates about X, then Y, then Z, so as a column-vector
     product the Z rotation is applied last and therefore stands leftmost. */
  trs: function (t, rDeg, s) {
    var d = Math.PI / 180;
    var cx = Math.cos(rDeg[0]*d), sx = Math.sin(rDeg[0]*d);
    var cy = Math.cos(rDeg[1]*d), sy = Math.sin(rDeg[1]*d);
    var cz = Math.cos(rDeg[2]*d), sz = Math.sin(rDeg[2]*d);
    /* R = Rz * Ry * Rx */
    var m00 = cz*cy,                m01 = cz*sy*sx - sz*cx,  m02 = cz*sy*cx + sz*sx;
    var m10 = sz*cy,                m11 = sz*sy*sx + cz*cx,  m12 = sz*sy*cx - cz*sx;
    var m20 = -sy,                  m21 = cy*sx,             m22 = cy*cx;
    return new Float32Array([
      m00*s[0], m10*s[0], m20*s[0], 0,
      m01*s[1], m11*s[1], m21*s[1], 0,
      m02*s[2], m12*s[2], m22*s[2], 0,
      t[0],     t[1],     t[2],     1]);
  },

  invert: function (m) {
    var o = new Float32Array(16);
    var a00=m[0],a01=m[1],a02=m[2],a03=m[3], a10=m[4],a11=m[5],a12=m[6],a13=m[7],
        a20=m[8],a21=m[9],a22=m[10],a23=m[11], a30=m[12],a31=m[13],a32=m[14],a33=m[15];
    var b00=a00*a11-a01*a10, b01=a00*a12-a02*a10, b02=a00*a13-a03*a10,
        b03=a01*a12-a02*a11, b04=a01*a13-a03*a11, b05=a02*a13-a03*a12,
        b06=a20*a31-a21*a30, b07=a20*a32-a22*a30, b08=a20*a33-a23*a30,
        b09=a21*a32-a22*a31, b10=a21*a33-a23*a31, b11=a22*a33-a23*a32;
    var det = b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06;
    if (!det) return M4.ident();
    det = 1 / det;
    o[0]=(a11*b11-a12*b10+a13*b09)*det;  o[1]=(a02*b10-a01*b11-a03*b09)*det;
    o[2]=(a31*b05-a32*b04+a33*b03)*det;  o[3]=(a22*b04-a21*b05-a23*b03)*det;
    o[4]=(a12*b08-a10*b11-a13*b07)*det;  o[5]=(a00*b11-a02*b08+a03*b07)*det;
    o[6]=(a32*b02-a30*b05-a33*b01)*det;  o[7]=(a20*b05-a22*b02+a23*b01)*det;
    o[8]=(a10*b10-a11*b08+a13*b06)*det;  o[9]=(a01*b08-a00*b10-a03*b06)*det;
    o[10]=(a30*b04-a31*b02+a33*b00)*det; o[11]=(a21*b02-a20*b04-a23*b00)*det;
    o[12]=(a11*b07-a10*b09-a12*b06)*det; o[13]=(a00*b09-a01*b07+a02*b06)*det;
    o[14]=(a31*b01-a30*b03-a32*b00)*det; o[15]=(a20*b03-a21*b01+a22*b00)*det;
    return o;
  },

  /* Inverse-transpose of the upper 3x3, padded to a mat4 for the shader. */
  normalMat: function (m) {
    var i = M4.invert(m);
    return new Float32Array([i[0],i[4],i[8],0, i[1],i[5],i[9],0, i[2],i[6],i[10],0, 0,0,0,1]);
  },

  xformPoint: function (m, p) {
    return [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],
            m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],
            m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];
  },
  xformDir: function (m, p) {
    return [m[0]*p[0]+m[4]*p[1]+m[8]*p[2],
            m[1]*p[0]+m[5]*p[1]+m[9]*p[2],
            m[2]*p[0]+m[6]*p[1]+m[10]*p[2]];
  }
};

/* ------------------------------------------------------------------ vec3 --- */
var V3 = {
  add:  function (a,b) { return [a[0]+b[0], a[1]+b[1], a[2]+b[2]]; },
  sub:  function (a,b) { return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; },
  mul:  function (a,k) { return [a[0]*k, a[1]*k, a[2]*k]; },
  dot:  function (a,b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; },
  len:  function (a)   { return Math.sqrt(V3.dot(a,a)); },
  cross:function (a,b) { return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; },
  norm: function (a)   { var l = V3.len(a); return l < 1e-9 ? [0,0,0] : V3.mul(a, 1/l); }
};

/* -------------------------------------------------------------- geometry ---
   Every builder returns {pos, nrm, idx} in the prim's own local space, using
   the same defaults the USD schema declares, so the numbers in the property
   panel are the numbers in the .usda text. */
var Geo = {};

function meshOf(pos, nrm, idx) {
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint16Array(idx) };
}

/* UsdGeomCube: `size` is the edge length, centred on the origin. */
Geo.cube = function () {
  var p = [], n = [], i = [], f = [
    [[ 1,-1,-1],[ 1, 1,-1],[ 1, 1, 1],[ 1,-1, 1], [ 1, 0, 0]],
    [[-1,-1, 1],[-1, 1, 1],[-1, 1,-1],[-1,-1,-1], [-1, 0, 0]],
    [[-1, 1,-1],[-1, 1, 1],[ 1, 1, 1],[ 1, 1,-1], [ 0, 1, 0]],
    [[-1,-1, 1],[-1,-1,-1],[ 1,-1,-1],[ 1,-1, 1], [ 0,-1, 0]],
    [[-1,-1, 1],[ 1,-1, 1],[ 1, 1, 1],[-1, 1, 1], [ 0, 0, 1]],
    [[ 1,-1,-1],[-1,-1,-1],[-1, 1,-1],[ 1, 1,-1], [ 0, 0,-1]]
  ];
  for (var k = 0; k < 6; k++) {
    var base = k * 4, nr = f[k][4];
    for (var v = 0; v < 4; v++) {
      p.push(f[k][v][0]/2, f[k][v][1]/2, f[k][v][2]/2);
      n.push(nr[0], nr[1], nr[2]);
    }
    i.push(base, base+1, base+2, base, base+2, base+3);
  }
  return meshOf(p, n, i);
};

/* UsdGeomSphere: `radius`, default 1. */
Geo.sphere = function () {
  var p = [], n = [], i = [], SEG = 32, RING = 20;
  for (var y = 0; y <= RING; y++) {
    var v = y / RING, phi = v * Math.PI;
    for (var x = 0; x <= SEG; x++) {
      var u = x / SEG, th = u * Math.PI * 2;
      var nx = Math.sin(phi) * Math.cos(th), ny = Math.cos(phi), nz = Math.sin(phi) * Math.sin(th);
      p.push(nx, ny, nz); n.push(nx, ny, nz);
    }
  }
  for (y = 0; y < RING; y++) for (x = 0; x < SEG; x++) {
    var a = y * (SEG+1) + x, b = a + SEG + 1;
    i.push(a, b, a+1, b, b+1, a+1);
  }
  return meshOf(p, n, i);
};

/* UsdGeomCylinder: `radius`, `height`, `axis`. We author axis="Y" so the
   default pose stands up in a Y-up stage. */
Geo.cylinder = function () {
  var p = [], n = [], i = [], SEG = 40, h = 0.5;
  for (var s = 0; s <= SEG; s++) {
    var th = s / SEG * Math.PI * 2, cx = Math.cos(th), cz = Math.sin(th);
    p.push(cx, -h, cz); n.push(cx, 0, cz);
    p.push(cx,  h, cz); n.push(cx, 0, cz);
  }
  for (s = 0; s < SEG; s++) {
    var a = s * 2;
    i.push(a, a+1, a+2, a+1, a+3, a+2);
  }
  var capTop = p.length / 3;
  p.push(0, h, 0); n.push(0, 1, 0);
  for (s = 0; s <= SEG; s++) { th = s/SEG*Math.PI*2; p.push(Math.cos(th), h, Math.sin(th)); n.push(0,1,0); }
  for (s = 0; s < SEG; s++) i.push(capTop, capTop+1+s, capTop+2+s);
  var capBot = p.length / 3;
  p.push(0, -h, 0); n.push(0, -1, 0);
  for (s = 0; s <= SEG; s++) { th = s/SEG*Math.PI*2; p.push(Math.cos(th), -h, Math.sin(th)); n.push(0,-1,0); }
  for (s = 0; s < SEG; s++) i.push(capBot, capBot+2+s, capBot+1+s);
  return meshOf(p, n, i);
};

/* UsdGeomCone: `radius`, `height`, axis Y. */
Geo.cone = function () {
  var p = [], n = [], i = [], SEG = 40, h = 0.5;
  var slope = 1 / Math.sqrt(1 + 1);          /* radius 1, height 1 => 45 degrees */
  for (var s = 0; s <= SEG; s++) {
    var th = s / SEG * Math.PI * 2, cx = Math.cos(th), cz = Math.sin(th);
    var nx = cx * slope, ny = slope, nz = cz * slope;
    p.push(cx, -h, cz);  n.push(nx, ny, nz);
    p.push(0,   h, 0);   n.push(nx, ny, nz);
  }
  for (s = 0; s < SEG; s++) { var a = s*2; i.push(a, a+1, a+2); }
  var cap = p.length / 3;
  p.push(0, -h, 0); n.push(0, -1, 0);
  for (s = 0; s <= SEG; s++) { th = s/SEG*Math.PI*2; p.push(Math.cos(th), -h, Math.sin(th)); n.push(0,-1,0); }
  for (s = 0; s < SEG; s++) i.push(cap, cap+2+s, cap+1+s);
  return meshOf(p, n, i);
};

/* UsdGeomCapsule: a cylinder of `height` with a hemisphere of `radius` on
   each end, so the total extent is height + 2*radius. */
Geo.capsule = function () {
  var p = [], n = [], i = [], SEG = 32, RING = 12, h = 0.5;
  function hemi(sign, yOff) {
    var start = p.length / 3;
    for (var y = 0; y <= RING; y++) {
      var phi = y / RING * Math.PI / 2;
      for (var x = 0; x <= SEG; x++) {
        var th = x / SEG * Math.PI * 2;
        var nx = Math.cos(phi) * Math.cos(th), ny = Math.sin(phi) * sign, nz = Math.cos(phi) * Math.sin(th);
        p.push(nx, ny + yOff, nz); n.push(nx, ny, nz);
      }
    }
    for (y = 0; y < RING; y++) for (x = 0; x < SEG; x++) {
      var a = start + y*(SEG+1) + x, b = a + SEG + 1;
      if (sign > 0) i.push(a, a+1, b, b, a+1, b+1);
      else          i.push(a, b, a+1, b, b+1, a+1);
    }
  }
  hemi(1, h); hemi(-1, -h);
  var cyl = p.length / 3;
  for (var s = 0; s <= SEG; s++) {
    var th = s/SEG*Math.PI*2, cx = Math.cos(th), cz = Math.sin(th);
    p.push(cx, -h, cz); n.push(cx, 0, cz);
    p.push(cx,  h, cz); n.push(cx, 0, cz);
  }
  for (s = 0; s < SEG; s++) { var a2 = cyl + s*2; i.push(a2, a2+1, a2+2, a2+1, a2+3, a2+2); }
  return meshOf(p, n, i);
};

/* UsdGeomMesh: hand-authored points and faces. These are the prims whose
   `points` array the property panel can show in full. */
Geo.meshPlane = function () {
  return meshOf([-1,0,-1, 1,0,-1, 1,0,1, -1,0,1], [0,1,0, 0,1,0, 0,1,0, 0,1,0], [0,2,1, 0,3,2]);
};

Geo.meshPyramid = function () {
  var pts = [[-1,0,-1],[1,0,-1],[1,0,1],[-1,0,1],[0,1.4,0]];
  var faces = [[0,3,2,1], [0,1,4], [1,2,4], [2,3,4], [3,0,4]];
  return fromFaces(pts, faces);
};

Geo.meshWedge = function () {
  var pts = [[-1,0,-1],[1,0,-1],[1,0,1],[-1,0,1],[-1,1.2,-1],[1,1.2,-1]];
  var faces = [[0,3,2,1], [0,1,5,4], [1,2,5], [3,0,4], [2,3,4,5]];
  return fromFaces(pts, faces);
};

/* Faceted build: one flat normal per face, vertices duplicated per face —
   the same thing usdview does when a mesh has no authored normals and
   subdivisionScheme is none. */
function fromFaces(pts, faces) {
  var p = [], n = [], i = [];
  for (var f = 0; f < faces.length; f++) {
    var face = faces[f], base = p.length / 3;
    var e1 = V3.sub(pts[face[1]], pts[face[0]]);
    var e2 = V3.sub(pts[face[2]], pts[face[0]]);
    var nr = V3.norm(V3.cross(e1, e2));
    for (var v = 0; v < face.length; v++) {
      p.push(pts[face[v]][0], pts[face[v]][1], pts[face[v]][2]);
      n.push(nr[0], nr[1], nr[2]);
    }
    for (v = 1; v < face.length - 1; v++) i.push(base, base+v, base+v+1);
  }
  return meshOf(p, n, i);
}

/* ------------------------------------------------------------- renderer --- */
var VERT_SOLID = [
  'attribute vec3 aPos; attribute vec3 aNrm;',
  'uniform mat4 uMVP, uModel, uNrmMat;',
  'varying vec3 vN; varying vec3 vP;',
  'void main(){',
  '  vN = normalize((uNrmMat * vec4(aNrm,0.0)).xyz);',
  '  vP = (uModel * vec4(aPos,1.0)).xyz;',
  '  gl_Position = uMVP * vec4(aPos,1.0);',
  '}'].join('\n');

/* Two keys and a warm bounce, matched to the page palette rather than to any
   physical light rig: the point is to read the silhouette, not to be correct. */
var FRAG_SOLID = [
  'precision mediump float;',
  'varying vec3 vN; varying vec3 vP;',
  'uniform vec3 uColor; uniform vec3 uEye; uniform float uSel; uniform float uGhost;',
  'void main(){',
  '  vec3 N = normalize(vN);',
  '  if (!gl_FrontFacing) N = -N;',
  '  vec3 key  = normalize(vec3( 0.45, 0.82, 0.36));',
  '  vec3 fill = normalize(vec3(-0.62, 0.28, -0.45));',
  '  float kd = max(dot(N, key), 0.0);',
  '  float fd = max(dot(N, fill), 0.0) * 0.34;',
  '  float sky = 0.5 + 0.5 * N.y;',
  '  vec3 amb = mix(vec3(0.13,0.13,0.15), vec3(0.34,0.33,0.30), sky);',
  '  vec3 col = uColor * (amb + kd * vec3(1.0,0.97,0.90) + fd * vec3(0.55,0.62,0.78));',
  '  vec3 V = normalize(uEye - vP);',
  '  float spec = pow(max(dot(reflect(-key, N), V), 0.0), 26.0) * 0.20;',
  '  col += vec3(spec);',
  '  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);',
  '  col += uSel * rim * vec3(1.00, 0.72, 0.22) * 0.85;',
  '  col = pow(clamp(col, 0.0, 1.0), vec3(0.4545));',
  '  gl_FragColor = vec4(col, uGhost);',
  '}'].join('\n');

var VERT_FLAT = [
  'attribute vec3 aPos; attribute vec3 aCol;',
  'uniform mat4 uMVP; uniform float uUseAttr;',
  'varying vec3 vC;',
  'void main(){ vC = aCol; gl_Position = uMVP * vec4(aPos,1.0); }'].join('\n');

var FRAG_FLAT = [
  'precision mediump float;',
  'varying vec3 vC;',
  'uniform vec3 uColor; uniform float uUseAttr; uniform float uAlpha;',
  'void main(){ gl_FragColor = vec4(mix(uColor, vC, uUseAttr), uAlpha); }'].join('\n');

function compile(gl, type, src) {
  var s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(s) || 'shader compile failed');
  return s;
}

function program(gl, vs, fs, attrs) {
  var p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  for (var i = 0; i < attrs.length; i++) gl.bindAttribLocation(p, i, attrs[i]);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(p) || 'program link failed');
  return p;
}

function Renderer(canvas) {
  var gl = canvas.getContext('webgl', {antialias:true, alpha:false, preserveDrawingBuffer:false})
        || canvas.getContext('experimental-webgl', {antialias:true, alpha:false});
  if (!gl) throw new Error('WebGL is not available');
  this.gl = gl;
  this.canvas = canvas;
  this.buffers = {};                                   /* geometry key -> GPU buffers */
  this.pSolid = program(gl, VERT_SOLID, FRAG_SOLID, ['aPos','aNrm']);
  this.pFlat  = program(gl, VERT_FLAT,  FRAG_FLAT,  ['aPos','aCol']);
  this.uSolid = uniforms(gl, this.pSolid, ['uMVP','uModel','uNrmMat','uColor','uEye','uSel','uGhost']);
  this.uFlat  = uniforms(gl, this.pFlat,  ['uMVP','uColor','uUseAttr','uAlpha']);
  this._grid  = null;
  this._gizmo = {};
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);
}

/* Pick ids at or above this belong to the overlay pass. The caller assigns
   ids; this is the one number both sides have to agree on. */
Renderer.OVERLAY_MIN = 900000;

function uniforms(gl, p, names) {
  var o = {};
  for (var i = 0; i < names.length; i++) o[names[i]] = gl.getUniformLocation(p, names[i]);
  return o;
}

Renderer.prototype.geometry = function (key, build) {
  var b = this.buffers[key];
  if (b) return b;
  var gl = this.gl, m = build();
  b = { pos: gl.createBuffer(), nrm: gl.createBuffer(), idx: gl.createBuffer(), count: m.idx.length,
        raw: m };
  gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); gl.bufferData(gl.ARRAY_BUFFER, m.pos, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, b.nrm); gl.bufferData(gl.ARRAY_BUFFER, m.nrm, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.idx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
  this.buffers[key] = b;
  return b;
};

Renderer.prototype.resize = function () {
  var c = this.canvas, dpr = Math.min(global.devicePixelRatio || 1, 2);
  var w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  this.gl.viewport(0, 0, c.width, c.height);
  return c.clientWidth / Math.max(1, c.clientHeight);
};

/* The infinite-looking ground grid: a metre grid, a coarser ten-metre grid,
   and the two world axes picked out in the axis colours usdview uses. */
Renderer.prototype.grid = function () {
  if (this._grid) return this._grid;
  var gl = this.gl, pos = [], col = [], N = 20, S = 1;
  function line(a, b, c) { pos.push(a[0],a[1],a[2], b[0],b[1],b[2]); col.push(c[0],c[1],c[2], c[0],c[1],c[2]); }
  for (var i = -N; i <= N; i++) {
    var minor = [0.235,0.227,0.212], major = [0.318,0.302,0.275];
    var c = (i % 5 === 0) ? major : minor;
    if (i !== 0) {
      line([i*S,0,-N*S], [i*S,0,N*S], c);
      line([-N*S,0,i*S], [N*S,0,i*S], c);
    }
  }
  line([-N*S,0,0], [N*S,0,0], [0.62,0.24,0.24]);        /* X */
  line([0,0,-N*S], [0,0,N*S], [0.26,0.42,0.62]);        /* Z */
  var b = { pos: gl.createBuffer(), col: gl.createBuffer(), count: pos.length / 3 };
  gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, b.col); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(col), gl.STATIC_DRAW);
  this._grid = b;
  return b;
};

Renderer.prototype._bindSolid = function (buf) {
  var gl = this.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf.pos); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf.nrm); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.idx);
};

/*  draw(scene) — scene is
    { view, proj, eye, items:[{key, build, matrix, colour, selected, ghost}],
      lines:[{pos:Float32Array, colour, alpha, width}], showGrid } */
Renderer.prototype.draw = function (scene) {
  var gl = this.gl, self = this;
  var vp = M4.mul(scene.proj, scene.view);

  gl.clearColor(0.106, 0.102, 0.098, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  if (scene.showGrid) {
    var g = this.grid();
    gl.useProgram(this.pFlat);
    gl.uniformMatrix4fv(this.uFlat.uMVP, false, vp);
    gl.uniform1f(this.uFlat.uUseAttr, 1);
    gl.uniform1f(this.uFlat.uAlpha, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.pos); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.col); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0);
    gl.drawArrays(gl.LINES, 0, g.count);
    gl.disableVertexAttribArray(1);
  }

  gl.useProgram(this.pSolid);
  gl.uniform3fv(this.uSolid.uEye, scene.eye);
  var deferred = [];
  scene.items.forEach(function (it) {
    if (it.ghost < 1) { deferred.push(it); return; }
    self._drawItem(it, vp);
  });
  /* Ghosted prims — the ones whose defining layer is muted — are drawn last
     and blended, so a muted layer reads as "still authored, not composed". */
  if (deferred.length) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    deferred.forEach(function (it) { self._drawItem(it, vp); });
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  if (scene.lines && scene.lines.length) {
    gl.useProgram(this.pFlat);
    gl.uniform1f(this.uFlat.uUseAttr, 0);
    gl.uniformMatrix4fv(this.uFlat.uMVP, false, vp);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    scene.lines.forEach(function (ln) {
      if (ln.onTop) gl.clear(gl.DEPTH_BUFFER_BIT);
      if (!ln._buf) { ln._buf = gl.createBuffer(); }
      gl.bindBuffer(gl.ARRAY_BUFFER, ln._buf);
      gl.bufferData(gl.ARRAY_BUFFER, ln.pos, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
      gl.disableVertexAttribArray(1);
      gl.uniform3fv(self.uFlat.uColor, ln.colour);
      gl.uniform1f(self.uFlat.uAlpha, ln.alpha === undefined ? 1 : ln.alpha);
      gl.lineWidth(ln.width || 1);
      gl.drawArrays(gl.LINES, 0, ln.pos.length / 3);
    });
    gl.disable(gl.BLEND);
  }

  /* The manipulator is drawn into a cleared depth buffer so it is never
     buried inside the prim it is manipulating — same as every DCC. */
  if (scene.overlay && scene.overlay.length) {
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.pSolid);
    gl.uniform3fv(this.uSolid.uEye, scene.eye);
    scene.overlay.forEach(function (it) { self._drawItem(it, vp); });
  }
};

Renderer.prototype._drawItem = function (it, vp) {
  var gl = this.gl;
  var buf = this.geometry(it.key, it.build);
  this._bindSolid(buf);
  gl.uniformMatrix4fv(this.uSolid.uMVP, false, M4.mul(vp, it.matrix));
  gl.uniformMatrix4fv(this.uSolid.uModel, false, it.matrix);
  gl.uniformMatrix4fv(this.uSolid.uNrmMat, false, M4.normalMat(it.matrix));
  gl.uniform3fv(this.uSolid.uColor, it.colour);
  gl.uniform1f(this.uSolid.uSel, it.selected ? 1 : 0);
  gl.uniform1f(this.uSolid.uGhost, it.ghost === undefined ? 1 : it.ghost);
  gl.drawElements(gl.TRIANGLES, buf.count, gl.UNSIGNED_SHORT, 0);
};

/* ------------------------------------------------------------------ pick ---
   One flat colour per pickable, rendered into an offscreen buffer and read
   back. It costs a frame but it is exact — no ray/primitive maths to get
   subtly wrong on a scaled prim. */
Renderer.prototype.pick = function (scene, px, py, slack) {
  var gl = this.gl, c = this.canvas;
  var dpr = Math.min(global.devicePixelRatio || 1, 2);
  var x = Math.round(px * dpr), y = Math.round((c.clientHeight - py) * dpr);
  if (x < 0 || y < 0 || x >= c.width || y >= c.height) return 0;
  /* A manipulator shaft is two or three pixels wide. Requiring an exact hit
     would make it unusable, so the caller can ask for a search radius; the
     nearest overlay id inside it wins, and a prim only wins dead centre. */
  var R = Math.max(0, Math.round((slack || 0) * dpr));

  if (!this._fbo || this._fw !== c.width || this._fh !== c.height) {
    if (this._fbo) { gl.deleteFramebuffer(this._fbo); gl.deleteTexture(this._ftex); gl.deleteRenderbuffer(this._frb); }
    this._fbo = gl.createFramebuffer(); this._ftex = gl.createTexture(); this._frb = gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D, this._ftex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, c.width, c.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this._frb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, c.width, c.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this._fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this._ftex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this._frb);
    this._fw = c.width; this._fh = c.height;
  } else {
    gl.bindFramebuffer(gl.FRAMEBUFFER, this._fbo);
  }

  var vp = M4.mul(scene.proj, scene.view), self = this;
  gl.viewport(0, 0, c.width, c.height);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(this.pFlat);
  gl.uniform1f(this.uFlat.uUseAttr, 0);
  gl.uniform1f(this.uFlat.uAlpha, 1);

  function pass(items) {
    items.forEach(function (it) {
      if (!it.pickId) return;
      var buf = self.geometry(it.key, it.build);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf.pos);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
      gl.disableVertexAttribArray(1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.idx);
      gl.uniformMatrix4fv(self.uFlat.uMVP, false, M4.mul(vp, it.matrix));
      var id = it.pickId;
      gl.uniform3f(self.uFlat.uColor, (id & 255)/255, ((id >> 8) & 255)/255, ((id >> 16) & 255)/255);
      gl.drawElements(gl.TRIANGLES, buf.count, gl.UNSIGNED_SHORT, 0);
    });
  }
  pass(scene.items);
  if (scene.overlay && scene.overlay.length) { gl.clear(gl.DEPTH_BUFFER_BIT); pass(scene.overlay); }

  var x0 = Math.max(0, x - R), y0 = Math.max(0, y - R);
  var w = Math.min(c.width, x + R + 1) - x0, h = Math.min(c.height, y + R + 1) - y0;
  var buf = new Uint8Array(w * h * 4);
  gl.readPixels(x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, c.width, c.height);

  function at(ix, iy) {
    var i = ((iy - y0) * w + (ix - x0)) * 4;
    return buf[i] | (buf[i+1] << 8) | (buf[i+2] << 16);
  }
  var centre = at(x, y);
  if (!R) return centre;
  for (var r = 0; r <= R; r++) {
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      var ix = x + dx, iy = y + dy;
      if (ix < x0 || iy < y0 || ix >= x0 + w || iy >= y0 + h) continue;
      var id = at(ix, iy);
      if (id >= Renderer.OVERLAY_MIN) return id;
    }
  }
  return centre;
};

/* -------------------------------------------------------------- gizmo geo ---
   Built once in unit space; the app scales the whole manipulator by distance
   so it keeps a constant size on screen, which is what every DCC does. */
Geo.arrowShaft = function () { return tube(0.021, 0.72, 0.0); };
Geo.arrowHead  = function () { return coneAt(0.068, 0.19, 0.70); };
Geo.ringSeg    = function () { return torus(0.62, 0.017); };
Geo.boxHandle  = function () { var m = Geo.cube(); return m; };
Geo.planeQuad  = function () {
  return meshOf([0.18,0,0.18, 0.42,0,0.18, 0.42,0,0.42, 0.18,0,0.42],
                [0,1,0, 0,1,0, 0,1,0, 0,1,0], [0,2,1, 0,3,2, 0,1,2, 0,2,3]);
};

function tube(r, h, y0) {
  var p = [], n = [], i = [], SEG = 12;
  for (var s = 0; s <= SEG; s++) {
    var th = s/SEG*Math.PI*2, cx = Math.cos(th), cz = Math.sin(th);
    p.push(cx*r, y0, cz*r); n.push(cx,0,cz);
    p.push(cx*r, y0+h, cz*r); n.push(cx,0,cz);
  }
  for (s = 0; s < SEG; s++) { var a = s*2; i.push(a,a+1,a+2, a+1,a+3,a+2); }
  return meshOf(p, n, i);
}

function coneAt(r, h, y0) {
  var p = [], n = [], i = [], SEG = 14;
  for (var s = 0; s <= SEG; s++) {
    var th = s/SEG*Math.PI*2, cx = Math.cos(th), cz = Math.sin(th);
    p.push(cx*r, y0, cz*r); n.push(cx,0.4,cz);
    p.push(0, y0+h, 0);     n.push(cx,0.4,cz);
  }
  for (s = 0; s < SEG; s++) { var a = s*2; i.push(a,a+1,a+2); }
  var cap = p.length/3;
  p.push(0,y0,0); n.push(0,-1,0);
  for (s = 0; s <= SEG; s++) { var t2 = s/SEG*Math.PI*2; p.push(Math.cos(t2)*r, y0, Math.sin(t2)*r); n.push(0,-1,0); }
  for (s = 0; s < SEG; s++) i.push(cap, cap+2+s, cap+1+s);
  return meshOf(p, n, i);
}

function torus(R, r) {
  var p = [], n = [], i = [], MAJ = 48, MIN = 8;
  for (var a = 0; a <= MAJ; a++) {
    var u = a/MAJ*Math.PI*2, cu = Math.cos(u), su = Math.sin(u);
    for (var b = 0; b <= MIN; b++) {
      var v = b/MIN*Math.PI*2, cv = Math.cos(v), sv = Math.sin(v);
      p.push((R + r*cv)*cu, r*sv, (R + r*cv)*su);
      n.push(cv*cu, sv, cv*su);
    }
  }
  for (a = 0; a < MAJ; a++) for (b = 0; b < MIN; b++) {
    var q = a*(MIN+1)+b, w = q+MIN+1;
    i.push(q, w, q+1, w, w+1, q+1);
  }
  return meshOf(p, n, i);
}

global.SandboxGL = { M4: M4, V3: V3, Geo: Geo, Renderer: Renderer };

}(window));
