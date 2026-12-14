import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import {
  parseRawTextToCitations,
  parseUploadedFile,
} from "../../src/adapters/fileParsers";

describe("client-side multi-format source & PPTX theme parser", () => {
  it("parses markdown and CSV into numbered S-citations within character budget", async () => {
    const md = "# Q3 Summary\n\nRevenue grew 42% YoY to $18.4M.\n\n## Retention\n\nNet retention reached 124%.";
    const mdRes = await parseUploadedFile({
      name: "q3-report.md",
      bytes: new TextEncoder().encode(md),
    });
    expect(mdRes.citations.length).toBeGreaterThanOrEqual(2);
    expect(mdRes.citations[0].id).toBe("S1");
    expect(mdRes.citations[0].excerpt).toContain("42%");

    const csv = "Quarter,Users,Churn\nQ1,1200,4.2%\nQ2,1850,3.1%\nQ3,2640,2.4%";
    const csvRes = await parseUploadedFile({
      name: "metrics.csv",
      bytes: new TextEncoder().encode(csv),
    });
    expect(csvRes.citations.length).toBeGreaterThanOrEqual(1);
    expect(csvRes.citations[0].excerpt).toContain("2640");

    const raw = parseRawTextToCitations("First paragraph insight.\n\nSecond paragraph metric 99%.");
    expect(raw).toHaveLength(2);
  });

  it("parses synthetic .docx and .pptx ZIP XML and extracts .pptx clrScheme brand theme", async () => {
    const docxZip = new JSZip();
    docxZip.file(
      "word/document.xml",
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Project Orion cut latency by 55%.</w:t></w:r></w:p></w:body></w:document>`,
    );
    const docxBytes = await docxZip.generateAsync({ type: "uint8array" });
    const docxRes = await parseUploadedFile({ name: "orion.docx", bytes: docxBytes });
    expect(docxRes.citations[0].excerpt).toContain("55%");

    const pptxZip = new JSZip();
    pptxZip.file(
      "ppt/slides/slide1.xml",
      `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Legacy Deck Headline: 3x ROI</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`,
    );
    pptxZip.file(
      "ppt/theme/theme1.xml",
      `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:clrScheme name="Corporate"><a:accent1><a:srgbClr val="0F62FE"/></a:accent1><a:accent2><a:srgbClr val="198038"/></a:accent2></a:clrScheme></a:themeElements></a:theme>`,
    );
    const pptxBytes = await pptxZip.generateAsync({ type: "uint8array" });
    const pptxRes = await parseUploadedFile({ name: "old-deck.pptx", bytes: pptxBytes });
    expect(pptxRes.citations[0].excerpt).toContain("3x ROI");
    expect(pptxRes.extractedTheme?.accent).toBe("#0F62FE");
  });

  it("handles corrupt or encrypted PDF gracefully without throwing", async () => {
    const junkPdf = new TextEncoder().encode("%PDF-1.7\n/Encrypt 12 0 R\nbinary-unreadable-stream");
    const res = await parseUploadedFile({ name: "scanned.pdf", bytes: junkPdf });
    expect(res.citations).toEqual([]);
    expect(res.warning).toBeTruthy();
  });
});
