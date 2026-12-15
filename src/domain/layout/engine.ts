import type {
  AspectRatio,
  ChartSpec,
  DensityMode,
  DesignSystem,
  SlideAST,
  SlideImageRef,
  TableSpec,
  ThemeConfig,
} from "../schema/deck";

export const SLIDE_W = 13.333;
export const SLIDE_H = 7.5;

export function getSlideDimensions(aspectRatio: AspectRatio = "16:9"): { w: number; h: number } {
  return aspectRatio === "9:16"
    ? { w: 7.5, h: 13.333 }
    : { w: SLIDE_W, h: SLIDE_H };
}

export interface EditTarget {
  field:
    | "title"
    | "subtitle"
    | "eyebrow"
    | "callout"
    | "takeaway"
    | "leftTitle"
    | "rightTitle"
    | "bullet"
    | "leftPoint"
    | "rightPoint"
    | "metricValue"
    | "metricLabel"
    | "metricDelta"
    | "stepTitle"
    | "stepDetail"
    | "stepPhase";
  index?: number;
}

export interface TextBox {
  id: string;
  kind: "text";
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  items?: string[]; // bullet list when rendered as list
  fontSizePt: number;
  fontWeight: "normal" | "semibold" | "bold";
  color: string;
  align?: "left" | "center" | "right";
  valign?: "top" | "middle" | "bottom";
  lineHeight?: number;
  letterSpacing?: number;
  editTarget?: EditTarget;
}

export interface ShapeBox {
  id: string;
  kind: "shape";
  shape: "rect" | "roundRect" | "line" | "ellipse";
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  stroke?: string;
  strokeWidthPt?: number;
  radiusIn?: number;
  opacity?: number;
}

export interface ChartBox {
  id: string;
  kind: "chart";
  x: number;
  y: number;
  w: number;
  h: number;
  chart: ChartSpec;
  palette: string[];
  ink: string;
  muted: string;
  surface: string;
  border: string;
}

export interface TableBox {
  id: string;
  kind: "table";
  x: number;
  y: number;
  w: number;
  h: number;
  table: TableSpec;
  headerBg: string;
  headerInk: string;
  rowBg: string;
  altRowBg: string;
  highlightBg: string;
  border: string;
  ink: string;
  fontSizePt: number;
}

export interface ImageBox {
  id: string;
  kind: "image";
  x: number;
  y: number;
  w: number;
  h: number;
  image?: SlideImageRef;
  placeholderLabel: string;
  border: string;
  surface: string;
  muted: string;
}

export type LayoutBox = TextBox | ShapeBox | ChartBox | TableBox | ImageBox;

interface DensityScale {
  titlePt: number;
  coverTitlePt: number;
  subtitlePt: number;
  bodyPt: number;
  smallPt: number;
  lineHeight: number;
}

const DENSITY_SCALES: Record<DensityMode, DensityScale> = {
  "big-bold": {
    titlePt: 30,
    coverTitlePt: 46,
    subtitlePt: 16,
    bodyPt: 18,
    smallPt: 13,
    lineHeight: 1.32,
  },
  presenting: {
    titlePt: 26,
    coverTitlePt: 40,
    subtitlePt: 14,
    bodyPt: 16,
    smallPt: 12,
    lineHeight: 1.35,
  },
  reading: {
    titlePt: 23,
    coverTitlePt: 34,
    subtitlePt: 13,
    bodyPt: 13.5,
    smallPt: 11,
    lineHeight: 1.38,
  },
};

export function estimateTextLines(
  text: string,
  widthIn: number,
  fontSizePt: number,
): number {
  if (!text.trim()) return 1;
  const emIn = fontSizePt / 72;
  const usableWidth = Math.max(0.4, widthIn - 0.12);
  let totalLines = 0;

  for (const para of text.split(/\n/)) {
    let paraWidthIn = 0;
    for (const ch of para) {
      const isWide = /[\u4e00-\u9fff\u3000-\u30ff\uff00-\uffef]/.test(ch);
      paraWidthIn += emIn * (isWide ? 1.02 : 0.56);
    }
    totalLines += Math.max(1, Math.ceil(paraWidthIn / usableWidth));
  }
  return totalLines;
}

function fitTextSize(
  text: string,
  widthIn: number,
  heightIn: number,
  preferredPt: number,
  floorPt: number,
  lineHeight = 1.35,
  extraLineGap = 0,
): { fontSizePt: number; overflows: boolean } {
  let pt = preferredPt;
  while (pt >= floorPt) {
    const lines = estimateTextLines(text, widthIn, pt) + extraLineGap;
    const neededH = lines * (pt / 72) * lineHeight;
    if (neededH <= heightIn) {
      return { fontSizePt: pt, overflows: false };
    }
    pt = Math.round((pt - 1) * 2) / 2;
  }
  const finalLines = estimateTextLines(text, widthIn, floorPt) + extraLineGap;
  const finalH = finalLines * (floorPt / 72) * lineHeight;
  return { fontSizePt: floorPt, overflows: finalH > heightIn };
}

function fitBulletList(
  items: string[],
  widthIn: number,
  heightIn: number,
  preferredPt: number,
  floorPt: number,
  lineHeight = 1.38,
): { fontSizePt: number; overflows: boolean } {
  if (items.length === 0) return { fontSizePt: preferredPt, overflows: false };
  let pt = preferredPt;
  const calcH = (sizePt: number) => {
    const totalLines = items.reduce(
      (sum, item) => sum + estimateTextLines(`• ${item}`, widthIn, sizePt),
      0,
    );
    const paraGaps = (items.length - 1) * 0.45;
    return (totalLines + paraGaps) * (sizePt / 72) * lineHeight;
  };
  while (pt >= floorPt) {
    if (calcH(pt) <= heightIn) {
      return { fontSizePt: pt, overflows: false };
    }
    pt = Math.round((pt - 1) * 2) / 2;
  }
  return { fontSizePt: floorPt, overflows: calcH(floorPt) > heightIn };
}

function getDesignSystem(theme: ThemeConfig): DesignSystem {
  if (theme.designSystem) return theme.designSystem;
  if (theme.posterStyle === "split") return "editorial-split";
  if (theme.posterStyle === "keynote") return "keynote-spotlight";
  if (theme.posterStyle === "editorial") return "zen-gallery";
  if (theme.posterStyle === "data") return "telemetry-hud";
  if (theme.posterStyle === "minimal") return theme.isDark ? "keynote-spotlight" : "zen-gallery";
  return "swiss";
}

/** Draws a content card whose silhouette, accent strip, and radius match the theme's DesignSystem */
function pushStyledCard(
  boxes: LayoutBox[],
  theme: ThemeConfig,
  opts: {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    accentColor?: string;
    emphasize?: boolean;
  },
) {
  const ds = getDesignSystem(theme);
  const accent = opts.accentColor ?? theme.accent;

  if (ds === "zen-gallery") {
    // Open editorial museum card: soft paper wash + whisper-thin top hairline, no heavy box borders
    boxes.push({
      id: opts.id,
      kind: "shape",
      shape: "rect",
      x: opts.x,
      y: opts.y,
      w: opts.w,
      h: opts.h,
      fill: theme.surface,
      opacity: 0.72,
    });
    boxes.push({
      id: `${opts.id}-rule`,
      kind: "shape",
      shape: "rect",
      x: opts.x,
      y: opts.y,
      w: opts.emphasize ? opts.w : Math.min(opts.w, 1.4),
      h: 0.035,
      fill: opts.emphasize ? accent : theme.border,
    });
    return;
  }

  if (ds === "bauhaus-bold") {
    // Bold geometric poster card with expressive rounded corners + vivid color-blocked header strip
    boxes.push({
      id: opts.id,
      kind: "shape",
      shape: "roundRect",
      x: opts.x,
      y: opts.y,
      w: opts.w,
      h: opts.h,
      fill: theme.surface,
      stroke: opts.emphasize ? accent : theme.border,
      strokeWidthPt: opts.emphasize ? 1.8 : 1,
      radiusIn: 0.22,
    });
    boxes.push({
      id: `${opts.id}-band`,
      kind: "shape",
      shape: "roundRect",
      x: opts.x + 0.14,
      y: opts.y + 0.1,
      w: opts.w - 0.28,
      h: 0.1,
      fill: accent,
      radiusIn: 0.05,
    });
    return;
  }

  if (ds === "editorial-split") {
    // High-contrast magazine card with strong left vertical spine
    boxes.push({
      id: opts.id,
      kind: "shape",
      shape: "roundRect",
      x: opts.x,
      y: opts.y,
      w: opts.w,
      h: opts.h,
      fill: theme.surface,
      stroke: theme.border,
      strokeWidthPt: 0.9,
      radiusIn: 0.08,
    });
    boxes.push({
      id: `${opts.id}-spine`,
      kind: "shape",
      shape: "rect",
      x: opts.x,
      y: opts.y + 0.12,
      w: 0.08,
      h: Math.max(0.4, opts.h - 0.24),
      fill: opts.emphasize ? accent : theme.chartPalette[1] ?? accent,
    });
    return;
  }

  if (ds === "keynote-spotlight") {
    // Floating luminous dark/keynote glass panel with soft glow pill
    boxes.push({
      id: opts.id,
      kind: "shape",
      shape: "roundRect",
      x: opts.x,
      y: opts.y,
      w: opts.w,
      h: opts.h,
      fill: theme.surface,
      stroke: opts.emphasize ? accent : theme.border,
      strokeWidthPt: opts.emphasize ? 1.4 : 0.9,
      radiusIn: 0.2,
    });
    boxes.push({
      id: `${opts.id}-dot`,
      kind: "shape",
      shape: "ellipse",
      x: opts.x + opts.w - 0.34,
      y: opts.y + 0.18,
      w: 0.14,
      h: 0.14,
      fill: accent,
      opacity: 0.85,
    });
    return;
  }

  if (ds === "telemetry-hud") {
    // Precision modular dashboard tile with sharp corners & status corner beacon
    boxes.push({
      id: opts.id,
      kind: "shape",
      shape: "roundRect",
      x: opts.x,
      y: opts.y,
      w: opts.w,
      h: opts.h,
      fill: theme.surface,
      stroke: opts.emphasize ? accent : theme.border,
      strokeWidthPt: 1.1,
      radiusIn: 0.04,
    });
    boxes.push({
      id: `${opts.id}-corner`,
      kind: "shape",
      shape: "rect",
      x: opts.x,
      y: opts.y,
      w: 0.14,
      h: 0.14,
      fill: accent,
    });
    return;
  }

  // "swiss" — Crisp architectural Swiss grid card with sharp corners & top accent rule
  boxes.push({
    id: opts.id,
    kind: "shape",
    shape: "roundRect",
    x: opts.x,
    y: opts.y,
    w: opts.w,
    h: opts.h,
    fill: theme.surface,
    stroke: opts.emphasize ? accent : theme.border,
    strokeWidthPt: opts.emphasize ? 1.4 : 1,
    radiusIn: 0.03,
  });
  boxes.push({
    id: `${opts.id}-top`,
    kind: "shape",
    shape: "rect",
    x: opts.x,
    y: opts.y,
    w: opts.w,
    h: 0.055,
    fill: accent,
  });
}

