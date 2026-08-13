# 10 — Install guide restructure: notes

Input: `parts/06-install-guide.html` (unmodified, left in place).
Output: `parts/10-install.html` — 10 sections, ready to paste inside `<div data-chapter-body="0">`.

The brief was **shape, not substance**. No technical fact, command, path, or version
number was changed. What changed is that the guide is now scannable: a reader at a
terminal can find step 4, or find their error message, without reading prose.

---

## Command integrity check — the important one

I extracted every `<pre>` and every `<code>` block from both files programmatically
(regex extract → strip tags → HTML-unescape → strip → set diff) rather than eyeballing.

**Result: every command survives byte-identical. One deliberate deletion, zero
accidental changes, zero additions to any NVIDIA-sourced command.**

Full `<pre>`-block diff, original → new:

| Direction | Block | Explanation |
|---|---|---|
| removed | `./repo.sh build -c   # clean the build directory first`<br>`./repo.sh build -x   # rebuild from scratch` | Two-line block replaced by the one-line block below. |
| added | `./repo.sh build -c   # clean the build directory first` | **Byte-identical to line 1 of the removed block**, including the three spaces before `#`. Only the `-x` line is gone, as instructed. |
| removed | `nvidia-smi` | Not deleted — relocated. |
| removed | `git --version` | Not deleted — relocated. |
| removed | `lsb_release -a` | Not deleted — relocated. |

Those last three moved from standalone `<pre><code>` blocks into inline `<code>`
inside the `.check` list, which is exactly the form `VOCAB-v2.md` §7 prescribes
(`Run <code>nvidia-smi</code>; it should print a driver version`). The command
**strings** are unchanged; only the element wrapping them changed. Verified by a
second diff over `<pre>` **and** inline `<code>` combined, where all three appear
on both sides.

Inline-`<code>` diff (combined pass), original → new:

- `110.2.0` — still present, promoted to a `.t--fact` tile (`<b>110.2.0</b>`) so the
  version is visible at a glance rather than buried mid-sentence. Same number.
- `build-essential` — the bare inline mention is gone; the full command
  `sudo apt-get install build-essential` survives as a `<pre>` in the Linux `.pane`.
  No fact lost.
- **Added:** `df -T` — see "my own additions" below.
- **Added:** `my_playback.toml`, `{playback_file_name}.toml` — both inside a new
  `.note--unverified` disclosing that the filename is our substitution for NVIDIA's
  placeholder. The confidence report flagged this; the old HTML did not surface it.

### One command I added that was not in the original

`df -T`, in the "writable NTFS or ext4 volume" prerequisite. `.check` requires a
"how do I know I have this" test for every item, and the exFAT constraint had no
test in the original — it only appeared as prose and as a troubleshooting entry.
`df -T` is a standard coreutils invocation, in the same category as the
`nvidia-smi` / `lsb_release -a` / `git --version` additions the confidence report
already attributes to us rather than to NVIDIA. It is not an NVIDIA command and
makes no claim about NVIDIA behaviour.

### The `-x` flag

Removed, not reintroduced anywhere. I also did not mention its removal in the page —
a reader who never knew about `-x` should not be told about a flag we do not trust.
`-c` now carries a `.note--tip` explaining when to reach for it, which is the advice
the original attached to `-c` anyway.

---

## What changed, section by section

Every section kept its `<section class="sect" data-label="…">` wrapper and its
`.shead` block verbatim (number, `<h2>`, `.mins`) so the progress rail is unaffected.
Every section gained `id="s-<slug>"`. All three `<!-- VISUAL: … -->` comments kept,
unedited, in the same sections. No images invented.

**00 · Before you start** (`#s-before-you-start`)
Now carries the `.abstract` — ten entries, one per section, each linked, each with a
one-clause description of what is in it. This is the scan layer the complaint asked
for. The three disclaimer paragraphs became a four-tile `.mosaic`: unofficial / where
sources disagree / a `.t--fact` for Kit `110.2.0` / the repo-moves warning.

**01 · What you're building** (`#s-what-youre-building`)
Restructured to answer "do I have time for this right now" first. Opens with a
`.facts` row — ~45 min, 50 GB, 1 GPU, 0 accounts — immediately followed by the two
unverified notes. The `<table>` budget became a `.ledger`. The `.grid3` of three
ideas became a `.mosaic` of `.t--text` tiles. The "how this relates to USD Composer"
prose (two paragraphs, ~150 words) became `.keys` plus a `.takeaway`. The feature-branch
paragraph became `.keys`.

