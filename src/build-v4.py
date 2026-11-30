#!/usr/bin/env python
"""
Assemble spine-v4.html — the tiled rebuild.

  python -X utf8 build-v4.py

Ten agent deliverables across two rounds go in; one page comes out. Every
reconciliation is applied here rather than by hand-editing an agent's file,
so re-running an agent does not silently lose a fix. Each one is reported.
"""
from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PARTS = ROOT / "parts"

# The Chinese reader is built from twins in parts-zh/ that carry the same tags,
# the same ids and the same data-* hooks as their English originals — only the
# text differs. Anything with no twin falls back to English and is reported, so
# a half-finished translation still produces a working page.
PARTS_ZH = ROOT / "parts-zh"
LANG = "en"

# Files that are prose and therefore get translated. CSS, JS, icons and images
# are language-neutral and are never twinned; listing them here is what stops a
# stray parts-zh/02-layout.css from silently shadowing the real one.
TWINNED = {
    "v4-template.html", "10-install.html", "09-chapter1.html", "08-chapter2.html",
    "12-chapter3.html", "13-chapter4.html", "14-chapter5.html",
    "26-chapter6-scenes.html", "24-sandbox.html",
}

# Two output shapes. `--deploy` writes the tree GitHub Pages actually serves:
# the reader as index.html at the repo root with its assets under files/.
# Without it we write the old flat preview tree, where the brainstorm server
# aliases /files/* back to /*, so assets sit beside the pages.
OUT = ROOT / "content"
ASSETS = OUT

CSS = ["02-layout.css", "07-tiles.css", "03-motion.css", "11-scan.css",
       "22-variation.css", "23-intro.css", "24-sandbox.css", "25-tutorial.css", "27-type.css", "27-ch6-packs.css",
       "28-zh.css"]
JS = ["01-scroll-engine.js", "03-motion.js", "11-scan.js", "23-intro.js",
      "24-sandbox-gl.js", "24-sandbox-usd.js", "24-sandbox-app.js",
      "25-tutorial.js", "29-zh-loader.js", "29-zh-tutorial.js", "29-zh-sandbox.js"]

# UI strings that live in JS rather than in markup. Each dictionary is
# English -> Chinese for one script; the build checks it against every t('…')
# literal in that script, both ways.
DICTS = {"29-zh-tutorial.js": "25-tutorial.js", "29-zh-sandbox.js": "24-sandbox-app.js"}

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
    if LANG != "en" and name in TWINNED:
        twin = PARTS_ZH / name
        if twin.exists():
            return twin.read_text(encoding="utf-8")
        report.append(f"{name}: no {LANG} twin yet — English used")
    return (PARTS / name).read_text(encoding="utf-8")


def parity(name: str) -> None:
    """A twin must match its original structurally. The engine addresses the
    document by id and by data-goto-chapter, and the rail is built from the
    section ids, so a twin that renames or drops one does not fail loudly — it
    produces a page whose navigation quietly points at nothing. Catch it here."""
    twin = PARTS_ZH / name
    if LANG == "en" or not twin.exists():
        return
    a, b = (PARTS / name).read_text(encoding="utf-8"), twin.read_text(encoding="utf-8")
    probes = [("section ids", r'id="(s-[a-z0-9-]+)"'),
              ("chapter links", r'data-goto-chapter="([0-9]+)"'),
              ("icons", r'<use href="#([a-z0-9-]+)"')]
    for label, pat in probes:
        want, got = set(re.findall(pat, a)), set(re.findall(pat, b))
        if want != got:
            miss, extra = sorted(want - got), sorted(got - want)
            raise SystemExit(
                f"PARITY {name}: {label} differ — missing {miss}, unexpected {extra}")
    report.append(f"{name}: {LANG} twin matches structure")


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
# The filenames never matched the numbers: chapter 6, "Explore Real OpenUSD
# Scenes", was inserted ahead of the usdview chapter and everything below it
# shifted by one, while the part files kept the names they were written under.
# Trust this column, not the filename.
#
# The reader ends at chapter 6. Chapters 7-13 (usdview, Composer, performance,
# the two robotics chapters, samples, and setup/legal) were cut; their parts
# are in archive/removed-chapters-07-13/, which is gitignored.
SOURCES = [
    ("0", "10-install.html"),
    ("1", "09-chapter1.html"),
    ("2", "08-chapter2.html"),
    ("3", "12-chapter3.html"),
    ("4", "13-chapter4.html"),
    ("5", "14-chapter5.html"),
    ("6", "26-chapter6-scenes.html"),
]


