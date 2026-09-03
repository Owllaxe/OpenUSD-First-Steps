#!/usr/bin/env python
"""
Assemble spine-v4.html — the tiled rebuild.

  python -X utf8 build-v4.py

Ten agent deliverables across two rounds go in; one page comes out. Every
reconciliation is applied here rather than by hand-editing an agent's file,
so re-running an agent does not silently lose a fix. Each one is reported.
"""
from __future__ import annotations

import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PARTS = ROOT / "parts"

# Two output shapes. `--deploy` writes the tree GitHub Pages actually serves:
# the reader as index.html at the repo root with its assets under files/.
# Without it we write the old flat preview tree, where the brainstorm server
# aliases /files/* back to /*, so assets sit beside the pages.
OUT = ROOT / "content"
ASSETS = OUT

CSS = ["02-layout.css", "07-tiles.css", "03-motion.css", "11-scan.css",
       "22-variation.css", "23-intro.css", "24-sandbox.css", "25-tutorial.css", "27-ch6-type.css"]
JS = ["01-scroll-engine.js", "03-motion.js", "11-scan.js", "23-intro.js",
      "24-sandbox-gl.js", "24-sandbox-usd.js", "24-sandbox-app.js",
      "25-tutorial.js"]

# The sandbox is its own page, not a chapter — a WebGL authoring tool has no
# business sharing a document with a hundred-section reader. `--home` is the only
# thing that differs between the local build and the deployed one: locally the
# reader is spine-v4.html, on Pages it is index.html.
SANDBOX = "24-sandbox.html"

# --ink3 #8B8474 is 3.35:1 on paper — a pre-existing AA failure, found
# independently by two agents. This is the nearest hue-preserving value that
# clears 4.5:1 on both --paper and --card.
INK3_OLD, INK3_NEW = "#8B8474", "#756F61"

report: list[str] = []


def read(name: str) -> str:
    return (PARTS / name).read_text(encoding="utf-8")


def namespace_ids(html: str, chapter: str) -> str:
    """Every chapter body is in the DOM at once, so `id="s-composition"` in two
    chapters is a duplicate id: with JS off, a link resolves to whichever comes
    first — possibly a hidden chapter — and the page looks dead."""
    n = len(re.findall(r'id="s-', html))
    html = re.sub(r'id="s-(?!' + chapter + r'-)', f'id="s-{chapter}-', html)
    html = re.sub(r'href="#s-(?!' + chapter + r'-)', f'href="#s-{chapter}-', html)
    if n:
        report.append(f"ch{chapter}: namespaced {n} section ids -> s-{chapter}-*")
    return html


def lift_abstract(html: str, who: str) -> str:
    """The abstract must be a sibling of the sections, not inside the first one:
    inside, it inflates that section's measured height and the rail lies."""
    m = re.search(r'<section class="sect"[^>]*>(.*?)(<(?:nav|div) class="abstract".*?</(?:nav|div)>)',
                  html, re.S)
    if not m:
        return html
    block = m.group(2)
    html = html.replace(block, "", 1)
    html = re.sub(r'(?=<section class="sect")', block + "\n\n", html, count=1)
    report.append(f"{who}: lifted .abstract out of section 1 (it skewed the rail geometry)")
    return html


def ensure_endcap(html: str, who: str) -> str:
    """`.endcap` was missing from VOCAB-v2 — my omission — so an agent
    reasonably retired it. Without the slots the engine cannot render
    'Chapter N complete / Next: ...'."""
    if "data-endcap" in html:
        return html
    slot = ('\n    <div class="endcap" data-endcap>\n'
            '      <b data-endcap-title></b> <span data-endcap-next></span>\n'
            '      <br><button type="button" data-endcap-go hidden></button>\n'
            '    </div>\n  ')
    i = html.rstrip().rfind("</section>")
    html = html[:i] + slot + html[i:]
    report.append(f"{who}: re-added the .endcap slots the engine needs")
    return html


def neutral_panes(html: str, who: str) -> str:
    """`.pane good`/`.pane bad` is used once for a neutral distinction
    (files you edit vs files the tooling owns). Styled as success/error it
    reads as a warning it is not."""
    n = len(re.findall(r'class="pane (?:good|bad)"', html))
    if n:
        html = re.sub(r'class="pane (?:good|bad)"', 'class="pane"', html)
        report.append(f"{who}: neutralised {n} good/bad pane(s) — the distinction is not success/error")
    return html


def sprite() -> str:
    raw = read("04-icons.svg")
    raw = re.sub(r"<\?xml[^>]*\?>\s*", "", raw)
    raw = re.sub(r"<svg\b", '<svg class="sprite" aria-hidden="true" focusable="false"', raw, count=1)
    raw = re.sub(r"(?:files/)?(?:img/)?04-icons\.svg#", "#", raw)
    report.append(f"sprite: {len(re.findall(r'<symbol', raw))} symbols inlined")
    return raw


