import JSZip from "jszip";
import { computeSlideLayout, getSlideDimensions } from "../domain/layout/engine";
import { buildShareHtml } from "../domain/export/shareHtml";
import type { Deck, ThemeConfig } from "../domain/schema/deck";
import type { HostPort } from "../ports/hostPort";
import { sanitizeFilename, type ImageByteResolver } from "./pptxExporter";

function renderSlideToCanvasPng(
  deck: Deck,
  slideIndex: number,
  theme: ThemeConfig,
): Uint8Array | null {
  if (
    typeof document === "undefined" ||
    (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent))
  ) {
    return null;
  }
  const ratio = deck.aspectRatio ?? "16:9";
  const dims = getSlideDimensions(ratio);
  const pxPerIn = 120; // 1600×900 (16:9) or 900×1600 (9:16)
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(dims.w * pxPerIn);
  canvas.height = Math.round(dims.h * pxPerIn);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const slide = deck.slides[slideIndex];
  const { boxes } = computeSlideLayout(slide, theme, deck.density, slideIndex + 1, ratio);

  for (const box of boxes) {
    const x = box.x * pxPerIn;
    const y = box.y * pxPerIn;
    const w = box.w * pxPerIn;
    const h = box.h * pxPerIn;

    if (box.kind === "shape") {
      ctx.save();
      if (box.shape === "ellipse") {
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      } else {
        const r = box.radiusIn ? box.radiusIn * pxPerIn : 0;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
      }
      if (box.fill) {
        ctx.fillStyle = box.fill;
        ctx.fill();
      }
      if (box.stroke) {
        ctx.strokeStyle = box.stroke;
        ctx.lineWidth = (box.strokeWidthPt ?? 1) * 1.4;
        ctx.stroke();
      }
      ctx.restore();
    } else if (box.kind === "text") {
      ctx.save();
      const fontPx = Math.round((box.fontSizePt / 72) * pxPerIn);
      const weight = box.fontWeight === "bold" ? "700" : box.fontWeight === "semibold" ? "600" : "400";
      ctx.font = `${weight} ${fontPx}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.fillStyle = box.color;
      ctx.textBaseline = "top";
      const lineH = fontPx * (box.lineHeight ?? 1.35);
      const linesToDraw = box.items ? box.items.map((it) => `• ${it}`) : box.text.split("\n");
      let cy = y + 4;
      for (const rawLine of linesToDraw) {
        let cur = "";
        for (const ch of rawLine) {
          if (ctx.measureText(cur + ch).width > w - 8 && cur.length > 0) {
            ctx.fillText(cur, x + 2, cy);
            cy += lineH;
            cur = ch;
          } else {
            cur += ch;
          }
        }
        if (cur) {
          ctx.fillText(cur, x + 2, cy);
          cy += lineH + (box.items ? fontPx * 0.3 : 0);
        }
      }
      ctx.restore();
    } else if (box.kind === "chart") {
      ctx.save();
      ctx.fillStyle = box.surface;
      ctx.strokeStyle = box.border;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = box.ink;
      ctx.font = `700 20px -apple-system, sans-serif`;
      ctx.fillText(box.chart.title, x + 24, y + 32);
      const cats = box.chart.categories;
      const series = box.chart.series;
      const maxVal = Math.max(1, ...series.flatMap((s) => s.values));
      const pL = x + 56;
      const pT = y + 66;
      const pW = w - 80;
      const pH = h - 116;
      const gw = pW / Math.max(1, cats.length);
      cats.forEach((cat, ci) => {
        const bw = Math.min(36, (gw * 0.7) / Math.max(1, series.length));
        series.forEach((ser, si) => {
          const v = Math.max(0, ser.values[ci] ?? 0);
          const bh = (v / maxVal) * pH;
          ctx.fillStyle = box.palette[si % box.palette.length];
          ctx.fillRect(pL + ci * gw + 10 + si * (bw + 4), pT + pH - bh, bw, bh);
        });
        ctx.fillStyle = box.muted;
        ctx.font = `500 14px -apple-system, sans-serif`;
        ctx.fillText(cat, pL + ci * gw + 12, pT + pH + 22);
      });
      ctx.restore();
    } else if (box.kind === "table") {
      ctx.save();
      ctx.strokeStyle = box.border;
      ctx.fillStyle = box.rowBg;
      ctx.fillRect(x, y, w, h);
      const colCount = Math.max(1, box.table.headers.length);
      const rowCount = Math.max(1, box.table.rows.length + 1);
      const cw = w / colCount;
      const rh = Math.min(64, h / rowCount);
      ctx.fillStyle = box.headerBg;
      ctx.fillRect(x, y, w, rh);
      ctx.font = `700 16px -apple-system, "PingFang SC", sans-serif`;
      ctx.fillStyle = box.headerInk;
      box.table.headers.forEach((hd, ci) => ctx.fillText(hd, x + ci * cw + 12, y + rh / 2 + 5));
      box.table.rows.forEach((row, ri) => {
        const ry = y + (ri + 1) * rh;
        ctx.fillStyle = ri % 2 === 1 ? box.altRowBg : box.rowBg;
        ctx.fillRect(x, ry, w, rh);
        ctx.font = `400 15px -apple-system, "PingFang SC", sans-serif`;
        ctx.fillStyle = box.ink;
        row.forEach((cell, ci) => ctx.fillText(cell.slice(0, 22), x + ci * cw + 12, ry + rh / 2 + 5));
      });
      ctx.restore();
    }
  }

  const dataUrl = canvas.toDataURL("image/png");
  const base64 = dataUrl.split(",")[1] ?? "";
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function exportDeckToPngZip(
  host: HostPort,
  deck: Deck,
  theme: ThemeConfig,
): Promise<void> {
  const zip = new JSZip();
  for (let i = 0; i < deck.slides.length; i++) {
    const png = renderSlideToCanvasPng(deck, i, theme);
    if (png) {
      zip.file(`slide-${String(i + 1).padStart(2, "0")}.png`, png);
    }
  }
  const bytes = await zip.generateAsync({ type: "uint8array" });
  const filename = sanitizeFilename(deck.title).replace(/\.pptx$/, "-slides-png.zip");
  const apsPath = `exports/${deck.id}/${Date.now()}-png.zip`;
  try {
    await host.uploadFileBytes(apsPath, bytes, "application/zip");
    await host.downloadFile(apsPath, filename, bytes);
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "not_implemented" || code === "unknown_method" || code === "-32601") {
      await host.downloadFile("", filename, bytes);
      return;
    }
    throw err;
  }
}

export async function exportDeckToPrintPdf(
  deck: Deck,
  theme: ThemeConfig,
  imageResolver: ImageByteResolver,
): Promise<void> {
  if (typeof window === "undefined") return;
  const resolvedImages: Record<string, string> = {};
  for (let i = 0; i < deck.slides.length; i++) {
    const s = deck.slides[i];
    if (!s.image) continue;
    try {
      const r = await imageResolver(s.image, i);
      if (r) resolvedImages[s.id] = r.dataUri;
    } catch {
      // skip blocked external image for print view
    }
  }
  const html = buildShareHtml(deck, theme, resolvedImages).replace(
    "</style>",
    `@media print {
      body { background: #fff !important; }
      .pd-top, .pd-notes { display: none !important; }
      .pd-stage { display: block !important; padding: 0 !important; }
      .pd-slide { display: block !important; page-break-after: always; max-width: none !important; margin: 0 !important; }
      .pd-frame { border-radius: 0 !important; box-shadow: none !important; }
    }
    </style>`,
  );
  const win = window.open("", "_blank");
  if (!win) {
    // Fallback if popup blocked in iframe: download printable HTML directly
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = sanitizeFilename(deck.title).replace(/\.pptx$/, "-print.html");
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  setTimeout(() => win.print(), 350);
}
