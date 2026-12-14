import type { Deck, DensityMode, SlideAST, ThemeConfig } from "../schema/deck";
import { computeSlideLayout } from "../layout/engine";

export type LintIssueCode =
  | "overflow"
  | "generic_title"
  | "high_density"
  | "missing_citation"
  | "empty_chart";

export interface LintIssue {
  slideId: string;
  slideIndex: number;
  code: LintIssueCode;
  severity: "error" | "warn";
  detail: string;
  autoFixable: boolean;
}

const GENERIC_TITLES = new Set([
  "背景",
  "现状",
  "目录",
  "总结",
  "简介",
  "方案",
  "概述",
  "致谢",
  "overview",
  "introduction",
  "background",
  "agenda",
  "summary",
  "conclusion",
  "details",
]);

function isGenericTitle(title: string): boolean {
  const norm = title.trim().toLowerCase().replace(/[：:。.!！?？\d.\s]+/g, "");
  return norm.length <= 3 || GENERIC_TITLES.has(norm);
}

function slideHasNumericClaims(slide: SlideAST): boolean {
  const combined = [
    slide.title,
    ...(slide.bullets ?? []),
    ...(slide.metrics ?? []).map((m) => m.value),
    slide.takeaway ?? "",
  ].join(" ");
  return /(\d+%|\$\d+|¥\d+|\d+\.\d+|\d+\s*(亿|万|倍|x|ms|s|h|min|天|周|月))/i.test(combined);
}

function slideWordWeight(slide: SlideAST): number {
  const parts = [
    slide.title,
    slide.subtitle ?? "",
    ...(slide.bullets ?? []),
    ...(slide.leftPoints ?? []),
    ...(slide.rightPoints ?? []),
    ...(slide.steps ?? []).map((s) => `${s.title} ${s.detail}`),
    slide.takeaway ?? "",
    slide.callout ?? "",
  ].join(" ");
  let weight = 0;
  for (const ch of parts) {
    weight += /[\u4e00-\u9fff\u3000-\u30ff\uff00-\uffef]/.test(ch) ? 1.0 : 0.52;
  }
  return Math.round(weight);
}

export function lintDeck(deck: Deck, theme: ThemeConfig): LintIssue[] {
  const issues: LintIssue[] = [];
  const hasSources = deck.sources.length > 0;
  const densityLimit =
    deck.density === "big-bold" ? 180 : deck.density === "presenting" ? 340 : 560;

  deck.slides.forEach((slide, idx) => {
    const { overflowWarnings } = computeSlideLayout(slide, theme, deck.density, idx + 1);
    if (overflowWarnings.length > 0) {
      issues.push({
        slideId: slide.id,
        slideIndex: idx,
        code: "overflow",
        severity: "error",
        detail: `Overflow detected (${overflowWarnings.join(", ")})`,
        autoFixable: true,
      });
    }

    if (slide.layout !== "cover" && slide.layout !== "section" && isGenericTitle(slide.title)) {
      issues.push({
        slideId: slide.id,
        slideIndex: idx,
        code: "generic_title",
        severity: "warn",
        detail: `"${slide.title}" looks like a label rather than a claim-first takeaway`,
        autoFixable: false,
      });
    }

    if (slideWordWeight(slide) > densityLimit) {
      issues.push({
        slideId: slide.id,
        slideIndex: idx,
        code: "high_density",
        severity: "warn",
        detail: `High text density for "${deck.density}" mode`,
        autoFixable: true,
      });
    }

    if (
      hasSources &&
      slide.layout !== "cover" &&
      slide.layout !== "section" &&
      slideHasNumericClaims(slide) &&
      slide.citationIds.length === 0
    ) {
      issues.push({
        slideId: slide.id,
        slideIndex: idx,
        code: "missing_citation",
        severity: "warn",
        detail: "Numeric claims present without linked source citation",
        autoFixable: false,
      });
    }

    if (
      slide.layout === "chart" &&
      (!slide.chart || slide.chart.categories.length === 0 || slide.chart.series.length === 0)
    ) {
      issues.push({
        slideId: slide.id,
        slideIndex: idx,
        code: "empty_chart",
        severity: "error",
        detail: "Chart layout is missing categories or data series",
        autoFixable: false,
      });
    }
  });

  return issues;
}

function trimItem(text: string, maxChars: number): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 1).trim()}…`;
}

export function autoFixSlide(slide: SlideAST, density: DensityMode): SlideAST {
  const maxBullets = density === "big-bold" ? 3 : density === "presenting" ? 5 : 6;
  const maxChars = density === "big-bold" ? 42 : density === "presenting" ? 68 : 96;
  const maxTitle = 96;

  return {
    ...slide,
    title: slide.title.length > maxTitle ? trimItem(slide.title, maxTitle) : slide.title,
    bullets: slide.bullets?.slice(0, maxBullets).map((b) => trimItem(b, maxChars)),
    leftPoints: slide.leftPoints?.slice(0, Math.min(4, maxBullets)).map((b) => trimItem(b, 56)),
    rightPoints: slide.rightPoints?.slice(0, Math.min(4, maxBullets)).map((b) => trimItem(b, 56)),
    steps: slide.steps?.slice(0, 4).map((s) => ({
      ...s,
      title: trimItem(s.title, 32),
      detail: trimItem(s.detail, 54),
    })),
    takeaway: slide.takeaway ? trimItem(slide.takeaway, 110) : undefined,
    callout: slide.callout ? trimItem(slide.callout, 100) : undefined,
  };
}
