# 06 — Install Guide: Confidence Report

Research performed 2026-08-07. Every primary source below was fetched as **raw file content** from `raw.githubusercontent.com` on the `main` branch, or listed via the GitHub contents API — not from a rendered page or a summary. That matters: rendered GitHub pages and search snippets were stale in at least one case during this research.

**Repository state at time of writing:** `NVIDIA-Omniverse/kit-app-template`, branch `main`, most recent CHANGELOG entry `[110.2.0] - 2026-07-20`.

---

## Headline answers

| Question | Answer | Confidence |
|---|---|---|
| Composer-like template name | **`USD Composer`** (wizard display string). Internal key `omni_usd_composer`; source `apps/usd_composer/omni.usd_composer.kit` | **Verified — primary source** |
| Kit SDK version targeted | **110.2.0** | **Verified — primary source** |
| Template package pin | `kit_core_templates` and `kit_sample_templates` both at `110.2.0+feature.11994.96415c1d.gl` | **Verified — primary source** |
| Overall command sequence | clone → `template new` → `build` → `launch` | **High confidence.** Every command verified against raw README, tooling guide, and the USD Composer template README, which agree with each other |

---

## Per-claim verification

### Commands

| Claim in guide | Source URL | Confidence |
|---|---|---|
| `git clone https://github.com/NVIDIA-Omniverse/kit-app-template.git` | raw README.md §Quick Start 1a | Verified |
| `./repo.sh template new` / `.\repo.bat template new` | raw README.md §2; tooling guide; usd_composer README | Verified (three independent files agree) |
| `./repo.sh template list` / `.bat` | raw `readme-assets/additional-docs/kit_app_template_tooling_guide.md` | Verified |
| `./repo.sh template modify` / `.bat` | tooling guide; also raw README.md §DGXC note | Verified |
| `./repo.sh template new --generate-playback {file}.toml` | tooling guide | Verified — note the guide shows `{playback_file_name}.toml` as a placeholder; I substituted `my_playback.toml`. Placeholder substitution is mine |
| `./repo.sh template replay {file}.toml` | tooling guide | Verified |
| `./repo.sh build` / `.\repo.bat build` | raw README.md §3; tooling guide | Verified |
| `./repo.sh build -c` (clean) | tooling guide (`-c` / `--clean`); troubleshooting doc repeats it | Verified |
| `./repo.sh build -x` (rebuild) | tooling guide | **Check this one.** The tooling guide literally reads "**`x` or `--rebuild`**" — with no hyphen before the `x`. That is almost certainly a typo in NVIDIA's doc and the real flag is `-x`, which is what I wrote. **I could not confirm this.** Either verify by running `./repo.sh build -h`, or cut the `-x` line from the guide. `-c` is safe and covers the same need |
| `./repo.sh launch` / `.\repo.bat launch` | raw README.md §4; tooling guide | Verified |
| `./repo.sh launch -- --clear-cache --clear-data --reset-user` | raw troubleshooting doc, verbatim including the `--` separator | Verified |
| `./repo.sh launch -- --no-window` | usd_composer README §Local Streaming | Verified |
| `./repo.sh test` / `.\repo.bat test` | raw README.md §Tools; tooling guide; usd_composer README | Verified |
| `./repo.sh package` / `.\repo.bat package` | raw README.md §Tools; tooling guide | Verified |
| `package -n` / `--name`, `package --thin` | tooling guide | Verified |
| `./repo.sh -h`, `./repo.sh template -h` | raw README.md §Tools; tooling guide preamble | Verified |
| `sudo apt-get install build-essential` | raw README.md §Required Software Dependencies | Verified |
| `nvidia-smi`, `git --version`, `lsb_release -a`, `chmod +x`, `dos2unix` | — | **My own additions.** Standard commands, not from NVIDIA docs. Correct as commands; the *interpretation* ("if this fails you lack a driver") is my inference |
| `my.app.kit.sh --/app/auto_load_usd=...` | tooling guide §Important Notes When Launching | Verified as a pattern. The guide's own example is `my.app.kit.sh --/app/auto_load_usd=path/to/asset.usd`; I used an absolute path per the same doc's advice |
| `docker system df` / `container prune` / `system prune` | raw troubleshooting doc | Verified |
| `[dependencies]` / `"omni.kit.widget.layers" = {}` | usd_composer README §Adding Extension to .kit File — names `omni.kit.widget.layers` as the layer view example | Verified |

### Version numbers