**02 · Prerequisites** (`#s-prerequisites`)
The largest structural change. Eight `<h3>`-plus-paragraph blocks became one `.check`
list, each item with its test inline. GPU / driver / disk carry the `#i-gpu`,
`#i-driver`, `#i-disk` icons from Piece B of the visual map. "You do not need Python"
and "you do not need Git LFS" were pulled out into a two-tile `.mosaic` — they are
non-requirements and were getting lost among requirements. Build tools became a
`.versus` (Windows pane / Linux pane). Restricted networks became a `.note--warn`.

**03 · Clone** (`#s-clone`)
One `.step` with `#i-clone-repo`, Windows and Linux side by side in a `.versus`, and
an `.expect` line folding in what was previously two separate "what should happen" /
"how to check it worked" paragraphs.

**04 · Generate** (`#s-generate`)
Steps 2–5 (`<ol class="steps" start="2">`). The five-template `<table>` became a
`.ledger`. The three paragraphs about the template key became a three-tile `.mosaic`.
The wizard prompts stay a nested `<ol>` inside step 4 — they are genuinely ordered
and belong to that one action. The four "what template new modifies" bullets became
`.keys` inside step 5. EULA is a `.note--warn`. `template modify` and the playback
commands are `.versus` pairs.

**05 · Build** (`#s-build`)
Step 6. `.expect` quotes the success string verbatim in its own `<pre>`. The
"what gets built" paragraph became `.keys`.

**06 · First launch** (`#s-first-launch`)
Steps 7–8. Split deliberately: launching and waiting are different actions with
different failure modes, and the wait is where people give up. The two "do one real
thing" menu paths became a two-tile `.mosaic`. Closes on a `.takeaway`
(shop in the manager, commit in the `.kit` file).

**07 · File map** (`#s-file-map`)
The two `<ul>`s became a `.versus` with `.pane good` (files you edit) and `.pane bad`
(directories the tooling owns) — this is the one place where good/bad genuinely maps
onto the content. Bullets inside became `.keys`. The 110.1.0 structural-change
paragraph became `.keys`.

**08 · Troubleshooting** (`#s-troubleshooting`)
Twelve `<h3>`+prose entries became twelve `<details>` inside `.asks`. Each `<summary>`
is the **symptom** exactly as the reader experiences it; cause and fix are bolded
labels inside. The cache `<table>` became a `.ledger` inside the relevant disclosure,
so it no longer occupies screen space for the eleven readers who do not need it.

**09 · Next** (`#s-next`)
Four next moves became a `.mosaic` (`.t--code` where there is a command, `.t--text`
otherwise); `#i-package` on the packaging tile. Reading list became `.keys`. Closing
paragraph became a `.takeaway`.

---

## Claims marked `.note--unverified` — twelve, and why

Every one traces to something the confidence report flagged. Nothing was softened.

1. **50 GB disk — our own extrapolation.** Split into two notes so neither exceeds
   the word limit. The first states plainly that it is not NVIDIA's number and that
   both the README and companion tutorial were checked and state no requirement. The
   second shows the NGC arithmetic and ends "still a figure we made up". Both use the
   first person plural — no hedging verbs like "approximately" doing the work of a
   disclaimer.
2. **No NVIDIA account required.** Named explicitly as an absence-of-evidence
   conclusion. The original stated it flatly.
3. **Build time 10–30 minutes.** Marked as ours, with the contrast made explicit:
   the 5–8 minute shader figure *is* documented, this range is not.
4. **"You do not need Python".** Marked as strongly inferred from `repo.sh` execing
   `tools/packman/python.sh`, not from an NVIDIA sentence. The original asserted it
   in bold with no caveat — this was the largest honesty gap in the input.
5. **Wizard prompt wording and ordering.** Documented substance, undocumented exact
   strings, no live run.
6. **The "add application layers" prompt + the `my_playback.toml` placeholder.**
   Second note, split for length. Neither was disclosed in the original HTML.
7. **The launched application's appearance.** Marked plainly: nobody on this site has
   run the build; the viewport/stage-tree/property-panel description is inferred.
   Placed directly above the screenshot VISUAL marker, so the gap and the honest
   admission sit together.
8. **Both menu paths** (`Window → Browsers → Configurator Samples`,
   `Developer → Extensions`). Documented but untested; menu paths drift between
   releases.
