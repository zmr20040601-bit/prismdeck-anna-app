import type { LayoutBox } from "./engine";
import type { SlideElement } from "../schema/deck";

export interface NormPoint {
  x: number; // 0..1
  y: number; // 0..1
}

export interface LassoTarget {
  key: string;
  kind: "field" | "chart" | "table" | "image" | "element";
  label: string;
  field?: string;
  elementId?: string;
  elementKind?: SlideElement["kind"];
  excerpt?: string;
}

export interface LassoSelection {
  normBox: { x: number; y: number; w: number; h: number };
  inchBox: { x: number; y: number; w: number; h: number };
  svgPath: string;
  targets: LassoTarget[];
  hasImageTarget: boolean;
}

const FIELD_LABELS_ZH: Record<string, string> = {
  title: "标题",
  subtitle: "副标题",
  eyebrow: "眉标",
  callout: "金句/强调",
  takeaway: "底部结论",
  leftTitle: "左栏标题",
  rightTitle: "右栏标题",
  bullet: "正文要点",
  leftPoint: "左栏要点",
  rightPoint: "右栏要点",
  metricValue: "指标数值",
  metricLabel: "指标名称",
  metricDelta: "指标变化",
  stepPhase: "阶段序号",
  stepTitle: "阶段标题",
  stepDetail: "阶段说明",
};

const FIELD_LABELS_EN: Record<string, string> = {
  title: "Title",
  subtitle: "Subtitle",
  eyebrow: "Eyebrow",
  callout: "Callout",
  takeaway: "Takeaway",
  leftTitle: "Left Heading",
  rightTitle: "Right Heading",
  bullet: "Bullets",
  leftPoint: "Left Points",
  rightPoint: "Right Points",
  metricValue: "Metric",
  metricLabel: "Metric",
  metricDelta: "Metric",
  stepPhase: "Step",
  stepTitle: "Step",
  stepDetail: "Step",
};

const ELEMENT_LABELS_ZH: Record<SlideElement["kind"], string> = {
  text: "文本框",
  shape: "图形",
  image: "图片",
  video: "视频",
  chart: "图表",
};

const ELEMENT_LABELS_EN: Record<SlideElement["kind"], string> = {
  text: "Text Box",
  shape: "Shape",
  image: "Image",
  video: "Video",
  chart: "Chart",
};

function boxesOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function buildSmoothSvgPath(points: NormPoint[]): string {
  if (points.length === 0) return "";
  const scaled = points.map((p) => ({
    x: Math.round(Math.max(0, Math.min(1, p.x)) * 1000),
    y: Math.round(Math.max(0, Math.min(1, p.y)) * 1000),
  }));
  if (scaled.length === 1) {
    return `M ${scaled[0].x} ${scaled[0].y} L ${scaled[0].x + 1} ${scaled[0].y + 1}`;
  }
  const parts: string[] = [`M ${scaled[0].x} ${scaled[0].y}`];
  for (let i = 1; i < scaled.length - 1; i++) {
    const midX = Math.round((scaled[i].x + scaled[i + 1].x) / 2);
    const midY = Math.round((scaled[i].y + scaled[i + 1].y) / 2);
    parts.push(`Q ${scaled[i].x} ${scaled[i].y} ${midX} ${midY}`);
  }
  const last = scaled[scaled.length - 1];
  parts.push(`L ${last.x} ${last.y}`);
  return parts.join(" ");
}