| Claim | Source | Confidence |
|---|---|---|
| Kit `110.2.0`, dated 2026-07-20 | raw CHANGELOG.md, top entry | Verified |
| Templates pinned `110.2.0+feature.11994.96415c1d.gl` | raw `tools/deps/repo-deps.packman.xml` | Verified |
| Driver ≥ `550.54.15` Linux, `≥ 551.78` Windows | raw README.md §Prerequisites | Verified |
| Ubuntu 22.04+, Windows 10/11 | raw README.md §Prerequisites | Verified |
| RTX 3070 or better recommended | raw README.md §Prerequisites | Verified |
| VS 2019/2022 + Windows SDK, C++ only | raw README.md | Verified |
| Git LFS **no longer** required | raw CHANGELOG.md, `[110.1.2] - 2026-06-24` §Removed | Verified |
| `launch -p/--package` deprecated | raw CHANGELOG.md `[110.1.2]`; tooling guide; usd_composer README | Verified (three sources) |
| Templates became packman packages in 110.1.0 | raw CHANGELOG.md `[110.1.0] - 2026-04-06` | Verified |
| Repo `VERSION.md` contains `0.1.0` | raw VERSION.md | Verified — but I deliberately did **not** put this in the guide. It is the repo template's own version, not the Kit version, and printing it would confuse readers |

### Template names and defaults

All from raw `templates/sample_templates.toml` and `templates/core_templates.toml` — **Verified, primary source:**

- `omni_usd_composer` → display name `USD Composer`, subpath `apps/usd_composer/omni.usd_composer.kit`
- defaults: `application_name = "my_company.my_usd_composer"`, `application_display_name = "My USD Composer"`, `version = "0.1.0"`
- required setup extension: `omni_usd_composer_setup`, default extension name `my_company.my_usd_composer_setup_extension`
- also confirmed present: `omni_usd_explorer`, `omni_usd_viewer` (sample_templates.toml); `kit_base_editor`, `kit_service` (core_templates.toml)
- streaming layer templates `omni_default_streaming`, `nvcf_streaming` exist as `ApplicationLayerTemplate`

**Structural note I want you to be aware of:** `templates/templates.toml` in the repo points at `file://${root}/_repo/deps/kit_core_templates/core_templates.toml` and the sample equivalent — i.e. the *packages*, not the in-repo `templates/` directory. The `templates/` directory at the repo root still exists and still contains `usd_composer/omni.usd_composer.kit` and its README. I read the in-repo copies. **They should be identical to the packaged copies, but I could not verify that** — packman package contents are not fetchable over plain HTTP. If the packaged templates have drifted, the template *keys and defaults* I quote could differ. Low risk, non-zero.

### Facts about behaviour

| Claim | Source | Confidence |
|---|---|---|
| First launch 5–8 min for shader compilation | raw README.md §4 and raw troubleshooting doc — both state it | Verified |
| `BUILD (RELEASE) SUCCEEDED (Took XX.XX seconds)` | raw README.md §3, verbatim | Verified |
| License/EULA prompt on first `template new` | raw README.md §2 note; usd_composer README | Verified |
| `.omniverse_eula_accepted.txt` breadcrumb at repo root | raw `.gitignore` — entry `/.omniverse_eula_accepted.txt` | Verified (inferred purpose from filename, but unambiguous) |
| **No NVIDIA account or login needed** | — | **Inferred.** No login step appears anywhere in the README or template docs, and the clone is a public repo. But this is an absence-of-evidence claim. Reasonably safe; flag if you want to be conservative |
| Windows long path recommendation | raw troubleshooting doc | Verified |
| exFAT unsupported (junctions/symlinks) | raw troubleshooting doc | Verified |
| Three-way build sync: `repo.toml` / `premake5.lua` / `source/apps` | raw troubleshooting doc §Build Issues, stated explicitly | Verified |
| Cache paths (`%LOCALAPPDATA%\ov`, `$PM_PACKAGES_ROOT`, uv cache) | raw troubleshooting doc §Caching and Persistent Data | Verified, including the packman defaults |
| Extension namespace must not shadow stdlib modules | raw troubleshooting doc | Verified |
| `template new` edits `premake5.lua`, `repo.toml`, `rendered_template_metadata.json` | tooling guide §What `template new` Modifies | Verified |
| Extension Manager enables per-session only; `.kit` for persistence | usd_composer README §Customization | Verified |
| Windows menu path **Window → Browsers → Configurator Samples** | usd_composer README, stated as "Select **Window > Browsers > Configurator Samples**" | Verified as documented — but **untested by me.** Menu paths are exactly the kind of thing that drifts between Kit releases |
| **Developer → Extensions** menu path | usd_composer README §Enable Extension: "From the running application select `Developer` > `Extensions`" | Verified as documented, untested |
| Repo tracks a **feature branch**; production branch on NGC | raw README.md §Feature Branch Information | Verified |
| Kit ships its own Python; system Python irrelevant | raw `repo.sh` — execs `tools/packman/python.sh` | **Strongly inferred, not stated.** The README never says "you don't need Python", but `repo.sh` demonstrably uses a packman-provided interpreter and no Python appears in the prerequisites list. I am confident, but it is my conclusion, not NVIDIA's sentence |
| `_build/{platform}/{config}/` layout | companion tutorial page shows `./_build/{platform}/{config}/kit/kit _build/{platform}/{config}/apps/{app_name}.kit` | Verified for the pattern. I hedged with "roughly" in the guide |

