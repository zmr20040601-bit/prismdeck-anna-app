export type LayoutType =
  | "cover"
  | "section"
  | "bullets"
  | "two-column"
  | "metrics"
  | "timeline"
  | "chart"
  | "table"
  | "image-split"
  | "freeform";

export const ALL_LAYOUTS: readonly LayoutType[] = [
  "cover",
  "section",
  "bullets",
  "two-column",
  "metrics",
  "timeline",
  "chart",
  "table",
  "image-split",
] as const;

export type DensityMode = "big-bold" | "presenting" | "reading";

export type AspectRatio = "16:9" | "9:16";

export type SlideTransition = "none" | "fade" | "slide" | "zoom" | "lift";

export interface SlideElement {
  id: string;
  kind: "text" | "shape" | "image" | "video" | "chart";
  /** Coordinates in slide inches (13.333x7.5 for 16:9, 7.5x13.333 for 9:16) */
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  fontSizePt?: number;
  bold?: boolean;
  color?: string;
  fill?: string;
  stroke?: string;
  strokeWidthPt?: number;
  shapeType?: "rect" | "rounded" | "ellipse";
  radiusIn?: number;
  opacity?: number;
  align?: "left" | "center" | "right";
  valign?: "top" | "middle" | "bottom";
  lineHeight?: number;
  letterSpacing?: number;
  image?: SlideImageRef;
  chart?: ChartSpec;
  videoUrl?: string;
  videoLabel?: string;
}

export interface ArtDirection {
  styleName: string;
  visualBrief: string;
  bg: string;
  surface: string;
  border: string;
  ink: string;
  muted: string;
  accent: string;
  accentInk: string;
  chartPalette: string[];
  fontPreset: FontPreset;
  isDark?: boolean;
}

export type FontPreset = "sans" | "serif" | "geometric" | "mono";

export function getFontSpec(preset: FontPreset = "sans"): {
  cssFamily: string;
  pptxFace: string;
} {
  switch (preset) {
    case "serif":
      return {
        cssFamily: '"Georgia", "Songti SC", "STSong", "SimSun", serif',
        pptxFace: "SimSun",
      };
    case "geometric":
      return {
        cssFamily: '"Avenir Next", "Hiragino Sans GB", "PingFang SC", "Microsoft YaHei", sans-serif',
        pptxFace: "Avenir Next",
      };
    case "mono":
      return {
        cssFamily: '"SF Mono", "Menlo", "Consolas", "PingFang SC", monospace',
        pptxFace: "Consolas",
      };
    default:
      return {
        cssFamily: '"Inter", -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
        pptxFace: "Microsoft YaHei",
      };
  }
}

export type ChartType = "bar" | "line" | "doughnut";

export type ScenarioType =
  | "executive"
  | "pitch"
  | "academic"
  | "review"
  | "general"
  | (string & {});

export type DeckLanguage = "auto" | "zh-CN" | "en" | (string & {});

export interface SlideImageRef {
  source: "aps" | "url" | "ai" | "web";
  apsPath?: string;
  r2Key?: string;
  url?: string;
  caption?: string;
  attribution?: string;
}

export interface CitationItem {
  id: string; // e.g. "S1", "W1"
  sourceType: "document" | "web";
  title: string;
  excerpt: string;
  url?: string;
}

export interface SlideAnnotation {
  id: string;
  slideId: string;
  note: string;
  createdAt: string;
}

export interface ChartSeries {
  name: string;
  values: number[];
}

export interface ChartSpec {
  type: ChartType;
  title: string;
  categories: string[];
  series: ChartSeries[];
  unit?: string;
}

export interface TableSpec {
  headers: string[];
  rows: string[][];
  highlightCol?: number;
}

export interface MetricItem {
  label: string;
  value: string;
  delta?: string;
  detail?: string;
}

export interface TimelineStep {
  phase: string;
  title: string;
  detail: string;
}

