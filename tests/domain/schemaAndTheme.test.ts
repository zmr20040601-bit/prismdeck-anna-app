import { describe, it, expect } from "vitest";
import {
  createEmptySlide,
  estimateSpeakingSeconds,
  validateDeck,
} from "../../src/domain/schema/deck";
import {
  BUILT_IN_THEMES,
  buildBrandTheme,
  contrastRatio,
  getThemeById,
} from "../../src/domain/theme/themes";
import { createDemoDeck } from "../../src/domain/demo/demoDeck";

describe("domain schema, themes & demo deck", () => {
  it("all 16 built-in themes meet WCAG AA contrast (>= 4.5)", () => {
    expect(BUILT_IN_THEMES).toHaveLength(16);
    for (const theme of BUILT_IN_THEMES) {
      expect(contrastRatio(theme.ink, theme.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.accentInk, theme.accent)).toBeGreaterThanOrEqual(4.5);
      expect(getThemeById(theme.id).id).toBe(theme.id);
    }
  });

  it("buildBrandTheme guarantees readable contrast for extreme light and dark inputs", () => {
    const yellowBrand = buildBrandTheme("#FFFF00", "Bright Yellow");
    expect(contrastRatio(yellowBrand.ink, yellowBrand.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(yellowBrand.accentInk, yellowBrand.accent)).toBeGreaterThanOrEqual(4.5);

    const blackBrand = buildBrandTheme("#000000", "Pure Black");
    expect(contrastRatio(blackBrand.ink, blackBrand.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(blackBrand.accentInk, blackBrand.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it("createDemoDeck produces valid 7-slide bilingual decks with charts, metrics, table, citations, and notes", () => {
    for (const locale of ["zh-CN", "en"] as const) {
      const deck = createDemoDeck(locale);
      const validated = validateDeck(deck);
      expect(validated.slides).toHaveLength(7);
      const layouts = new Set(validated.slides.map((s) => s.layout));
      expect(layouts.has("cover")).toBe(true);
      expect(layouts.has("metrics")).toBe(true);
      expect(layouts.has("chart")).toBe(true);
      expect(layouts.has("table")).toBe(true);
      expect(validated.sources.length).toBeGreaterThanOrEqual(2);
      expect(validated.slides.every((s) => s.speakerNotes.trim().length > 0)).toBe(true);
    }
  });

  it("estimateSpeakingSeconds returns nonzero per-slide and total durations and createEmptySlide initializes layout defaults", () => {
    const chartSlide = createEmptySlide("chart");
    expect(chartSlide.chart?.series.length).toBeGreaterThan(0);
    const demo = createDemoDeck("zh-CN");
    const timing = estimateSpeakingSeconds(demo.slides);
    expect(timing.perSlide).toHaveLength(7);
    expect(timing.total).toBeGreaterThan(120);
  });
});
