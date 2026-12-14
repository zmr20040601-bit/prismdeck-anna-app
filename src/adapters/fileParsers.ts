import JSZip from "jszip";
import type { CitationItem, ThemeConfig } from "../domain/schema/deck";
import { buildBrandTheme } from "../domain/theme/themes";
import type { ParseResult, UploadedFileLike } from "../ports/fileParserPort";

const MAX_TOTAL_CHARS = 12000;
const CHUNK_TARGET_CHARS = 650;

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function stripTagsAndJoin(xml: string, tagRegex: RegExp): string {
  const matches = xml.match(tagRegex) ?? [];
  return matches
    .map((m) => decodeXmlEntities(m.replace(/<[^>]+>/g, "")).trim())
    .filter(Boolean)
    .join(" ");
}

export function parseRawTextToCitations(
  text: string,
  title = "Notes",
  startIndex = 1,
): CitationItem[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const capped = normalized.slice(0, MAX_TOTAL_CHARS);
  const rawBlocks = capped
    .split(/\n{2,}/)
    .map((b) => b.replace(/\s+/g, " ").trim())
    .filter((b) => b.length >= 6);

  // Split oversized single-newline blocks so no chunk exceeds CHUNK_TARGET_CHARS
  const blocks: string[] = [];
  for (const b of rawBlocks) {
    if (b.length <= CHUNK_TARGET_CHARS) {
      blocks.push(b);
    } else {
      for (let pos = 0; pos < b.length; pos += CHUNK_TARGET_CHARS) {
        blocks.push(b.slice(pos, pos + CHUNK_TARGET_CHARS).trim());
      }
    }
  }

  const chunks: string[] = [];
  if (blocks.length <= 12) {
    // Group a markdown heading with its immediately following paragraph, keep distinct sections separate
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (/^#{1,6}\s+/.test(b) && i + 1 < blocks.length && !/^#{1,6}\s+/.test(blocks[i + 1])) {
        chunks.push(`${b} — ${blocks[i + 1]}`);
        i++;
      } else {
        chunks.push(b);
      }
    }
  } else {
    let acc = "";
    for (const block of blocks) {
      if (acc && acc.length + block.length + 1 > CHUNK_TARGET_CHARS) {
        chunks.push(acc);
        acc = block;
      } else {
        acc = acc ? `${acc} ${block}` : block;
      }
    }
    if (acc) chunks.push(acc);
  }

  return chunks.slice(0, 12).map((excerpt, i) => ({
    id: `S${startIndex + i}`,
    sourceType: "document",
    title,
    excerpt,
  }));
}

function parseCsvText(csv: string, fileName: string, startIndex: number): ParseResult {
  const lines = csv
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const truncated = lines.length > 60;
  const header = lines[0] ?? "";
  const body = lines.slice(1, 60);
  const citations: CitationItem[] = [];
  let acc = header;
  let idx = startIndex;

  for (const row of body) {
    if (acc.length + row.length + 1 > CHUNK_TARGET_CHARS && acc !== header) {
      citations.push({
        id: `S${idx++}`,
        sourceType: "document",
        title: fileName,
        excerpt: acc,
      });
      acc = `${header}\n${row}`;
    } else {
      acc = acc ? `${acc}\n${row}` : row;
    }
  }
  if (acc) {
    citations.push({
      id: `S${idx}`,
      sourceType: "document",
      title: fileName,
      excerpt: acc.slice(0, CHUNK_TARGET_CHARS + 120),
    });
  }
  return { fileName, format: "csv", citations: citations.slice(0, 12), truncated };
}

async function parseDocx(bytes: Uint8Array, fileName: string, startIndex: number): Promise<ParseResult> {
  try {
    const zip = await JSZip.loadAsync(bytes);
    const docXml = await zip.file("word/document.xml")?.async("string");
    if (!docXml) {
      return {
        fileName,
        format: "docx",
        citations: [],
        warning: "No readable word/document.xml found in .docx file.",
        truncated: false,
      };
    }
    const paragraphs = (docXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [])
      .map((p) => stripTagsAndJoin(p, /<w:t\b[^>]*>[\s\S]*?<\/w:t>/g))
      .filter(Boolean);
    const fullText = paragraphs.join("\n\n");
    return {
      fileName,
      format: "docx",
      citations: parseRawTextToCitations(fullText, fileName, startIndex),
      truncated: fullText.length > MAX_TOTAL_CHARS,
    };
  } catch {
    return {
      fileName,
      format: "docx",
      citations: [],
      warning: "Failed to read .docx archive. Please verify the file is not corrupted.",
      truncated: false,
    };
  }
}

function extractPptxThemeFromXml(themeXml: string, fileName: string): ThemeConfig | undefined {
  const accent1Match = themeXml.match(/<a:accent1>[\s\S]*?<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/);
  if (!accent1Match) return undefined;
  const accent2Match = themeXml.match(/<a:accent2>[\s\S]*?<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/);
  return buildBrandTheme(
    `#${accent1Match[1]}`,
    `${fileName.replace(/\.pptx$/i, "")} Theme`,
    accent2Match ? `#${accent2Match[1]}` : undefined,
  );
}

