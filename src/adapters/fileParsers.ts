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

async function parseXlsx(bytes: Uint8Array, fileName: string, startIndex: number): Promise<ParseResult> {
  try {
    const zip = await JSZip.loadAsync(bytes);
    const sharedXml = await zip.file("xl/sharedStrings.xml")?.async("string");
    const sharedStrings: string[] = [];
    if (sharedXml) {
      const siMatches = sharedXml.match(/<si\b[\s\S]*?<\/si>/g) ?? [];
      for (const si of siMatches) {
        sharedStrings.push(stripTagsAndJoin(si, /<t\b[^>]*>[\s\S]*?<\/t>/g));
      }
    }

    const sheetFiles = Object.keys(zip.files)
      .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
      .sort((a, b) => {
        const na = Number(a.match(/sheet(\d+)\.xml/)?.[1] ?? 0);
        const nb = Number(b.match(/sheet(\d+)\.xml/)?.[1] ?? 0);
        return na - nb;
      })
      .slice(0, 3);

    const allLines: string[] = [];
    for (const sheetPath of sheetFiles) {
      const sheetXml = await zip.file(sheetPath)?.async("string");
      if (!sheetXml) continue;
      const rows = sheetXml.match(/<row\b[\s\S]*?<\/row>/g) ?? [];
      for (const rowXml of rows.slice(0, 60)) {
        const cells = rowXml.match(/<c\b[\s\S]*?<\/c>/g) ?? [];
        const vals: string[] = [];
        for (const cell of cells) {
          const isShared = /\bt="s"/.test(cell);
          const isInline = /\bt="inlineStr"/.test(cell);
          if (isInline) {
            vals.push(stripTagsAndJoin(cell, /<t\b[^>]*>[\s\S]*?<\/t>/g));
          } else {
            const vMatch = cell.match(/<v>([\s\S]*?)<\/v>/);
            if (!vMatch) continue;
            const rawVal = decodeXmlEntities(vMatch[1].trim());
            vals.push(isShared ? sharedStrings[Number(rawVal)] ?? rawVal : rawVal);
          }
        }
        const cleaned = vals.filter((v) => v !== "").join(", ");
        if (cleaned) allLines.push(cleaned);
      }
    }

    if (allLines.length === 0) {
      return {
        fileName,
        format: "csv",
        citations: [],
        warning: "No readable cell values found inside .xlsx workbook.",
        truncated: false,
      };
    }
    return parseCsvText(allLines.join("\n"), fileName, startIndex);
  } catch {
    return {
      fileName,
      format: "csv",
      citations: [],
      warning: "Failed to read .xlsx archive. Please verify the file is not corrupted or password-protected.",
      truncated: false,
    };
  }
}

function extractPdfTextOperators(source: string): string[] {
  const parts: string[] = [];
  const decodeLit = (raw: string) =>
    raw
      .replace(/\\n/g, " ")
      .replace(/\\r/g, " ")
      .replace(/\\t/g, " ")
      .replace(/\\([()\\])/g, "$1")
      .trim();

  const textBlocks = source.match(/BT[\s\S]{1,12000}?ET/g) ?? [];
  for (const block of textBlocks) {
    // Handle both single literal (abc) Tj and kerning array [(a) -20 (bc)] TJ
    const literals = block.match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g) ?? [];
    const blockWords: string[] = [];
    for (const lit of literals) {
      const cleaned = decodeLit(lit.slice(1, -1));
      if (cleaned && /[A-Za-z0-9\u4e00-\u9fff]/.test(cleaned)) {
        blockWords.push(cleaned);
      }
    }
    if (blockWords.length > 0) parts.push(blockWords.join(" "));
  }
  return parts;
}

async function tryInflateStream(rawBytes: Uint8Array): Promise<string | null> {
  if (typeof DecompressionStream === "undefined") return null;
  for (const fmt of ["deflate", "deflate-raw"] as const) {
    try {
      const ds = new DecompressionStream(fmt);
      const writer = ds.writable.getWriter();
      const writePromise = writer.write(rawBytes as BufferSource).then(() => writer.close());
      const chunks: Uint8Array[] = [];
      const reader = ds.readable.getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
      await writePromise;
      const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
      const merged = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) {
        merged.set(c, off);
        off += c.byteLength;
      }
      return new TextDecoder("latin1").decode(merged);
    } catch {
      // try next deflate format
    }
  }
  return null;
}

// shortcut: lightweight CSP-safe PDF extractor (handles uncompressed & FlateDecode streams via native DecompressionStream); scanned image-only PDFs fall back to user paste or Vision AI Assistant.
async function parseLightweightPdf(
  bytes: Uint8Array,
  fileName: string,
  startIndex: number,
): Promise<ParseResult> {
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

  const parts = extractPdfTextOperators(latin);

  // Also decompress FlateDecode PDF streams (covers the vast majority of modern exported PDFs)
  const streamRegex = /stream\r?\n([\s\S]{1,180000}?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let inflatedCount = 0;
  while ((match = streamRegex.exec(latin)) !== null && inflatedCount < 24) {
    const startIdx = match.index + match[0].indexOf("\n") + 1;
    const rawStr = match[1];
    const slice = bytes.subarray(startIdx, startIdx + rawStr.length);
    if (slice.length >= 6 && slice[0] === 0x78) {
      inflatedCount++;
      const decoded = await tryInflateStream(slice);
      if (decoded) {
        parts.push(...extractPdfTextOperators(decoded));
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
        "Scanned or custom-font PDF detected — paste key text excerpts directly or drop page screenshots into the AI Assistant.",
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
  if (lower.endsWith(".xlsx")) return parseXlsx(file.bytes, file.name, startIndex);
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
