import { describe, it, expect } from "vitest";
import { ALL_LAYOUTS, createEmptySlide } from "../../src/domain/schema/deck";
import { BUILT_IN_THEMES } from "../../src/domain/theme/themes";
import { createDemoDeck } from "../../src/domain/demo/demoDeck";
import {
  SLIDE_H,
  SLIDE_W,
  computeSlideLayout,
  estimateTextLines,
} from "../../src/domain/layout/engine";
import { autoFixSlide, lintDeck } from "../../src/domain/linter/linter";

describe("single-source 16:9 layout engine & slide linter", () => {
  const theme = BUILT_IN_THEMES[0];

  it("every layout type stays strictly within 16:9 bounds (13.333 x 7.5 in)", () => {
    for (const layout of ALL_LAYOUTS) {
      const slide = createEmptySlide(layout);
      const { boxes } = computeSlideLayout(slide, theme, "presenting");
      expect(boxes.length).toBeGreaterThan(0);
      for (const box of boxes) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.w).toBeGreaterThan(0);
        expect(box.h).toBeGreaterThan(0);
        expect(box.x + box.w).toBeLessThanOrEqual(SLIDE_W + 0.02);
        expect(box.y + box.h).toBeLessThanOrEqual(SLIDE_H + 0.02);
      }
    }
  });

  it("long CJK + Latin text triggers font auto-fit down to safe floor and emits overflow warning", () => {
    const slide = createEmptySlide("bullets");
    slide.bullets = Array.from({ length: 10 }, (_, i) =>
      `第 ${i + 1} 条超长核心业务论据：Enterprise AI workflow orchestration reduces latency by 62% while preserving auditability across every single department and regional team.`,
    );
    const { boxes, overflowWarnings } = computeSlideLayout(slide, theme, "presenting");
    const bulletBox = boxes.find((b) => b.kind === "text" && b.id.includes("bullets"));
    expect(bulletBox).toBeDefined();
    if (bulletBox && bulletBox.kind === "text") {
      expect(bulletBox.fontSizePt).toBeGreaterThanOrEqual(11);
      expect(bulletBox.fontSizePt).toBeLessThan(16);
    }
    expect(overflowWarnings.length).toBeGreaterThan(0);
    expect(estimateTextLines("测试中文Text", 2, 16)).toBeGreaterThanOrEqual(1);
  });

  it("density modes scale title and body typography monotonically", () => {
    const slide = createEmptySlide("bullets");
    const big = computeSlideLayout(slide, theme, "big-bold").boxes;
    const pres = computeSlideLayout(slide, theme, "presenting").boxes;
    const read = computeSlideLayout(slide, theme, "reading").boxes;
    const getTitlePt = (boxes: typeof big) => {
      const t = boxes.find((b) => b.kind === "text" && b.id === "title");
      return t && t.kind === "text" ? t.fontSizePt : 0;
    };
    expect(getTitlePt(big)).toBeGreaterThan(getTitlePt(pres));
    expect(getTitlePt(pres)).toBeGreaterThan(getTitlePt(read));
  });

  it("linter flags generic titles and unverified numbers when deck has sources, and autoFixSlide resolves overflow", () => {
    const deck = createDemoDeck("zh-CN");
    deck.slides[1].title = "背景";
    deck.slides[1].citationIds = [];
    deck.slides[6].bullets = Array.from({ length: 12 }, (_, i) =>
      `超长条文 ${i + 1}：详细阐述了业务在过去四个季度所有区域的增长情况以及下一步需要落实的精细化运营举措、跨部门协同边界、风险控制预案与具体季度预算拆分计划。`,
    );

    const issues = lintDeck(deck, theme);
    expect(issues.some((i) => i.code === "generic_title")).toBe(true);
    expect(issues.some((i) => i.code === "missing_citation")).toBe(true);
    expect(issues.some((i) => i.code === "overflow")).toBe(true);

    const fixed = autoFixSlide(deck.slides[6], deck.density);
    const afterFix = computeSlideLayout(fixed, theme, deck.density);
    expect(afterFix.overflowWarnings).toHaveLength(0);
  });

  it("all 6 DesignSystems produce distinct visual architectures and stay strictly within 16:9 bounds", () => {
    const sampleThemes = [
      BUILT_IN_THEMES.find((t) => t.designSystem === "swiss")!,
      BUILT_IN_THEMES.find((t) => t.designSystem === "editorial-split")!,
      BUILT_IN_THEMES.find((t) => t.designSystem === "keynote-spotlight")!,
      BUILT_IN_THEMES.find((t) => t.designSystem === "bauhaus-bold")!,
      BUILT_IN_THEMES.find((t) => t.designSystem === "zen-gallery")!,
      BUILT_IN_THEMES.find((t) => t.designSystem === "telemetry-hud")!,
    ];

    const coverSignatures = new Set<string>();
    const coverSlide = createEmptySlide("cover");

    for (const th of sampleThemes) {
      for (const layout of ALL_LAYOUTS) {
        const s = createEmptySlide(layout);
        const { boxes } = computeSlideLayout(s, th, "presenting", 2);
        for (const box of boxes) {
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.y).toBeGreaterThanOrEqual(0);
          expect(box.x + box.w).toBeLessThanOrEqual(SLIDE_W + 0.02);
          expect(box.y + box.h).toBeLessThanOrEqual(SLIDE_H + 0.02);
        }
      }
      const { boxes } = computeSlideLayout(coverSlide, th, "presenting", 1);
      coverSignatures.add(boxes.map((b) => b.id).join(","));
    }

    // All 6 DesignSystems must emit genuinely different cover architectures
    expect(coverSignatures.size).toBe(6);
  });
});