9. **In-repo vs packaged template drift.** The report's structural note — packman
   package contents are not fetchable over HTTP, so the keys and defaults quoted
   throughout could in principle differ. Placed in the file-map section, next to the
   packman explanation, where a reader has the context to understand it.
10. **`chmod +x` / CRLF advice.** Kept the original's italic hedge and promoted it to
    a real `.note--unverified` inside its disclosure.
11. **Proxy/firewall cause.** Same treatment. Note explicitly separates the inferred
    cause from the real air-gap bundle.

(Twelve `note--unverified` elements; the list above groups the two-part 50 GB and
two-part wizard notes.)

Also present for contrast, so `--unverified` reads as a distinct signal rather than
the page's default tone: **three `.note--warn`** (EULA acceptance, restricted
networks, global cache clearing) and **one `.note--tip`** (`build -c`). The CSS agent
should make sure `--unverified` is distinguishable from `--warn` as well as from
`--tip` — they now appear within a screen of each other in section 02 and 04.

---

## Verification performed

| Check | Result |
|---|---|
| Commands byte-identical vs original (`<pre>` + inline `<code>`, set diff) | **Pass** — only the deliberate `-x` deletion, plus disclosed additions listed above |
| `-x` / `--rebuild` absent from output | **Pass** — zero occurrences |
| Any `<p>` or `<span>` block over ~70 words | **Pass** — zero, after trimming two notes |
| Every section has `id="s-<slug>"` | **Pass** — 10/10 |
| Every section has `.sect` + `data-label` + `.shead` | **Pass** — 10/10, unedited |
| Every section opens with something scannable | **Pass** — every one keeps its `.brief`; 00 adds `.abstract`, 01 adds `.facts` |
| `<!-- VISUAL: -->` comments preserved | **Pass** — 3/3, text unedited |
| Icons resolve to Piece B of the visual map | **Pass** — 7 used: `#i-gpu`, `#i-driver`, `#i-disk`, `#i-clone-repo`, `#i-build`, `#i-launch`, `#i-package` |
| No `<html>` / `<style>` / wrapper div | **Pass** |
| No image references | **Pass** — none added; nothing invented |

Counts: **8 steps**, **9 `.expect` lines**, **12 troubleshooting disclosures**,
**12 `.note--unverified`**, **3 `.note--warn`**, **1 `.note--tip`**,
**8 `.check` items**, **10 `.versus` pairs**, **6 `.mosaic` grids**,
**4 `.ledger` blocks**, **3 `.takeaway`**.

---

## Vocabulary notes for the CSS agent

No class was invented. Everything used is in `VOCAB-v2.md`. Four things worth knowing:

1. **`<pre>` inside `.versus > .pane` is now the dominant layout of this page** —
   ten of them. The panes must not force the code to wrap or scroll horizontally at
   typical widths; `.\repo.bat template new --generate-playback my_playback.toml` is
   the longest single line and is the one to size against. Below the `.versus`
   breakpoint the panes should stack Windows-then-Linux, not side-scroll.
2. **`<pre>` inside `.step` and inside `.t--code`** — both occur. `.t--code` tiles in
   section 09 contain two consecutive `<pre>` blocks (Windows then Linux) with no
   wrapper between them; they need vertical spacing from each other.
3. **`.ledger` is carrying tabular data in two places** (the cache paths in
   troubleshooting, the five templates in section 04) where the original used
   `<table>`. `.def` cells there contain two platform values separated by `·`. If
   `.ledger` cannot hold that much text per row, that is the place it will show.
4. **`.pane good` / `.pane bad` used once**, in the file map, outside a `.versus`
   comparison of platforms — here it is edit-these vs do-not-edit-these. If `.good`
   and `.bad` are styled with strong success/error colour, that section may read more
   alarming than intended; a neutral-positive and neutral-negative treatment fits
   better.

**No vocabulary gap encountered.** `.steps` / `.check` / `.note` covered the guide's
needs completely — the only slight stretch is `.expect`, which I used nine times for
eight steps (step 6 has two, one before and one after the success-string `<pre>`).
If `.expect` is styled as a single trailing line per step, the build step will need
it to work mid-step as well.

---

## One thing left undone, deliberately

The confidence report recommends replacing the 50 GB estimate with a measured number
from one real build on Windows and one on Linux. That remains the single highest-value
fix available to this page, along with the first-launch screenshot (visual-map gap
**G6**). Both require someone actually running the build. I marked them honestly
rather than papering over them, but marking is not the same as fixing.
