# -*- coding: utf-8 -*-
"""v13 rendering layer (fresh file — mount-safe).

Two changes over v12, both responding to the latest feedback:

1.  **Large 16:9 interactive Composer UI.** The `composerui` block now renders the
    big `composer-screen.svg` INLINE (not an <img>), full content width, with
    transparent, absolutely-positioned <button> hotspots placed over each panel
    region using the percentage geometry shared with `gen_composer.py`
    (REGIONS_PCT). Clicking a region highlights it and updates an aria-live
    description. Keyboard-accessible (native buttons, focus ring, aria-pressed)
    with a <details> text fallback. Six panel regions + three Stage tabs.

2.  **Right-rail wide lesson layout.** `build_lesson_v13` keeps the comfortable
    reading measure for prose but, on screens wider than ~1100px, pairs the main
    column with a sticky right rail carrying real learning content: the
    page-specific visual summary (the lesson's diagram), an on-page mini-nav, and
    the takeaways. The right side is no longer empty. Stacks cleanly on mobile
    (rail flows below the prose; the on-page nav stays accessible).
"""
import os, re
import build_v4 as b
import v8_render
import v12_render

V13_DIR = os.path.dirname(os.path.abspath(__file__))
_SVG_PATH = os.path.join(V13_DIR, "assets", "diagrams", "composer-screen.svg")


# --- region geometry (left%, top%, width%, height%) — keep in sync with
# gen_composer.py's printed REGIONS_PCT. (x/16, y/9, w/16, h/9.) ---
REGIONS_PCT = {
    "menu":    (0.5,   0.889, 99.0,  5.111),
    "tool":    (0.5,   6.667,  3.375, 66.667),
    "view":    (4.25,  6.667, 58.5,  62.222),
    "content": (4.25, 69.556, 58.5,  29.556),
    "stage":   (63.125, 6.667, 36.375, 33.333),
    "prop":    (63.125, 40.667, 36.375, 58.444),
}
# Stage-panel tabs sit on top of the stage region (higher z-index).
TABS_PCT = {
    "tab-stage":  (63.4, 6.444,  6.0, 4.2),
    "tab-layer":  (72.5, 6.444,  5.6, 4.2),
    "tab-render": (81.9, 6.444, 10.6, 4.2),
}

_DESC = {
    "menu":    ("Menu bar", "File, Edit, Create, Window, Layout, and Help menus. The top-right shows Cache Status (the Nucleus cache) and Live Sync Status (your live connection to Nucleus)."),
    "tool":    ("Toolbar", "The transform tools: Select, Move, Rotate, Scale, and Snap (Global or Local). The selection-mode toggle switches between selecting by type (deepest prim) and by model kind (the whole asset). Paint lives here too."),
    "view":    ("Viewport", "The RTX-rendered 3D view of your stage — what the scene actually looks like, in real time. Pick the active camera (e.g. LongView) and renderer (RTX Interactive or Path Tracing)."),
    "content": ("Content Browser", "Assets on disk and on Nucleus, plus the NVIDIA Assets browser, Asset Stores, Samples, Environments, Materials, and the Console. Drag an asset from here onto the stage to reference it in."),
    "stage":   ("Stage panel", "The prim tree: every prim on the stage with its Type and visibility, exactly like usdview. Click a prim to select it; the Property panel fills with its data."),
    "prop":    ("Property panel", "Attributes and relationships of the selected prim, grouped into Transform, Materials, and Geometry. Edits you make here are written to the current edit target."),
    "tab-stage":  ("Stage tab", "Shows the prim tree — the scenegraph of the composed stage. This is the default tab."),
    "tab-layer":  ("Layer tab", "The layer stack and the edit target: where opinions live and where your new edits will land. This is LIVRPS, visualized."),
    "tab-render": ("Render Settings tab", "Options for the active RTX renderer: real-time vs. path-traced, quality, denoising, and sampling rate."),
}


def _hot(rid, cls):
    x, y, w, h = (REGIONS_PCT.get(rid) or TABS_PCT[rid])
    title, info = _DESC[rid]
    return ('<button class="cu13-hot %s" type="button" aria-pressed="false" '
            'style="left:%.3f%%;top:%.3f%%;width:%.3f%%;height:%.3f%%" '
            'data-title="%s" data-info="%s" aria-label="%s"></button>'
            % (cls, x, y, w, h, b.esc(title), b.esc(info), b.esc(title)))