export interface SlideAST {
  id: string;
  layout: LayoutType;
  title: string;
  subtitle?: string;
  eyebrow?: string;
  bullets?: string[];
  callout?: string;
  leftTitle?: string;
  leftPoints?: string[];
  rightTitle?: string;
  rightPoints?: string[];
  metrics?: MetricItem[];
  steps?: TimelineStep[];
  chart?: ChartSpec;
  table?: TableSpec;
  image?: SlideImageRef;
  elements?: SlideElement[];
  bgOverride?: string;
  transition?: SlideTransition;
  takeaway?: string;
  speakerNotes: string;
  citationIds: string[];
}

export type ThemeCategory =
  | "strategy"
  | "pitch"
  | "product"
  | "data"
  | "academic"
  | "education"
  | "brand"
  | "engineering";

export type ThemeMood = "minimal" | "dark" | "warm";

export type DesignSystem =
  | "swiss"
  | "editorial-split"
  | "keynote-spotlight"
  | "bauhaus-bold"
  | "zen-gallery"
  | "telemetry-hud";

export interface ThemeConfig {
  id: string;
  name: string;
  nameZh: string;
  bg: string;
  surface: string;
  border: string;
  ink: string;
  muted: string;
  accent: string;
  accentInk: string;
  chartPalette: string[];
  isDark?: boolean;
  isCustom?: boolean;
  category?: ThemeCategory;
  mood?: ThemeMood;
  designSystem?: DesignSystem;
  recommendedFont?: FontPreset;
  tagline?: string;
  taglineZh?: string;
  tags?: string[];
  posterStyle?: "swiss" | "split" | "keynote" | "editorial" | "data" | "minimal";
}

export interface ShareRecord {
  pubId: string;
  url: string;
  version: number;
  publishedAt: string;
}

export interface DeckMeta {
  id: string;
  title: string;
  subtitle?: string;
  updatedAt: string;
  slideCount: number;
  themeId: string;
  scenario: ScenarioType;
}

export interface Deck {
  id: string;
  title: string;
  subtitle?: string;
  scenario: ScenarioType;
  language: DeckLanguage;
  density: DensityMode;
  aspectRatio?: AspectRatio;
  fontPreset?: FontPreset;
  themeId: string;
  customTheme?: ThemeConfig;
  slides: SlideAST[];
  sources: CitationItem[];
  annotations: SlideAnnotation[];
  share?: ShareRecord;
  createdAt: string;
  updatedAt: string;
}

export interface OutlineSlide {
  index: number;
  layout: LayoutType;
  title: string;
  summary: string;
  includeChart: boolean;
  citationIds: string[];
}

export interface DeckOutline {
  title: string;
  subtitle: string;
  narrativeArc: string;
  artDirection?: ArtDirection;
  slides: OutlineSlide[];
}

export interface CuLedgerEntry {
  id: string;
  timestamp: string;
  action: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  cu: number;
}