function pushHeaderAndFooter(
  boxes: LayoutBox[],
  warnings: string[],
  slide: SlideAST,
  theme: ThemeConfig,
  scale: DensityScale,
  slideNumber?: number,
) {
  const ds = getDesignSystem(theme);

  // Per-DesignSystem Top Chrome & Perimeter Framing
  if (ds === "editorial-split") {
    boxes.push({
      id: "top-ribbon",
      kind: "shape",
      shape: "rect",
      x: 0,
      y: 0,
      w: SLIDE_W,
      h: 0.11,
      fill: theme.accent,
    });
  } else if (ds === "zen-gallery") {
    boxes.push({
      id: "gallery-frame",
      kind: "shape",
      shape: "rect",
      x: 0.34,
      y: 0.28,
      w: SLIDE_W - 0.68,
      h: SLIDE_H - 0.56,
      stroke: theme.border,
      strokeWidthPt: 0.9,
      opacity: 0.85,
    });
    boxes.push({
      id: "accent-bar",
      kind: "shape",
      shape: "rect",
      x: 0.72,
      y: 0.48,
      w: 0.36,
      h: 0.04,
      fill: theme.accent,
    });
  } else if (ds === "telemetry-hud") {
    boxes.push({
      id: "hud-topbar",
      kind: "shape",
      shape: "rect",
      x: 0,
      y: 0,
      w: SLIDE_W,
      h: 0.36,
      fill: theme.surface,
      stroke: theme.border,
      strokeWidthPt: 0.75,
    });
    boxes.push({
      id: "hud-accent-chip",
      kind: "shape",
      shape: "rect",
      x: 0,
      y: 0,
      w: 0.28,
      h: 0.36,
      fill: theme.accent,
    });
    if (typeof slideNumber === "number") {
      boxes.push({
        id: "hud-page-tag",
        kind: "text",
        x: 11.4,
        y: 0.04,
        w: 1.2,
        h: 0.28,
        text: `[ ${String(slideNumber).padStart(2, "0")} ]`,
        fontSizePt: 9.5,
        fontWeight: "bold",
        color: theme.accent,
        align: "right",
        valign: "middle",
      });
    }
  } else if (ds === "bauhaus-bold") {
    boxes.push({
      id: "bauhaus-pill",
      kind: "shape",
      shape: "roundRect",
      x: 0.72,
      y: 0.42,
      w: 0.72,
      h: 0.14,
      fill: theme.accent,
      radiusIn: 0.07,
    });
    boxes.push({
      id: "bauhaus-dot",
      kind: "shape",
      shape: "ellipse",
      x: 1.54,
      y: 0.42,
      w: 0.14,
      h: 0.14,
      fill: theme.chartPalette[1] ?? theme.muted,
    });
    if (typeof slideNumber === "number") {
      boxes.push({
        id: "bauhaus-num-bg",
        kind: "shape",
        shape: "ellipse",
        x: 12.02,
        y: 0.42,
        w: 0.56,
        h: 0.56,
        fill: theme.accent,
      });
      boxes.push({
        id: "bauhaus-num-txt",
        kind: "text",
        x: 12.02,
        y: 0.42,
        w: 0.56,
        h: 0.56,
        text: String(slideNumber).padStart(2, "0"),
        fontSizePt: 11,
        fontWeight: "bold",
        color: theme.accentInk,
        align: "center",
        valign: "middle",
      });
    }
  } else if (ds === "keynote-spotlight") {
    boxes.push({
      id: "keynote-glow-ring",
      kind: "shape",
      shape: "ellipse",
      x: 11.4,
      y: 0.16,
      w: 1.75,
      h: 1.75,
      stroke: theme.accent,
      strokeWidthPt: 1.2,
      opacity: 0.22,
    });
    boxes.push({
      id: "accent-bar",
      kind: "shape",
      shape: "roundRect",
      x: 0.72,
      y: 0.46,
      w: 0.62,
      h: 0.07,
      fill: theme.accent,
      radiusIn: 0.035,
    });
  } else {
    // "swiss"
    boxes.push({
      id: "swiss-spine",
      kind: "shape",
      shape: "rect",
      x: 0,
      y: 0,
      w: 0.14,
      h: SLIDE_H,
      fill: theme.accent,
    });
    boxes.push({
      id: "accent-bar",
      kind: "shape",
      shape: "rect",
      x: 0.72,
      y: 0.44,
      w: 0.56,
      h: 0.07,
      fill: theme.accent,
    });
    if (typeof slideNumber === "number") {
      boxes.push({
        id: "swiss-top-num",
        kind: "text",
        x: 11.4,
        y: 0.44,
        w: 1.2,
        h: 0.5,
        text: String(slideNumber).padStart(2, "0"),
        fontSizePt: 22,
        fontWeight: "bold",
        color: theme.border,
        align: "right",
      });
    }
  }

  // Action Title
  const titleMaxW = ds === "swiss" || ds === "bauhaus-bold" ? 10.8 : 11.88;
  const titleFit = fitTextSize(slide.title, titleMaxW, 0.96, scale.titlePt, 20, 1.2);
  if (titleFit.overflows) warnings.push(`title_overflow:${slide.id}`);
  boxes.push({
    id: "title",
    kind: "text",
    x: 0.72,
    y: 0.6,
    w: titleMaxW,
    h: 0.96,
    text: slide.title,
    fontSizePt: titleFit.fontSizePt,
    fontWeight: "bold",
    color: theme.ink,
    lineHeight: 1.2,
    editTarget: { field: "title" },
  });

  // Subtitle
  if (slide.subtitle) {
    const subFit = fitTextSize(slide.subtitle, 11.88, 0.42, scale.subtitlePt, 11, 1.25);
    boxes.push({
      id: "subtitle",
      kind: "text",
      x: 0.72,
      y: 1.58,
      w: 11.88,
      h: 0.42,
      text: slide.subtitle,
      fontSizePt: subFit.fontSizePt,
      fontWeight: "normal",
      color: theme.muted,
      lineHeight: 1.25,
      editTarget: { field: "subtitle" },
    });
  }

  // Divider hairline (omitted on open keynote-spotlight for floating stage feel)
  if (ds !== "keynote-spotlight") {
    boxes.push({
      id: "header-rule",
      kind: "shape",
      shape: "line",
      x: 0.72,
      y: 2.08,
      w: 11.88,
      h: ds === "swiss" ? 0.02 : 0.015,
      fill: ds === "swiss" ? theme.ink : theme.border,
      opacity: ds === "swiss" ? 0.2 : 1,
    });
  }

  // Footer strip
  const citationText =
    slide.citationIds.length > 0
      ? `Sources: ${slide.citationIds.map((c) => `[${c}]`).join(" ")}`
      : "PrismDeck";
  boxes.push({
    id: "footer-citations",
    kind: "text",
    x: 0.72,
    y: 7.02,
    w: 9.8,
    h: 0.28,
    text: citationText,
    fontSizePt: 10,
    fontWeight: "normal",
    color: theme.muted,
    align: "left",
    valign: "middle",
  });

  if (typeof slideNumber === "number" && ds !== "bauhaus-bold" && ds !== "telemetry-hud") {
    boxes.push({
      id: "footer-page",
      kind: "text",
      x: 11.6,
      y: 7.02,
      w: 1.0,
      h: 0.28,
      text: String(slideNumber).padStart(2, "0"),
      fontSizePt: 10,
      fontWeight: "semibold",
      color: theme.muted,
      align: "right",
      valign: "middle",
    });
  }
}

