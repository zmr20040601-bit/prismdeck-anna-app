<div align="center">
  <img src="./assets/logo.png" alt="PrismDeck Logo" width="88" height="88" style="border-radius: 20px;" />
  <h1>PrismDeck · 棱镜演示</h1>
  <p><strong>AI-Native Presentation Studio for Anna Staging</strong></p>
  <p>
    大纲先行 · AI 自由原创设计 · 画笔圈选定点精修 · 多模态看图助手 · 1:1 可编辑 <code>.pptx</code> 与在线演示页
  </p>
  <p>
    <strong>Anna Staging App Name:</strong> <code>PrismDeck · 棱镜演示</code> &nbsp;|&nbsp;
    <strong>Slug:</strong> <code>prismdeck</code> &nbsp;|&nbsp;
    <strong>Architecture:</strong> Pure Static SPA (<code>schema: 4</code>, zero required executas)
  </p>
</div>

---

## 1. Product Philosophy / 产品定位与差异化

传统 AI PPT 工具常陷入两个极端：**要么是“黑盒抽卡”**（一次生成整份幻灯片，改一页得重来、耗费大量额度），**要么是“千篇一律的模板套壳”**（换色不换版，导出 PowerPoint/WPS 后严重错位）。

**PrismDeck · 棱镜演示** 围绕四个核心原则重新设计 AI 演示文稿工作流：

1. **Outline-First & Zero Black Box（大纲先行，低耗可控）**：先生成可增删排序的叙事大纲与视觉定调，用户确认后再流式生成整套幻灯片，大幅节省 CU 额度并保证逻辑精准。
2. **AI Freeform Art Director + 16 Curated Styles（AI 自由原创 + 16 套高对比风格）**：默认开启「AI 自动设计」，由 AI 根据主题独立规划专属视觉体系（内置 WCAG 对比度护栏）与自由构图画布；同时提供 16 套跨行业视觉风格与 8 套成品样稿，支持上传企业 Logo 或旧 `.pptx` 一键提取品牌色。
3. **Circle-to-Edit & Multimodal AI Assistant（画笔圈选改 + 多模态看图助手）**：用画笔直接在画布上圈出任意标题、图表、配图、自由文本框或空白区，说出意图即可定点精修而不破坏其余排版；右侧 AI 助手支持自由对话全局/局部改稿，并支持点击传图、`⌘V` 粘贴截图或拖拽文档让 AI 看图提取数据写入幻灯片，每步均支持 `⌘Z` 撤回。
4. **Same-Source Coordinate Engine（同源坐标引擎，1:1 高保真交付）**：画布预览、原生可编辑 `.pptx`（兼容 PowerPoint / WPS / Keynote）、高清矢量 PDF、逐页 PNG 打包与自包含公网分享页共用同一套坐标与排版引擎，确保所见即所得。

---

## 2. Visual Showcase / 界面一览

| 创作台：AI 自由原创与 16 套实时风格预演 | 画布工作台：超大纯画布与全套手动编辑 |
| :---: | :---: |
| ![Creation Hub](./assets/screenshots/01-creation-hub.png) | ![Studio Workbench](./assets/screenshots/02-studio-canvas.png) |

| 画笔圈选改（Circle-to-Edit）+ 多模态 AI 助手 | 沉浸式全屏放映：激光笔、总览网格与语音试听 |
| :---: | :---: |
| ![Circle-to-Edit & AI Assistant](./assets/screenshots/03-circle-and-ai.png) | ![Presenter Mode](./assets/screenshots/04-presenter-mode.png) |

---

## 3. Feature Highlights / 核心能力清单

- **灵活输入与翻新**：支持主题输入、**Anna 实时流式语音听写**（`audio.mic` + `audio.session` 实时字幕）、粘贴长文，以及解析 `.pptx` / `.docx` / `.xlsx` / `.pdf`（支持 `FlateDecode` 流解压）/ `.csv` / `.md` / `.txt` 文档翻新。
- **可选联网实时查证**：接入 `anna.web.search`，自动检索公开事实数据并在幻灯片页脚标注 `[S1]` 等引用来源。
- **双端比例与自由参数**：一键切换 `16:9` 宽屏与 `9:16` 竖屏，支持自定义页数、使用场景、文本密度（大字醒目 / 演示均衡 / 深度阅读）与中/英/双语输出。
- **完整手动创作能力**：支持自由插入、拖拽、缩放文本框、图片（本地上传 / 联网搜图 / AI 生图，持久化于 APS）、几何形状、视频链接、可编辑数据图表（柱状/折线/饼图）及 5 种逐页切换动效。
- **演讲与分享闭环**：全屏剧场放映、红点激光笔、`G` 键总览网格、单页 TTS 语音试听（`anna.audio.speak`）、自定义听众 Q&A 模拟预演，以及基于 `anna.share.publish` 的一键自包含公网分享页（随时更新/撤销）。