export function createId(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function isValidLayout(v: unknown): v is LayoutType {
  return v === "freeform" || (typeof v === "string" && (ALL_LAYOUTS as readonly string[]).includes(v));
}

export function createEmptySlide(layout: LayoutType, id = createId("slide")): SlideAST {
  const base: SlideAST = {
    id,
    layout,
    title: layout === "cover" ? "演示文稿主标题" : "本页核心结论标题",
    subtitle: "补充说明或数据范围",
    speakerNotes: "在此编写演讲者提词备注。",
    citationIds: [],
  };

  switch (layout) {
    case "cover":
      return { ...base, eyebrow: "PRESENTATION · 2026" };
    case "section":
      return { ...base, eyebrow: "01", takeaway: "本章节要回答的核心问题" };
    case "bullets":
      return {
        ...base,
        bullets: ["核心论点一：用数据或事实支撑结论", "核心论点二：明确关键行动与责任人", "核心论点三：说明预期收益与边界"],
        callout: "关键提示：保持每页聚焦一个可验证的判断。",
      };
    case "two-column":
      return {
        ...base,
        leftTitle: "现状与挑战",
        leftPoints: ["痛点一：跨部门信息分散", "痛点二：手工整理耗时高"],
        rightTitle: "方案与收益",
        rightPoints: ["对策一：建立统一数据口径", "对策二：端到端自动化交付"],
      };
    case "metrics":
      return {
        ...base,
        metrics: [
          { label: "效率提升", value: "+62%", delta: "较上季度" },
          { label: "交付准确率", value: "96.4%", delta: "+8.2pp" },
          { label: "单次成本", value: "-48%", delta: "月度均值" },
        ],
        takeaway: "三项指标共同验证了方案在效率与质量上的同步改善。",
      };
    case "timeline":
      return {
        ...base,
        steps: [
          { phase: "阶段 1", title: "基线评估", detail: "明确目标范围与验收指标" },
          { phase: "阶段 2", title: "试点验证", detail: "小范围跑通并量化收益" },
          { phase: "阶段 3", title: "规模推广", detail: "沉淀模板与长期治理规范" },
        ],
      };
    case "chart":
      return {
        ...base,
        chart: {
          type: "bar",
          title: "季度核心指标对比",
          categories: ["Q1", "Q2", "Q3", "Q4"],
          series: [
            { name: "基线", values: [24, 28, 31, 35] },
            { name: "优化后", values: [32, 46, 58, 72] },
          ],
          unit: "%",
        },
        bullets: ["下半年增长斜率明显拉大", "点击右侧数据表即可实时修改数值"],
      };
    case "table":
      return {
        ...base,
        table: {
          headers: ["维度", "传统方案", "新方案"],
          rows: [
            ["交付周期", "2–3 天", "< 10 分钟"],
            ["二次可编辑性", "手工重排", "1:1 原生可编辑"],
            ["数据溯源", "易遗漏", "自动绑定出处"],
          ],
          highlightCol: 2,
        },
      };
    case "image-split":
      return {
        ...base,
        bullets: ["视觉焦点配图强化记忆点", "右侧保留 3 条精炼论据支撑讲解", "支持本地传图、网页搜图或按需 AI 生图"],
      };
    case "freeform":
      return { ...base, elements: [] };
  }
}

export function normalizeSlide(raw: Partial<SlideAST>, fallbackIndex = 0): SlideAST {
  const layout: LayoutType = isValidLayout(raw.layout) ? raw.layout : "bullets";
  const slide: SlideAST = {
    id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `slide-${fallbackIndex + 1}`,
    layout,
    title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : `Slide ${fallbackIndex + 1}`,
    subtitle: typeof raw.subtitle === "string" ? raw.subtitle.trim() : undefined,
    eyebrow: typeof raw.eyebrow === "string" ? raw.eyebrow.trim() : undefined,
    bullets: Array.isArray(raw.bullets)
      ? raw.bullets.map((b) => String(b).trim()).filter(Boolean)
      : undefined,
    callout: typeof raw.callout === "string" ? raw.callout.trim() : undefined,
    leftTitle: typeof raw.leftTitle === "string" ? raw.leftTitle.trim() : undefined,
    leftPoints: Array.isArray(raw.leftPoints)
      ? raw.leftPoints.map((b) => String(b).trim()).filter(Boolean)
      : undefined,
    rightTitle: typeof raw.rightTitle === "string" ? raw.rightTitle.trim() : undefined,
    rightPoints: Array.isArray(raw.rightPoints)
      ? raw.rightPoints.map((b) => String(b).trim()).filter(Boolean)
      : undefined,
    metrics: Array.isArray(raw.metrics)
      ? raw.metrics
          .filter((m) => m && typeof m === "object")
          .map((m) => ({
            label: String(m.label ?? "").trim(),
            value: String(m.value ?? "").trim(),
            delta: m.delta ? String(m.delta).trim() : undefined,
            detail: m.detail ? String(m.detail).trim() : undefined,
          }))
          .filter((m) => m.label || m.value)
      : undefined,
    steps: Array.isArray(raw.steps)
      ? raw.steps
          .filter((s) => s && typeof s === "object")
          .map((s, idx) => ({
            phase: String(s.phase ?? `0${idx + 1}`).trim(),
            title: String(s.title ?? "").trim(),
            detail: String(s.detail ?? "").trim(),
          }))
          .filter((s) => s.title || s.detail)
      : undefined,
    chart:
      raw.chart &&
      typeof raw.chart === "object" &&
      Array.isArray(raw.chart.categories) &&
      Array.isArray(raw.chart.series) &&
      raw.chart.series.length > 0
        ? {
            type:
              raw.chart.type === "line" || raw.chart.type === "doughnut"
                ? raw.chart.type
                : "bar",
            title: String(raw.chart.title ?? "").trim(),
            categories: raw.chart.categories.map((c) => String(c)),
            series: raw.chart.series.map((ser) => ({
              name: String(ser.name ?? "Series"),
              values: Array.isArray(ser.values)
                ? ser.values.map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0))
                : [],
            })),
            unit: raw.chart.unit ? String(raw.chart.unit) : undefined,
          }
        : undefined,
    table:
      raw.table &&
      typeof raw.table === "object" &&
      Array.isArray(raw.table.headers) &&
      Array.isArray(raw.table.rows)
        ? {
            headers: raw.table.headers.map((h) => String(h)),
            rows: raw.table.rows.map((r) => (Array.isArray(r) ? r.map((c) => String(c)) : [])),
            highlightCol:
              typeof raw.table.highlightCol === "number" ? raw.table.highlightCol : undefined,
          }
        : undefined,
    image:
      raw.image && typeof raw.image === "object"
        ? {
            source:
              raw.image.source === "aps" ||
              raw.image.source === "ai" ||
              raw.image.source === "web"
                ? raw.image.source
                : "url",
            apsPath: raw.image.apsPath ? String(raw.image.apsPath) : undefined,
            r2Key: raw.image.r2Key ? String(raw.image.r2Key) : undefined,
            url: raw.image.url ? String(raw.image.url) : undefined,
            caption: raw.image.caption ? String(raw.image.caption) : undefined,
            attribution: raw.image.attribution ? String(raw.image.attribution) : undefined,
          }
        : undefined,
    elements: Array.isArray(raw.elements)
      ? raw.elements
          .filter((el) => el && typeof el === "object")
          .map((el, i) => {
            const kind: SlideElement["kind"] =
              el.kind === "shape" ||
              el.kind === "image" ||
              el.kind === "video" ||
              el.kind === "chart"
                ? el.kind
                : "text";
            const x = Number.isFinite(Number(el.x)) ? Number(el.x) : 0.8;
            const y = Number.isFinite(Number(el.y)) ? Number(el.y) : 0.8;
            const minSpan = kind === "shape" ? 0.02 : 0.3;
            const w = Number.isFinite(Number(el.w)) ? Math.max(minSpan, Number(el.w)) : 3;
            const h = Number.isFinite(Number(el.h)) ? Math.max(minSpan, Number(el.h)) : 1;
            const rawShape = String(el.shapeType ?? "");
            const shapeType: SlideElement["shapeType"] =
              rawShape === "ellipse"
                ? "ellipse"
                : rawShape === "rounded" || rawShape === "roundRect"
                  ? "rounded"
                  : rawShape === "rect" || rawShape === "line"
                    ? "rect"
                    : el.shapeType;
            const opacity =
              typeof el.opacity === "number" && Number.isFinite(el.opacity)
                ? Math.max(0.04, Math.min(1, el.opacity))
                : undefined;
            return {
              ...el,
              id: typeof el.id === "string" && el.id.trim() ? el.id.trim() : `el-${fallbackIndex + 1}-${i + 1}`,
              kind,
              x,
              y,
              w,
              h,
              ...(shapeType ? { shapeType } : {}),
              ...(opacity !== undefined ? { opacity } : {}),
            };
          })
      : undefined,
    bgOverride:
      typeof raw.bgOverride === "string" && /^#[0-9a-fA-F]{3,6}$/.test(raw.bgOverride.trim())
        ? raw.bgOverride.trim()
        : undefined,
    transition:
      raw.transition === "fade" ||
      raw.transition === "slide" ||
      raw.transition === "zoom" ||
      raw.transition === "lift" ||
      raw.transition === "none"
        ? raw.transition
        : undefined,
    takeaway: typeof raw.takeaway === "string" ? raw.takeaway.trim() : undefined,
    speakerNotes: typeof raw.speakerNotes === "string" ? raw.speakerNotes.trim() : "",
    citationIds: Array.isArray(raw.citationIds)
      ? raw.citationIds.map((c) => String(c).trim()).filter(Boolean)
      : [],
  };

  return slide;
}

