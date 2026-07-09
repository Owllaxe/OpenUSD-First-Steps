# -*- coding: utf-8 -*-
"""v13 final runner (fresh file — mount-safe). Builds the whole site into /v13/.

Baseline: imports v12_build (which chains v11→…→v4, installs the v12 Composer-UI
renderer + page-specific diagram reassignment, OUT=v12). On top of that v13:

  * replicates v12_run2's two extras (the corrected diagram-removal list + the
    page-specific widgets for the lessons left plain), since those live in
    v12_run2, not v12_build;
  * installs the v13 renderers — the LARGE inline-SVG interactive Composer UI and
    the right-rail wide lesson layout;
  * writes everything to /v13/.

Run:  python3 v13/v13_run.py
"""
import os, sys
sys.pycache_prefix = "/tmp/v13_pycache"

V13_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.dirname(V13_DIR)
for p in (V13_DIR,
          os.path.join(PROJECT, "v12"), os.path.join(PROJECT, "v11"),
          os.path.join(PROJECT, "v10"), os.path.join(PROJECT, "v9"),
          os.path.join(PROJECT, "v8"), os.path.join(PROJECT, "v7"),
          os.path.join(PROJECT, "v6"), os.path.join(PROJECT, "v5"),
          os.path.join(PROJECT, "v4")):
    sys.path.insert(0, p)

import v12_build                 # full v12 setup on module `b` (OUT=v12)
import build_v4 as b
import v8_render, v12_extra, v7_install
import v13_render

# --- replicate v12_run2's extras (they're not in v12_build) ---------------
DIAGRAM_NONE = ["robotics/digital-twins-h1", "production/large-scene-optimization"]
for k in DIAGRAM_NONE:
    if k in b.LESSONS:
        b.LESSONS[k]["diagram"] = None
for key, (sid, label, block) in v12_extra.EXTRA_WIDGETS.items():
    d = b.LESSONS.get(key)
    if d:
        secs = list(d["sections"]); secs.insert(1, (sid, label, [block])); d["sections"] = secs

# --- v13 renderers --------------------------------------------------------
# section-block renderer for PAGES (build_section_page uses b.render_blocks)
b.render_blocks = v13_render.render_blocks_v13

# build_lesson_v8 / build_lesson_v13 call v8_render.render_blocks_v8 directly.
# v12_build set it to its _v8_plus dispatcher; wrap that so `composerui` routes to
# the v13 large Composer UI and everything else keeps the full v12→v11→v8 chain.
_v12_disp = v8_render.render_blocks_v8
def _v13_plus(blocks):
    out = []
    for blk in blocks:
        if blk[0] == "composerui":
            out.append(v13_render.render_blocks_v13([blk]))
        else:
            out.append(_v12_disp([blk]))
    return "\n\n".join(out)
v8_render.render_blocks_v8 = _v13_plus

# right-rail wide lesson layout
b.build_lesson = v13_render.build_lesson_v13

b.OUT = V13_DIR
INSTALL = v7_install.INSTALL_PAGES

if __name__ == "__main__":
    b.main()
    b.build_section_landing(
        "installation", "Installation", "Installation & setup",
        "Install only what you need — from a one-line pip install for scripting to "
        "building a full Omniverse app from source. Start with the decision guide.",
        INSTALL, accent_first=True)
    for i in range(len(INSTALL)):
        b.build_section_page("installation", "Installation", INSTALL, i)
    b.build_all_topics()
    print("v13 build complete (via v13_run).")