def _composer_ui13():
    try:
        svg = open(_SVG_PATH, encoding="utf-8").read()
    except OSError:
        svg = '<svg viewBox="0 0 1600 900" xmlns="http://www.w3.org/2000/svg"></svg>'
    # strip XML/encoding artifacts; keep the <svg>…</svg>
    svg = svg.strip()
    hots = "\n      ".join(
        [_hot(k, "cu13-" + k) for k in ("menu", "tool", "view", "content", "stage", "prop")]
        + [_hot(k, "cu13-tab") for k in ("tab-stage", "tab-layer", "tab-render")])
    fallback = (
        '<details class="cu13-fallback"><summary>Panel list (text view)</summary>'
        '<ul>'
        '<li><strong>Menu bar</strong> — File/Edit/Create/Window/Layout/Help + Cache &amp; Live Sync status.</li>'
        '<li><strong>Toolbar</strong> — Select, Move, Rotate, Scale, Snap; select by type vs. by model kind.</li>'
        '<li><strong>Viewport</strong> — the RTX-rendered 3D view; choose camera and renderer.</li>'
        '<li><strong>Stage / Layer / Render Settings tabs</strong> — prim tree, layer stack + edit target, RTX options.</li>'
        '<li><strong>Property panel</strong> — Transform, Materials, and Geometry of the selected prim.</li>'
        '<li><strong>Content Browser</strong> — assets on disk and Nucleus, NVIDIA Assets, Samples, Console.</li>'
        '</ul></details>')
    return (
        '<div class="composer-ui13">\n'
        '  <div class="cu13-grid">\n'
        '    <div class="cu13-frame" role="group" aria-label="USD Composer interface — click a panel to learn what it does">\n'
        '      %s\n'
        '      %s\n'
        '    </div>\n'
        '    <div class="cu13-desc" aria-live="polite" aria-label="Selected panel description"></div>\n'
        '  </div>\n'
        '  %s\n'
        '</div>' % (svg, hots, fallback))


def render_blocks_v13(blocks):
    out = []
    for blk in blocks:
        if blk[0] == "composerui":
            out.append("      " + _composer_ui13())
        else:
            out.append(v12_render.render_blocks_v12([blk]))
    return "\n\n".join(out)


# ---------------------------------------------------------------------------
# Right-rail lesson layout.  Mirrors build_lesson_v8 but moves the page diagram,
# the on-page mini-nav, and the takeaways into a sticky right rail so wide
# screens use their horizontal space.  Section blocks still render through the
# v8 dispatcher (so injected widgets + the v13 composer block work).
# ---------------------------------------------------------------------------
_esc = b.esc
_COLLAPSE = v8_render._COLLAPSE
_SUMMARY = v8_render._SUMMARY


def _fig_rail(d):
    f, alt, cap = d
    return ('<figure class="diagram rail-fig"><img src="../../assets/diagrams/%s" alt="%s">'
            '<figcaption>%s</figcaption></figure>' % (f, _esc(alt), _esc(cap)))


