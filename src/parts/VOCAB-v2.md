# Shared markup vocabulary — v2 (tiling + scan layer)

**This file is the contract.** The layout agent implements exactly these class names.
Every content agent writes markup using exactly these class names. Nobody invents a
new name without it being added here first. Last round two agents built the same
component as `.qa` and `.asks` and the collision was invisible until integration.

## The problem this vocabulary exists to solve

v3 widened the shell to 1560px but kept **one column of running prose with a figure
parked beside it**. The reader still faces long text blocks, and the extra width was
spent on images rather than on information density. Two failures to fix:

1. **Text is not tiled.** Information should be broken into modular units laid out in
   a grid — text tiles beside figure tiles beside fact tiles — not a single river.
2. **No scan layer.** A reader cannot see what is on the page and jump to the part
   they want. They must read linearly or give up.

## Existing vocabulary — KEEP, still valid

`.duo` (+`--flip`, `--even`) · `.aside`+`.stick` · `.wide` (+`--bleed`, `.scrollx`) ·
`.facts`>`.tile` · `.versus`>`.pane`(`.bad`/`.good`) · `.reel`>`.card` · `.asks`>`details` ·
`.ledger`>`.lrow`>`.term`+`.def` · `.plates`>`figure`>`.frame` · `.pane` · `.figc`

Use them where they genuinely fit. But `.duo` must stop being the default — it is the
pattern that produced the complaint.

## NEW vocabulary — v2

### 1. `.mosaic` — the headline pattern. Tiled information.
A grid of mixed tiles, 2–4 across depending on width. **Text tiles sit beside figure
tiles.** This is how a section stops being a river.

```html
<div class="mosaic">
  <div class="t t--text"><h4>Heading</h4><p>Two or three sentences, no more.</p></div>
  <figure class="t t--fig"><img …><figcaption class="figc">…</figcaption></figure>
  <div class="t t--code"><h4>Python</h4><pre>…</pre></div>
  <div class="t t--fact"><b>0.01</b><span>centimetres — the USD default</span></div>
  <div class="t t--quote"><p>A stage is not a file.</p><cite>the thing to remember</cite></div>
</div>
```
Span modifiers on any tile: `--w2` (two columns wide), `--w3`, `--h2` (double height).
A tile holds ONE idea. If a text tile needs more than ~70 words, it is not a tile.

### 2. `.cols` — multi-column running text
For prose that is genuinely linear but short. 2 columns above 1100px, 1 below.
`.cols--3` for three. Never put a figure inside; never use for more than ~180 words.

```html
<div class="cols"><p>…</p><p>…</p></div>
```

### 3. `.abstract` — the scan layer at the top of a chapter
What is on this page, in one screen. One line per section, clickable, plus the
chapter's shape. This is what lets a reader "quickly grasp what is in this page".

```html
<div class="abstract">
  <p class="abstract__h">What is on this page</p>
  <ol class="abstract__l">
    <li><a href="#s-stage"><b>Stage</b><span>the composed scene, not a file</span></a></li>
  </ol>
</div>
```
Sections therefore need stable `id`s: `id="s-<data-label slug>"`.

### 4. `.keys` — key points, scannable, 2-up
Bulleted takeaways. Replaces paragraphs that are secretly lists.

```html
<ul class="keys">
  <li><b>Lead phrase</b> the rest of the point in one clause.</li>
</ul>
```

### 5. `.takeaway` — the one thing to remember from a section
One per section maximum. Short. Sits at the section's end or beside its opening.

```html
<p class="takeaway">A stage is the <em>result</em> of composing files, never a file itself.</p>
```

### 6. `.steps` — numbered procedure tiles (install guide)
```html
<ol class="steps">
  <li class="step"><h4>Clone the template</h4><pre>…</pre>
      <p class="expect">You should see: …</p></li>
</ol>
```

### 7. `.check` — a prerequisite checklist with a "how do I know" test
```html
<ul class="check">
  <li><b>An RTX GPU</b><span>Run <code>nvidia-smi</code>; it should print a driver version.</span></li>
</ul>
```

### 8. `.note` — small inline callouts, three tones
```html
<p class="note note--tip">…</p>
<p class="note note--warn">…</p>
<p class="note note--unverified">…</p>
```
`--unverified` is for facts we could not confirm. It must look different from `--tip`.

### 9. `.subhead` — a labelled break inside a long section
```html
<h3 class="subhead">The questions everyone asks next</h3>
```

## Rules that bind everyone

- **No text block longer than ~70 words** without a heading, a list, or a tile break.
- **Every section opens with something scannable** — a `.brief`, `.keys`, or a `.takeaway`.
- Prose measure stays ≤ 70ch *inside its tile*; tiles are narrow, so this is automatic.
- Every section gets `id="s-<slug>"` matching its `data-label`, for the abstract to link to.
- Headings must be real (`h2` per section, `h3.subhead` within). The rail and the
  abstract both depend on the heading structure being honest.
- Never invent a class outside this file. If you need one, say so in your notes and
  use the closest existing one.
