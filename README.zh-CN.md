# OpenUSD First Steps — OpenUSD 与 NVIDIA Omniverse 学习门户

[English](README.md) · **简体中文**

两个静态、自包含的 **OpenUSD** 与 **NVIDIA Omniverse** 学习站点，内容由 NVIDIA 的文档重新组织而来。无需构建步骤，也无需服务器。

| | 在线访问 | 源文件 |
|---|---|---|
| **First Steps in OpenUSD**（当前版本） | [`/`](https://owllaxe.github.io/OpenUSD-First-Steps/) | `index.html` + `files/` |
| **First Steps in OpenUSD 中文版** | [`/zh/`](https://owllaxe.github.io/OpenUSD-First-Steps/zh/) | `zh/index.html` + `files/` |
| **USD Sandbox（USD 沙盒）** —— 交互式工具 | [`/zh/sandbox.html`](https://owllaxe.github.io/OpenUSD-First-Steps/zh/sandbox.html) · [English](https://owllaxe.github.io/OpenUSD-First-Steps/sandbox.html) | `sandbox.html` + `files/24-*` |
| **v13 学习门户**（旧版） | [`/v13/`](https://owllaxe.github.io/OpenUSD-First-Steps/v13/) | `v13/` |

---

## First Steps in OpenUSD —— 当前站点

一个单页阅读器，六个章节按依赖顺序排列，每一章只使用前面章节已经介绍过的词。

- **6 章 · 33 节 · 约 1.7 小时**，另附一份独立指南，教你用 NVIDIA 的 Kit App Template 构建自己的 USD Composer。
- **61 张内联 SVG 插图**，配色取自页面本身的调色板 token；另有 7 张图表资源沿用自参考资料集。
- **扫读层** —— 每一章开头都有一屏的小节地图，侧边的小节导轨会跟踪你的阅读位置。
- **开场动画** —— 一段 WebGL 着色器开场，遵守 `prefers-reduced-motion`，任何交互都会跳过它，每个标签页只播放一次；如果 WebGL 不可用，则直接不显示。

### 中文版

`/zh/` 是整个阅读器的简体中文版：首页、菜单、导轨、安装指南和全部六章。页头和菜单里都有 EN / 中文 切换，在章节中途切换时会停在同一个小节。

- 术语第一次出现时写成中文并附英文，例如 舞台（Stage）、图元（Prim）；之后直接用英文，方便你对照 usdview 和 Composer 里的界面。
- 代码、`.usda` 内容、API 名称和文件路径从不翻译。
- 统一的术语表在 `src/parts-zh/GLOSSARY.md`。
- 五个交互教程和 USD Sandbox 也都是中文的：沙盒有自己的中文页面 `zh/sandbox.html`。它们的文字写在 JS 里，所以通过 `t()` 查表；中文页面加载 `files/29-zh-*.js` 词典，英文页面不加载，因此英文输出完全不变。词典缺词或有过时条目时，构建会失败。

### 结构

```
index.html          整个站点 —— 6 章全部在一个文档里
zh/index.html       中文版，由 src/parts-zh/ 构建
sandbox.html        USD Sandbox（见下文）—— 一个单独的文档
files/              两个页面共用的样式表、脚本和图表资源
src/                两个页面的构建源文件
.nojekyll           原样提供整个目录，不经过 Jekyll 处理
```

### 字体

正文始终使用 Source Serif 4，并且保持不变。正文周围的一切 —— 小节编号、标题、导语、引语、标签、图注 —— 都使用 Bricolage Grotesque。这是一款可变无衬线字体，自托管在 `files/bricolage-var.woff2`（131 KB，仅拉丁字符子集；站点在运行时不发出任何网络请求）。

`files/27-type.css` 承载这套字体系统。它最初只是第 6 章的试点，现在覆盖全部六章。每一节都挂在一条固定的左侧主轴上：编号、阅读时长和导语线每次都在同一位置，编号沿页面向下在实心和空心之间交替。它取代了 `files/22-variation.css` 里左 / 中 / 右交替的小节对齐方式；那段代码被注释掉而不是删除，理由就写在旁边。

`files/27-ch6-packs.css` 仍然只作用于第 6 章 —— 资产包表格和下载按钮是那一章的内容本身，而不是字体层面的决定。

中文版额外加载 `files/28-zh.css`：拉丁字符继续使用站点字体，汉字回退到系统字体（PingFang SC、Microsoft YaHei、Noto Sans SC），并为汉字调整了行高和字距。没有使用中文网络字体，因为一个可用的子集会比页面本身还大。

### 构建

`index.html`、`zh/index.html`、`sandbox.html` 和 `zh/sandbox.html` 都是生成的，不要手工编辑。编辑 `src/parts/`（英文）或 `src/parts-zh/`（中文）下的源文件，然后重新构建：

```
python -X utf8 src/build-v4.py --deploy
python -X utf8 src/build-v4.py --deploy --lang zh
```

这会就地写入 `index.html`（或 `zh/index.html`）、`sandbox.html` 和 `files/` —— 正是 Pages 所提供的目录树，所以不存在会被遗忘的复制步骤。不加 `--deploy` 时，它会把一个扁平的预览目录树写到 `src/content/`，资源放在页面旁边而不是 `files/` 下。

构建宁可大声失败，也不发布坏掉的页面：它会检查每个 `files/` 资源都能解析、没有悬空的图标引用、没有两个章节共用同一个小节 id、每个摘要链接都有目标。对于中文构建，它还会检查每个中文文件与英文原文拥有相同的小节 id、章节跳转和图标引用，否则就停止。

阅读器在第 6 章结束。第 7–13 章 —— usdview、USD Composer、性能、两章机器人、示例，以及安装 / 法律 —— 已被删去；它们的源文件和 13 章版 `index.html` 的快照保存在 `archive/removed-chapters-07-13/`，该目录被 gitignore，从不发布。`src/build-v4.py` 里的 `SOURCES` 列表决定构建哪些内容。

---

## USD Sandbox（USD 沙盒）

一个在浏览器里运行的小型 OpenUSD 创作界面，从首页、菜单，以及第 2、6、7 章的相关位置都可以进入。

- **创作 Prim** —— 按 schema 定义的 Cube、Sphere、Cylinder、Cone 和 Capsule，加上自带点和面的 `Mesh` Prim，以及用于组织结构的 `Xform`/`Scope`。
- **操作它们** —— 在局部或世界空间中使用平移、旋转和缩放操纵器。快捷键：`Q` 选择、`W` 移动、`R` 旋转、`S` 缩放（`E` 也是旋转，因为 Composer 本身绑定的是 W/E/R），`F` 聚焦，`Ctrl+D` 复制。导航方式与 Composer 一致：Alt+左键环绕、中键平移、右键环视、滚轮推拉。在移动模式下，你也可以直接沿地面拖动 Prim，不必去找操纵手柄。
- **模拟图层栈** —— 示例场景里有四个彼此真正冲突的图层。你可以改变编辑目标、静音某个图层、调整强度顺序，然后看着舞台重新合成。每个属性都会标出是哪个图层赢得了它，点一下就能看到完整的意见栈，包括落败的意见和 schema 的回退值。
- **以 USD 形式阅读结果** —— 每个图层一个标签页，外加扁平化后的合成结果。它们与视口绘制的内容来自同一份 spec，并且与 `usdcat` 的输出足够接近，可以直接粘贴进真正的 `.usda` 文件。
- 删除一个由较弱图层定义的 Prim 时，会创作 `active = false`，而不是把它抹掉，因为 USD 实际上就是这么做的。

它模拟的内容：图层、强度顺序、`def` 与 `over` spec、意见解析、静音、停用。它刻意不模拟的内容：引用、载荷、变体和时间采样 —— 第 3 章会讲这些，而一个玩具编辑器只会把它们教错。

一切都在本地运行：原生 WebGL，没有库，没有服务器，舞台保存在你自己的浏览器里。

### Sandbox 源文件

```
sandbox.html            页面外壳
files/24-sandbox.css    外壳样式，布局参照 USD Composer
files/24-sandbox-gl.js  mat4/vec3、Prim 几何体、渲染器、颜色 id 拾取
files/24-sandbox-usd.js 图层、合成、.usda 序列化
files/24-sandbox-app.js 相机、操纵器、面板、菜单、快捷键
```

全部是纯 HTML、CSS 和原生 JS。没有框架，没有打包工具，也没有需要安装的依赖。

### 已知不足

尚未完成的部分，如实列出：

- **搜索只是个空壳。** 菜单里的搜索框可以输入，但没有处理逻辑。
- **深层链接无法解析。** 没有 `hashchange` 处理，所以 `#s-2-composition` 不会打开对应的章节。
- 沿用过来的图表资源使用的调色板比新绘制的更冷。
- `files/` 里仍有 16 个没有任何地方引用的资源 —— 参考资料集的遗留物，无害，但会随站点发布。

---

## v13 学习门户 —— 旧版站点

仍然完整在线，地址是 [`/v13/`](https://owllaxe.github.io/OpenUSD-First-Steps/v13/)，所有内部链接都完好。v13 只有英文版。

- **110 个页面 / 69 节课**，涵盖 Foundations、What is USD?、First Hands-On、Patterns、Composer、Scripting、Kit、OmniGraph、Robotics、Production、DCC Guides、Reference 和 Installation。
- 交互式 USD Composer 导览，一个 16:9 的 Composer 界面复刻。
- 它的构建工具位于 `v13/`（`v13_render.py`、`v13_run.py`、`gen_composer.py`）。

---

## 来源说明

这是一个社区学习项目。**与 NVIDIA 没有隶属关系，未经 NVIDIA 认可或审阅。** NVIDIA、Omniverse 和 Isaac Sim 是 NVIDIA Corporation 的商标。内容由 NVIDIA 的公开文档重新组织而来；为填补原始资料空白而撰写的小节，会在页面中标注为原创内容。