# The toggle's script. Identical in both builds; only HERE differs. The reader
# has no URL routing — a chapter is a view switch, not an address — so the two
# language builds hand the reading position to each other through sessionStorage
# rather than through the link.
LANG_JS = """<script>
(function(){
  var HERE = '%s', PICK = 'fs-lang', POS = 'fs-lang-pos';
  function store(kind){ try { return window[kind]; } catch (e) { return null; } }

  /* Where the masthead stops and a section is considered "at the top". .sect
     carries scroll-margin-top: calc(var(--top) + 8px); match it. */
  function pad(){
    var t = parseInt(getComputedStyle(document.documentElement)
                     .getPropertyValue('--top'), 10);
    return (t || 52) + 8;
  }

  /* The section the reader is actually looking at. Recorded by id rather than
     by pixel offset: the two languages set the same ids on the same sections,
     but Chinese sets far shorter, and a pixel offset would land in the wrong
     part of the chapter. */
  function topSection(){
    var list = document.querySelectorAll('[data-chapter-body] .sect[id]');
    var limit = pad() + 4, best = null;
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (!el.offsetHeight) continue;
      if (el.getBoundingClientRect().top <= limit) best = el;
    }
    return best;
  }

  /* On the way out: remember chapter, section and offset. */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('[data-lang-to]') : null;
    if (!a) return;
    var s = store('localStorage');
    if (s) { try { s.setItem(PICK, a.getAttribute('data-lang-to')); } catch (x) {} }
    var p = store('sessionStorage');
    if (!p) return;
    var cur = null, sec = null;
    try { cur = window.Spine && Spine.current && Spine.current(); } catch (x) {}
    try { sec = topSection(); } catch (x) {}
    try {
      p.setItem(POS, JSON.stringify({
        c: cur ? cur.n : null, s: sec ? sec.id : null, y: window.scrollY || 0
      }));
    } catch (x) {}
  }, true);

  /* On the way in. This runs after Spine.init, so the engine is already up. */
  var p = store('sessionStorage');
  if (!p) return;
  var raw = null;
  try { raw = p.getItem(POS); p.removeItem(POS); } catch (x) { return; }
  if (!raw) return;
  var st = null;
  try { st = JSON.parse(raw); } catch (x) { return; }
  if (!st || !st.c) return;
  try { Spine.openChapter(String(st.c)); } catch (x) { return; }

  /* The chapter body has just been swapped in and its final height is not
     known for another paint or two — Lenis clamps against the height it knew
     at the time, which is how an early scroll silently lands at zero. So aim
     again each frame until it sticks, and stand down the moment the reader
     takes over. scrollToSection is deliberately not used: it animates, and
     restarting that animation every frame would never settle. */
  var live = true, tries = 0;
  function standDown(){ live = false; }
  addEventListener('wheel', standDown, { once: true, passive: true });
  addEventListener('touchstart', standDown, { once: true, passive: true });
  addEventListener('keydown', standDown, { once: true });

  (function settle(){
    if (!live || tries++ > 60) return;
    var el = st.s ? document.getElementById(st.s) : null;
    var want = el
      ? el.getBoundingClientRect().top + (window.scrollY || 0) - pad()
      : st.y;
    if (want < 0) want = 0;
    try {
      if (Spine.lenis) Spine.lenis.scrollTo(want, { immediate: true });
      else window.scrollTo(0, want);
    } catch (x) { window.scrollTo(0, want); }
    if (Math.abs((window.scrollY || 0) - want) > 2) requestAnimationFrame(settle);
  })();
})();
</script>"""

# Sent in <head> so it fires before the page paints: a late redirect would show
# a full English page and then jump. Only from the English root, only when the
# reader last chose Chinese, and `replace` so Back does not bounce them again.
REDIRECT_JS = """
<script>
(function(){
  try {
    if (location.search.indexOf('lang=') > -1) return;
    if (localStorage.getItem('fs-lang') === 'zh') location.replace('zh/');
  } catch (e) {}
})();
</script>"""