function computePortraitLayout(
  slide: SlideAST,
  theme: ThemeConfig,
  density: DensityMode,
  slideNumber?: number,
): { boxes: LayoutBox[]; overflowWarnings: string[] } {
  const W = 7.5;
  const H = 13.333;
  const M = 0.56;
  const CW = W - M * 2; // 6.38 in
  const scale = DENSITY_SCALES[density];
  const boxes: LayoutBox[] = [];
  const overflowWarnings: string[] = [];

  if (slide.layout === "cover") {
    boxes.push({ id: "cover-top", kind: "shape", shape: "rect", x: 0, y: 0, w: W, h: 0.28, fill: theme.accent });
    if (slide.eyebrow) {
      boxes.push({
        id: "eyebrow",
        kind: "text",
        x: M,
        y: 0.95,
        w: CW,
        h: 0.4,
        text: slide.eyebrow.toUpperCase(),
        fontSizePt: 11,
        fontWeight: "bold",
        color: theme.accent,
        letterSpacing: 1.5,
        editTarget: { field: "eyebrow" },
      });
    }
    const tf = fitTextSize(slide.title, CW, 3.2, Math.min(34, scale.coverTitlePt), 20, 1.2);
    if (tf.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
    boxes.push({
      id: "title",
      kind: "text",
      x: M,
      y: 1.5,
      w: CW,
      h: 3.2,
      text: slide.title,
      fontSizePt: tf.fontSizePt,
      fontWeight: "bold",
      color: theme.ink,
      lineHeight: 1.2,
      editTarget: { field: "title" },
    });
    if (slide.subtitle) {
      boxes.push({
        id: "subtitle",
        kind: "text",
        x: M,
        y: 4.88,
        w: CW,
        h: 1.5,
        text: slide.subtitle,
        fontSizePt: scale.subtitlePt + 1,
        fontWeight: "normal",
        color: theme.muted,
        lineHeight: 1.4,
        editTarget: { field: "subtitle" },
      });
    }
    if (slide.image) {
      boxes.push({
        id: "cover-image",
        kind: "image",
        x: M,
        y: 6.8,
        w: CW,
        h: 5.4,
        image: slide.image,
        placeholderLabel: "Cover Visual",
        border: theme.border,
        surface: theme.surface,
        muted: theme.muted,
      });
    } else {
      boxes.push({
        id: "cover-panel",
        kind: "shape",
        shape: "roundRect",
        x: M,
        y: 7.2,
        w: CW,
        h: 4.8,
        fill: theme.surface,
        stroke: theme.border,
        strokeWidthPt: 1,
        radiusIn: 0.16,
      });
      boxes.push({
        id: "cover-motif",
        kind: "shape",
        shape: "roundRect",
        x: M + 0.45,
        y: 7.8,
        w: CW - 0.9,
        h: 3.6,
        fill: theme.accent,
        radiusIn: 0.14,
      });
    }
    return { boxes, overflowWarnings };
  }

  // Portrait Header & Footer
  boxes.push({ id: "accent-bar", kind: "shape", shape: "rect", x: M, y: 0.48, w: 0.52, h: 0.06, fill: theme.accent });
  const tf = fitTextSize(slide.title, CW, 1.35, Math.min(25, scale.titlePt), 18, 1.22);
  if (tf.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
  boxes.push({
    id: "title",
    kind: "text",
    x: M,
    y: 0.64,
    w: CW,
    h: 1.35,
    text: slide.title,
    fontSizePt: tf.fontSizePt,
    fontWeight: "bold",
    color: theme.ink,
    lineHeight: 1.22,
    editTarget: { field: "title" },
  });
  if (slide.subtitle) {
    boxes.push({
      id: "subtitle",
      kind: "text",
      x: M,
      y: 2.04,
      w: CW,
      h: 0.55,
      text: slide.subtitle,
      fontSizePt: Math.min(13, scale.subtitlePt),
      fontWeight: "normal",
      color: theme.muted,
      editTarget: { field: "subtitle" },
    });
  }
  boxes.push({ id: "header-rule", kind: "shape", shape: "line", x: M, y: 2.68, w: CW, h: 0.015, fill: theme.border });

  const bodyY = 2.94;
  const bodyH = 9.4;

  if (slide.layout === "metrics") {
    const items = (slide.metrics ?? []).slice(0, 4);
    const cols = items.length >= 4 ? 2 : 1;
    const rows = Math.ceil(Math.max(1, items.length) / cols);
    const gap = 0.24;
    const cardW = (CW - gap * (cols - 1)) / cols;
    const cardH = Math.min(2.6, (bodyH - 1.5 - gap * (rows - 1)) / rows);
    items.forEach((m, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const cx = M + c * (cardW + gap);
      const cy = bodyY + r * (cardH + gap);
      boxes.push({ id: `metric-card-${idx}`, kind: "shape", shape: "roundRect", x: cx, y: cy, w: cardW, h: cardH, fill: theme.surface, stroke: theme.border, strokeWidthPt: 1, radiusIn: 0.14 });
      boxes.push({ id: `metric-label-${idx}`, kind: "text", x: cx + 0.24, y: cy + 0.22, w: cardW - 0.48, h: 0.36, text: m.label, fontSizePt: 12.5, fontWeight: "semibold", color: theme.muted, editTarget: { field: "metricLabel", index: idx } });
      boxes.push({ id: `metric-value-${idx}`, kind: "text", x: cx + 0.24, y: cy + 0.65, w: cardW - 0.48, h: 0.82, text: m.value, fontSizePt: 30, fontWeight: "bold", color: theme.ink, editTarget: { field: "metricValue", index: idx } });
      if (m.delta) {
        boxes.push({ id: `metric-delta-${idx}`, kind: "text", x: cx + 0.24, y: cy + 1.5, w: cardW - 0.48, h: 0.36, text: m.delta, fontSizePt: 12, fontWeight: "semibold", color: theme.accent, editTarget: { field: "metricDelta", index: idx } });
      }
    });
    if (slide.takeaway) {
      boxes.push({ id: "takeaway-card", kind: "shape", shape: "roundRect", x: M, y: 11.1, w: CW, h: 1.2, fill: theme.surface, stroke: theme.accent, strokeWidthPt: 1.2, radiusIn: 0.12 });
      boxes.push({ id: "takeaway-text", kind: "text", x: M + 0.24, y: 11.2, w: CW - 0.48, h: 1.0, text: slide.takeaway, fontSizePt: 13.5, fontWeight: "semibold", color: theme.ink, valign: "middle", editTarget: { field: "takeaway" } });
    }
  } else if (slide.layout === "chart") {
    const chartSpec: ChartSpec = slide.chart ?? {
      type: "bar",
      title: "Data Overview",
      categories: ["A", "B", "C"],
      series: [{ name: "Value", values: [30, 50, 75] }],
    };
    boxes.push({ id: "chart-main", kind: "chart", x: M, y: bodyY, w: CW, h: 5.2, chart: chartSpec, palette: theme.chartPalette, ink: theme.ink, muted: theme.muted, surface: theme.surface, border: theme.border });
    const bullets = slide.bullets ?? [];
    if (bullets.length > 0) {
      boxes.push({ id: "chart-notes-card", kind: "shape", shape: "roundRect", x: M, y: 8.42, w: CW, h: 3.8, fill: theme.surface, stroke: theme.border, strokeWidthPt: 1, radiusIn: 0.12 });
      const fit = fitBulletList(bullets, CW - 0.48, 3.3, scale.bodyPt - 1, 11);
      boxes.push({ id: "chart-bullets", kind: "text", x: M + 0.24, y: 8.66, w: CW - 0.48, h: 3.3, text: bullets.map((b) => `• ${b}`).join("\n"), items: bullets, fontSizePt: fit.fontSizePt, fontWeight: "normal", color: theme.ink, lineHeight: 1.38, editTarget: { field: "bullet", index: 0 } });
    }
  } else if (slide.layout === "two-column") {
    const halfH = 4.5;
    const cols = [
      { side: "left", y: bodyY, title: slide.leftTitle || "A", points: slide.leftPoints ?? [], accent: false },
      { side: "right", y: bodyY + halfH + 0.3, title: slide.rightTitle || "B", points: slide.rightPoints ?? [], accent: true },
    ] as const;
    for (const col of cols) {
      boxes.push({ id: `${col.side}-card`, kind: "shape", shape: "roundRect", x: M, y: col.y, w: CW, h: halfH, fill: theme.surface, stroke: col.accent ? theme.accent : theme.border, strokeWidthPt: col.accent ? 1.5 : 1, radiusIn: 0.12 });
      boxes.push({ id: `${col.side}-title`, kind: "text", x: M + 0.24, y: col.y + 0.22, w: CW - 0.48, h: 0.45, text: col.title, fontSizePt: 16, fontWeight: "bold", color: col.accent ? theme.accent : theme.ink, editTarget: { field: col.side === "left" ? "leftTitle" : "rightTitle" } });
      const fit = fitBulletList(col.points, CW - 0.48, halfH - 0.9, scale.bodyPt - 1, 11);
      boxes.push({ id: `${col.side}-bullets`, kind: "text", x: M + 0.24, y: col.y + 0.74, w: CW - 0.48, h: halfH - 0.9, text: col.points.map((p) => `• ${p}`).join("\n"), items: col.points, fontSizePt: fit.fontSizePt, fontWeight: "normal", color: theme.ink, lineHeight: 1.38, editTarget: { field: col.side === "left" ? "leftPoint" : "rightPoint", index: 0 } });
    }
  } else if (slide.layout === "timeline") {
    const steps = (slide.steps ?? []).slice(0, 5);
    const gap = 0.22;
    const cardH = Math.min(2.2, (bodyH - gap * Math.max(0, steps.length - 1)) / Math.max(1, steps.length));
    steps.forEach((step, idx) => {
      const sy = bodyY + idx * (cardH + gap);
      boxes.push({ id: `timeline-card-${idx}`, kind: "shape", shape: "roundRect", x: M, y: sy, w: CW, h: cardH, fill: theme.surface, stroke: theme.border, strokeWidthPt: 1, radiusIn: 0.12 });
      boxes.push({ id: `timeline-phase-${idx}`, kind: "text", x: M + 0.22, y: sy + 0.16, w: 1.4, h: 0.34, text: step.phase, fontSizePt: 12, fontWeight: "bold", color: theme.accent, editTarget: { field: "stepPhase", index: idx } });
      boxes.push({ id: `timeline-title-${idx}`, kind: "text", x: M + 1.68, y: sy + 0.14, w: CW - 1.9, h: 0.42, text: step.title, fontSizePt: 15, fontWeight: "bold", color: theme.ink, editTarget: { field: "stepTitle", index: idx } });
      boxes.push({ id: `timeline-detail-${idx}`, kind: "text", x: M + 0.22, y: sy + 0.62, w: CW - 0.44, h: cardH - 0.74, text: step.detail, fontSizePt: 12.5, fontWeight: "normal", color: theme.muted, lineHeight: 1.35, editTarget: { field: "stepDetail", index: idx } });
    });
  } else if (slide.layout === "table") {
    const tableSpec: TableSpec = slide.table ?? { headers: ["Item", "Details"], rows: [["Row 1", "Value 1"]] };
    boxes.push({ id: "table-main", kind: "table", x: M, y: bodyY, w: CW, h: 8.2, table: tableSpec, headerBg: theme.ink, headerInk: theme.bg, rowBg: theme.surface, altRowBg: theme.bg, highlightBg: theme.isDark ? "#1E293B" : "#EFF6FF", border: theme.border, ink: theme.ink, fontSizePt: 11.5 });
  } else if (slide.layout === "image-split") {
    boxes.push({ id: "split-image", kind: "image", x: M, y: bodyY, w: CW, h: 4.8, image: slide.image, placeholderLabel: "Add Image (Local / Web / AI)", border: theme.border, surface: theme.surface, muted: theme.muted });
    const bullets = slide.bullets ?? [];
    boxes.push({ id: "split-text-card", kind: "shape", shape: "roundRect", x: M, y: 8.0, w: CW, h: 4.2, fill: theme.surface, stroke: theme.border, strokeWidthPt: 1, radiusIn: 0.12 });
    const fit = fitBulletList(bullets, CW - 0.48, 3.7, scale.bodyPt - 1, 11);
    boxes.push({ id: "split-bullets", kind: "text", x: M + 0.24, y: 8.24, w: CW - 0.48, h: 3.7, text: bullets.map((b) => `• ${b}`).join("\n"), items: bullets, fontSizePt: fit.fontSizePt, fontWeight: "normal", color: theme.ink, lineHeight: 1.38, editTarget: { field: "bullet", index: 0 } });
  } else {
    // bullets / section fallback in portrait
    const bullets = slide.bullets ?? (slide.takeaway ? [slide.takeaway] : []);
    const listH = slide.callout ? 7.6 : 9.2;
    boxes.push({ id: "bullets-card", kind: "shape", shape: "roundRect", x: M, y: bodyY, w: CW, h: listH, fill: theme.surface, stroke: theme.border, strokeWidthPt: 1, radiusIn: 0.12 });
    const fit = fitBulletList(bullets, CW - 0.52, listH - 0.44, scale.bodyPt, 11);
    if (fit.overflows) overflowWarnings.push(`bullets_overflow:${slide.id}`);
    boxes.push({ id: "bullets-list", kind: "text", x: M + 0.26, y: bodyY + 0.22, w: CW - 0.52, h: listH - 0.44, text: bullets.map((b) => `• ${b}`).join("\n"), items: bullets, fontSizePt: fit.fontSizePt, fontWeight: "normal", color: theme.ink, lineHeight: 1.4, editTarget: { field: "bullet", index: 0 } });
    if (slide.callout) {
      boxes.push({ id: "callout-bg", kind: "shape", shape: "roundRect", x: M, y: 10.85, w: CW, h: 1.25, fill: theme.accent, radiusIn: 0.12 });
      boxes.push({ id: "callout-text", kind: "text", x: M + 0.24, y: 10.95, w: CW - 0.48, h: 1.05, text: slide.callout, fontSizePt: 13.5, fontWeight: "semibold", color: theme.accentInk, valign: "middle", editTarget: { field: "callout" } });
    }
  }

  // Portrait Footer
  boxes.push({
    id: "footer-citations",
    kind: "text",
    x: M,
    y: H - 0.56,
    w: CW - 1.0,
    h: 0.3,
    text: slide.citationIds.length > 0 ? `Sources: ${slide.citationIds.map((c) => `[${c}]`).join(" ")}` : "PrismDeck",
    fontSizePt: 10,
    fontWeight: "normal",
    color: theme.muted,
    valign: "middle",
  });
  if (typeof slideNumber === "number") {
    boxes.push({
      id: "footer-page",
      kind: "text",
      x: W - M - 0.8,
      y: H - 0.56,
      w: 0.8,
      h: 0.3,
      text: String(slideNumber).padStart(2, "0"),
      fontSizePt: 10,
      fontWeight: "semibold",
      color: theme.muted,
      align: "right",
      valign: "middle",
    });
  }

  return { boxes, overflowWarnings };
}

export function computeSlideLayout(
  slide: SlideAST,
  theme: ThemeConfig,
  density: DensityMode,
  slideNumber?: number,
  aspectRatio: AspectRatio = "16:9",
): { boxes: LayoutBox[]; overflowWarnings: string[] } {
  if (slide.layout === "freeform") {
    // AI-designed freeform canvas: zero forced template chrome; all visual composition lives in slide.elements & slide.bgOverride
    return { boxes: [], overflowWarnings: [] };
  }

  if (aspectRatio === "9:16") {
    return computePortraitLayout(slide, theme, density, slideNumber);
  }
  const scale = DENSITY_SCALES[density];
  const boxes: LayoutBox[] = [];
  const overflowWarnings: string[] = [];

  if (slide.layout === "cover") {
    const ds = getDesignSystem(theme);

    if (ds === "keynote-spotlight") {
      // Dramatic Centered Cinema Keynote Stage (Apple / Linear / Nvidia aesthetic)
      boxes.push({
        id: "cover-ring-outer",
        kind: "shape",
        shape: "ellipse",
        x: 3.56,
        y: 0.65,
        w: 6.2,
        h: 6.2,
        stroke: theme.accent,
        strokeWidthPt: 1.5,
        opacity: 0.18,
      });
      boxes.push({
        id: "cover-ring-inner",
        kind: "shape",
        shape: "ellipse",
        x: 4.56,
        y: 1.65,
        w: 4.2,
        h: 4.2,
        fill: theme.accent,
        opacity: 0.08,
      });
      if (slide.eyebrow) {
        boxes.push({
          id: "eyebrow-pill",
          kind: "shape",
          shape: "roundRect",
          x: 4.86,
          y: 1.48,
          w: 3.6,
          h: 0.42,
          fill: theme.surface,
          stroke: theme.accent,
          strokeWidthPt: 1,
          radiusIn: 0.21,
        });
        boxes.push({
          id: "eyebrow",
          kind: "text",
          x: 4.86,
          y: 1.5,
          w: 3.6,
          h: 0.38,
          text: slide.eyebrow.toUpperCase(),
          fontSizePt: 11,
          fontWeight: "bold",
          color: theme.accent,
          align: "center",
          valign: "middle",
          letterSpacing: 1.6,
          editTarget: { field: "eyebrow" },
        });
      }
      const coverFit = fitTextSize(slide.title, 10.6, 2.5, scale.coverTitlePt + 2, 24, 1.15);
      if (coverFit.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
      boxes.push({
        id: "title",
        kind: "text",
        x: 1.36,
        y: 2.2,
        w: 10.6,
        h: 2.5,
        text: slide.title,
        fontSizePt: coverFit.fontSizePt,
        fontWeight: "bold",
        color: theme.ink,
        align: "center",
        valign: "middle",
        lineHeight: 1.15,
        editTarget: { field: "title" },
      });
      if (slide.subtitle) {
        const subFit = fitTextSize(slide.subtitle, 8.8, 1.0, scale.subtitlePt + 2, 12, 1.4);
        boxes.push({
          id: "subtitle",
          kind: "text",
          x: 2.26,
          y: 4.92,
          w: 8.8,
          h: 1.0,
          text: slide.subtitle,
          fontSizePt: subFit.fontSizePt,
          fontWeight: "normal",
          color: theme.muted,
          align: "center",
          lineHeight: 1.4,
          editTarget: { field: "subtitle" },
        });
      }
      boxes.push({
        id: "cover-bottom-beam",
        kind: "shape",
        shape: "roundRect",
        x: 5.76,
        y: 6.32,
        w: 1.8,
        h: 0.08,
        fill: theme.accent,
        radiusIn: 0.04,
      });
      if (slide.citationIds.length > 0) {
        boxes.push({
          id: "footer-citations",
          kind: "text",
          x: 2.0,
          y: 6.75,
          w: 9.3,
          h: 0.3,
          text: `Sources: ${slide.citationIds.map((c) => `[${c}]`).join(" ")}`,
          fontSizePt: 10.5,
          fontWeight: "normal",
          color: theme.muted,
          align: "center",
        });
      }
      return { boxes, overflowWarnings };
    }

    if (ds === "editorial-split") {
      // Dramatic Full-Bleed 42% Solid Accent Right Half Split Poster
      boxes.push({
        id: "cover-split-right",
        kind: "shape",
        shape: "rect",
        x: 7.85,
        y: 0,
        w: SLIDE_W - 7.85,
        h: SLIDE_H,
        fill: theme.accent,
      });
      boxes.push({
        id: "cover-split-ring",
        kind: "shape",
        shape: "ellipse",
        x: 8.85,
        y: 2.8,
        w: 4.0,
        h: 4.0,
        stroke: theme.accentInk,
        strokeWidthPt: 1.5,
        opacity: 0.22,
      });
      if (slide.image) {
        boxes.push({
          id: "cover-image",
          kind: "image",
          x: 8.45,
          y: 1.15,
          w: 4.25,
          h: 5.2,
          image: slide.image,
          placeholderLabel: "Cover Visual",
          border: theme.border,
          surface: theme.surface,
          muted: theme.muted,
        });
      } else {
        boxes.push({
          id: "cover-split-year",
          kind: "text",
          x: 8.4,
          y: 0.9,
          w: 4.2,
          h: 0.5,
          text: "2026 EDITION",
          fontSizePt: 12,
          fontWeight: "bold",
          color: theme.accentInk,
          align: "right",
          letterSpacing: 2,
        });
        boxes.push({
          id: "cover-split-monogram",
          kind: "text",
          x: 8.3,
          y: 4.5,
          w: 4.4,
          h: 2.1,
          text: "01",
          fontSizePt: 96,
          fontWeight: "bold",
          color: theme.accentInk,
          align: "right",
        });
      }
      if (slide.eyebrow) {
        boxes.push({
          id: "eyebrow",
          kind: "text",
          x: 0.85,
          y: 1.25,
          w: 6.4,
          h: 0.36,
          text: slide.eyebrow.toUpperCase(),
          fontSizePt: 11.5,
          fontWeight: "bold",
          color: theme.accent,
          letterSpacing: 1.5,
          editTarget: { field: "eyebrow" },
        });
      }
      const coverFit = fitTextSize(slide.title, 6.5, 2.75, scale.coverTitlePt - 2, 22, 1.18);
      if (coverFit.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
      boxes.push({
        id: "title",
        kind: "text",
        x: 0.85,
        y: 1.82,
        w: 6.5,
        h: 2.75,
        text: slide.title,
        fontSizePt: coverFit.fontSizePt,
        fontWeight: "bold",
        color: theme.ink,
        lineHeight: 1.18,
        editTarget: { field: "title" },
      });
      boxes.push({
        id: "cover-split-rule",
        kind: "shape",
        shape: "rect",
        x: 0.85,
        y: 4.78,
        w: 1.2,
        h: 0.08,
        fill: theme.accent,
      });
      if (slide.subtitle) {
        const subFit = fitTextSize(slide.subtitle, 6.5, 1.3, scale.subtitlePt + 1.5, 12, 1.4);
        boxes.push({
          id: "subtitle",
          kind: "text",
          x: 0.85,
          y: 5.05,
          w: 6.5,
          h: 1.3,
          text: slide.subtitle,
          fontSizePt: subFit.fontSizePt,
          fontWeight: "normal",
          color: theme.muted,
          lineHeight: 1.4,
          editTarget: { field: "subtitle" },
        });
      }
      if (slide.citationIds.length > 0) {
        boxes.push({
          id: "footer-citations",
          kind: "text",
          x: 0.85,
          y: 6.78,
          w: 6.5,
          h: 0.3,
          text: `Sources: ${slide.citationIds.map((c) => `[${c}]`).join(" ")}`,
          fontSizePt: 10.5,
          fontWeight: "normal",
          color: theme.muted,
        });
      }
      return { boxes, overflowWarnings };
    }

    if (ds === "bauhaus-bold") {
      // Expressive Bauhaus / Creative Poster Collage with Overlapping Palette Geometry
      if (slide.image) {
        boxes.push({
          id: "cover-image",
          kind: "image",
          x: 8.4,
          y: 0.9,
          w: 4.2,
          h: 5.7,
          image: slide.image,
          placeholderLabel: "Cover Visual",
          border: theme.border,
          surface: theme.surface,
          muted: theme.muted,
        });
      } else {
        boxes.push({
          id: "cover-bau-arch",
          kind: "shape",
          shape: "roundRect",
          x: 9.25,
          y: 1.05,
          w: 3.45,
          h: 5.55,
          fill: theme.accent,
          radiusIn: 1.72,
        });
        boxes.push({
          id: "cover-bau-circle-1",
          kind: "shape",
          shape: "ellipse",
          x: 8.35,
          y: 0.65,
          w: 2.1,
          h: 2.1,
          fill: theme.chartPalette[3] ?? theme.chartPalette[1] ?? theme.accent,
          opacity: 0.9,
        });
        boxes.push({
          id: "cover-bau-circle-2",
          kind: "shape",
          shape: "ellipse",
          x: 10.1,
          y: 4.3,
          w: 1.75,
          h: 1.75,
          fill: theme.bg,
          opacity: 0.92,
        });
        boxes.push({
          id: "cover-bau-dot",
          kind: "shape",
          shape: "ellipse",
          x: 8.6,
          y: 5.3,
          w: 0.95,
          h: 0.95,
          fill: theme.chartPalette[1] ?? theme.ink,
          opacity: 0.85,
        });
      }
      boxes.push({
        id: "cover-bau-pill",
        kind: "shape",
        shape: "roundRect",
        x: 0.85,
        y: 1.15,
        w: 0.9,
        h: 0.16,
        fill: theme.accent,
        radiusIn: 0.08,
      });
      if (slide.eyebrow) {
        boxes.push({
          id: "eyebrow",
          kind: "text",
          x: 1.9,
          y: 1.05,
          w: 6.2,
          h: 0.36,
          text: slide.eyebrow.toUpperCase(),
          fontSizePt: 11.5,
          fontWeight: "bold",
          color: theme.accent,
          letterSpacing: 1.4,
          editTarget: { field: "eyebrow" },
        });
      }
      const coverFit = fitTextSize(slide.title, 7.2, 2.75, scale.coverTitlePt, 24, 1.16);
      if (coverFit.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
      boxes.push({
        id: "title",
        kind: "text",
        x: 0.85,
        y: 1.72,
        w: 7.2,
        h: 2.75,
        text: slide.title,
        fontSizePt: coverFit.fontSizePt,
        fontWeight: "bold",
        color: theme.ink,
        lineHeight: 1.16,
        editTarget: { field: "title" },
      });
      if (slide.subtitle) {
        const subFit = fitTextSize(slide.subtitle, 7.0, 1.3, scale.subtitlePt + 1.5, 12, 1.4);
        boxes.push({
          id: "subtitle",
          kind: "text",
          x: 0.85,
          y: 4.76,
          w: 7.0,
          h: 1.3,
          text: slide.subtitle,
          fontSizePt: subFit.fontSizePt,
          fontWeight: "normal",
          color: theme.muted,
          lineHeight: 1.4,
          editTarget: { field: "subtitle" },
        });
      }
      if (slide.citationIds.length > 0) {
        boxes.push({
          id: "footer-citations",
          kind: "text",
          x: 0.85,
          y: 6.75,
          w: 7.2,
          h: 0.3,
          text: `Sources: ${slide.citationIds.map((c) => `[${c}]`).join(" ")}`,
          fontSizePt: 10.5,
          fontWeight: "normal",
          color: theme.muted,
        });
      }
      return { boxes, overflowWarnings };
    }

    if (ds === "zen-gallery") {
      // Museum Exhibition Frame — Delicate Inset Border + Seal Stamp + Poetic Layered Sun
      boxes.push({
        id: "cover-zen-frame",
        kind: "shape",
        shape: "rect",
        x: 0.42,
        y: 0.42,
        w: SLIDE_W - 0.84,
        h: SLIDE_H - 0.84,
        stroke: theme.border,
        strokeWidthPt: 1.2,
      });
      boxes.push({
        id: "cover-zen-seal",
        kind: "shape",
        shape: "roundRect",
        x: 0.95,
        y: 0.95,
        w: 0.56,
        h: 0.56,
        fill: theme.accent,
        radiusIn: 0.06,
      });
      boxes.push({
        id: "cover-zen-seal-txt",
        kind: "text",
        x: 0.95,
        y: 0.95,
        w: 0.56,
        h: 0.56,
        text: "雅",
        fontSizePt: 16,
        fontWeight: "bold",
        color: theme.accentInk,
        align: "center",
        valign: "middle",
      });
      if (slide.image) {
        boxes.push({
          id: "cover-image",
          kind: "image",
          x: 8.6,
          y: 1.0,
          w: 3.7,
          h: 5.4,
          image: slide.image,
          placeholderLabel: "Cover Visual",
          border: theme.border,
          surface: theme.surface,
          muted: theme.muted,
        });
      } else {
        boxes.push({
          id: "cover-zen-sun",
          kind: "shape",
          shape: "ellipse",
          x: 9.5,
          y: 1.35,
          w: 2.35,
          h: 2.35,
          fill: theme.accent,
          opacity: 0.85,
        });
        boxes.push({
          id: "cover-zen-mist-1",
          kind: "shape",
          shape: "ellipse",
          x: 8.2,
          y: 4.15,
          w: 4.5,
          h: 2.4,
          fill: theme.ink,
          opacity: 0.1,
        });
        boxes.push({
          id: "cover-zen-mist-2",
          kind: "shape",
          shape: "ellipse",
          x: 9.4,
          y: 4.7,
          w: 3.2,
          h: 1.9,
          fill: theme.chartPalette[1] ?? theme.muted,
          opacity: 0.14,
        });
      }
      if (slide.eyebrow) {
        boxes.push({
          id: "eyebrow",
          kind: "text",
          x: 1.72,
          y: 1.06,
          w: 6.4,
          h: 0.36,
          text: slide.eyebrow.toUpperCase(),
          fontSizePt: 11,
          fontWeight: "semibold",
          color: theme.muted,
          letterSpacing: 2.0,
          editTarget: { field: "eyebrow" },
        });
      }
      const coverFit = fitTextSize(slide.title, 7.3, 2.55, scale.coverTitlePt - 2, 22, 1.22);
      if (coverFit.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
      boxes.push({
        id: "title",
        kind: "text",
        x: 0.95,
        y: 2.25,
        w: 7.3,
        h: 2.55,
        text: slide.title,
        fontSizePt: coverFit.fontSizePt,
        fontWeight: "bold",
        color: theme.ink,
        lineHeight: 1.22,
        editTarget: { field: "title" },
      });
      boxes.push({
        id: "cover-zen-rule",
        kind: "shape",
        shape: "line",
        x: 0.95,
        y: 4.92,
        w: 1.6,
        h: 0.02,
        fill: theme.accent,
      });
      if (slide.subtitle) {
        const subFit = fitTextSize(slide.subtitle, 7.1, 1.2, scale.subtitlePt + 1, 12, 1.42);
        boxes.push({
          id: "subtitle",
          kind: "text",
          x: 0.95,
          y: 5.15,
          w: 7.1,
          h: 1.2,
          text: slide.subtitle,
          fontSizePt: subFit.fontSizePt,
          fontWeight: "normal",
          color: theme.muted,
          lineHeight: 1.42,
          editTarget: { field: "subtitle" },
        });
      }
      if (slide.citationIds.length > 0) {
        boxes.push({
          id: "footer-citations",
          kind: "text",
          x: 0.95,
          y: 6.52,
          w: 7.2,
          h: 0.3,
          text: `Sources: ${slide.citationIds.map((c) => `[${c}]`).join(" ")}`,
          fontSizePt: 10,
          fontWeight: "normal",
          color: theme.muted,
        });
      }
      return { boxes, overflowWarnings };
    }

    if (ds === "telemetry-hud") {
      // Precision Data-Terminal / Financial Dashboard Cover
      boxes.push({
        id: "cover-hud-top",
        kind: "shape",
        shape: "rect",
        x: 0,
        y: 0,
        w: SLIDE_W,
        h: 0.54,
        fill: theme.surface,
        stroke: theme.border,
        strokeWidthPt: 0.8,
      });
      boxes.push({
        id: "cover-hud-tag",
        kind: "shape",
        shape: "rect",
        x: 0,
        y: 0,
        w: 0.36,
        h: 0.54,
        fill: theme.accent,
      });
      boxes.push({
        id: "cover-hud-bottom",
        kind: "shape",
        shape: "rect",
        x: 0,
        y: SLIDE_H - 0.14,
        w: 4.4,
        h: 0.14,
        fill: theme.accent,
      });
      if (slide.image) {
        boxes.push({
          id: "cover-image",
          kind: "image",
          x: 8.8,
          y: 1.15,
          w: 3.8,
          h: 5.4,
          image: slide.image,
          placeholderLabel: "Cover Visual",
          border: theme.border,
          surface: theme.surface,
          muted: theme.muted,
        });
      } else {
        // Right modular ascending data bar visual panel
        boxes.push({
          id: "cover-hud-panel",
          kind: "shape",
          shape: "roundRect",
          x: 8.95,
          y: 1.25,
          w: 3.65,
          h: 5.2,
          fill: theme.surface,
          stroke: theme.border,
          strokeWidthPt: 1,
          radiusIn: 0.05,
        });
        const barHeights = [1.05, 1.65, 1.35, 2.25, 3.05];
        barHeights.forEach((bh, i) => {
          boxes.push({
            id: `cover-hud-bar-${i}`,
            kind: "shape",
            shape: "rect",
            x: 9.32 + i * 0.6,
            y: 5.95 - bh,
            w: 0.42,
            h: bh,
            fill: i === 4 ? theme.accent : theme.chartPalette[i % theme.chartPalette.length],
            opacity: i === 4 ? 1 : 0.72,
          });
        });
        boxes.push({
          id: "cover-hud-kpi",
          kind: "text",
          x: 9.25,
          y: 1.55,
          w: 3.05,
          h: 0.4,
          text: "ANALYTICS · 2026",
          fontSizePt: 10.5,
          fontWeight: "bold",
          color: theme.accent,
          letterSpacing: 1.6,
        });
      }
      if (slide.eyebrow) {
        boxes.push({
          id: "eyebrow",
          kind: "text",
          x: 0.85,
          y: 1.25,
          w: 7.6,
          h: 0.36,
          text: `// ${slide.eyebrow.toUpperCase()}`,
          fontSizePt: 11,
          fontWeight: "bold",
          color: theme.accent,
          letterSpacing: 1.4,
          editTarget: { field: "eyebrow" },
        });
      }
      const coverFit = fitTextSize(slide.title, 7.6, 2.65, scale.coverTitlePt - 1, 22, 1.18);
      if (coverFit.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
      boxes.push({
        id: "title",
        kind: "text",
        x: 0.85,
        y: 1.85,
        w: 7.6,
        h: 2.65,
        text: slide.title,
        fontSizePt: coverFit.fontSizePt,
        fontWeight: "bold",
        color: theme.ink,
        lineHeight: 1.18,
        editTarget: { field: "title" },
      });
      if (slide.subtitle) {
        const subFit = fitTextSize(slide.subtitle, 7.6, 1.25, scale.subtitlePt + 1.5, 12, 1.4);
        boxes.push({
          id: "subtitle",
          kind: "text",
          x: 0.85,
          y: 4.78,
          w: 7.6,
          h: 1.25,
          text: slide.subtitle,
          fontSizePt: subFit.fontSizePt,
          fontWeight: "normal",
          color: theme.muted,
          lineHeight: 1.4,
          editTarget: { field: "subtitle" },
        });
      }
      if (slide.citationIds.length > 0) {
        boxes.push({
          id: "footer-citations",
          kind: "text",
          x: 0.85,
          y: 6.75,
          w: 7.6,
          h: 0.3,
          text: `Sources: ${slide.citationIds.map((c) => `[${c}]`).join(" ")}`,
          fontSizePt: 10.5,
          fontWeight: "normal",
          color: theme.muted,
        });
      }
      return { boxes, overflowWarnings };
    }

    // "swiss" — Bold International Grid Cover
    boxes.push({
      id: "cover-pillar",
      kind: "shape",
      shape: "rect",
      x: 0,
      y: 0,
      w: 0.38,
      h: SLIDE_H,
      fill: theme.accent,
    });
    boxes.push({
      id: "cover-swiss-grid-h",
      kind: "shape",
      shape: "line",
      x: 0.38,
      y: 1.18,
      w: SLIDE_W - 0.38,
      h: 0.015,
      fill: theme.border,
    });
    boxes.push({
      id: "cover-swiss-grid-v",
      kind: "shape",
      shape: "line",
      x: 9.2,
      y: 0,
      w: 0.015,
      h: SLIDE_H,
      fill: theme.border,
    });
    if (slide.image) {
      boxes.push({
        id: "cover-image",
        kind: "image",
        x: 9.55,
        y: 1.5,
        w: 3.15,
        h: 5.1,
        image: slide.image,
        placeholderLabel: "Cover Visual",
        border: theme.border,
        surface: theme.surface,
        muted: theme.muted,
      });
    } else {
      boxes.push({
        id: "cover-swiss-ring",
        kind: "shape",
        shape: "ellipse",
        x: 11.4,
        y: 0.32,
        w: 0.62,
        h: 0.62,
        stroke: theme.ink,
        strokeWidthPt: 1.4,
      });
      boxes.push({
        id: "cover-swiss-dot",
        kind: "shape",
        shape: "ellipse",
        x: 11.61,
        y: 0.53,
        w: 0.2,
        h: 0.2,
        fill: theme.accent,
      });
      boxes.push({
        id: "cover-swiss-block",
        kind: "shape",
        shape: "rect",
        x: 9.58,
        y: 1.65,
        w: 3.1,
        h: 4.95,
        fill: theme.accent,
      });
      boxes.push({
        id: "cover-swiss-year",
        kind: "text",
        x: 9.8,
        y: 4.95,
        w: 2.65,
        h: 1.35,
        text: "2026",
        fontSizePt: 44,
        fontWeight: "bold",
        color: theme.accentInk,
        align: "right",
        valign: "bottom",
      });
    }

    if (slide.eyebrow) {
      boxes.push({
        id: "eyebrow",
        kind: "text",
        x: 0.95,
        y: 0.48,
        w: 7.8,
        h: 0.4,
        text: slide.eyebrow.toUpperCase(),
        fontSizePt: 11.5,
        fontWeight: "bold",
        color: theme.accent,
        letterSpacing: 1.6,
        valign: "middle",
        editTarget: { field: "eyebrow" },
      });
    }

    const coverFit = fitTextSize(slide.title, 7.8, 2.7, scale.coverTitlePt, 24, 1.16);
    if (coverFit.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
    boxes.push({
      id: "title",
      kind: "text",
      x: 0.95,
      y: 1.78,
      w: 7.8,
      h: 2.7,
      text: slide.title,
      fontSizePt: coverFit.fontSizePt,
      fontWeight: "bold",
      color: theme.ink,
      lineHeight: 1.16,
      editTarget: { field: "title" },
    });

    if (slide.subtitle) {
      const subFit = fitTextSize(slide.subtitle, 7.8, 1.25, scale.subtitlePt + 2, 12, 1.4);
      boxes.push({
        id: "subtitle",
        kind: "text",
        x: 0.95,
        y: 4.72,
        w: 7.8,
        h: 1.25,
        text: slide.subtitle,
        fontSizePt: subFit.fontSizePt,
        fontWeight: "normal",
        color: theme.muted,
        lineHeight: 1.4,
        editTarget: { field: "subtitle" },
      });
    }

    if (slide.citationIds.length > 0) {
      boxes.push({
        id: "footer-citations",
        kind: "text",
        x: 0.95,
        y: 6.75,
        w: 7.8,
        h: 0.3,
        text: `Sources: ${slide.citationIds.map((c) => `[${c}]`).join(" ")}`,
        fontSizePt: 10.5,
        fontWeight: "normal",
        color: theme.muted,
      });
    }

    return { boxes, overflowWarnings };
  }

  if (slide.layout === "section") {
    const ds = getDesignSystem(theme);

    if (ds === "editorial-split") {
      // Dramatic Full-Bleed Solid Accent Section Divider!
      boxes.push({
        id: "section-full-bg",
        kind: "shape",
        shape: "rect",
        x: 0,
        y: 0,
        w: SLIDE_W,
        h: SLIDE_H,
        fill: theme.accent,
      });
      boxes.push({
        id: "eyebrow",
        kind: "text",
        x: 1.0,
        y: 1.55,
        w: 3.6,
        h: 1.0,
        text: slide.eyebrow || "01",
        fontSizePt: 52,
        fontWeight: "bold",
        color: theme.accentInk,
        editTarget: { field: "eyebrow" },
      });
      const titleFit = fitTextSize(slide.title, 10.8, 1.85, scale.coverTitlePt - 2, 24, 1.2);
      if (titleFit.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
      boxes.push({
        id: "title",
        kind: "text",
        x: 1.0,
        y: 2.72,
        w: 10.8,
        h: 1.85,
        text: slide.title,
        fontSizePt: titleFit.fontSizePt,
        fontWeight: "bold",
        color: theme.accentInk,
        lineHeight: 1.2,
        editTarget: { field: "title" },
      });
      const subText = slide.takeaway || slide.subtitle || "";
      if (subText) {
        boxes.push({
          id: "takeaway",
          kind: "text",
          x: 1.0,
          y: 4.82,
          w: 9.6,
          h: 1.1,
          text: subText,
          fontSizePt: scale.bodyPt,
          fontWeight: "normal",
          color: theme.accentInk,
          lineHeight: 1.4,
          editTarget: { field: slide.takeaway ? "takeaway" : "subtitle" },
        });
      }
      return { boxes, overflowWarnings };
    }

    if (ds === "keynote-spotlight") {
      boxes.push({
        id: "sec-ring",
        kind: "shape",
        shape: "ellipse",
        x: 4.66,
        y: 1.75,
        w: 4.0,
        h: 4.0,
        stroke: theme.accent,
        strokeWidthPt: 1.4,
        opacity: 0.16,
      });
      boxes.push({
        id: "eyebrow",
        kind: "text",
        x: 2.0,
        y: 1.65,
        w: 9.33,
        h: 0.85,
        text: slide.eyebrow || "01",
        fontSizePt: 40,
        fontWeight: "bold",
        color: theme.accent,
        align: "center",
        editTarget: { field: "eyebrow" },
      });
      const titleFit = fitTextSize(slide.title, 10.2, 1.8, scale.coverTitlePt - 2, 24, 1.2);
      if (titleFit.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
      boxes.push({
        id: "title",
        kind: "text",
        x: 1.56,
        y: 2.75,
        w: 10.2,
        h: 1.8,
        text: slide.title,
        fontSizePt: titleFit.fontSizePt,
        fontWeight: "bold",
        color: theme.ink,
        align: "center",
        lineHeight: 1.2,
        editTarget: { field: "title" },
      });
      const subText = slide.takeaway || slide.subtitle || "";
      if (subText) {
        boxes.push({
          id: "takeaway",
          kind: "text",
          x: 2.2,
          y: 4.82,
          w: 8.9,
          h: 1.0,
          text: subText,
          fontSizePt: scale.bodyPt,
          fontWeight: "normal",
          color: theme.muted,
          align: "center",
          lineHeight: 1.4,
          editTarget: { field: slide.takeaway ? "takeaway" : "subtitle" },
        });
      }
      return { boxes, overflowWarnings };
    }

    if (ds === "bauhaus-bold") {
      boxes.push({
        id: "sec-bau-circle",
        kind: "shape",
        shape: "ellipse",
        x: 8.15,
        y: 1.35,
        w: 4.75,
        h: 4.75,
        fill: theme.accent,
        opacity: 0.9,
      });
      boxes.push({
        id: "sec-bau-circle2",
        kind: "shape",
        shape: "ellipse",
        x: 7.7,
        y: 4.4,
        w: 2.2,
        h: 2.2,
        fill: theme.chartPalette[1] ?? theme.muted,
        opacity: 0.78,
      });
    } else if (ds === "zen-gallery") {
      boxes.push({
        id: "sec-zen-frame",
        kind: "shape",
        shape: "rect",
        x: 0.42,
        y: 0.42,
        w: SLIDE_W - 0.84,
        h: SLIDE_H - 0.84,
        stroke: theme.border,
        strokeWidthPt: 1.2,
      });
    } else if (ds === "telemetry-hud") {
      boxes.push({
        id: "sec-hud-band",
        kind: "shape",
        shape: "rect",
        x: 0,
        y: 2.15,
        w: SLIDE_W,
        h: 3.15,
        fill: theme.surface,
        stroke: theme.border,
        strokeWidthPt: 1,
      });
      boxes.push({
        id: "sec-hud-edge",
        kind: "shape",
        shape: "rect",
        x: 0,
        y: 2.15,
        w: 0.28,
        h: 3.15,
        fill: theme.accent,
      });
    } else {
      // "swiss" — Left solid structural pillar
      boxes.push({
        id: "section-band",
        kind: "shape",
        shape: "rect",
        x: 0,
        y: 0,
        w: 0.38,
        h: SLIDE_H,
        fill: theme.accent,
      });
    }

    boxes.push({
      id: "eyebrow",
      kind: "text",
      x: 1.0,
      y: ds === "telemetry-hud" ? 1.2 : 1.5,
      w: 3.6,
      h: 0.9,
      text: ds === "telemetry-hud" ? `[ ${slide.eyebrow || "01"} ]` : slide.eyebrow || "01",
      fontSizePt: ds === "telemetry-hud" ? 28 : 48,
      fontWeight: "bold",
      color: theme.accent,
      editTarget: { field: "eyebrow" },
    });
    const secMaxW = ds === "bauhaus-bold" ? 7.2 : 10.8;
    const titleFit = fitTextSize(slide.title, secMaxW, 1.8, scale.coverTitlePt - 4, 24, 1.2);
    if (titleFit.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
    boxes.push({
      id: "title",
      kind: "text",
      x: 1.0,
      y: 2.65,
      w: secMaxW,
      h: 1.8,
      text: slide.title,
      fontSizePt: titleFit.fontSizePt,
      fontWeight: "bold",
      color: theme.ink,
      lineHeight: 1.2,
      editTarget: { field: "title" },
    });
    const subText = slide.takeaway || slide.subtitle || "";
    if (subText) {
      boxes.push({
        id: "takeaway",
        kind: "text",
        x: 1.0,
        y: 4.75,
        w: ds === "bauhaus-bold" ? 6.6 : 9.6,
        h: 1.1,
        text: subText,
        fontSizePt: scale.bodyPt,
        fontWeight: "normal",
        color: theme.muted,
        lineHeight: 1.4,
        editTarget: { field: slide.takeaway ? "takeaway" : "subtitle" },
      });
    }
    return { boxes, overflowWarnings };
  }

  // Standard framed content slides
  pushHeaderAndFooter(boxes, overflowWarnings, slide, theme, scale, slideNumber);

  if (slide.layout === "bullets") {
    const bullets = slide.bullets ?? [];
    const hasCallout = Boolean(slide.callout);
    const listH = hasCallout ? 3.55 : 4.45;
    const fit = fitBulletList(bullets, 11.28, listH - 0.36, scale.bodyPt, 11, scale.lineHeight);
    if (fit.overflows) overflowWarnings.push(`bullets_overflow:${slide.id}`);

    pushStyledCard(boxes, theme, {
      id: "bullets-card",
      x: 0.72,
      y: 2.28,
      w: 11.88,
      h: listH,
      accentColor: theme.accent,
    });
    boxes.push({
      id: "bullets-list",
      kind: "text",
      x: 1.02,
      y: 2.48,
      w: 11.28,
      h: listH - 0.36,
      text: bullets.map((b) => `• ${b}`).join("\n"),
      items: bullets,
      fontSizePt: fit.fontSizePt,
      fontWeight: "normal",
      color: theme.ink,
      lineHeight: scale.lineHeight,
      editTarget: { field: "bullet", index: 0 },
    });

    if (hasCallout && slide.callout) {
      const cFit = fitTextSize(slide.callout, 11.2, 0.72, scale.smallPt + 1, 11, 1.3);
      boxes.push({
        id: "callout-bg",
        kind: "shape",
        shape: "roundRect",
        x: 0.72,
        y: 6.0,
        w: 11.88,
        h: 0.78,
        fill: theme.accent,
        radiusIn: 0.1,
      });
      boxes.push({
        id: "callout-text",
        kind: "text",
        x: 1.0,
        y: 6.08,
        w: 11.32,
        h: 0.62,
        text: slide.callout,
        fontSizePt: cFit.fontSizePt,
        fontWeight: "semibold",
        color: theme.accentInk,
        valign: "middle",
        editTarget: { field: "callout" },
      });
    }
  } else if (slide.layout === "two-column") {
    const colW = 5.76;
    const colH = 4.46;
    const cols = [
      {
        side: "left",
        x: 0.72,
        title: slide.leftTitle || "Column A",
        points: slide.leftPoints ?? [],
        isAccent: false,
      },
      {
        side: "right",
        x: 6.84,
        title: slide.rightTitle || "Column B",
        points: slide.rightPoints ?? [],
        isAccent: true,
      },
    ] as const;

    for (const col of cols) {
      pushStyledCard(boxes, theme, {
        id: `${col.side}-card`,
        x: col.x,
        y: 2.3,
        w: colW,
        h: colH,
        accentColor: col.isAccent ? theme.accent : theme.chartPalette[1] ?? theme.muted,
        emphasize: col.isAccent,
      });
      boxes.push({
        id: `${col.side}-header-bar`,
        kind: "shape",
        shape: "rect",
        x: col.x + 0.28,
        y: 2.54,
        w: 0.42,
        h: 0.06,
        fill: col.isAccent ? theme.accent : theme.muted,
      });
      boxes.push({
        id: `${col.side}-title`,
        kind: "text",
        x: col.x + 0.28,
        y: 2.7,
        w: colW - 0.56,
        h: 0.46,
        text: col.title,
        fontSizePt: scale.bodyPt + 1,
        fontWeight: "bold",
        color: col.isAccent ? theme.accent : theme.ink,
        editTarget: { field: col.side === "left" ? "leftTitle" : "rightTitle" },
      });

      const fit = fitBulletList(col.points, colW - 0.56, 3.35, scale.bodyPt - 1, 11, scale.lineHeight);
      if (fit.overflows) overflowWarnings.push(`${col.side}_column_overflow:${slide.id}`);
      boxes.push({
        id: `${col.side}-bullets`,
        kind: "text",
        x: col.x + 0.28,
        y: 3.24,
        w: colW - 0.56,
        h: 3.35,
        text: col.points.map((p) => `• ${p}`).join("\n"),
        items: col.points,
        fontSizePt: fit.fontSizePt,
        fontWeight: "normal",
        color: theme.ink,
        lineHeight: scale.lineHeight,
        editTarget: { field: col.side === "left" ? "leftPoint" : "rightPoint", index: 0 },
      });
    }
  } else if (slide.layout === "metrics") {
    const items = (slide.metrics ?? []).slice(0, 4);
    const count = Math.max(1, items.length);
    const gap = 0.28;
    const cardW = (11.88 - gap * (count - 1)) / count;
    const cardH = slide.takeaway ? 3.25 : 4.2;

    items.forEach((m, idx) => {
      const cx = 0.72 + idx * (cardW + gap);
      pushStyledCard(boxes, theme, {
        id: `metric-card-${idx}`,
        x: cx,
        y: 2.34,
        w: cardW,
        h: cardH,
        accentColor: theme.chartPalette[idx % theme.chartPalette.length],
        emphasize: idx === 0,
      });
      boxes.push({
        id: `metric-accent-${idx}`,
        kind: "shape",
        shape: "rect",
        x: cx + 0.26,
        y: 2.58,
        w: 0.45,
        h: 0.06,
        fill: theme.chartPalette[idx % theme.chartPalette.length],
      });
      boxes.push({
        id: `metric-label-${idx}`,
        kind: "text",
        x: cx + 0.26,
        y: 2.74,
        w: cardW - 0.52,
        h: 0.42,
        text: m.label,
        fontSizePt: scale.smallPt + 1,
        fontWeight: "semibold",
        color: theme.muted,
        editTarget: { field: "metricLabel", index: idx },
      });
      const valFit = fitTextSize(m.value, cardW - 0.52, 0.95, count >= 4 ? 32 : 40, 20, 1.1);
      boxes.push({
        id: `metric-value-${idx}`,
        kind: "text",
        x: cx + 0.26,
        y: 3.22,
        w: cardW - 0.52,
        h: 0.95,
        text: m.value,
        fontSizePt: valFit.fontSizePt,
        fontWeight: "bold",
        color: theme.ink,
        editTarget: { field: "metricValue", index: idx },
      });
      if (m.delta) {
        boxes.push({
          id: `metric-delta-${idx}`,
          kind: "text",
          x: cx + 0.26,
          y: 4.24,
          w: cardW - 0.52,
          h: 0.36,
          text: m.delta,
          fontSizePt: scale.smallPt,
          fontWeight: "semibold",
          color: theme.accent,
          editTarget: { field: "metricDelta", index: idx },
        });
      }
      if (m.detail) {
        boxes.push({
          id: `metric-detail-${idx}`,
          kind: "text",
          x: cx + 0.26,
          y: 4.64,
          w: cardW - 0.52,
          h: Math.max(0.5, cardH - 2.45),
          text: m.detail,
          fontSizePt: Math.max(11, scale.smallPt - 0.5),
          fontWeight: "normal",
          color: theme.muted,
          lineHeight: 1.3,
        });
      }
    });

    if (slide.takeaway) {
      const tkFit = fitTextSize(slide.takeaway, 11.2, 0.78, scale.bodyPt - 1, 11, 1.3);
      if (tkFit.overflows) overflowWarnings.push(`takeaway_overflow:${slide.id}`);
      boxes.push({
        id: "takeaway-card",
        kind: "shape",
        shape: "roundRect",
        x: 0.72,
        y: 5.84,
        w: 11.88,
        h: 0.92,
        fill: theme.surface,
        stroke: theme.accent,
        strokeWidthPt: 1.2,
        radiusIn: 0.1,
      });
      boxes.push({
        id: "takeaway-text",
        kind: "text",
        x: 1.0,
        y: 5.92,
        w: 11.32,
        h: 0.76,
        text: slide.takeaway,
        fontSizePt: tkFit.fontSizePt,
        fontWeight: "semibold",
        color: theme.ink,
        valign: "middle",
        editTarget: { field: "takeaway" },
      });
    }
  } else if (slide.layout === "timeline") {
    const steps = (slide.steps ?? []).slice(0, 5);
    const count = Math.max(1, steps.length);
    const gap = 0.24;
    const stepW = (11.88 - gap * (count - 1)) / count;

    // Horizontal connecting track
    boxes.push({
      id: "timeline-track",
      kind: "shape",
      shape: "line",
      x: 0.95,
      y: 2.9,
      w: 11.4,
      h: 0.03,
      fill: theme.accent,
    });

    steps.forEach((step, idx) => {
      const sx = 0.72 + idx * (stepW + gap);
      boxes.push({
        id: `timeline-node-${idx}`,
        kind: "shape",
        shape: "ellipse",
        x: sx + 0.14,
        y: 2.74,
        w: 0.34,
        h: 0.34,
        fill: theme.accent,
      });
      boxes.push({
        id: `timeline-phase-${idx}`,
        kind: "text",
        x: sx + 0.08,
        y: 2.32,
        w: stepW - 0.16,
        h: 0.34,
        text: step.phase,
        fontSizePt: 12,
        fontWeight: "bold",
        color: theme.accent,
        valign: "bottom",
        editTarget: { field: "stepPhase", index: idx },
      });
      pushStyledCard(boxes, theme, {
        id: `timeline-card-${idx}`,
        x: sx,
        y: 3.3,
        w: stepW,
        h: 3.32,
        accentColor: theme.chartPalette[idx % theme.chartPalette.length],
      });
      boxes.push({
        id: `timeline-title-${idx}`,
        kind: "text",
        x: sx + 0.22,
        y: 3.52,
        w: stepW - 0.44,
        h: 0.68,
        text: step.title,
        fontSizePt: Math.min(18, scale.bodyPt + 1),
        fontWeight: "bold",
        color: theme.ink,
        lineHeight: 1.25,
        editTarget: { field: "stepTitle", index: idx },
      });
      const dFit = fitTextSize(step.detail, stepW - 0.44, 2.2, scale.smallPt + 1, 11, 1.38);
      if (dFit.overflows) overflowWarnings.push(`timeline_overflow:${slide.id}:${idx}`);
      boxes.push({
        id: `timeline-detail-${idx}`,
        kind: "text",
        x: sx + 0.22,
        y: 4.26,
        w: stepW - 0.44,
        h: 2.2,
        text: step.detail,
        fontSizePt: dFit.fontSizePt,
        fontWeight: "normal",
        color: theme.muted,
        lineHeight: 1.38,
        editTarget: { field: "stepDetail", index: idx },
      });
    });
  } else if (slide.layout === "chart") {
    const hasBullets = (slide.bullets ?? []).length > 0;
    const chartW = hasBullets ? 7.6 : 11.88;
    const chartSpec: ChartSpec = slide.chart ?? {
      type: "bar",
      title: "Data Overview",
      categories: ["A", "B", "C"],
      series: [{ name: "Value", values: [30, 50, 75] }],
    };

    boxes.push({
      id: "chart-main",
      kind: "chart",
      x: 0.72,
      y: 2.3,
      w: chartW,
      h: 4.46,
      chart: chartSpec,
      palette: theme.chartPalette,
      ink: theme.ink,
      muted: theme.muted,
      surface: theme.surface,
      border: theme.border,
    });

    if (hasBullets && slide.bullets) {
      const panelX = 8.58;
      const panelW = 4.02;
      pushStyledCard(boxes, theme, {
        id: "chart-notes-card",
        x: panelX,
        y: 2.3,
        w: panelW,
        h: 4.46,
        accentColor: theme.accent,
      });
      boxes.push({
        id: "chart-notes-head",
        kind: "text",
        x: panelX + 0.24,
        y: 2.52,
        w: panelW - 0.48,
        h: 0.36,
        text: "KEY INSIGHTS",
        fontSizePt: 11,
        fontWeight: "bold",
        color: theme.accent,
        letterSpacing: 1.2,
      });
      const fit = fitBulletList(slide.bullets, panelW - 0.48, 3.6, scale.bodyPt - 1.5, 11, 1.36);
      if (fit.overflows) overflowWarnings.push(`chart_bullets_overflow:${slide.id}`);
      boxes.push({
        id: "chart-bullets",
        kind: "text",
        x: panelX + 0.24,
        y: 2.96,
        w: panelW - 0.48,
        h: 3.6,
        text: slide.bullets.map((b) => `• ${b}`).join("\n"),
        items: slide.bullets,
        fontSizePt: fit.fontSizePt,
        fontWeight: "normal",
        color: theme.ink,
        lineHeight: 1.36,
        editTarget: { field: "bullet", index: 0 },
      });
    }
  } else if (slide.layout === "table") {
    const tableSpec: TableSpec = slide.table ?? {
      headers: ["Item", "Details"],
      rows: [["Row 1", "Value 1"]],
    };
    const rowCount = Math.max(1, tableSpec.rows.length + 1);
    const fontSizePt = rowCount >= 7 ? 11.5 : Math.min(14, scale.bodyPt - 1.5);
    boxes.push({
      id: "table-main",
      kind: "table",
      x: 0.72,
      y: 2.32,
      w: 11.88,
      h: 4.38,
      table: tableSpec,
      headerBg: theme.ink,
      headerInk: theme.bg,
      rowBg: theme.surface,
      altRowBg: theme.bg,
      highlightBg: theme.isDark ? "#1E293B" : "#EFF6FF",
      border: theme.border,
      ink: theme.ink,
      fontSizePt,
    });
  } else if (slide.layout === "image-split") {
    const bullets = slide.bullets ?? [];
    boxes.push({
      id: "split-image",
      kind: "image",
      x: 0.72,
      y: 2.32,
      w: 6.2,
      h: 4.42,
      image: slide.image,
      placeholderLabel: "Add Image (Local / Web Search / AI)",
      border: theme.border,
      surface: theme.surface,
      muted: theme.muted,
    });
    pushStyledCard(boxes, theme, {
      id: "split-text-card",
      x: 7.2,
      y: 2.32,
      w: 5.4,
      h: 4.42,
      accentColor: theme.accent,
    });
    const fit = fitBulletList(bullets, 4.84, 3.88, scale.bodyPt - 0.5, 11, scale.lineHeight);
    if (fit.overflows) overflowWarnings.push(`split_bullets_overflow:${slide.id}`);
    boxes.push({
      id: "split-bullets",
      kind: "text",
      x: 7.48,
      y: 2.58,
      w: 4.84,
      h: 3.88,
      text: bullets.map((b) => `• ${b}`).join("\n"),
      items: bullets,
      fontSizePt: fit.fontSizePt,
      fontWeight: "normal",
      color: theme.ink,
      lineHeight: scale.lineHeight,
      editTarget: { field: "bullet", index: 0 },
    });
  }

  return { boxes, overflowWarnings };
}
