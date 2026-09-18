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

## Register

- Address the reader as 你, not 您 — the English is direct and unceremonious,
  and 您 makes it read like a manual.
- Keep the sentences short. The English chapters are deliberately plain; a
  translation that reaches for formal written Chinese loses the voice.
- Use full-width punctuation （），。、 in Chinese runs, half-width inside code.