def chrome(lang: str) -> dict[str, str]:
    """The language-dependent slots in the template. English sits at the root
    and Chinese one level down, so every path between them is a relative hop."""
    zh = lang != "en"
    nl = chr(10)
    other = "../" if zh else "zh/"
    root = "../" if zh else "./"
    mine = "./" if zh else "zh/"

    if zh:
        en_a = f'<a href="{other}" hreflang="en" data-lang-to="en">EN</a>'
        zh_a = '<span class="on" lang="zh-Hans">中文</span>'
        bar = (f'  <a class="lang" href="{other}" hreflang="en" data-lang-to="en"'
               f' aria-label="Switch to English">EN</a>')
    else:
        en_a = '<span class="on">EN</span>'
        zh_a = (f'<a href="{other}" hreflang="zh-Hans" lang="zh-Hans"'
                f' data-lang-to="zh">中文</a>')
        bar = (f'  <a class="lang" href="{other}" hreflang="zh-Hans" lang="zh-Hans"'
               f' data-lang-to="zh"'
               f' aria-label="切换到中文 — switch to Chinese">中文</a>')

    alts = (f'{nl}<link rel="alternate" hreflang="en" href="{root}">'
            f'{nl}<link rel="alternate" hreflang="zh-Hans" href="{mine}">'
            f'{nl}<link rel="alternate" hreflang="x-default" href="{root}">')
    if not zh:
        alts += REDIRECT_JS

    return {
        "{{LANG}}": "zh-Hans" if zh else "en",
        "{{ZHCSS}}": f'{nl}<link rel="stylesheet" href="files/28-zh.css">' if zh else "",
        "{{ALTLINKS}}": alts,
        "{{LANGBAR}}": bar,
        "{{LANGMENU}}": f'<span class="langseg">{en_a}{zh_a}</span>',
        "{{LANGJS}}": LANG_JS % ("zh" if zh else "en"),
        "{{SANDBOX}}": "sandbox.html",
        "{{ZHJS}}": zh_scripts("29-zh-tutorial.js") if zh else "",
    }


def zh_scripts(*dicts: str) -> str:
    """The loader and the named dictionaries, ahead of the scripts that read
    them. English pages get an empty slot, so their markup is unchanged."""
    return "".join(f'<script src="files/{f}"></script>' + chr(10)
                   for f in ("29-zh-loader.js",) + dicts)


def dict_check() -> None:
    """Every t('literal') in a script needs an entry, and every entry needs a
    t('literal') — a key nobody asks for is a sentence whose English changed."""
    for dname, script in DICTS.items():
        d = PARTS / dname
        if not d.exists():
            raise SystemExit(f"missing dictionary {dname}")
        body = d.read_text(encoding="utf-8")
        m = re.search(r"L10N\.add\((\{.*\})\);", body, re.S)
        if not m:
            raise SystemExit(f"{dname}: expected one L10N.add({{...}}); call")
        keys = set(json.loads(m.group(1)))
        src = (PARTS / script).read_text(encoding="utf-8")
        # The only escapes a t() literal may use are \' and \\ — decode those.
        used = {re.sub(r"\\(['\\])", r"\1", u)
                for u in re.findall(r"\bt\('((?:[^'\\]|\\.)*)'", src)}
        missing, stale = sorted(used - keys), sorted(keys - used)
        if missing or stale:
            raise SystemExit(f"{dname}: missing {missing[:8]}{'…' if len(missing) > 8 else ''}"
                             f" ({len(missing)}), stale {stale[:8]} ({len(stale)})")
        report.append(f"{dname}: {len(keys)} strings, matches {script}")