export function validateDeck(input: unknown): Deck {
  if (!input || typeof input !== "object") {
    throw new Error("Invalid deck payload: expected object");
  }
  const d = input as Partial<Deck>;
  if (!Array.isArray(d.slides) || d.slides.length === 0) {
    throw new Error("Invalid deck payload: slides must be a non-empty array");
  }
  const now = new Date().toISOString();
  return {
    id: typeof d.id === "string" && d.id ? d.id : createId("deck"),
    title: typeof d.title === "string" && d.title.trim() ? d.title.trim() : "Untitled Deck",
    subtitle: typeof d.subtitle === "string" ? d.subtitle.trim() : undefined,
    scenario: d.scenario ?? "general",
    language: d.language ?? "auto",
    density: d.density ?? "presenting",
    aspectRatio: d.aspectRatio === "9:16" ? "9:16" : "16:9",
    fontPreset:
      d.fontPreset === "serif" || d.fontPreset === "geometric" || d.fontPreset === "mono"
        ? d.fontPreset
        : "sans",
    themeId: typeof d.themeId === "string" && d.themeId ? d.themeId : "swiss-editorial",
    customTheme: d.customTheme,
    slides: d.slides.map((s, i) => normalizeSlide(s, i)),
    sources: Array.isArray(d.sources) ? d.sources : [],
    annotations: Array.isArray(d.annotations) ? d.annotations : [],
    share: d.share,
    createdAt: typeof d.createdAt === "string" ? d.createdAt : now,
    updatedAt: typeof d.updatedAt === "string" ? d.updatedAt : now,
  };
}

