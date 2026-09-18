# Chinese localisation — design

**Date:** 2026-09-18
**Status:** approved

## Goal

A complete Simplified Chinese version of the reader, served at `/zh/`, with a
language toggle in the masthead and in the navigation menu.

## Decisions

| Question | Decision |
|---|---|
| Delivery | Separate built pages: EN at `/`, ZH at `/zh/` |
| Scope | Chapters 1-6, install guide, and the whole shell. Tutorials and sandbox UI deferred |
| Terminology | Chinese with English in parentheses on first use per chapter, bare English after |
| Locale | `zh-Hans` (Simplified) |

## Architecture

English sources stay in `src/parts/`. Chinese twins go in `src/parts-zh/` under
identical filenames. A twin carries the same tags, the same `id` attributes, the
same `data-*` hooks and the same SVGs as its original; only text nodes and the
`alt` / `aria-label` / `placeholder` attributes differ.

Twinned files:

    10-install.html      09-chapter1.html   08-chapter2.html
    12-chapter3.html     13-chapter4.html   14-chapter5.html
    26-chapter6-scenes.html                 v4-template.html

CSS, JS, icons and images are language-neutral and are not twinned. `zh/index.html`
references the same `files/` directory as the English page, via `../files/`.

This shape was chosen over a runtime string catalog and over dual-content-in-one-
document because it leaves the scroll engine, rail, search and tutorials entirely
untouched, keeps page weight flat, and makes the toggle work with JS disabled.

## Build

    python src/build-v4.py --deploy              ->  index.html
    python src/build-v4.py --deploy --lang zh    ->  zh/index.html

`--lang zh` makes `read()` prefer `parts-zh/<name>`, falling back to `parts/<name>`
when no twin exists yet, and reporting each fallback. A partial translation
therefore still produces a working page.

Asset references are rewritten `files/` -> `../files/` for the `zh` output.

### Structure parity check

For every file that has a twin, the build asserts that these sets are identical
between original and twin:

- `id="s-*"` section ids
- `data-goto-chapter` values
- `<use href="#i-*">` icon references

Any mismatch fails the build. This is the guard against the two languages
drifting structurally as the English side is edited.

## Language toggle

Markup is a real anchor, so it works without JS and is crawlable:

- Masthead: after `.crumb`, which carries `margin-left:auto`, so the toggle sits
  at the far right of the bar. Shown on every view, not only home, because `.mast`
  is one fixed element and hiding it mid-chapter would strand a reader.
- Menu: a segmented EN / 中文 control in `.menu header`, opposite the "Go to" label.

Behaviour:

- On click, JS writes `{chapter, scrollY}` to `sessionStorage`. The destination
  page reads it on load and restores position, so toggling mid-chapter lands on
  the same section. The reader has no URL routing, so storage is the handoff.
- The chosen language is stored in `localStorage`; a later visit to `/` with `zh`
  stored redirects once to `/zh/`.
- Both storage accesses are wrapped in try/catch, matching the existing pattern
  at `src/parts/23-intro.js:61`.
- `<html lang="zh-Hans">` on the Chinese page, with reciprocal
  `<link rel="alternate" hreflang>` on both.

## Typography

Bricolage has no Han glyphs. A new `28-zh.css`, loaded only by the Chinese page:

- `--sans` becomes `Bricolage, "PingFang SC", "Microsoft YaHei", "Noto Sans SC",
  sans-serif` — Latin and digits keep the site's identity, Han resolves to the
  platform face. No CJK webfont: a usable subset would still outweigh the page.
- Line-height `1.6` -> `1.75`, letter-spacing to `0`, headline negative tracking
  neutralised. Bricolage's tight tracking is wrong for Han.
- Chinese runs roughly 55% of the English character count, so fixed-width tiles,
  rail labels and endcaps get a width audit rather than blind reuse.

## Translation rules

- Never translated: code blocks, `.usda` content, API names, file paths.
- Literal UI strings for English-only tools stay English with a Chinese gloss
  beside them, e.g. `File ▸ Open Stage`（文件 ▸ 打开舞台）.
- `src/parts-zh/GLOSSARY.md` fixes every term once, so chapters cannot disagree.

## Verification

Per chapter, before starting the next: build succeeds, parity check passes, page
served locally, chapter renders, rail tracks, no English left in body prose.

## Sequencing

| Commit | Lands |
|---|---|
| 1 | `--lang` flag, parity check, `28-zh.css`, toggle in bar and menu; `/zh/` builds from English parts |
| 2 | Glossary and `v4-template.html` twin — home, menu, rail, endcaps in Chinese |
| 3-9 | One chapter per commit: install guide, then chapters 1 to 6 |
| 10 | Full-page audit, hreflang, README |

After commit 1 the toggle is live against an English-content `/zh/`; after commit 2
the entire shell is Chinese. Progress is visible and steerable well before the
~18,000 words of chapter prose are done.
