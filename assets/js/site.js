// OpenUSD Portal — site JS (theme, copy, filters, widgets, v12 Composer UI)
(function () {
  var root = document.documentElement;
  if (localStorage.getItem("theme") === "light") root.classList.add("light");

  document.querySelectorAll(".theme-toggle").forEach(function (btn) {
    if (root.classList.contains("light")) btn.textContent = "Dark";
    btn.addEventListener("click", function () {
      root.classList.toggle("light");
      var light = root.classList.contains("light");
      localStorage.setItem("theme", light ? "light" : "dark");
      btn.textContent = light ? "Dark" : "Light";
    });
  });

  document.querySelectorAll(".code .copy").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var pre = btn.closest(".code").querySelector("pre");
      if (pre && navigator.clipboard) navigator.clipboard.writeText(pre.innerText);
      var prev = btn.textContent; btn.textContent = "Copied";
      setTimeout(function () { btn.textContent = prev; }, 1200);
    });
  });

  var ids = ["levelFilter", "typeFilter", "areaFilter", "featFilter", "topicSearch"], ctl = {};
  ids.forEach(function (i) { ctl[i] = document.getElementById(i); });
  var items = Array.prototype.slice.call(document.querySelectorAll(".filter-item"));
  if (items.length) {
    var count = document.getElementById("topicCount");
    var apply = function () {
      var l = ctl.levelFilter ? ctl.levelFilter.value : "", t = ctl.typeFilter ? ctl.typeFilter.value : "",
          a = ctl.areaFilter ? ctl.areaFilter.value : "", fv = ctl.featFilter ? ctl.featFilter.value : "",
          q = (ctl.topicSearch ? ctl.topicSearch.value : "").toLowerCase(), shown = 0;
      items.forEach(function (i) {
        var ok = (!l || i.getAttribute("data-level") === l) && (!t || i.getAttribute("data-type") === t) &&
                 (!a || i.getAttribute("data-area") === a) && (!fv || (i.getAttribute("data-feat") || "").indexOf(fv) !== -1) &&
                 (!q || i.innerText.toLowerCase().indexOf(q) !== -1);
        i.style.display = ok ? "" : "none"; if (ok) shown++;
      });
      if (count) count.textContent = shown;
    };
    ids.forEach(function (i) { if (ctl[i]) ctl[i].addEventListener("input", apply); });
    apply();
  }

  document.querySelectorAll(".tabs").forEach(function (tabs) {
    var btns = tabs.querySelectorAll(".tab-btn"), panels = tabs.querySelectorAll(".tab-panel");
    btns.forEach(function (btn, idx) {
      btn.addEventListener("click", function () {
        btns.forEach(function (b) { b.setAttribute("aria-selected", "false"); });
        panels.forEach(function (p) { p.hidden = true; });
        btn.setAttribute("aria-selected", "true"); if (panels[idx]) panels[idx].hidden = false;
      });
    });
  });

  document.querySelectorAll(".kcheck").forEach(function (kc) {
    kc.querySelectorAll(".opt").forEach(function (opt) {
      opt.addEventListener("click", function () {
        if (kc.classList.contains("answered")) return;
        kc.classList.add("answered");
        kc.querySelectorAll(".opt").forEach(function (o) { if (o.getAttribute("data-correct") === "1") o.classList.add("correct"); });
        if (opt.getAttribute("data-correct") !== "1") opt.classList.add("wrong");
      });
    });
  });

  document.querySelectorAll(".panel-map").forEach(function (pm) {
    var info = pm.querySelector(".pm-info"), btns = pm.querySelectorAll(".pm-btn");
    btns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        btns.forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
        btn.setAttribute("aria-pressed", "true"); if (info) info.textContent = btn.getAttribute("data-info") || "";
      });
    });
    if (btns[0]) btns[0].click();
  });

  // --- v12: interactive Composer UI (click a panel region itself) ---
  document.querySelectorAll(".composer-ui").forEach(function (cu) {
    var regions = cu.querySelectorAll(".cu-region,.cu-tab");
    var desc = cu.querySelector(".cu-desc");
    regions.forEach(function (r) {
      var act = function () {
        regions.forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
        r.setAttribute("aria-pressed", "true");
        if (desc) desc.innerHTML = '<p class="cu-dh">' + (r.getAttribute("data-title") || "") +
          '</p><p>' + (r.getAttribute("data-info") || "") + "</p>";
      };
      r.addEventListener("click", act);
    });
    if (regions[0]) regions[0].click();
  });

  // --- v11 widgets: layer stack ---
  document.querySelectorAll(".lz").forEach(function (lz) {
    var layers = Array.prototype.slice.call(lz.querySelectorAll(".lz-layer"));
    var result = lz.querySelector(".lz-result b");
    var recompute = function () {
      var winner = null;
      layers.forEach(function (l) { l.classList.remove("winner"); if (!winner && !l.classList.contains("muted")) winner = l; });
      if (winner) { winner.classList.add("winner"); if (result) result.textContent = winner.getAttribute("data-value"); }
      else if (result) result.textContent = "(no opinion)";
    };
    layers.forEach(function (l) { l.addEventListener("click", function () { l.classList.toggle("muted"); recompute(); }); });
    recompute();
  });
  document.querySelectorAll(".refp").forEach(function (rp) {
    var box = rp.querySelector(".refp-box"), btn = rp.querySelector(".btn-mini");
    if (!box || !btn) return;
    var loaded = box.classList.contains("loaded");
    var sync = function () { box.classList.toggle("loaded", loaded); box.textContent = loaded ? "loaded" : "unloaded"; btn.textContent = loaded ? "Unload payload" : "Load payload"; };
    btn.addEventListener("click", function () { loaded = !loaded; sync(); }); sync();
  });
  document.querySelectorAll(".vswitch").forEach(function (vs) {
    var btns = vs.querySelectorAll(".vbtn"), sw = vs.querySelector(".vswatch"), desc = vs.querySelector(".vdesc");
    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        btns.forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
        b.setAttribute("aria-pressed", "true");
        if (sw) sw.style.background = b.getAttribute("data-color"); if (desc) desc.textContent = b.getAttribute("data-desc");
      });
    });
    if (btns[0]) btns[0].click();
  });
  document.querySelectorAll(".ptree").forEach(function (pt) {
    var nodes = pt.querySelectorAll(".pnode"), panel = pt.querySelector(".ptree-props");
    nodes.forEach(function (n) {
      n.addEventListener("click", function () {
        nodes.forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
        n.setAttribute("aria-pressed", "true");
        if (!panel) return;
        var props = (n.getAttribute("data-props") || "").split("|").filter(Boolean);
        panel.innerHTML = '<p class="ph">' + (n.getAttribute("data-path") || "") + " · " + (n.getAttribute("data-type") || "") +
          '</p><ul>' + props.map(function (p) { return "<li>" + p + "</li>"; }).join("") + "</ul>";
      });
    });
    if (nodes[0]) nodes[0].click();
  });
  document.querySelectorAll(".dtree").forEach(function (dt) {
    var opts = dt.querySelectorAll(".opt"), results = dt.querySelectorAll(".dt-result");
    opts.forEach(function (o) {
      o.addEventListener("click", function () {
        dt.classList.add("answered"); opts.forEach(function (x) { x.classList.remove("correct"); }); o.classList.add("correct");
        results.forEach(function (r) { r.classList.toggle("show", r.getAttribute("data-i") === o.getAttribute("data-i")); });
      });
    });
  });

  var onpage = document.querySelector(".on-page");
  if (onpage && "IntersectionObserver" in window) {
    var links = {};
    onpage.querySelectorAll('a[href^="#"]').forEach(function (a) { links[a.getAttribute("href").slice(1)] = a; });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          Object.keys(links).forEach(function (k) { links[k].removeAttribute("aria-current"); });
          var a = links[e.target.id]; if (a) a.setAttribute("aria-current", "true");
        }
      });
    }, { rootMargin: "0px 0px -75% 0px" });
    document.querySelectorAll(".prose h2[id]").forEach(function (h) { spy.observe(h); });
  }

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduce && "IntersectionObserver" in window) {
    root.classList.add("js-anim");
    var sel = "figure.diagram,.diagram-with-explainer,.compare-grid,.concept-grid,.two-up,.three-up," +
              ".split-panel,.workflow-strip,.big-idea-layout,.code-with-notes,.kcheck,.widget,.scenario,.composer-ui";
    var targets = Array.prototype.slice.call(document.querySelectorAll(sel));
    targets.forEach(function (el) { el.classList.add("reveal"); });
    var io = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); obs.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -40px 0px" });
    targets.forEach(function (el) { io.observe(el); });
  }
})();

// --- v13: large inline-SVG Composer UI (transparent hotspot buttons) ---
(function () {
  function initCU13() {
    document.querySelectorAll(".composer-ui13").forEach(function (cu) {
      var hots = cu.querySelectorAll(".cu13-hot");
      var desc = cu.querySelector(".cu13-desc");
      hots.forEach(function (r) {
        var act = function () {
          hots.forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
          r.setAttribute("aria-pressed", "true");
          if (desc) desc.innerHTML = '<p class="cu-dh">' + (r.getAttribute("data-title") || "") +
            '</p><p>' + (r.getAttribute("data-info") || "") + "</p>";
        };
        r.addEventListener("click", act);
      });
      if (hots[0]) hots[0].click();
    });
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", initCU13);
  else initCU13();
})();