---

## Things I could NOT verify — check these before publishing

### 1. Disk space — no NVIDIA figure exists

I searched the README, the companion tutorial page, and the troubleshooting doc. **None states a disk requirement.** The "50 GB" number in the guide is **mine**, extrapolated from NGC package sizes (Kit SDK ≈ 1.08 GB compressed; air-gap bundle ≈ 5.73 GB compressed, per NGC catalog listings surfaced in search — I did not fetch the NGC pages directly, they are behind a JS catalog UI).

The guide labels this explicitly as my estimate and says NVIDIA publishes no figure. **I recommend keeping that framing.** If you can do one real build on a Windows and a Linux box and measure `_build/`, `_repo/`, and the packman cache, replace my estimate with a measured number — that would be genuinely more useful than anything NVIDIA publishes.

### 2. The `-x` / `--rebuild` build flag

As above. NVIDIA's tooling guide writes it without a leading hyphen, which reads as a typo. I wrote `-x`. **Unverified.** Run `./repo.sh build -h` and confirm, or delete that line.

### 3. Build timing — "10 to 30 minutes"

**Entirely my estimate.** NVIDIA documents the 5–8 minute *shader* figure but says nothing about build duration. It is dominated by download speed, so it is genuinely variable, but the range is unsourced. Consider softening to "expect a long download-bound first build" if you want zero unsourced numbers.

### Also unverified, lower stakes

- **What the launched app actually looks like.** I never ran it. The description of viewport / stage tree / property panel / content browser is inferred from what a USD authoring app contains and from the two screenshots referenced in NVIDIA's READMEs (`usd_composer_default_launch.png`), which I did not view. Plausible; unconfirmed.
- **Exact wizard prompt wording and ordering.** Taken from the usd_composer README's documented prompt list. Real wizards drift from their documentation. The *substance* (app name → display name → version → setup extension name → display name → version) is documented; exact strings may differ.
- **The "add application layers?" prompt.** The top-level README shows it for Kit Base Editor. The usd_composer README does *not* show it in its prompt list. I wrote "you may also be asked" to hedge. Correct hedge, but be aware the flow may differ between templates.
- **Linux `chmod +x` / CRLF advice.** Labelled inferred in the guide itself. Not in any NVIDIA doc.
- **Proxy/firewall failure mode.** Labelled inferred in the guide. The air-gap bundle it points at is real.
- **`docs/packaging_app.md`.** Both the tooling guide and the usd_composer README link to it via relative paths (`../../docs/packaging_app.md`). There is **no `docs/` directory in the repo root listing.** Those links appear broken. I did not link to it anywhere in the guide — deliberately.

---

## Licensing compliance

No NVIDIA prose was reproduced. All explanatory text is original. Reproduced verbatim, as facts:

- command strings and flags
- file and directory paths
- version numbers
- template names and default variable values
- the build success string `BUILD (RELEASE) SUCCEEDED (Took XX.XX seconds)` — a program's console output, quoted so readers can pattern-match it
- menu paths (`Window > Browsers > Configurator Samples`, `Developer > Extensions`) — UI labels

Every substantive claim links out to the canonical NVIDIA page rather than restating it. The unofficial/not-affiliated disclaimer appears at the top of both the Markdown and the HTML.

---

## Deliverables

- `parts/06-install-guide.md` — full guide, source URLs cited inline
- `parts/06-install-guide.html` — HTML fragment, 10 sections numbered 00–09, `data-label` on each, `.brief` cards, `.grid3` used once in section 01, 4 `<!-- VISUAL: -->` markers (Kit architecture diagram, wizard screenshot, launched-app screenshot, and none elsewhere). No `<html>`/`<head>`/`<style>`.
- `parts/06-install-notes.md` — this file

**HTML caveat:** the guide uses `<table>` and `<h3>` elements. I did not see either in `05-intro-chapter.html`, so **the site CSS may not style them.** The tables are genuinely the right form for the cache-path and template-comparison content, but check them in the browser; if they are unstyled, either add table rules to the stylesheet or convert those three tables to `.grid3` cards or definition lists.