---

## 4. Architecture & Anna Platform Integration / 架构设计

采用 **Clean Architecture（业务在里，技术在外，依赖朝里）**，同时保持 **纯静态 UI Bundle（`schema: 4`, `required_executas: []`）**，避免绑定本地 Agent 门禁，任何 Anna 用户安装即开即用：

```text
src/
├── domain/          # 纯 TypeScript 领域层（零 React / DOM / Anna SDK 依赖）
│   ├── schema/      # Deck / Slide / FreeformElement / ArtDirection 数据模型与规范化
│   ├── theme/       # 16 套高对比风格、AI 自由配色 WCAG 对比度护栏、Logo/PPT 取色
│   ├── layout/      # 同源坐标计算引擎（16:9 & 9:16）与排版密度质检
│   ├── ai/          # Prompt 模板、流式 NDJSON 解析、跨页 Diff 合并与叙事诊断
│   └── templates/   # 8 套内置高完成度成品样稿
├── ports/           # 轻量外部能力契约（HostPort）
├── adapters/        # Anna Host API 适配、APS 文件与资产持久化、多格式解析与导出
│   ├── annaHostAdapter.ts     # 真实 Anna Runtime SDK + 模型容错降级 + 实时语音流
│   ├── fileParsers.ts         # .pptx / .docx / .xlsx / .pdf / .csv 本地解析器
│   ├── pptxExporter.ts        # PptxGenJS 1:1 原生可编辑 .pptx 导出（含图表与自由元素）
│   ├── multiFormatExporter.ts # 高清矢量 PDF 打印与逐页 PNG ZIP 导出
│   ├── shareHtml.ts           # 100% 自包含离线演示 HTML 生成器（零外链，适配严苛 CSP）
│   └── sharePublisher.ts      # anna.share.publish 发布/更新/撤销封装
└── ui/              # React 19 + Tailwind CSS 4 工作台与交互组件
```

### Anna Host API 使用一览

| 能力域 | 使用接口 | 用途 |
| :--- | :--- | :--- |
| **LLM & Vision** | `anna.llm.complete` / `anna.llm.stream` | 大纲生成、流式造页、圈选定点改、AI 助手多模态看图分析、Q&A 预演 |
| **Visuals & Search** | `anna.image.generate` / `anna.web.search` / `anna.web.image_search` / `anna.web.image_fetch` | AI 配图、联网实时查证与真实配图抓取 |
| **Audio (ASR & TTS)** | `anna.audio.mic` + `anna.audio.session({ llm: "none" })` / `anna.audio.speak` | 实时流式中文/多语语音听写、逐页演讲稿配音试听 |
| **Persistence & Files** | `anna.storage.*` / `anna.files.*` | 跨设备云端草稿同步、APS 图片持久化、沙箱安全 `.pptx` 宿主代下载 |
| **Public Share** | `anna.share.publish` / `anna.share.revoke` | 一键发布与更新自包含公网在线演示链接 |
| **Host Context** | `anna.entryPayload` / `anna.on("entry_payload")` / `anna.onThemeChange` / `anna.onLocaleChange` | 承接 `#prismdeck` 对话唤起载荷，实时跟随宿主深浅色主题与语言 |

---

## 5. Development, Testing & CU Discipline / 本地开发与验证

90% 以上的开发与回归测试均在本地离线 Mock 与 Vitest 单元测试下完成，仅在端到端联调与上线前验收时连接 Staging 真实模型与 APS 存储，严格控制笔试 CU 额度。

```bash
# 安装依赖
npm install

# 本地零额度开发预览（Mock LLM 模式）
npm run anna:dev

# TypeScript 类型检查 + 生产 Bundle 构建
npm run build

# 运行全套单元测试与回归测试（10 个测试套件，51 项测试）
npm test

# Anna 平台严格规范校验（schema 4 / CSP / manifest / bundle）
npm run validate
```

---

## 6. Deployment Info / 交付信息

- **Platform**: `https://staging.anna.partners`
- **App Name**: `PrismDeck · 棱镜演示`
- **App Slug**: `prismdeck`
- **Manifest Schema**: `4`（`required_executas: []`, `ui.host_api.share: true`, `browser_permissions: ["fullscreen", "screen-wake-lock", "microphone"]`）
