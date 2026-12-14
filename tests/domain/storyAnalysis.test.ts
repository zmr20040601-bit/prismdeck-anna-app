import { describe, it, expect } from "vitest";
import { createDemoDeck } from "../../src/domain/demo/demoDeck";
import {
  analyzeDeckStory,
  buildInstantCoachQuestions,
  evaluatePacingFit,
} from "../../src/domain/analysis/storyAnalysis";
import { buildQaCoachPrompt, parseQaCoachResponse } from "../../src/domain/prompts/prompts";

describe("Story Arc Pacing & Audience Q&A Coach domain logic", () => {
  it("computes engagement score, visual ratio, and rhythm points for demo deck", () => {
    const deck = createDemoDeck("zh-CN");
    const report = analyzeDeckStory(deck);
    expect(report.score).toBeGreaterThanOrEqual(75);
    expect(report.visualRatio).toBeGreaterThanOrEqual(60);
    expect(report.rhythm).toHaveLength(deck.slides.length);
    expect(report.maxConsecutiveText).toBeLessThan(3);

    const fit3 = evaluatePacingFit(report.totalSeconds, 3);
    expect(["on-pace", "tight", "short"]).toContain(fit3.status);
  });

  it("generates persona-tailored 0-CU starter questions and parses AI Q&A JSON cleanly", () => {
    const deck = createDemoDeck("en");
    const investorQs = buildInstantCoachQuestions(deck, "investor", "en");
    expect(investorQs.length).toBeGreaterThanOrEqual(2);
    expect(investorQs[0].suggestedAnswer.length).toBeGreaterThan(20);

    const prompt = buildQaCoachPrompt(deck, "executive", "zh-CN");
    expect(prompt.userPrompt).toContain("PRISMDECK_QA_COACH");

    const parsed = parseQaCoachResponse(
      '{"questions":[{"slideIndex":2,"question":"Why did exports double?","intent":"Verify causality","suggestedAnswer":"Native chart fidelity removed rework."},{"slideIndex":99,"question":"Q4 risk?","intent":"Check mitigation","suggestedAnswer":"Pilot gate first."}]}',
      deck.slides.length,
    );
    expect(parsed).toHaveLength(2);
    expect(parsed[0].slideIndex).toBe(2);
    expect(parsed[1].slideIndex).toBe(deck.slides.length - 1);
  });
});
