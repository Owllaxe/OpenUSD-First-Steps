# Build Your Own USD Composer

*A standalone installation and build guide for NVIDIA's Kit App Template. Not part of the chapter sequence — you can do this before, during, or after the rest of the site.*

> **Unofficial.** This site is not affiliated with, endorsed by, or reviewed by NVIDIA. Everything here was written from the public repository and public documentation, both linked throughout. Where the two disagree, or where something could not be verified, this guide says so instead of guessing.
>
> **Verified against `kit-app-template` at Kit `110.2.0` (changelog entry dated 2026-07-20).** This repository moves roughly monthly. If a command below does not match what you see, the [README](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/README.md) is the authority, not this page.

---

## 01 — What you are about to build

At the end of this guide you will have compiled and launched your own desktop application: a 3D scene authoring tool with a viewport, a stage tree, property panels, material tools, and importers. It will carry a name you chose, and its source will sit in a directory you control.

Three ideas make sense of what you are doing.

**Kit is an application framework, not an application.** The Omniverse Kit SDK is a runtime — renderer, UI toolkit, OpenUSD integration, extension loader — that NVIDIA builds applications on top of. It is not a program you launch. It is the thing programs are made of.

**Everything in Kit is an extension.** The viewport is an extension. The stage tree is an extension. The file menu is an extension. There is no monolithic core with plugins bolted on; there is only a loader and a very large number of extensions.

**An application is a list of extensions.** A Kit application is defined by a `.kit` file — a TOML document that names the extensions to load and sets configuration. That is close to the whole story. When you "build an app", you are largely assembling a curated extension list and then writing a small extension of your own to arrange the layout.

### How this relates to USD Composer

USD Composer is a scene-authoring application NVIDIA shipped as part of the Omniverse launcher-era product line. The `kit-app-template` repository includes a template named **USD Composer**, which the repo describes as a starting point for authoring complex OpenUSD scenes, aimed particularly at configurators ([template README](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/templates/apps/usd_composer/README.md)).

Be clear about what that means: you are not downloading NVIDIA's shipped USD Composer product. You are generating a *new application of your own* from a template that gives it a Composer-like feature set and layout. The template is deliberately a reduced, essential set of extensions rather than a byte-identical clone of the retail app. That is the point — it is a foundation you extend, not a product you run.

### Budget

| | |
|---|---|
| **Clone** | seconds |
| **`template new`** | 1–2 minutes of answering prompts |
| **First build** | 10–30 minutes, mostly downloading the Kit SDK and extension packages |
| **First launch** | **5 to 8 minutes** — shaders compile on first run. This is documented and expected, not a hang ([troubleshooting doc](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/usage_and_troubleshooting.md)) |
| **Later launches** | tens of seconds |
| **Disk** | **NVIDIA does not publish a figure.** Plan for **50 GB free** and you will be comfortable. See the note below. |

**On disk space:** neither the README nor the companion tutorial states a disk requirement — I checked both and found none. For scale, NVIDIA's NGC listings put the Kit SDK at roughly 1 GB compressed, and the air-gapped bundle including all core and sample extensions at roughly 5.7 GB compressed ([NGC catalog](https://catalog.ngc.nvidia.com/orgs/nvidia/teams/omniverse/resources/kit-sdk-airgap-linux)). Uncompressed, plus a build tree, plus the shader and extension caches, plus the packman package cache — 50 GB is a safe working figure but it is **my estimate, not NVIDIA's**. Note also that the caches do not live in your project directory; see the Troubleshooting section for where they go.

### One thing to know before you start

The public `kit-app-template` repository tracks a **feature branch** of the Kit SDK — regularly updated, intended for prototyping and testing. For production work NVIDIA points to the Production Branch distributed through NGC ([stated at the top of the README](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/README.md)). For learning, the feature branch is exactly what you want. Just do not be surprised when it changes under you.

---

## 02 — Prerequisites

Each item has a test. Run the test; do not assume.

### An NVIDIA RTX GPU

The README requires an RTX-capable NVIDIA GPU and recommends RTX 3070 or better ([README](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/README.md)).

This is a hard requirement, not a recommendation. The RTX renderer is central to the application; there is no software fallback that will give you a usable experience.

**Test:**

```bash
nvidia-smi
```