export function hitTestLassoSelection(params: {
  points: NormPoint[];
  boxes: LayoutBox[];
  elements: SlideElement[];
  dims: { w: number; h: number };
  locale: "zh-CN" | "en";
}): LassoSelection {
  const { points, boxes, elements, dims, locale } = params;
  const isEn = locale === "en";
  const safePts = points.length > 0 ? points : [{ x: 0.5, y: 0.5 }];

  let minNx = 1;
  let minNy = 1;
  let maxNx = 0;
  let maxNy = 0;
  for (const p of safePts) {
    const cx = Math.max(0, Math.min(1, p.x));
    const cy = Math.max(0, Math.min(1, p.y));
    if (cx < minNx) minNx = cx;
    if (cy < minNy) minNy = cy;
    if (cx > maxNx) maxNx = cx;
    if (cy > maxNy) maxNy = cy;
  }

  // Ensure even a tiny circle / tap has a usable 3% hit footprint
  const minSpan = 0.03;
  if (maxNx - minNx < minSpan) {
    const mid = (minNx + maxNx) / 2;
    minNx = Math.max(0, mid - minSpan / 2);
    maxNx = Math.min(1, mid + minSpan / 2);
  }
  if (maxNy - minNy < minSpan) {
    const mid = (minNy + maxNy) / 2;
    minNy = Math.max(0, mid - minSpan / 2);
    maxNy = Math.min(1, mid + minSpan / 2);
  }

  const normBox = {
    x: minNx,
    y: minNy,
    w: maxNx - minNx,
    h: maxNy - minNy,
  };
  const inchBox = {
    x: Number((normBox.x * dims.w).toFixed(2)),
    y: Number((normBox.y * dims.h).toFixed(2)),
    w: Number((normBox.w * dims.w).toFixed(2)),
    h: Number((normBox.h * dims.h).toFixed(2)),
  };

  const targets: LassoTarget[] = [];
  const seen = new Set<string>();
  const addTarget = (t: LassoTarget) => {
    if (seen.has(t.key)) return;
    seen.add(t.key);
    targets.push(t);
  };

  // 1. Hit-test free inserted elements first (foreground layer)
  for (const el of elements) {
    if (!boxesOverlap(inchBox, el)) continue;
    const labelMap = isEn ? ELEMENT_LABELS_EN : ELEMENT_LABELS_ZH;
    addTarget({
      key: `el:${el.id}`,
      kind: "element",
      label: labelMap[el.kind],
      elementId: el.id,
      elementKind: el.kind,
      excerpt: (el.text || el.videoLabel || el.image?.caption || "").slice(0, 80) || undefined,
    });
  }

  // 2. Hit-test semantic slide layout boxes
  for (const box of boxes) {
    if (box.kind === "shape") continue; // skip decorative background rectangles
    if (!boxesOverlap(inchBox, box)) continue;

    if (box.kind === "image") {
      addTarget({
        key: "layout:image",
        kind: "image",
        label: isEn ? "Slide Image" : "页面配图",
        field: "image",
        excerpt: box.image?.caption,
      });
    } else if (box.kind === "chart") {
      addTarget({
        key: "layout:chart",
        kind: "chart",
        label: isEn ? "Chart" : "数据图表",
        field: "chart",
        excerpt: `${box.chart.title} (${box.chart.type})`,
      });
    } else if (box.kind === "table") {
      addTarget({
        key: "layout:table",
        kind: "table",
        label: isEn ? "Table" : "数据表格",
        field: "table",
        excerpt: box.table.headers.join(" / ").slice(0, 80),
      });
    } else if (box.kind === "text" && box.editTarget) {
      const f = box.editTarget.field;
      const idx = box.editTarget.index;
      const isMetric = f === "metricValue" || f === "metricLabel" || f === "metricDelta";
      const isStep = f === "stepPhase" || f === "stepTitle" || f === "stepDetail";
      const groupKey = isMetric
        ? `metric:${idx ?? 0}`
        : isStep
          ? `step:${idx ?? 0}`
          : `field:${f}`;
      const fieldSpec = isMetric
        ? `metrics[${idx ?? 0}]`
        : isStep
          ? `steps[${idx ?? 0}]`
          : f === "bullet"
            ? "bullets"
            : f === "leftPoint"
              ? "leftPoints"
              : f === "rightPoint"
                ? "rightPoints"
                : f;
      const baseLabel = (isEn ? FIELD_LABELS_EN : FIELD_LABELS_ZH)[f] ?? f;
      const label =
        isMetric || isStep
          ? isEn
            ? `${baseLabel} #${(idx ?? 0) + 1}`
            : `${baseLabel} ${(idx ?? 0) + 1}`
          : baseLabel;
      const snippet = (box.items ? box.items.join("；") : box.text).slice(0, 100);
      addTarget({
        key: groupKey,
        kind: "field",
        label,
        field: fieldSpec,
        excerpt: snippet || undefined,
      });
    }
  }

  const hasImageTarget = targets.some(
    (t) => t.kind === "image" || (t.kind === "element" && t.elementKind === "image"),
  );

  return {
    normBox,
    inchBox,
    svgPath: buildSmoothSvgPath(safePts),
    targets,
    hasImageTarget,
  };
}

export function formatLassoInstruction(
  selection: LassoSelection,
  userInstruction: string,
): string {
  const targetLines =
    selection.targets.length > 0
      ? selection.targets.map((t) => {
          const ref = t.elementId
            ? `element id="${t.elementId}" (${t.elementKind})`
            : `field="${t.field ?? t.kind}"`;
          return `- ${t.label} [${ref}]${t.excerpt ? `: "${t.excerpt}"` : ""}`;
        })
      : [
          `- Free region at x=${selection.inchBox.x}in, y=${selection.inchBox.y}in, w=${selection.inchBox.w}in, h=${selection.inchBox.h}in`,
        ];

  return [
    "[CIRCLED_REGION]",
    "The user physically circled this area on the current slide with the annotation pen:",
    ...targetLines,
    `Region coordinates (inches): x=${selection.inchBox.x}, y=${selection.inchBox.y}, w=${selection.inchBox.w}, h=${selection.inchBox.h}`,
    `User instruction for the circled area: ${userInstruction.trim()}`,
  ].join("\n");
}
