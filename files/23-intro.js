/* ============================================================================
   Intro — the opening sequence for "First Steps in OpenUSD"
   ----------------------------------------------------------------------------
   Plain JS. No modules, no imports, no network, no libraries. Works from file://.

   WHAT THIS IS
   ------------
   The site's identity resolves on a black field with a shader running behind it,
   then the field turns to paper and hands the page over. Once per tab, about
   three seconds, and then every trace of it is gone from the DOM.

   WHY THERE IS NO THREE.JS HERE
   -----------------------------
   The effect came from a Three.js component, but Three was doing exactly one
   job in it: putting a quad in front of the camera so a fragment shader could
   run per pixel. That is ~40 lines of raw WebGL — a full-screen triangle, two
   compiled shaders, two uniforms. Vendoring ~600KB of engine (with no bundler
   on this site) to draw three vertices would have been the single heaviest
   asset on the page. So: raw GL. The fragment shader source below is
   byte-identical to the original, and the vertex shader keeps the attribute
   name `position` so its one line is untouched too — Three declares that
   attribute for you, here it is declared explicitly and nothing else changes.

   THE THREE WAYS OUT  (all of them must work; see 23-intro.css header)
   --------------------------------------------------------------------
   1. prefers-reduced-motion: reduce  — no canvas, no shader, no rAF, no timers.
      The overlay is removed on the first line of work. CSS hides it too, so the
      guarantee holds even if this file never runs.
   2. No WebGL (blocked, blacklisted driver, context creation fails, context
      lost mid-run) — the same removal path. An animation nobody asked for must
      never be able to trap someone behind a black rectangle.
   3. Any interaction at all — click, key, wheel, touch, scroll — fast-forwards
      to the hand-off. Intent to use the site always outranks the intro.

   ONCE PER TAB
   ------------
   sessionStorage, not localStorage: a returning visitor tomorrow gets the
   sequence again (it is the front door), but the same tab never repeats it.
   The flag is written the moment we commit to playing, so a reload halfway
   through does not restart it. The site swaps views in place rather than
   navigating, so internal navigation never re-enters this file anyway — the
   flag is there for reloads and for restored tabs.
   ============================================================================ */

