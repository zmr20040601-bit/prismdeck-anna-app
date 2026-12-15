import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { createDemoDeck } from "../../src/domain/demo/demoDeck";
import { BUILT_IN_THEMES } from "../../src/domain/theme/themes";
import { lintDeck } from "../../src/domain/linter/linter";
import {
  buildContinuePrompt,
  createSlideStreamParser,
  parseBatchRevisionResponse,
} from "../../src/domain/prompts/prompts";
import { parseUploadedFile } from "../../src/adapters/fileParsers";
import { saveAndDownloadPptx } from "../../src/adapters/pptxExporter";
import { publishDeckShare } from "../../src/adapters/sharePublisher";
import {
  HostApiError,
  createAnnaHostAdapter,
} from "../../src/adapters/annaHostAdapter";
import { createStandaloneHost } from "../../src/adapters/standaloneAdapter";
import { buildShareHtml } from "../../src/domain/export/shareHtml";
import { App } from "../../src/ui/App";

describe("Final review regression suite (Critical 1-4 & Important 1-7)", () => {
  it("C1: llmStream throws HostApiError on { event: 'error' } frames and incomplete streams", async () => {
    async function* errorStream() {
      yield { event: "model_token", text: '{"id":"s1"' };
      yield { event: "error", code: "APP_QUOTA_EXCEEDED", message: "Quota exceeded" };
    }
    const runtime = {
      theme: "light",
      locale: "en",
      entryPayload: null,
      onThemeChange: () => () => {},
      onLocaleChange: () => () => {},
      on: () => () => {},
      window: { set_title: vi.fn() },
      llm: { complete: vi.fn(), stream: vi.fn(() => errorStream()), catalog: vi.fn() },
      web: {},
      image: {},
      storage: {},
      files: {},
      share: {},
    };
    const host = createAnnaHostAdapter(runtime);
    await expect(
      host.llmStream({ messages: [{ role: "user", content: "go" }] }, () => {}),
    ).rejects.toThrow(/Quota exceeded|APP_QUOTA_EXCEEDED/);
  });

  it("C2 & I1: upload_finalize sends size_bytes and image.generate nests quality inside params + uses unique apsPath", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      if (init?.method === "PUT") {
        return new Response(null, { status: 200, headers: { etag: '"e1"' } });
      }
      return new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    });

    const uploadFinalize = vi.fn(async (a: Record<string, unknown>) => ({
      path: a.path,
      etag: "e1",
      size_bytes: a.size_bytes,
    }));
    const imageGenerate = vi.fn(async () => ({
      images: [{ url: "https://r2.example/g.png", r2_key: "rk1" }],
      quota_used: 1,
    }));
    const runtime = {
      theme: "light",
      locale: "en",
      entryPayload: null,
      onThemeChange: () => () => {},
      onLocaleChange: () => () => {},
      on: () => () => {},
      window: { set_title: vi.fn() },
      llm: {
        complete: vi.fn(),
        stream: vi.fn(),
        catalog: vi.fn(async () => ({
          models: [
            {
              modelName: "openai/gpt-image-2",
              displayName: "GPT Image 2",
              capabilities: { sizeInput: "size" },
              pricing: { cuBySizeQuality: { "1024x768": { low: 1 } } },
            },
          ],
          quota: { remainingCU: 900 },
        })),
      },
      web: {},
      image: { generate: imageGenerate, resign: vi.fn() },
      storage: {},
      files: {
        upload_init: vi.fn(async () => ({
          put_url: "https://r2.example/put",
          headers: { "content-type": "image/png" },
        })),
        upload_finalize: uploadFinalize,
        download_url: vi.fn(async () => ({ get_url: "https://r2.example/signed.png" })),
        download: vi.fn(),
      },
      share: {},
    };

    const host = createAnnaHostAdapter(runtime);
    const cat = await host.getImageCatalog();
    const res = await host.generateSlideImage({
      deckId: "d1",
      slideId: "s1",
      prompt: "prism",
      model: cat.models[0],
    });

    expect(uploadFinalize).toHaveBeenCalledWith(
      expect.objectContaining({ size_bytes: 4 }),
    );
    expect(imageGenerate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "openai/gpt-image-2",
        size: "1024x768",
        params: expect.objectContaining({ quality: "low" }),
      }),
    );
    expect(res.image.apsPath).toMatch(/^assets\/d1\/s1-[a-z0-9]+\.png$/);

    fetchSpy.mockRestore();
  });

  it("C3: saveAndDownloadPptx falls back cleanly when files.upload_init returns not_implemented, while real download errors propagate", async () => {
    const deck = createDemoDeck("en");
    const theme = BUILT_IN_THEMES[0];
    const downloadSpy = vi.fn(async () => {});
    const legacyHost = {
      ...createStandaloneHost(),
      uploadFileBytes: vi.fn(async () => {
        throw new HostApiError("not_implemented", "files not implemented in legacy dev");
      }),
      downloadFile: downloadSpy,
    };

    const res = await saveAndDownloadPptx(legacyHost, deck, theme, async () => null);
    expect(res.corsBlockedSlides).toEqual([]);
    expect(downloadSpy).toHaveBeenCalledWith("", expect.stringMatching(/\.pptx$/), expect.any(Uint8Array));

    // Real production error on files.download must NOT be swallowed
    const prodRuntime = {
      theme: "light",
      locale: "en",
      entryPayload: null,
      onThemeChange: () => () => {},
      onLocaleChange: () => () => {},
      on: () => () => {},
      window: { set_title: vi.fn() },
      llm: {},
      web: {},
      image: {},
      storage: {},
      files: {
        download: vi.fn(async () => {
          throw { code: "quota_exceeded", message: "Download blocked" };
        }),
      },
      share: {},
    };
    const prodHost = createAnnaHostAdapter(prodRuntime);
    await expect(
      prodHost.downloadFile("exports/a.pptx", "a.pptx", new Uint8Array([1])),
    ).rejects.toThrow(/Download blocked|quota_exceeded/);
  });

  it("C4: Step 2 failure preserves reviewed outline instead of stranding user on a 1-slide placeholder", async () => {
    const host = createStandaloneHost({ locale: "en" });
    host.llmComplete = vi.fn(async () => ({
      text: JSON.stringify({
        title: "Preserved Outline Deck",
        subtitle: "Sub",
        narrativeArc: "Arc",
        slides: [
          { index: 1, layout: "cover", title: "Cover Claim", summary: "s1", includeChart: false, citationIds: [] },
          { index: 2, layout: "bullets", title: "Second Claim", summary: "s2", includeChart: false, citationIds: [] },
        ],
      }),
      model: "m1",
      stopReason: "endTurn",
      inputTokens: 10,
      outputTokens: 20,
      quotaConsumed: 1,
    }));
    host.llmStream = vi.fn(async () => {
      throw new HostApiError("APP_QUOTA_EXCEEDED", "Quota exceeded on Step 2");
    });

    render(<App initialHost={host} />);
    const textarea = await screen.findByPlaceholderText(/Describe your presentation topic/i);
    fireEvent.change(textarea, { target: { value: "AI Strategy" } });
    fireEvent.click(screen.getByRole("button", { name: /Generate Outline/i }));

    await waitFor(() => {
      expect(screen.getByText(/Review Presentation Outline/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Generate Slides/i }));

    // Must remain on OutlineEditor with error visible (outline NOT destroyed!)
    await waitFor(() => {
      expect(screen.getByText(/Quota exceeded on Step 2/i)).toBeTruthy();
    });
    expect(screen.getByText(/Review Presentation Outline/i)).toBeTruthy();
  });

  it("I2: stream parser handles pretty-printed multi-line JSON objects and parseBatchRevisionResponse supports fallbackSlideId", () => {
    const parser = createSlideStreamParser();
    const multiLine = `{
  "id": "s1",
  "layout": "cover",
  "title": "Pretty Printed Cover",
  "speakerNotes": "Hi",
  "citationIds": []
}
{
  "id": "s2",
  "layout": "bullets",
  "title": "Pretty Printed Bullets",
  "bullets": ["Point A", "Point B"],
  "speakerNotes": "Next",
  "citationIds": []
}`;
    const live = parser.push(multiLine);
    const fin = parser.finish();
    expect(live.length + (fin.slides.length - live.length)).toBe(2);
    expect(fin.slides.map((s) => s.title)).toEqual([
      "Pretty Printed Cover",
      "Pretty Printed Bullets",
    ]);

    const demo = createDemoDeck("en");
    const revisedNoId = JSON.stringify({
      slides: [{ layout: "metrics", title: "Updated Without ID", metrics: [{ label: "A", value: "1" }] }],
    });
    const parsed = parseBatchRevisionResponse(revisedNoId, demo.slides, demo.slides[1].id);
    expect(parsed[0].id).toBe(demo.slides[1].id);

    const cont = buildContinuePrompt(
      { title: "T", subtitle: "", narrativeArc: "", slides: [{ index: 1, layout: "cover", title: "A", summary: "", includeChart: false, citationIds: [] }, { index: 2, layout: "bullets", title: "B", summary: "", includeChart: false, citationIds: [] }] },
      [1],
      [],
      { density: "big-bold", language: "en", scenario: "pitch" },
    );
    expect(cont.systemPrompt).toContain("Big & Bold");
    expect(cont.systemPrompt).toContain("English");
  });

  it("I3: large CSV and single-newline text split into multiple chunks so data is not silently truncated at 420 chars", async () => {
    const csvRows = ["Region,Q1,Q2,Q3,Q4"];
    for (let i = 1; i <= 35; i++) {
      csvRows.push(`Region-${i}-Enterprise-Division,${i * 10},${i * 12},${i * 15},${i * 19}`);
    }
    const res = await parseUploadedFile({
      name: "regions.csv",
      bytes: new TextEncoder().encode(csvRows.join("\n")),
    });
    expect(res.citations.length).toBeGreaterThanOrEqual(2);
    expect(res.citations[1].excerpt).toContain("Region,Q1,Q2,Q3,Q4");
  });

  it("I4: built-in English demo deck passes its own linter with 0 issues", () => {
    const enDeck = createDemoDeck("en");
    const issues = lintDeck(enDeck, BUILT_IN_THEMES[0]);
    expect(issues).toEqual([]);
  });

  it("I6 & I7: sharePublisher clamps long title/description and shareHtml renders negative chart values within bounds", async () => {
    const deck = createDemoDeck("en");
    deck.title = "T".repeat(260);
    deck.subtitle = "D".repeat(600);
    deck.slides[2].chart = {
      type: "bar",
      title: "Delta",
      categories: ["A", "B"],
      series: [{ name: "变化幅度", values: [-25, 40] }],
    };

    const sharePublishSpy = vi.fn(async (a: { title: string; description?: string; entry: string }) => ({
      pubId: "pub1",
      url: "https://shares.anna.page/s/pub1/",
      version: 1,
      entry: a.entry,
    }));
    const host = {
      ...createStandaloneHost(),
      sharePublish: sharePublishSpy,
    };
    await publishDeckShare(host, deck, BUILT_IN_THEMES[0]);
    const call = sharePublishSpy.mock.calls[0][0];
    expect(call.title.length).toBeLessThanOrEqual(200);
    expect((call.description ?? "").length).toBeLessThanOrEqual(500);

    const html = buildShareHtml(deck, BUILT_IN_THEMES[0], {});
    // Negative bar must have positive height and stay inside SVG viewBox
    expect(html).not.toMatch(/height="-/);
  });

  it("Mandatory reasoning model exhausting maxTokens with 0 visible tokens throws actionable thinking_budget_exhausted error", async () => {
    const runtime = {
      theme: "light",
      locale: "en",
      entryPayload: null,
      onThemeChange: () => () => {},
      onLocaleChange: () => () => {},
      on: () => () => {},
      window: { set_title: vi.fn() },
      llm: {
        complete: vi.fn(async () => ({
          role: "assistant",
          content: { type: "text", text: "" },
          model: "deepseek-r1",
          stopReason: "maxTokens",
          usage: { inputTokens: 200, outputTokens: 2048, reasoningTokens: 2048, totalTokens: 2248 },
          _meta: { thinking: { effective: { enabled: true, reason: "mandatory" } } },
        })),
        stream: vi.fn(),
        catalog: vi.fn(),
      },
      web: {},
      image: {},
      storage: {},
      files: {},
      share: {},
    };
    const host = createAnnaHostAdapter(runtime);
    await expect(
      host.llmComplete({ messages: [{ role: "user", content: "hi" }], maxTokens: 2048 }),
    ).rejects.toThrow(/Mandatory reasoning model/);
  });

  it("Selecting different styles and clicking Use This Style keeps the selected style and dynamically updates template prompts without overwriting manual text", () => {
    const host = createStandaloneHost();
    host.locale = "zh-CN";
    render(<App initialHost={host} />);

    const textarea = screen.getByRole("textbox") as HTMLTextAreaElement;

    // 1. Select 深邃科技暗黑 (obsidian-tech) -> placeholder updates immediately
    const darkCard = screen.getByRole("button", { name: /深邃科技暗黑/ });
    fireEvent.click(darkCard);
    expect(darkCard.getAttribute("data-selected")).toBe("true");
    expect(textarea.placeholder).toContain("新能源 AI 调度平台");

    // 2. Click 套用同款风格 -> keeps 深邃科技暗黑 selected and fills its prompt seed
    fireEvent.click(screen.getByRole("button", { name: /套用同款风格/ }));
    expect(screen.getByRole("button", { name: /深邃科技暗黑/ }).getAttribute("data-selected")).toBe("true");
    expect(screen.getByRole("button", { name: /瑞士编辑部/ }).getAttribute("data-selected")).toBe("false");
    expect(textarea.value).toContain("新能源 AI 调度平台");

    // 3. Switch to 午夜鎏金 (midnight-finance) -> auto-filled prompt updates to the new template's prompt!
    fireEvent.click(screen.getByRole("button", { name: /午夜鎏金/ }));
    expect(screen.getByRole("button", { name: /午夜鎏金/ }).getAttribute("data-selected")).toBe("true");
    expect(textarea.value).toContain("亚太企业 AI 预算与回报洞察报告");

    // 4. User manually types custom topic -> switching style preserves manual text
    fireEvent.change(textarea, { target: { value: "我司 2026 年度校园招聘方案" } });
    fireEvent.click(screen.getByRole("button", { name: /瑞士编辑部/ }));
    expect(textarea.value).toBe("我司 2026 年度校园招聘方案");
  });

  it("AI Assistant drawer supports attaching an image and sending multimodal vision blocks to llmComplete", async () => {
    const llmCompleteSpy = vi.fn(async (_args: { messages: Array<{ content: unknown }> }) => ({
      text: JSON.stringify({
        reply: "已识别截图中的漏斗转化率数据：首月留存 68%，建议放入第 2 页指标卡。",
      }),
      model: "gemini-2.5-flash",
      stopReason: "endTurn",
      inputTokens: 320,
      outputTokens: 60,
      quotaConsumed: 0.5,
    }));
    const host = {
      ...createStandaloneHost({ locale: "zh-CN" }),
      llmComplete: llmCompleteSpy,
    };
    render(<App initialHost={host} />);

    // Open demo deck into Studio
    fireEvent.click(screen.getByRole("button", { name: /查看完整示例/ }));

    // Open right-side AI Assistant drawer
    fireEvent.click(screen.getByRole("button", { name: /AI 助手/ }));

    // Attach an image file to the AI Assistant input
    const fileInput = screen.getByLabelText("导入图片或文档") as HTMLInputElement;
    const pngFile = new File([new Uint8Array([137, 80, 78, 71])], "funnel-chart.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });

    // Wait for FileReader attachment chip to render
    await waitFor(() => {
      expect(screen.getByText("funnel-chart.png")).toBeTruthy();
    });

    // Click Send with image only (no typed text required)
    fireEvent.click(screen.getByRole("button", { name: /发送/ }));

    await waitFor(() => {
      expect(llmCompleteSpy).toHaveBeenCalledTimes(1);
    });
    const sentMsg = llmCompleteSpy.mock.calls[0][0].messages[0];
    expect(Array.isArray(sentMsg.content)).toBe(true);
    expect(sentMsg.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "image", mimeType: "image/png" }),
      ]),
    );

    await waitFor(() => {
      expect(screen.getByText(/首月留存 68%/)).toBeTruthy();
    });
  });
});
