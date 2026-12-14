import type {
  ChartSpec,
  DensityMode,
  SlideAST,
  SlideImageRef,
  TableSpec,
  ThemeConfig,
} from "../schema/deck";

export const SLIDE_W = 13.333;
export const SLIDE_H = 7.5;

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

function pushHeaderAndFooter(
  boxes: LayoutBox[],
  warnings: string[],
  slide: SlideAST,
  theme: ThemeConfig,
  scale: DensityScale,
  slideNumber?: number,
) {
  // Top thin editorial accent bar
  boxes.push({
    id: "accent-bar",
    kind: "shape",
    shape: "rect",
    x: 0.72,
    y: 0.46,
    w: 0.48,
    h: 0.06,
    fill: theme.accent,
  });

  // Action Title
  const titleFit = fitTextSize(slide.title, 11.88, 0.96, scale.titlePt, 20, 1.2);
  if (titleFit.overflows) warnings.push(`title_overflow:${slide.id}`);
  boxes.push({
    id: "title",
    kind: "text",
    x: 0.72,
    y: 0.6,
    w: 11.88,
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

  // Divider hairline
  boxes.push({
    id: "header-rule",
    kind: "shape",
    shape: "line",
    x: 0.72,
    y: 2.08,
    w: 11.88,
    h: 0.015,
    fill: theme.border,
  });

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

  if (typeof slideNumber === "number") {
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

export function computeSlideLayout(
  slide: SlideAST,
  theme: ThemeConfig,
  density: DensityMode,
  slideNumber?: number,
): { boxes: LayoutBox[]; overflowWarnings: string[] } {
  const scale = DENSITY_SCALES[density];
  const boxes: LayoutBox[] = [];
  const overflowWarnings: string[] = [];

  if (slide.layout === "cover") {
    // Left vertical editorial accent pillar
    boxes.push({
      id: "cover-pillar",
      kind: "shape",
      shape: "rect",
      x: 0,
      y: 0,
      w: 0.34,
      h: SLIDE_H,
      fill: theme.accent,
    });
    // Subtle decorative accent block on right
    boxes.push({
      id: "cover-panel",
      kind: "shape",
      shape: "roundRect",
      x: 9.6,
      y: 0.9,
      w: 3.1,
      h: 5.7,
      fill: theme.surface,
      stroke: theme.border,
      strokeWidthPt: 1,
      radiusIn: 0.16,
    });
    boxes.push({
      id: "cover-accent-dot",
      kind: "shape",
      shape: "rect",
      x: 10.05,
      y: 1.4,
      w: 2.2,
      h: 0.14,
      fill: theme.accent,
    });
    if (slide.image) {
      boxes.push({
        id: "cover-image",
        kind: "image",
        x: 9.85,
        y: 1.85,
        w: 2.6,
        h: 4.35,
        image: slide.image,
        placeholderLabel: "Cover Visual",
        border: theme.border,
        surface: theme.surface,
        muted: theme.muted,
      });
    } else {
      boxes.push({
        id: "cover-motif-1",
        kind: "shape",
        shape: "roundRect",
        x: 10.05,
        y: 2.0,
        w: 2.2,
        h: 1.65,
        fill: theme.bg,
        stroke: theme.border,
        strokeWidthPt: 1,
        radiusIn: 0.12,
      });
      boxes.push({
        id: "cover-motif-2",
        kind: "shape",
        shape: "roundRect",
        x: 10.05,
        y: 3.9,
        w: 2.2,
        h: 2.15,
        fill: theme.accent,
        radiusIn: 0.12,
      });
    }

    if (slide.eyebrow) {
      boxes.push({
        id: "eyebrow",
        kind: "text",
        x: 0.95,
        y: 1.45,
        w: 8.2,
        h: 0.36,
        text: slide.eyebrow.toUpperCase(),
        fontSizePt: 12,
        fontWeight: "bold",
        color: theme.accent,
        letterSpacing: 1.5,
        editTarget: { field: "eyebrow" },
      });
    }

    const coverFit = fitTextSize(slide.title, 8.2, 2.5, scale.coverTitlePt, 24, 1.18);
    if (coverFit.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
    boxes.push({
      id: "title",
      kind: "text",
      x: 0.95,
      y: 1.98,
      w: 8.2,
      h: 2.5,
      text: slide.title,
      fontSizePt: coverFit.fontSizePt,
      fontWeight: "bold",
      color: theme.ink,
      lineHeight: 1.18,
      editTarget: { field: "title" },
    });

    if (slide.subtitle) {
      const subFit = fitTextSize(slide.subtitle, 8.2, 1.2, scale.subtitlePt + 2, 12, 1.4);
      boxes.push({
        id: "subtitle",
        kind: "text",
        x: 0.95,
        y: 4.72,
        w: 8.2,
        h: 1.2,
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
        w: 8.2,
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
    boxes.push({
      id: "section-band",
      kind: "shape",
      shape: "rect",
      x: 0,
      y: 0,
      w: SLIDE_W,
      h: 0.22,
      fill: theme.accent,
    });
    boxes.push({
      id: "eyebrow",
      kind: "text",
      x: 1.0,
      y: 1.5,
      w: 3.0,
      h: 1.0,
      text: slide.eyebrow || "01",
      fontSizePt: 48,
      fontWeight: "bold",
      color: theme.accent,
      editTarget: { field: "eyebrow" },
    });
    const titleFit = fitTextSize(slide.title, 10.8, 1.8, scale.coverTitlePt - 4, 24, 1.2);
    if (titleFit.overflows) overflowWarnings.push(`title_overflow:${slide.id}`);
    boxes.push({
      id: "title",
      kind: "text",
      x: 1.0,
      y: 2.65,
      w: 10.8,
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
        w: 9.6,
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

    boxes.push({
      id: "bullets-card",
      kind: "shape",
      shape: "roundRect",
      x: 0.72,
      y: 2.28,
      w: 11.88,
      h: listH,
      fill: theme.surface,
      stroke: theme.border,
      strokeWidthPt: 1,
      radiusIn: 0.12,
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
      boxes.push({
        id: `${col.side}-card`,
        kind: "shape",
        shape: "roundRect",
        x: col.x,
        y: 2.3,
        w: colW,
        h: colH,
        fill: theme.surface,
        stroke: col.isAccent ? theme.accent : theme.border,
        strokeWidthPt: col.isAccent ? 1.5 : 1,
        radiusIn: 0.12,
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
      boxes.push({
        id: `metric-card-${idx}`,
        kind: "shape",
        shape: "roundRect",
        x: cx,
        y: 2.34,
        w: cardW,
        h: cardH,
        fill: theme.surface,
        stroke: theme.border,
        strokeWidthPt: 1,
        radiusIn: 0.14,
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
        x: sx + 0.56,
        y: 2.72,
        w: stepW - 0.62,
        h: 0.38,
        text: step.phase,
        fontSizePt: 12,
        fontWeight: "bold",
        color: theme.accent,
        valign: "middle",
        editTarget: { field: "stepPhase", index: idx },
      });
      boxes.push({
        id: `timeline-card-${idx}`,
        kind: "shape",
        shape: "roundRect",
        x: sx,
        y: 3.3,
        w: stepW,
        h: 3.32,
        fill: theme.surface,
        stroke: theme.border,
        strokeWidthPt: 1,
        radiusIn: 0.12,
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
      boxes.push({
        id: "chart-notes-card",
        kind: "shape",
        shape: "roundRect",
        x: panelX,
        y: 2.3,
        w: panelW,
        h: 4.46,
        fill: theme.surface,
        stroke: theme.border,
        strokeWidthPt: 1,
        radiusIn: 0.12,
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
    boxes.push({
      id: "split-text-card",
      kind: "shape",
      shape: "roundRect",
      x: 7.2,
      y: 2.32,
      w: 5.4,
      h: 4.42,
      fill: theme.surface,
      stroke: theme.border,
      strokeWidthPt: 1,
      radiusIn: 0.12,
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