(function (global, doc) {
  'use strict';

  var KEY = 'fsu:intro:v1';

  var root = doc.getElementById('intro');
  if (!root) return;                       /* markup absent — nothing to do */

  /* ---------------------------------------------------------------- guards --- */

  function reduced() {
    try {
      return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }
  function seen() {
    try { return global.sessionStorage && global.sessionStorage.getItem(KEY) === '1'; }
    catch (e) { return false; }            /* private mode / disabled storage: just play */
  }
  function markSeen() {
    try { global.sessionStorage && global.sessionStorage.setItem(KEY, '1'); } catch (e) {}
  }

  /* Remove the overlay outright, with no animation and no side effects. Used by
     every bail-out path. Safe to call twice. */
  function drop() {
    root.className = 'intro is-skip';
    if (root.parentNode) root.parentNode.removeChild(root);
  }

  if (reduced() || seen()) { drop(); return; }

  /* ---------------------------------------------------------------- shaders --- */

  /* Three.js injects this attribute declaration; that is the only difference
     between the line below and the vertex shader as written. */
  var VERT =
    'attribute vec3 position;\n' +
    'void main(){ gl_Position = vec4(position,1.0); }';

  /* DO NOT EDIT — preserved exactly as authored. */
  var FRAG = [
    '#define TWO_PI 6.2831853072',
    '#define PI 3.14159265359',
    'precision highp float;',
    'uniform vec2 resolution;',
    'uniform float time;',
    'void main(void) {',
    '  vec2 uv = (gl_FragCoord.xy * 2.0 - resolution.xy) / min(resolution.x, resolution.y);',
    '  float t = time*0.05;',
    '  float lineWidth = 0.002;',
    '  vec3 color = vec3(0.0);',
    '  for(int j = 0; j < 3; j++){',
    '    for(int i=0; i < 5; i++){',
    '      color[j] += lineWidth*float(i*i) / abs(fract(t - 0.01*float(j)+float(i)*0.01)*5.0 - length(uv) + mod(uv.x+uv.y, 0.2));',
    '    }',
    '  }',
    '  gl_FragColor = vec4(color[0],color[1],color[2],1.0);',
    '}'
  ].join('\n');

  /* ------------------------------------------------------------------- state --- */

  var canvas = null, gl = null, prog = null, vs = null, fs = null, buf = null;
  var uRes = null, uTime = null, raf = 0, t0 = 0;
  var timers = [];
  var done = false, playing = false;

  function later(fn, ms) { timers.push(global.setTimeout(fn, ms)); }
  function clearTimers() {
    for (var i = 0; i < timers.length; i++) global.clearTimeout(timers[i]);
    timers.length = 0;
  }

  /* ---------------------------------------------------------------- webgl --- */

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
    return s;
  }

  /* Returns true only if there is a live program ready to draw. Every failure
     here is a silent, total bail-out — never a half-built overlay. */
  function initGL() {
    canvas = doc.createElement('canvas');
    canvas.className = 'intro-gl';
    canvas.setAttribute('aria-hidden', 'true');

    var opts = { alpha: false, depth: false, stencil: false, antialias: false,
                 preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: false };
    try {
      gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    } catch (e) { gl = null; }
    if (!gl) return false;

    vs = compile(gl.VERTEX_SHADER, VERT);
    fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return false;

    prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'position');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);

    /* One oversized triangle rather than two quad triangles: same coverage,
       no diagonal seam, three vertices instead of six. */
    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1, 0,
       3, -1, 0,
      -1,  3, 0
    ]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    uRes  = gl.getUniformLocation(prog, 'resolution');
    uTime = gl.getUniformLocation(prog, 'time');

    canvas.addEventListener('webglcontextlost', onLost, false);
    return true;
  }

  function onLost(e) {
    if (e && e.preventDefault) e.preventDefault();
    /* Nothing to recover to — the intro is disposable by design. Get out. */
    skip();
  }

  /* The drawing buffer is sized in device pixels, capped at 2x: the shader is
     a per-pixel loop and a 3x retina full-screen pass is pure waste for three
     seconds of decoration. */
  function resize() {
    if (!gl || !canvas) return;
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round((global.innerWidth  || 1) * dpr));
    var h = Math.max(1, Math.round((global.innerHeight || 1) * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    if (uRes) gl.uniform2f(uRes, w, h);
  }

  function frame(now) {
    if (done || !gl) return;
    raf = global.requestAnimationFrame(frame);
    resize();
    if (uTime) gl.uniform1f(uTime, (now - t0) / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* ---------------------------------------------------------------- teardown --- */

  function releaseGL() {
    if (raf) { global.cancelAnimationFrame(raf); raf = 0; }
    if (canvas) canvas.removeEventListener('webglcontextlost', onLost, false);
    if (gl) {
      try {
        if (buf)  gl.deleteBuffer(buf);
        if (prog) { if (vs) gl.detachShader(prog, vs); if (fs) gl.detachShader(prog, fs); }
        if (vs)   gl.deleteShader(vs);
        if (fs)   gl.deleteShader(fs);
        if (prog) gl.deleteProgram(prog);
        var lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      } catch (e) {}
    }
    buf = prog = vs = fs = gl = null;
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas = null;
  }

  var EVENTS = ['pointerdown', 'mousedown', 'touchstart', 'keydown', 'wheel', 'scroll'];
  function bind(on) {
    var m = on ? 'addEventListener' : 'removeEventListener';
    for (var i = 0; i < EVENTS.length; i++) {
      global[m](EVENTS[i], skip, { passive: true, capture: true });
    }
    global[m]('resize', resize, false);
  }

  function destroy() {
    if (done) return;
    done = true;
    clearTimers();
    bind(false);
    releaseGL();
    if (root.parentNode) root.parentNode.removeChild(root);
  }

  /* The reader interrupted. Do not cut — run the same hand-off, compressed, so
     it reads as "yes, understood" rather than as a glitch. */
  function skip() {
    /* Once the hand-off has begun the overlay is already leaving on its own
       schedule; interrupting it there would replace a smooth exit with a cut. */
    if (done || !playing) return;
    playing = false;
    clearTimers();
    bind(false);
    root.classList.add('is-fast', 'is-hand');
    later(function () { root.classList.add('is-out'); }, 140);
    later(destroy, 360);
  }

  /* ---------------------------------------------------------------- sequence --- */

  /*  0ms     shader up, mark draws, wordmark rises, strapline settles
      1950ms  hand-off: black -> --paper while shader and logo leave
      2470ms  the paper overlay fades over an already-paper page
      2970ms  gone: rAF cancelled, GL objects deleted, nodes removed          */
  function play() {
    playing = true;
    markSeen();
    root.classList.add('is-js');
    root.insertBefore(canvas, root.firstChild);

    t0 = (global.performance && global.performance.now) ? global.performance.now() : Date.now();
    resize();
    raf = global.requestAnimationFrame(frame);

    bind(true);
    /* next frame, so the entrance keyframes start from their `from` state
       rather than being collapsed into the same style recalculation */
    global.requestAnimationFrame(function () { root.classList.add('is-play'); });

    later(function () {
      playing = false;
      bind(false);                       /* past the point where skipping helps */
      root.classList.add('is-hand');
    }, 1950);
    later(function () { root.classList.add('is-out'); }, 2470);
    later(destroy, 2970);
  }

  /* Anything unexpected during setup is treated as "no intro today". The page
     is the product; this is not. */
  try {
    if (!initGL()) { releaseGL(); drop(); return; }
    play();
  } catch (err) {
    try { releaseGL(); } catch (e) {}
    drop();
  }

}(window, document));