def main(home: str = "spine-v4.html", reader: str = "spine-v4.html") -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    ASSETS.mkdir(parents=True, exist_ok=True)
    bodies: dict[str, str] = {}
    for n, fname in SOURCES:
        if not (PARTS / fname).exists():
            report.append(f"ch{n}: {fname} not written yet — placeholder will be used")
            continue
        parity(fname)
        html = namespace_ids(read(fname), n)
        if n == "0":
            html = neutral_panes(lift_abstract(html, "guide"), "guide")
        if n in ("0", "1"):
            html = ensure_endcap(html, "guide" if n == "0" else "ch1")
        bodies[n] = html

    for k, v in bodies.items():
        if "files/img/" in v:
            raise SystemExit(f"ch{k}: stale files/img/ path")

    parity("v4-template.html")
    tpl = read("v4-template.html")
    page = tpl.replace("{{ICONS}}", sprite())
    blocks = "\n".join(
        f'  <div data-chapter-body="{n}">\n{bodies[n]}\n  </div>'
        for n, _ in SOURCES if n in bodies
    )
    page = page.replace("{{BODIES}}", blocks)
    for slot, val in chrome(LANG).items():
        page = page.replace(slot, val)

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

    out_page = page
    if LANG != "en":
        # zh/index.html sits one level below everything the root page links to:
        # files/, sandbox.html, v13/. Relativise every root-relative reference
        # rather than naming them, so a chapter that adds a new sibling link
        # does not quietly ship a 404 in the translated tree only.
        #
        # This is scoped to real src/href attributes. A blind string replace
        # would also rewrite "files/" where it appears in prose or in a code
        # sample, and those are not paths.
        skip = ("#", "/", "./", "../", "http:", "https:", "mailto:", "data:", "tel:",
                "sandbox.html")  # zh/sandbox.html exists, so it stays a sibling link
        moved = []

        def relativise(m):
            attr, url = m.group(1), m.group(2)
            if url == "" or url.startswith(skip):
                return attr + url + chr(34)
            moved.append(url)
            return attr + "../" + url + chr(34)

        out_page = re.sub(r'((?:src|href)=")([^"]*)"', relativise, page)
        kinds = sorted({u.split("/")[0] for u in moved})
        report.append(f"paths:   {len(moved)} refs relativised for zh/ -> {kinds}")

        # Nothing root-relative may survive, or the zh tree links into space.
        left_rel = sorted({m.group(2)
                           for m in re.finditer(r'(?:src|href)=("?)([^"]*)"', out_page)
                           if m.group(2) and not m.group(2).startswith(skip)})
        if left_rel:
            raise SystemExit(f"zh: root-relative refs survived: {left_rel}")

    (OUT / reader).write_text(out_page, encoding="utf-8")

    # The sandbox is a page of its own in each language: zh/sandbox.html sits
    # beside zh/index.html, so {{HOME}} is the same relative hop in both.
    parity(SANDBOX)
    if LANG != "en":
        dict_check()
    zh = LANG != "en"
    sb_lang = ('<a class="exit lang" href="../sandbox.html" hreflang="en">EN</a>' if zh else
               '<a class="exit lang" href="zh/sandbox.html" hreflang="zh-Hans" lang="zh-Hans">中文</a>')
    sandbox = (read(SANDBOX).replace("{{HOME}}", home).replace("{{LANG}}", "zh-Hans" if zh else "en")
               .replace("{{ZHJS}}", zh_scripts("29-zh-sandbox.js") if zh else "")
               .replace("{{SBLANG}}", sb_lang)
               .replace("{{ZHCSS}}", (chr(10) + '<link rel="stylesheet" href="files/28-zh.css">') if zh else ""))
    if zh:
        sandbox = re.sub(r'((?:src|href)=")(files/[^"]*)"', r'\1../\2"', sandbox)
    left_sb = re.findall(r"\{\{[A-Z0-9]+\}\}", sandbox)
    if left_sb:
        raise SystemExit(f"UNSUBSTITUTED in sandbox: {left_sb}")
    (OUT / "sandbox.html").write_text(sandbox, encoding="utf-8")
    report.append(f"sandbox: wrote {OUT.name}/sandbox.html ({len(sandbox):,} bytes), home -> {home}")

    # ---- checks that must pass ------------------------------------------------
    missing = sorted({s for s in re.findall(r'(?:src|href)="(?:\.\./)?files/([^"#]+)"', page + sandbox)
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
    if "--lang" in sys.argv:
        LANG = sys.argv[sys.argv.index("--lang") + 1]
        if LANG not in ("en", "zh"):
            raise SystemExit(f"--lang: expected en or zh, got {LANG!r}")
    if "--deploy" in sys.argv:
        # Write straight into the repo the way Pages serves it. No copy step:
        # a copy step is where the deployed tree drifts from the built one.
        OUT = ROOT.parent
        # Assets stay in the one shared files/ at the repo root — both language
        # builds write the same bytes there, and zh/index.html reaches them with
        # ../files/. A per-language asset copy is where the two would drift.
        ASSETS = OUT / "files"
        if LANG != "en":
            OUT = OUT / LANG
        home = reader = "index.html"
    elif LANG != "en":
        OUT = OUT / LANG
    if "--home" in sys.argv:
        home = sys.argv[sys.argv.index("--home") + 1]
    raise SystemExit(main(home, reader))