def build_lesson_v13(group_slug, lesson_slug, idx, total):
    key = "%s/%s" % (group_slug, lesson_slug)
    d = b.LESSONS[key]
    gtitle = b.GROUP_TITLE[group_slug]
    R = v8_render.render_blocks_v8   # the dispatcher the runner installs

    learn_li = "\n".join("          <li>%s</li>" % x for x in d["learn"])

    def pre_href(s):
        return ("../%s.html" % s) if "/" in s else ("%s.html" % s)
    pre_parts = []
    if d["prereqs"]:
        pre_parts.append("\n".join(
            '          <li><a href="%s">%s</a></li>' % (pre_href(s), _esc(t))
            for s, t in d["prereqs"]))
    elif not d.get("recommended"):
        pre_parts.append("          <li>None — start here</li>")
    if d.get("recommended"):
        pre_parts.append('          <li><strong>Recommended first</strong></li>')
        pre_parts.append("\n".join(
            '          <li><a href="%s">%s</a></li>' % (pre_href(s), _esc(t))
            for s, t in d["recommended"]))
    pre_li = "\n".join(pre_parts)

    # classify sections: collapsed (supplementary) vs visible (core)
    secs = []
    for sid, label, blocks in d["sections"]:
        collapsed = bool(_COLLAPSE.search(label))
        secs.append((sid, label, blocks, collapsed))

    # on-page mini-nav = visible sections only
    toc = "\n".join('          <li><a href="#%s">%s</a></li>' % (sid, _esc(label))
                    for sid, label, _bl, col in secs if not col)

    # prose: every section renders in the main column (NO inline diagram-host —
    # the diagram lives in the rail as the visual summary)
    prose_parts = []
    for sid, label, blocks, col in secs:
        if col:
            sm = next((lab for rx, lab in _SUMMARY if rx.search(label)), label)
            prose_parts.append(
                '      <details class="adv" id="%s"><summary>%s<span class="tag">advanced</span>'
                '</summary><div class="adv-body">%s</div></details>'
                % (sid, _esc(sm), R(blocks)))
        else:
            prose_parts.append('      <h2 id="%s">%s</h2>\n\n%s'
                               % (sid, _esc(label), R(blocks)))
    prose = "\n\n".join(prose_parts)

    take = "\n".join("          <li>%s</li>" % x for x in d["takeaways"])

    # rail pieces
    rail_fig = ("\n        " + _fig_rail(d["diagram"])) if d.get("diagram") else ""
    rail = (
        '      <aside class="lesson-rail" aria-label="Lesson summary">\n'
        '        <nav class="rail-nav" aria-label="On this page">\n'
        '          <span class="label">On this page</span>\n          <ol>\n%s\n          </ol>\n'
        '        </nav>%s\n'
        '        <div class="rail-take">\n          <span class="label">Takeaways</span>\n'
        '          <ul>\n%s\n          </ul>\n        </div>\n'
        '      </aside>' % (toc, rail_fig, take))

    # prev / next
    gi = b.FLAT.index((group_slug, lesson_slug))
    if gi > 0:
        pg, pl = b.FLAT[gi - 1]
        pd = b.LESSONS["%s/%s" % (pg, pl)]
        if pg == group_slug:
            href, dirn, label = "%s.html" % pl, "← Previous", pd["title"]
        else:
            href, dirn = "../%s/%s.html" % (pg, pl), "← Prev section"
            label = "%s: %s" % (b.GROUP_TITLE[pg], pd["title"])
        prev_html = ('<a class="prev" href="%s"><span class="dir">%s</span><span>%s</span></a>'
                     % (href, dirn, _esc(label)))
    else:
        prev_html = ('<a class="prev" href="index.html"><span class="dir">← Up</span>'
                     '<span>%s</span></a>' % _esc(gtitle))
    next_html = ""
    if gi < len(b.FLAT) - 1:
        ng, nl = b.FLAT[gi + 1]
        nd = b.LESSONS["%s/%s" % (ng, nl)]
        if ng == group_slug:
            href, dirn, label = "%s.html" % nl, "Next →", nd["title"]
        else:
            href, dirn = "../%s/%s.html" % (ng, nl), "Next section →"
            label = "%s: %s" % (b.GROUP_TITLE[ng], nd["title"])
        next_html = ('<a class="next" href="%s"><span class="dir">%s</span><span>%s</span></a>'
                     % (href, dirn, _esc(label)))

    body = (
        '<div class="shell">\n\n%s\n\n'
        '  <main class="content">\n\n%s\n\n'
        '    <header class="lesson-head">\n'
        '      <p class="eyebrow">%s · %d of %d</p>\n'
        '      <h1>%s</h1>\n'
        '      <div class="badge-row">%s<span class="badge">%s</span></div>\n'
        '    </header>\n\n'
        '    <div class="learn-grid">\n'
        '      <div class="learn-box">\n        <h2>What you\'ll learn</h2>\n'
        '        <ul>\n%s\n        </ul>\n      </div>\n'
        '      <div class="learn-box">\n        <h2>Prerequisites</h2>\n'
        '        <ul>\n%s\n        </ul>\n      </div>\n'
        '    </div>\n\n'
        '    <p class="lede">%s</p>\n\n'
        '    <div class="lesson-cols">\n'
        '      <div class="lesson-main prose">\n\n%s\n\n      </div>\n\n%s\n\n'
        '    </div>\n\n'
        '    <nav class="prevnext">\n      %s\n      %s\n    </nav>\n\n'
        '  </main>\n</div>'
        % (b.lp_sidebar(group_slug, active_lesson=lesson_slug),
           b.crumbs([("../../index.html", "Home"), ("../index.html", "Learning Path"),
                     ("index.html", gtitle), (None, d["title"])]),
           _esc(gtitle), idx, total, _esc(d["title"]),
           b.badge(d["level"]), _esc(d["type"]),
           learn_li, pre_li, d["lede"], prose, rail,
           prev_html, next_html))
    note = "v13 lesson — sticky right rail (visual summary + on-page + takeaways), wide layout."
    b.write("learning-path/%s/%s.html" % (group_slug, lesson_slug),
            b.page("%s | OpenUSD Learning Portal" % d["title"], 2, "learning-path", body, note))