If the command is not found, you do not have an NVIDIA driver installed. If it prints a table, read the GPU name and the driver version out of the header.

### A recent enough driver

The README states minimums of **550.54.15 on Linux** and **551.78 on Windows**, and notes that newer drivers may work but are not equally validated ([README](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/README.md)).

**Test:** the `Driver Version` column in `nvidia-smi` output. If yours is lower, update from [nvidia.com/drivers](https://www.nvidia.com/en-us/drivers/) before going further. An out-of-date driver typically fails at first launch, after you have already spent half an hour building — check it now.

### A supported OS

Windows 10 or 11, or Linux (Ubuntu 22.04 or newer) ([README](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/README.md)).

There is no macOS support. There is no path to macOS support. If you are on a Mac, you need a Linux or Windows machine, or a cloud instance with an NVIDIA GPU.

**Test (Linux):**

```bash
lsb_release -a
```

### Git

**Test:**

```bash
git --version
```

Install from [git-scm.com/downloads](https://git-scm.com/downloads) if missing.

Note that **Git LFS is no longer required** — the 110.1.2 changelog entry records its removal from the prerequisites ([CHANGELOG](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/CHANGELOG.md)). Older guides and blog posts still tell you to install it. You can ignore them.

### Build tools — only if you write C++

You do **not** need these for the USD Composer template as generated. The template's own extension is Python. Add them only when you decide to write a C++ extension.

- **Windows:** Visual Studio 2019 or 2022 with the *Desktop development with C++* workload, plus the Windows SDK ([README](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/README.md)).
- **Linux:** `build-essential`. Install with:

```bash
sudo apt-get install build-essential
```

### Python — you do not need to install it

This trips people up. **Do not install Python for this.** The repository ships its own Python through packman (see `tools/packman/` and the `repo.sh` entry point, which execs `tools/packman/python.sh`). Your system Python is not used and its version does not matter. There is no virtualenv to create and no `pip install` step.

### Internet access, and a warning about restricted networks

The build downloads the Kit SDK, the repo tooling, and every extension package from NVIDIA-hosted registries. This is not optional and it is not small.

If you are behind a corporate proxy, a strict firewall, or an aggressive endpoint-protection product, expect trouble at the build step. NVIDIA does publish an air-gapped SDK bundle on NGC for genuinely disconnected environments, but that is a different workflow from this guide.

### Where you put the repository matters

Two filesystem constraints, both documented in the [troubleshooting doc](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/usage_and_troubleshooting.md):

1. **Windows path length.** Keep the repo near the root of a drive. `C:\kit\` is a good choice. A deep path under `C:\Users\yourname\Documents\Projects\...` can blow the Windows path limit during build or package, and the resulting errors are confusing.
2. **exFAT will not work.** The tooling relies on junctions and symlinks. exFAT does not support them and builds fail. Use NTFS on Windows or ext4 on Linux. This bites people using external drives.

---

## 03 — Clone the repository

Pick a short path. On Windows, `C:\kit` or similar; on Linux, anywhere in your home directory is fine.

**Windows (PowerShell):**

```powershell
cd C:\
git clone https://github.com/NVIDIA-Omniverse/kit-app-template.git
cd kit-app-template
```

**Linux:**

```bash
git clone https://github.com/NVIDIA-Omniverse/kit-app-template.git
cd kit-app-template
```

**What should happen:** a clone of a few tens of megabytes. This is just scaffolding — the tooling, the SDK, and the template packages are all downloaded later, on first use.

**How to check it worked:** listing the directory should show `repo.bat`, `repo.sh`, `repo.toml`, `premake5.lua`, `templates/`, and `tools/`. There is no `source/` directory yet, and no `_build/`. You create the first one in the next step; the tooling creates the second.

Every command from here on is run from inside this directory.

---

## 04 — Generate the application from the template

`repo` is the task runner for this repository. `repo.bat` on Windows, `repo.sh` on Linux — same tool, same subcommands, and the only difference in every command below is that prefix.

Before creating anything, look at what is available:

**Windows:**

```powershell
.\repo.bat template list
```

**Linux:**

```bash
./repo.sh template list
```

**What should happen:** the very first `repo` command you run bootstraps the tooling — it downloads packman and the `repo_*` tool packages into `_repo/`. This takes a minute or two and prints a lot of download progress. Subsequent commands start instantly.

**You will be asked to accept the Omniverse licensing terms** on first use of the template tool ([README](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/README.md)). Acceptance is recorded as a breadcrumb file, `.omniverse_eula_accepted.txt`, at the repo root (it appears in [`.gitignore`](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/.gitignore)). Accepting binds you to the [NVIDIA Software License Agreement](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-software-license-agreement/) and the [Product-Specific Terms for NVIDIA Omniverse](https://www.nvidia.com/en-us/agreements/enterprise-software/product-specific-terms-for-omniverse/). No NVIDIA developer account or login is required for any step in this guide.

You should see application templates including **Kit Service**, **Kit Base Editor**, **USD Composer**, **USD Explorer**, and **USD Viewer**, plus extension templates and streaming layer templates.

### The five application templates, and which one you want

| Template | What it is |
|---|---|
| **Kit Service** | Headless. No UI at all. For services built on Kit functionality. |
| **Kit Base Editor** | The minimal graphical app — loads, manipulates and renders USD through a GUI. The smallest useful starting point. |
| **USD Composer** | **The one you want.** Scene authoring for complex USD, aimed at configurators. |
| **USD Explorer** | For exploring and collaborating on large scenes. Review-oriented rather than authoring-oriented. |
| **USD Viewer** | Viewport only, built to be streamed to a web page. |

Names and descriptions from the [README](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/README.md).

**The exact name is `USD Composer`** — that is the display string you select in the wizard. Its internal template key is `omni_usd_composer` and it renders from `apps/usd_composer/omni.usd_composer.kit`, both visible in [`templates/sample_templates.toml`](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/templates/sample_templates.toml). You will not type either of those in the wizard, but you will need the key if you later script this with `template replay`.

If you want the lightest possible thing to poke at rather than a Composer-like app, take **Kit Base Editor** instead — everything else in this guide applies unchanged except that it has no setup extension prompt.

### Run the wizard

**Windows:**

```powershell
.\repo.bat template new
```

**Linux:**

```bash
./repo.sh template new
```

**What should happen:** an interactive prompt sequence you navigate with the arrow keys and Enter. Answer as follows.

1. **What do you want to create?** → `Application`
2. **Which template?** → `USD Composer`
3. **Name of the application `.kit` file** — namespaced, lowercase, alphanumeric. The template's default is `my_company.my_usd_composer`. Use your own namespace: `mystudio.composer`. This becomes a real filename, so the naming rules are not decorative.
4. **Application display name** — free text, shown in the title bar. Default is `My USD Composer`.
5. **Version** — semantic versioning recommended. Default `0.1.0`.

Then, because USD Composer requires one, you are prompted for a **setup extension**. The wizard tells you it needs `omni_usd_composer_setup`. This extension is where the application's layout, its window arrangement, and its extension configuration live ([template README](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/templates/apps/usd_composer/README.md)). It is generated as editable source in your project — it is the file you will edit first when you want to change how your app looks.

6. **Extension name** — default `my_company.my_usd_composer_setup_extension`. Match your namespace: `mystudio.composer.setup`.
7. **Extension display name** and **version** — as above.

Defaults are fine everywhere if you are only testing. All defaults above are from [`templates/sample_templates.toml`](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/templates/sample_templates.toml).

You may also be asked whether to **add application layers**. Say **No**. Layers add optional capability — notably streaming to a browser — and you do not need them to run locally. You can add them later without regenerating anything:

**Windows:**

```powershell
.\repo.bat template modify
```

**Linux:**

```bash
./repo.sh template modify
```

**How to check the wizard worked.** The tool reports the path it created and, more usefully, edits three things on your behalf ([tooling guide](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/kit_app_template_tooling_guide.md)):

- `source/apps/<your-app>.kit` — your application definition, now on disk
- `premake5.lua` — gains a `define_app("<your-app>.kit")` line so the build system finds it
- `repo.toml` — your app path is added to `repo_precache_exts.apps`
- `source/rendered_template_metadata.json` — records what was rendered, which is what makes `template modify` and `template list` work later

If `git status` shows changes to `premake5.lua` and `repo.toml` and a new `source/` directory, the wizard did its job.

### Scripting it (optional)

If you want this reproducible in CI, record the answers and replay them:

**Windows:**

```powershell
.\repo.bat template new --generate-playback my_playback.toml
.\repo.bat template replay my_playback.toml
```

**Linux:**

```bash
./repo.sh template new --generate-playback my_playback.toml
./repo.sh template replay my_playback.toml
```

Documented in the [tooling guide](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/kit_app_template_tooling_guide.md).

---

## 05 — Build

**Windows:**

```powershell
.\repo.bat build
```

**Linux:**

```bash
./repo.sh build
```

**What should happen:** a long stretch of downloading — the Kit SDK itself and every extension your `.kit` file depends on — followed by the actual build. Ten to thirty minutes on a first run, depending mostly on your connection. Almost all of it is network, not CPU.

**How to know it worked.** The README states the success message verbatim:

```text
BUILD (RELEASE) SUCCEEDED (Took XX.XX seconds)
```

You will also now have a `_build/` directory that was not there before. It is large. It is also disposable — it is regenerated from `source/` and is correctly gitignored.

Two useful flags ([tooling guide](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/kit_app_template_tooling_guide.md)):

```bash
./repo.sh build -c   # clean the build directory first
./repo.sh build -x   # rebuild from scratch
```

Reach for `-c` when a build starts behaving oddly after you have edited configuration by hand. It is the first thing to try and it costs you nothing but time.

**A note on what gets built.** Build compiles everything in `source/`. Every time you run `template new`, another app lands there and joins the build. For experimenting that is fine. Once a project is real, the repo's own guidance is to split projects apart so you are not rebuilding four applications to test one ([troubleshooting doc](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/usage_and_troubleshooting.md)).

---

## 06 — First launch

**Windows:**

```powershell
.\repo.bat launch
```

**Linux:**

```bash
./repo.sh launch
```

You are prompted to pick which `.kit` file to run. Choose your Composer app.

**Now wait.** The first launch takes **5 to 8 minutes** while shaders compile, and this is stated twice in NVIDIA's own docs because everyone assumes it has hung ([README](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/README.md), [troubleshooting doc](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/usage_and_troubleshooting.md)). A window may appear early and sit there looking frozen. Leave it alone. Go make coffee. Subsequent launches take seconds, because the compiled shaders are cached.

If you kill it during shader compilation you will simply pay the same cost again next time.

**What you should see:** a full authoring environment — viewport in the centre, stage tree listing the prims in your scene, a property panel for the selected prim, a content browser, menus across the top. The title bar shows the display name you chose. This is your application, running your `.kit` file.

### Do one real thing

Reading a viewport does not make it feel like yours. Try this instead, straight from the template's own README:

**Window → Browsers → Configurator Samples**

That opens a browser of configurator sample content. Load one, orbit around it, select something in the stage tree, and change a value in the property panel. Now you have driven the thing you built.

Then, to see the extension model directly:

**Developer → Extensions**

That is the Extension Manager. Every entry is a component; toggling one on loads it into the running application immediately, no restart. Turn something on and watch a new panel appear.

The critical detail: **enabling an extension here is temporary.** It lasts for this session only. To make it a permanent part of your application you add it to the `[dependencies]` section of your `.kit` file and rebuild — for example, adding the layer view means adding `omni.kit.widget.layers` ([template README](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/templates/apps/usd_composer/README.md)):

```toml
[dependencies]
"omni.kit.widget.layers" = {}
```

The Extension Manager is where you shop. The `.kit` file is where you commit. That loop — browse, try, then write it into the `.kit` file and rebuild — is the core development cycle for a Kit application.

---

## 07 — Where the interesting files are

A map of what matters, and what to ignore.

**Files you edit:**

- **`source/apps/<your-app>.kit`** — *the most important file in the project.* TOML. Its `[dependencies]` table is the extension list that defines your application; the rest is settings. Adding a feature usually means adding a line here.
- **`source/extensions/<your-setup-extension>/`** — your Composer setup extension. This is where the layout, window arrangement, and startup configuration live. Editing the app's appearance starts here.
- **`premake5.lua`** — build configuration. Contains a `define_app()` call per application. `template new` maintains this; you only touch it if you create a `.kit` file by hand.
- **`repo.toml`** — repository-level tooling configuration, including the `repo_precache_exts.apps` list and the package name used by `repo package`.
- **`tools/VERSION.md`** — the version stamped on packages by `repo package`. Deliberately separate from any `.kit` file version, because a package can contain several apps ([tooling guide](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/kit_app_template_tooling_guide.md)).

**Directories the tooling owns — do not edit, do not commit:**

- **`_build/`** — build output. The runnable application lives at roughly `_build/{platform}/{config}/`. Disposable.
- **`_repo/`** — downloaded tooling packages *and*, since 110.1.0, the template packages themselves. Disposable.
- Anything else beginning with `_` — `.gitignore` excludes `_*/` wholesale.

**One structural change worth knowing about.** As of the 110.1.0 release, templates are no longer plain files inside the repository. They are versioned packages (`kit_core_templates`, `kit_sample_templates`) declared in `tools/deps/repo-deps.packman.xml` and resolved into `_repo/deps/` ([CHANGELOG](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/CHANGELOG.md)). At the time of writing both are pinned to `110.2.0+feature.11994.96415c1d.gl`. The practical consequences:

- Your project directory contains only your own code and configuration. Template boilerplate stays out of it.
- The `templates/` directory still visible at the repo root is a reference copy. The wizard reads from `_repo/deps/`.
- Older tutorials that tell you to edit files under `templates/` to change what gets generated are describing a model that no longer applies.

---

## 08 — Troubleshooting

Ordered roughly by how often people hit them.

### The app seems to hang on first launch

It is compiling shaders, and it will take 5 to 8 minutes. Documented behaviour. Do not kill it — you will only pay the cost again. If it is still unresponsive after fifteen minutes, then start suspecting the driver.

### Build fails, or the app builds but does not appear in the launch list

Almost always a desynchronisation between the three places an application must be registered. The [troubleshooting doc](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/usage_and_troubleshooting.md) is explicit that a build is determined by:

1. the `apps` array under `[[repo_precache_exts]]` in `repo.toml`
2. the `define_app()` calls in `premake5.lua`
3. the `.kit` files actually present in `source/apps/`

**All three must list the same `.kit` files.** `template new` keeps them in sync; hand-editing breaks them. Open all three, compare, fix, then:

```bash
./repo.sh build -c
```

### Build fails on Windows with path or file-not-found errors

Windows path length. Move the repository closer to the drive root — `C:\kit\kit-app-template` rather than something nested under your user profile — and rebuild clean. This is a documented recommendation, not folklore.

### Build fails with symlink or junction errors

You are on an exFAT volume. The tooling requires a filesystem supporting junctions and symlinks. Move to NTFS or ext4. Common when working from an external or removable drive.

### Stale, wrong, or missing dependencies

Clear the application's own caches at launch time ([troubleshooting doc](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/usage_and_troubleshooting.md)). The `--` separator matters: everything after it is passed straight through to Kit rather than consumed by `repo`.

**Windows:**

```powershell
.\repo.bat launch -- --clear-cache --clear-data --reset-user
```

**Linux:**

```bash
./repo.sh launch -- --clear-cache --clear-data --reset-user
```

If that is not enough, there are global caches outside your project. **Clearing these forces a full rebuild of everything on your machine** — use them as a last resort:

| Cache | Windows | Linux |
|---|---|---|
| Extension and application data | `%LOCALAPPDATA%\ov` | `$HOME/.local/share/ov` |
| packman packages | `%PM_PACKAGES_ROOT%`, defaulting to `{drive}\packman-repo` | `$PM_PACKAGES_ROOT`, defaulting to `$HOME/.cache/packman` |
| uv | `%LOCALAPPDATA%\uv\cache` | `$HOME/.cache/uv` |

This table is also the answer to "why is my C: drive full when the project is on D:" — the caches do not live with your project.

### The application crashes at startup, or the renderer will not initialise

Check your driver version against the minimums (550.54.15 Linux / 551.78 Windows). This is the single most common cause. On Linux, also confirm you are on the NVIDIA proprietary driver and not Nouveau, and that you are not running inside a remote session with no GPU access.

### A custom extension will not import, or breaks other extensions

Do not use a top-level namespace that collides with a Python standard library module — `random`, `sys`, `xml` and friends. Kit may try to load extensions out of those modules and the resulting failures are baffling. Namespace properly: `mystudio.composer.myfeature`, not `random.myfeature`. Documented in the [troubleshooting doc](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/usage_and_troubleshooting.md).

### An extension I enabled disappeared after restart

Working as designed. The Extension Manager enables things for the current session only. Persist it by adding the extension to `[dependencies]` in your `.kit` file and rebuilding.

### `./repo.sh: Permission denied` on Linux

Not documented in the repo, but it comes up with any shell-script entry point:

```bash
chmod +x repo.sh
```

If you cloned on Windows and copied the tree to Linux, you may also have CRLF line endings, which produce a `bad interpreter` error. `dos2unix repo.sh` fixes that. *(Inferred from general practice, not from NVIDIA docs.)*

### Downloads fail or hang at the build step

Corporate proxy, firewall, or endpoint protection interfering with packman's downloads from NVIDIA's registries. Try from an unrestricted network to confirm the diagnosis. For genuinely air-gapped environments NVIDIA publishes an air-gapped SDK bundle on NGC, but that is a separate workflow. *(Cause inferred; the air-gap bundle is real and listed on [NGC](https://catalog.ngc.nvidia.com/orgs/nvidia/teams/omniverse/resources/kit-sdk-airgap-linux).)*

### `launch --package` no longer works the way a tutorial said

It is deprecated as of 110.1.2 and slated for removal. Decompress the package archive and run the extracted application's `.bat` or `.sh` directly instead ([CHANGELOG](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/CHANGELOG.md)). Note also that when running from an extracted package, the `repo` tool is not available — pass arguments straight to the script:

```bash
my.app.kit.sh --/app/auto_load_usd=/absolute/path/to/asset.usd
```

### Docker is eating my disk (Linux)

Only relevant if you have been using `repo package_container`. Check with `docker system df`, then `docker container prune` for routine cleanup. `docker system prune` is far more aggressive — read what it intends to delete before agreeing.

---

## 09 — Where to go next

**Ship what you built.** Package it for distribution:

```bash
./repo.sh package
```

```powershell
.\repo.bat package
```

Name it explicitly with `-n` / `--name`, or produce a thin package containing only your custom extensions and the configuration needed to pull the rest from a registry with `--thin`. Remember the version comes from `tools/VERSION.md`, not from your `.kit` file.

**Test it.** Each application template ships a starter test suite. Build first — testing runs against the build directory:

```bash
./repo.sh test
```

**Stream it to a browser.** Add a streaming layer with `template modify`, then pair it with the [web-viewer-sample](https://github.com/NVIDIA-Omniverse/web-viewer-sample). Launch with `-- --no-window` so the desktop window does not fight the streaming client.

**Discover the tooling.** Every command self-documents:

```bash
./repo.sh -h
./repo.sh template -h
```

**Canonical reading**, in the order I would take it:

- [Kit SDK Companion Tutorial](https://docs.omniverse.nvidia.com/kit/docs/kit-app-template/latest/docs/intro.html) — the guided walkthrough of what the template abstracts away
- [kit-app-template repository](https://github.com/NVIDIA-Omniverse/kit-app-template) — README and per-template READMEs; the authority when this page and it disagree
- [Kit SDK Tooling Guide](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/kit_app_template_tooling_guide.md) — full options for every `repo` subcommand
- [Usage and Troubleshooting](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/readme-assets/additional-docs/usage_and_troubleshooting.md) — the source for most of section 08
- [Omniverse Kit SDK Manual](https://docs.omniverse.nvidia.com/kit/docs/kit-manual/latest/index.html) — reference for the framework itself
- [Developing an Omniverse Kit-Based Application](https://learn.nvidia.com/courses/course-detail?course_id=course-v1:DLI+S-OV-11+V1) — NVIDIA's free DLI course; account required
- [CHANGELOG](https://github.com/NVIDIA-Omniverse/kit-app-template/blob/main/CHANGELOG.md) — read this before upgrading; it is where breaking changes are announced

**The one habit worth forming:** when you next pull this repository, read the changelog first. The 110.1.0 entry silently relocated where templates live. The 110.1.2 entry dropped a prerequisite and deprecated a flag. Those are the kinds of changes that make an old tutorial — including this one — quietly wrong.