function countSpeechUnits(text: string): number {
  const cjk = (text.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) ?? []).length;
  const latinWords = text
    .replace(/[\u4e00-\u9fff\u3040-\u30ff]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  // ~210 CJK chars/min (~3.5/s) or ~140 English words/min (~2.3/s)
  return Math.round(cjk / 3.5 + latinWords / 2.3);
}

export function estimateSpeakingSeconds(slides: SlideAST[]): {
  perSlide: number[];
  total: number;
} {
  const perSlide = slides.map((slide) => {
    const sourceText =
      slide.speakerNotes.trim() ||
      [
        slide.title,
        slide.subtitle ?? "",
        ...(slide.bullets ?? []),
        ...(slide.leftPoints ?? []),
        ...(slide.rightPoints ?? []),
        ...(slide.elements?.filter((e) => e.kind === "text" && e.text).map((e) => e.text!) ?? []),
        slide.takeaway ?? "",
      ].join(" ");
    return Math.max(20, countSpeechUnits(sourceText));
  });
  return {
    perSlide,
    total: perSlide.reduce((sum, s) => sum + s, 0),
  };
}

export function createBlankDeck(
  locale: "zh-CN" | "en",
  aspectRatio: AspectRatio = "16:9",
  themeId = "swiss-editorial",
): Deck {
  const now = new Date().toISOString();
  const isEn = locale === "en";
  return {
    id: createId("deck"),
    title: isEn ? "Untitled Presentation" : "未命名演示文稿",
    subtitle: isEn ? "Created manually in PrismDeck" : "在 PrismDeck 手动创建",
    scenario: "general",
    language: locale,
    density: "presenting",
    aspectRatio,
    themeId,
    createdAt: now,
    updatedAt: now,
    sources: [],
    annotations: [],
    slides: [
      {
        ...createEmptySlide("cover", createId("slide")),
        eyebrow: isEn ? "PRESENTATION · 2026" : "演示文稿 · 2026",
        title: isEn ? "Click Any Title to Start Writing" : "点击任意标题开始创作你的演示文稿",
        subtitle: isEn
          ? "Switch layouts, add native charts, or invite AI annotations anytime"
          : "随时切换 9 种版式、编辑原生图表，或给多页添加批注让 AI 批量润色",
      },
      createEmptySlide("bullets", createId("slide")),
      createEmptySlide("metrics", createId("slide")),
    ],
  };
}
