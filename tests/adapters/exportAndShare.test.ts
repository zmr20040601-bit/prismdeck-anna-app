import { describe, it, expect, vi } from "vitest";
import JSZip from "jszip";
import { createDemoDeck } from "../../src/domain/demo/demoDeck";
import { BUILT_IN_THEMES } from "../../src/domain/theme/themes";
import { buildShareHtml } from "../../src/domain/export/shareHtml";
import { exportDeckToPptxBytes } from "../../src/adapters/pptxExporter";
import { publishDeckShare } from "../../src/adapters/sharePublisher";
import type { HostPort } from "../../src/ports/hostPort";

describe("1:1 native-chart PPTX exporter & connect-src-none share HTML publisher", () => {
  const theme = BUILT_IN_THEMES[0];

  it("exports demo deck to valid .pptx zip containing 7 slides, native PowerPoint chart XML, and speaker notes", async () => {
    const deck = createDemoDeck("en");
    const result = await exportDeckToPptxBytes(deck, theme, async () => null);
    expect(result.corsBlockedSlides).toEqual([]);
    expect(result.bytes.byteLength).toBeGreaterThan(20_000);

    const zip = await JSZip.loadAsync(result.bytes);
    for (let i = 1; i <= 7; i++) {
      expect(zip.file(`ppt/slides/slide${i}.xml`)).toBeTruthy();
    }
    const chartXmlFiles = Object.keys(zip.files).filter((k) =>
      /^ppt\/charts\/chart\d+\.xml$/.test(k),
    );
    expect(chartXmlFiles.length).toBeGreaterThanOrEqual(1);

    const note1 = await zip.file("ppt/notesSlides/notesSlide1.xml")?.async("string");
    expect(note1).toContain("Q3 product growth telemetry");

    // Regression: every bullet item must be its own <a:p> paragraph with <=1 <a:pPr> so WPS/PowerPoint never merge bullets into 1 line
    const slide7Xml = await zip.file("ppt/slides/slide7.xml")?.async("string");
    expect(slide7Xml).toBeTruthy();
    const paragraphs = (slide7Xml ?? "").match(/<a:p>[\s\S]*?<\/a:p>/g) ?? [];
    for (const p of paragraphs) {
      expect((p.match(/<a:pPr\b/g) ?? []).length).toBeLessThanOrEqual(1);
    }
    const bulletParagraphs = paragraphs.filter((p) => p.includes("<a:buChar"));
    expect(bulletParagraphs.length).toBeGreaterThanOrEqual(3);
  });

  it("supports 9:16 portrait aspect ratio in both layout engine and .pptx export", async () => {
    const deck = createDemoDeck("zh-CN");
    deck.aspectRatio = "9:16";
    const result = await exportDeckToPptxBytes(deck, theme, async () => null);
    const zip = await JSZip.loadAsync(result.bytes);
    const presXml = await zip.file("ppt/presentation.xml")?.async("string");
    expect(presXml).toBeTruthy();
    // 9:16 portrait slide width < height (cx < cy)
    const szMatch = presXml?.match(/<p:sldSz\s+cx="(\d+)"\s+cy="(\d+)"/);
    expect(szMatch).toBeTruthy();
    expect(Number(szMatch?.[1])).toBeLessThan(Number(szMatch?.[2]));
  });

  it("builds self-contained share HTML with zero external script/link/fetch refs", () => {
    const deck = createDemoDeck("zh-CN");
    const html = buildShareHtml(deck, theme, {});
    expect(html).toContain("<!doctype html>");
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link[^>]+href=["']https?:/i);
    expect(html).not.toContain("fetch(");
    expect(html).toContain(deck.slides[0].title);
    expect(html).toContain("<svg");
    expect(html).toContain("ArrowRight");
  });

  it("detects CORS-blocked external image URLs cleanly without crashing in both PPTX export and share.publish", async () => {
    const deck = createDemoDeck("en");
    deck.slides[0].image = {
      source: "url",
      url: "https://blocked-cors.example/photo.png",
    };

    const corsResolver = async () => {
      throw new TypeError("Failed to fetch (CORS)");
    };

    const pptxRes = await exportDeckToPptxBytes(deck, theme, corsResolver);
    expect(pptxRes.corsBlockedSlides).toEqual([
      { slideIndex: 0, url: "https://blocked-cors.example/photo.png" },
    ]);

    const uploadedPaths: string[] = [];
    const mockHost = {
      uploadFileBytes: vi.fn(async (path: string) => {
        uploadedPaths.push(path);
        return { path, etag: "e1", sizeBytes: 100 };
      }),
      sharePublish: vi.fn(async (args) => ({
        pubId: "pub_test123",
        url: "https://shares.anna.page/s/pub_test123/",
        version: 1,
        entry: args.entry,
      })),
    } as unknown as HostPort;

    const shareRes = await publishDeckShare(mockHost, deck, theme, {
      imageResolver: corsResolver,
    });
    expect(shareRes.url).toBe("https://shares.anna.page/s/pub_test123/");
    expect(shareRes.corsBlockedSlides).toEqual([
      { slideIndex: 0, url: "https://blocked-cors.example/photo.png" },
    ]);
    expect(uploadedPaths.some((p) => p.endsWith("/index.html"))).toBe(true);
  });
});