async function parsePptx(bytes: Uint8Array, fileName: string, startIndex: number): Promise<ParseResult> {
  try {
    const zip = await JSZip.loadAsync(bytes);
    const slideFiles = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/)?.[1] ?? 0);
        const nb = Number(b.match(/slide(\d+)\.xml/)?.[1] ?? 0);
        return na - nb;
      });

    const sections: string[] = [];
    for (let i = 0; i < slideFiles.length; i++) {
      const xml = await zip.file(slideFiles[i])?.async("string");
      if (!xml) continue;
      const slideText = stripTagsAndJoin(xml, /<a:t\b[^>]*>[\s\S]*?<\/a:t>/g);
      if (slideText) sections.push(`Slide ${i + 1}: ${slideText}`);
    }

    const themeXml = await zip.file("ppt/theme/theme1.xml")?.async("string");
    const extractedTheme = themeXml ? extractPptxThemeFromXml(themeXml, fileName) : undefined;
    const fullText = sections.join("\n\n");

    return {
      fileName,
      format: "pptx",
      citations: parseRawTextToCitations(fullText, fileName, startIndex),
      extractedTheme,
      truncated: fullText.length > MAX_TOTAL_CHARS,
      warning: sections.length === 0 ? "No text found inside .pptx slides." : undefined,
    };
  } catch {
    return {
      fileName,
      format: "pptx",
      citations: [],
      warning: "Failed to read .pptx archive. Please check file integrity.",
      truncated: false,
    };
  }
}

// shortcut: lightweight CSP-safe PDF literal-string extraction without external PDF.js web worker; upgrade to bundled main-thread pdfjs if compressed/CJK PDF streams become primary.
function parseLightweightPdf(bytes: Uint8Array, fileName: string, startIndex: number): ParseResult {
  const latin = new TextDecoder("latin1").decode(bytes);
  if (/\/Encrypt\b/.test(latin)) {
    return {
      fileName,
      format: "pdf",
      citations: [],
      truncated: false,
      warning: "Encrypted PDF detected — please copy & paste key excerpts into the text area.",
    };
  }

  const parts: string[] = [];
  const textBlocks = latin.match(/BT[\s\S]{1,8000}?ET/g) ?? [];
  for (const block of textBlocks) {
    const strings = block.match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g) ?? [];
    for (const s of strings) {
      const inner = s.replace(/^\(/, "").replace(/\)\s*Tj$/, "");
      const cleaned = inner
        .replace(/\\n/g, " ")
        .replace(/\\r/g, " ")
        .replace(/\\([()\\])/g, "$1")
        .trim();
      if (cleaned.length >= 2 && /[A-Za-z0-9\u4e00-\u9fff]/.test(cleaned)) {
        parts.push(cleaned);
      }
    }
  }

  const joined = parts.join(" ").replace(/\s+/g, " ").trim();
  if (joined.length < 20) {
    return {
      fileName,
      format: "pdf",
      citations: [],
      truncated: false,
      warning:
        "Scanned or stream-compressed PDF detected — please paste key text excerpts directly into the prompt box for 100% accurate citations.",
    };
  }

  return {
    fileName,
    format: "pdf",
    citations: parseRawTextToCitations(joined, fileName, startIndex),
    truncated: joined.length > MAX_TOTAL_CHARS,
  };
}

export async function parseUploadedFile(
  file: UploadedFileLike,
  startIndex = 1,
): Promise<ParseResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".docx")) return parseDocx(file.bytes, file.name, startIndex);
  if (lower.endsWith(".pptx") || lower.endsWith(".potx")) {
    return parsePptx(file.bytes, file.name, startIndex);
  }
  if (lower.endsWith(".pdf")) return parseLightweightPdf(file.bytes, file.name, startIndex);

  const text = new TextDecoder("utf-8", { fatal: false }).decode(file.bytes);
  if (lower.endsWith(".csv")) return parseCsvText(text, file.name, startIndex);

  return {
    fileName: file.name,
    format: lower.endsWith(".md") ? "markdown" : "text",
    citations: parseRawTextToCitations(text, file.name, startIndex),
    truncated: text.length > MAX_TOTAL_CHARS,
  };
}

export async function extractDominantHexFromImage(blob: Blob): Promise<string> {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return "#1D4ED8";
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image decode failed"));
      el.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 24;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "#1D4ED8";
    ctx.drawImage(img, 0, 0, 24, 24);
    const data = ctx.getImageData(0, 0, 24, 24).data;

    let bestScore = -1;
    let bestRgb: [number, number, number] = [29, 78, 216];
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 180) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = (r + g + b) / 3;
      if (lum > 235 || lum < 20) continue;
      const score = sat * 2 + (1 - Math.abs(lum - 120) / 120);
      if (score > bestScore) {
        bestScore = score;
        bestRgb = [r, g, b];
      }
    }
    return (
      "#" +
      bestRgb
        .map((n) => n.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase()
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
