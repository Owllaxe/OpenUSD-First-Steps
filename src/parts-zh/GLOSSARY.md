# 术语表 — the Chinese reader's vocabulary

The authority for every term in `parts-zh/`. One decision per term, made once,
so chapter 5 cannot disagree with chapter 1. Add to it; do not fork it.

## The house rule

Chinese with the English in parentheses **on first use in each chapter**, bare
English afterwards:

> 舞台（Stage）由多个图层（Layer）组合而成。每个图元（Prim）都有一条路径。
> ……（same chapter, later）……
> 每个 Prim 都可以携带 payload。

The reason is that the tools are English. A reader with usdview or Composer open
has to be able to match the word on the page to the word on the screen.

## Never translated

- Code, `.usda` content, API names: `UsdGeomXform`, `metersPerUnit`, `HasAuthoredReferences()`
- File paths, extensions, format names: `.usd`, `.usda`, `.usdc`, `.usdz`
- Tool and product names: usdview, USD Composer, Omniverse, Kit, Isaac Sim
- Literal UI strings, which stay English with a gloss:
  `File ▸ Open Stage`（文件 ▸ 打开舞台）
- Acronyms that are the term: LIVRPS, AOUSD, MaterialX, MDL, USDZ

## Core model

| English | 中文 | Note |
|---|---|---|
| Stage | 舞台 | |
| Prim | 图元 | |
| Pseudo-root | 伪根 | |
| Path | 路径 | |
| Namespace | 命名空间 | |
| Property | 属性 | the umbrella term; gloss as 属性（Property，即 Attribute 与 Relationship 的统称）on first use |
| Attribute | 特性 | kept distinct from Property, which the chapters contrast explicitly |
| Relationship | 关系 | |
| Metadata | 元数据 | |
| Time sample | 时间采样 | |
| Schema | 模式 | |
| Kind | 种类 | the model hierarchy sense, not "type" |
| Model | 模型 | |
| Asset | 资产 | |

## Layers and composition

| English | 中文 | Note |
|---|---|---|
| Layer | 图层 | |
| Layer stack | 图层栈 | |
| Root layer | 根图层 | |
| Session layer | 会话图层 | |
| Sublayer | 子图层 | verb form: 叠加子图层 |
| Composition | 合成 | |
| Composition arc | 合成弧 | |
| Reference | 引用 | |
| Payload | 载荷 | bare `payload` after first use; it is what the UI says |
| Inherits | 继承 | |
| Specializes | 特化 | |
| Variant set | 变体集 | |
| Variant | 变体 | |
| Override | 覆写 | not 重写, which reads as "rewrite" |
| Opinion | 意见 | |
| Value resolution | 值解析 | |
| Strength / stronger layer | 强度 / 更强的图层 | |
| Edit target | 编辑目标 | |
| Flatten | 扁平化 | |

## Geometry and shading

| English | 中文 | Note |
|---|---|---|
| Xform | Xform | a prim type — never translated |
| Scope | Scope | a prim type — never translated |
| Mesh | 网格 | |
| Primvar | primvar | no settled Chinese term; left as is |
| Material | 材质 | |
| Shader | 着色器 | |
| Subdivision surface | 细分曲面 | |
| Instancing | 实例化 | |
| Point instancer | point instancer | left as is; it is an API name in practice |
| Stage traversal | 舞台遍历 | |
| Units / metersPerUnit | 单位 / `metersPerUnit` | the token stays code |
| Up axis | 上轴 | |

## Pipeline, tools and production

Settled while translating the chapters. Same rule as above: gloss on first use
where the term is load-bearing, Chinese after.

| English | 中文 | Note |
|---|---|---|
| Pipeline | 管线 | |
| Interchange | 交换 | |
| Hand-off | 交接 | |
| Round trip | 往返 | |
| Mapping | 映射 | |
| Translation (format conversion) | 转译 | |
| Converter / importer / exporter | 转换器 / 导入器 / 导出器 | |
| Scene description | 场景描述 | |
| Scene graph | 场景图 | |
| Runtime | 运行时 | |
| Viewport | 视口 | |
| Stage tree | 舞台树 | |
| Property panel | 属性面板 | |
| Author (verb) | 创作 | |
| Transform | 变换 | |
| Publish | 发布 | |
| Versioning | 版本管理 | |
| Traversal | 遍历 | |
| Pruning | 剪枝 | |
| Model hierarchy | 模型层级 | |
| Interface (of an asset) | 接口 | |
| Package | 包 | |
| Asset pack | 资产包 | |
| Aggregate (scene) | 聚合场景 | |
| Sparse override | 稀疏覆写 | |
| Load / unload | 加载 / 卸载 | payloads |
| Mute (a layer) | 静音 | |
| Deactivate | 停用 | |
| Resolver | 解析器 | |
| Spec (`def` / `over`) | spec | left as is |
| Gprim | Gprim | left as is |
| Kind values: component, assembly, group, subcomponent | left as is | they are tokens the reader sees in code |
| Digital twin | 数字孪生 | |
| Reference implementation | 参考实现 | |
| Extension (Kit) | 扩展 | |
| Template | 模板 | |
| Wizard | 向导 | |
| Build | 构建 | |
| Repository | 仓库 | |
| Cache | 缓存 | |
| Headless | 无头（headless） | |
| Streaming | 串流 | |

## Recurring labels

| English | 中文 |
|---|---|
| What is on this page | 本页内容 |
| In brief | 简而言之 |
| Mini tutorial | 小教程 |
| N min | N 分钟 |
| USD Sandbox | USD 沙盒 |

Tutorial buttons and other English-only UI keep the English with a gloss:
<b>Reset</b>（重置）.

## Register

- Address the reader as 你, not 您 — the English is direct and unceremonious,
  and 您 makes it read like a manual.
- Keep the sentences short. The English chapters are deliberately plain; a
  translation that reaches for formal written Chinese loses the voice.
- Use full-width punctuation （），。、 in Chinese runs, half-width inside code.
