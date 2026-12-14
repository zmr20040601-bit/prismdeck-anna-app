import { describe, it, expect } from "vitest";
import { createDemoDeck } from "../../src/domain/demo/demoDeck";
import {
  buildBatchRevisionPrompt,
  buildContinuePrompt,
  buildDeckStreamPrompt,
  buildOutlinePrompt,
  createSlideStreamParser,
  parseBatchRevisionResponse,
  parseOutlineResponse,
} from "../../src/domain/prompts/prompts";
import {
  applyAcceptedDiffs,
  computeSlideDiffs,
} from "../../src/domain/diff/diff";

describe("AI prompts, resilient NDJSON stream parser & batch diff engine", () => {
  it("parseOutlineResponse strips markdown fences and validates layouts", () => {
    const fenced = [
      "```json",
      JSON.stringify({
        title: "AI 落地路线",
        subtitle: "90 天行动计划",
        narrativeArc: "问题→方案→行动",
        slides: [
          { index: 1, layout: "cover", title: "AI 落地路线", summary: "封面", includeChart: false, citationIds: [] },
          { index: 2, layout: "invalid-layout", title: "核心收益翻倍", summary: "应回退 bullets", includeChart: false, citationIds: ["S1"] },
        ],
      }),
      "```",
    ].join("\n");

    const outline = parseOutlineResponse(fenced);
    expect(outline.title).toBe("AI 落地路线");
    expect(outline.slides).toHaveLength(2);
    expect(outline.slides[1].layout).toBe("bullets");
    expect(outline.slides[1].citationIds).toEqual(["S1"]);
  });

  it("stream parser salvages complete slides on truncated JSON mid-stream", () => {
    const parser = createSlideStreamParser();
    const s1 = JSON.stringify({ id: "s1", layout: "cover", title: "Cover Claim", speakerNotes: "Hi", citationIds: [] });
    const s2 = JSON.stringify({ id: "s2", layout: "metrics", title: "Metrics Claim", metrics: [{ label: "ROI", value: "3x" }], speakerNotes: "Look", citationIds: ["S1"] });
    const s3 = JSON.stringify({ id: "s3", layout: "bullets", title: "Action Claim", bullets: ["Do A", "Do B"], speakerNotes: "Act", citationIds: [] });
    const truncated4 = '{"id":"s4","layout":"chart","title":"Half cut off';

    const streamed: ReturnType<typeof parser.push> = [];
    streamed.push(...parser.push("```ndjson\n" + s1.slice(0, 20)));
    streamed.push(...parser.push(s1.slice(20) + "\n" + s2 + "\n"));
    streamed.push(...parser.push(s3 + "\n" + truncated4));

    const final = parser.finish();
    expect(final.slides).toHaveLength(3);
    expect(final.slides.map((s) => s.id)).toEqual(["s1", "s2", "s3"]);
    expect(final.incompleteTail).toContain("Half cut off");
    expect(streamed).toHaveLength(3);
  });

  it("buildBatchRevisionPrompt includes only annotated slides and prompt builders include markers", () => {
    const deck = createDemoDeck("zh-CN");
    const outlineP = buildOutlinePrompt({
      topic: "测试主题",
      slideCount: 6,
      scenario: "executive",
      density: "presenting",
      language: "zh-CN",
      sources: deck.sources,
    });
    expect(outlineP.userPrompt).toContain("PRISMDECK_OUTLINE");
    expect(outlineP.userPrompt).toContain("[S1]");

    const customP = buildOutlinePrompt({
      topic: "毕业论文答辩",
      slideCount: 15,
      scenario: "硕士毕业答辩",
      density: "reading",
      language: "中英双语",
      sources: [],
    });
    expect(customP.userPrompt).toContain("Target Slides: 15");
    expect(customP.userPrompt).toContain("Scenario: 硕士毕业答辩");
    expect(customP.systemPrompt).toContain("中英双语");

    const streamP = buildDeckStreamPrompt(
      {
        title: deck.title,
        subtitle: deck.subtitle ?? "",
        narrativeArc: "arc",
        slides: [{ index: 1, layout: "cover", title: "T", summary: "S", includeChart: false, citationIds: [] }],
      },
      deck.sources,
      { density: "presenting", language: "zh-CN", scenario: "executive" },
    );
    expect(streamP.userPrompt).toContain("PRISMDECK_FULL_DECK");

    const contP = buildContinuePrompt(
      {
        title: deck.title,
        subtitle: "",
        narrativeArc: "",
        slides: [
          { index: 1, layout: "cover", title: "A", summary: "", includeChart: false, citationIds: [] },
          { index: 2, layout: "bullets", title: "B", summary: "", includeChart: false, citationIds: [] },
        ],
      },
      [1],
      [],
    );
    expect(contP.userPrompt).toContain("2");

    const batchP = buildBatchRevisionPrompt(deck, [
      { id: "a1", slideId: deck.slides[1].id, note: "把标题改短一点", createdAt: new Date().toISOString() },
    ]);
    expect(batchP.userPrompt).toContain("PRISMDECK_BATCH_REVISE");
    expect(batchP.userPrompt).toContain(deck.slides[1].id);
    expect(batchP.userPrompt).not.toContain(deck.slides[5].id);
  });

  it("computeSlideDiffs and applyAcceptedDiffs applies only selectively accepted slides", () => {
    const deck = createDemoDeck("en");
    const rawRevised = JSON.stringify({
      slides: [
        { ...deck.slides[1], title: "Revised Slide 2 Title" },
        { ...deck.slides[4], title: "Revised Slide 5 Title" },
      ],
    });
    const parsedRevised = parseBatchRevisionResponse(rawRevised, deck.slides);
    const diffs = computeSlideDiffs(deck.slides, parsedRevised);
    expect(diffs).toHaveLength(2);
    expect(diffs[0].changes.some((c) => c.field === "title")).toBe(true);

    const applied = applyAcceptedDiffs(deck.slides, diffs, new Set([deck.slides[1].id]));
    expect(applied[1].title).toBe("Revised Slide 2 Title");
    expect(applied[4].title).toBe(deck.slides[4].title);
  });
});