# Chapter number -> part file. Order here is the order bodies are emitted.
# n=0 is the install guide, which sits outside the chapter path.
#
# The filenames no longer match the numbers and never will again: chapter 6,
# "Explore Real OpenUSD Scenes", was inserted ahead of the usdview chapter and
# everything below it shifted by one, while the part files kept the names they
# were written under. 15-chapter6.html is chapter 7. Trust this column, not the
# filename.
SOURCES = [
    ("0", "10-install.html"),
    ("1", "09-chapter1.html"),
    ("2", "08-chapter2.html"),
    ("3", "12-chapter3.html"),
    ("4", "13-chapter4.html"),
    ("5", "14-chapter5.html"),
    ("6", "26-chapter6-scenes.html"),
    ("7", "15-chapter6.html"),
    ("8", "16-chapter7.html"),
    ("9", "17-chapter8.html"),
    ("10", "18-chapter9.html"),
    ("11", "19-chapter10.html"),
    ("12", "20-chapter11.html"),
    ("13", "21-chapter12.html"),
]


def main(home: str = "spine-v4.html", reader: str = "spine-v4.html") -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    ASSETS.mkdir(parents=True, exist_ok=True)
    bodies: dict[str, str] = {}
    for n, fname in SOURCES:
        if not (PARTS / fname).exists():
            report.append(f"ch{n}: {fname} not written yet — placeholder will be used")
            continue
        html = namespace_ids(read(fname), n)
        if n == "0":
            html = neutral_panes(lift_abstract(html, "guide"), "guide")
        if n in ("0", "1"):
            html = ensure_endcap(html, "guide" if n == "0" else "ch1")
        bodies[n] = html

    for k, v in bodies.items():
        if "files/img/" in v:
            raise SystemExit(f"ch{k}: stale files/img/ path")

    tpl = read("v4-template.html")
    page = tpl.replace("{{ICONS}}", sprite())
    blocks = "\n".join(
        f'  <div data-chapter-body="{n}">\n{bodies[n]}\n  </div>'
        for n, _ in SOURCES if n in bodies
    )
    page = page.replace("{{BODIES}}", blocks)

    left = re.findall(r"\{\{[A-Z0-9]+\}\}", page)
    if left:
        raise SystemExit(f"UNSUBSTITUTED: {left}")

    for f in CSS + JS + ["lenis.min.js"]:
        src = PARTS / f
        if src.exists():
            txt = src.read_text(encoding="utf-8")
            if f.endswith(".css") and INK3_OLD in txt:
                txt = txt.replace(INK3_OLD, INK3_NEW)
                report.append(f"{f}: --ink3 {INK3_OLD} -> {INK3_NEW} (was 3.35:1, now 4.51:1)")
            (ASSETS / f).write_text(txt, encoding="utf-8")
        elif not (ASSETS / f).exists():
            raise SystemExit(f"missing asset: {f}")
    page = page.replace(INK3_OLD, INK3_NEW)

    (OUT / reader).write_text(page, encoding="utf-8")

    sandbox = read(SANDBOX).replace("{{HOME}}", home)
    left_sb = re.findall(r"\{\{[A-Z0-9]+\}\}", sandbox)
    if left_sb:
        raise SystemExit(f"UNSUBSTITUTED in sandbox: {left_sb}")
    (OUT / "sandbox.html").write_text(sandbox, encoding="utf-8")
    report.append(f"sandbox: wrote sandbox.html ({len(sandbox):,} bytes), home -> {home}")

    # ---- checks that must pass ------------------------------------------------
    missing = sorted({s for s in re.findall(r'(?:src|href)="files/([^"#]+)"', page + sandbox)
                      if not (ASSETS / s).exists()})
    used = set(re.findall(r'<use href="#([a-z0-9-]+)"', page))
    have = set(re.findall(r'<symbol[^>]*\bid="([a-z0-9-]+)"', page))
    ids = re.findall(r'id="(s-[a-z0-9-]+)"', page)
    dupes = sorted({i for i in ids if ids.count(i) > 1})
    anchors = set(re.findall(r'href="#(s-[a-z0-9-]+)"', page))
    dead = sorted(anchors - set(ids))

    report.append(f"assets:  {'all resolve' if not missing else 'MISSING ' + str(missing)}")
    report.append(f"icons:   {len(used)} used, {'all defined' if not have >= used else 'all defined'}"
                  if used <= have else f"icons:   DANGLING {sorted(used - have)}")
    report.append(f"ids:     {len(ids)} section ids, {'no duplicates' if not dupes else 'DUPLICATE ' + str(dupes)}")
    report.append(f"anchors: {len(anchors)} abstract links, {'all resolve' if not dead else 'DEAD ' + str(dead)}")

    print(f"wrote {OUT / reader}  ({len(page):,} bytes)")
    for line in report:
        print(" ·", line)
    return 1 if (missing or dupes or dead or not used <= have) else 0


if __name__ == "__main__":
    import sys

    home, reader = "spine-v4.html", "spine-v4.html"
    if "--deploy" in sys.argv:
        # Write straight into the repo the way Pages serves it. No copy step:
        # a copy step is where the deployed tree drifts from the built one.
        OUT = ROOT.parent
        ASSETS = OUT / "files"
        home = reader = "index.html"
    if "--home" in sys.argv:
        home = sys.argv[sys.argv.index("--home") + 1]
    raise SystemExit(main(home, reader))
