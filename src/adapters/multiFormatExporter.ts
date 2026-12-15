import JSZip from "jszip";
import { computeSlideLayout, getSlideDimensions } from "../domain/layout/engine";
import { buildShareHtml } from "../domain/export/shareHtml";
import type { Deck, ThemeConfig } from "../domain/schema/deck";
import type { HostPort } from "../ports/hostPort";
import { sanitizeFilename, type ImageByteResolver } from "./pptxExporter";

async function loadBitmapImage(dataUri: string): Promise<HTMLImageElement | null> {
  if (typeof Image === "undefined") return null;
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("img timeout")), 2500);
      const img = new Image();
      img.onload = () => {
        window.clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("img load failed"));
      };
      img.src = dataUri;
    });
  } catch {
    return null;
  }
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 12,
) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

async function renderSlideToCanvasPng(
  deck: Deck,
  slideIndex: number,
  theme: ThemeConfig,
  imageResolver?: ImageByteResolver,
): Promise<Uint8Array | null> {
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

  const slide = deck.slides[slideIndex];
  ctx.fillStyle = slide.bgOverride || theme.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const { boxes } = computeSlideLayout(slide, theme, deck.density, slideIndex + 1, ratio);

  const drawTextBlock = (opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    lines: string[];
    fontSizePt: number;
    weight: string;
    color: string;
    lineHeight?: number;
    align?: "left" | "center" | "right";
    opacity?: number;
    isList?: boolean;
  }) => {
    ctx.save();
    if (typeof opts.opacity === "number") ctx.globalAlpha = opts.opacity;
    const fontPx = Math.round((opts.fontSizePt / 72) * pxPerIn);
    ctx.font = `${opts.weight} ${fontPx}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillStyle = opts.color;
    ctx.textBaseline = "top";
    ctx.textAlign = opts.align ?? "left";
    const anchorX =
      opts.align === "center"
        ? opts.x + opts.w / 2
        : opts.align === "right"
          ? opts.x + opts.w - 4
          : opts.x + 2;
    const lineH = fontPx * (opts.lineHeight ?? 1.35);
    let cy = opts.y + 4;
    for (const rawLine of opts.lines) {
      let cur = "";
      for (const ch of rawLine) {
        if (ctx.measureText(cur + ch).width > opts.w - 8 && cur.length > 0) {
          ctx.fillText(cur, anchorX, cy);
          cy += lineH;
          cur = ch;
        } else {
          cur += ch;
        }
      }
      if (cur) {
        ctx.fillText(cur, anchorX, cy);
        cy += lineH + (opts.isList ? fontPx * 0.3 : 0);
      }
    }
    ctx.restore();
  };

  const drawChartBox = (opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    categories: string[];
    series: Array<{ name: string; values: number[] }>;
    palette: string[];
    surface: string;
    border: string;
    ink: string;
    muted: string;
  }) => {
    ctx.save();
    ctx.fillStyle = opts.surface;
    ctx.strokeStyle = opts.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(opts.x, opts.y, opts.w, opts.h, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = opts.ink;
    ctx.font = `700 20px -apple-system, sans-serif`;
    ctx.fillText(opts.title, opts.x + 24, opts.y + 32);
    const maxVal = Math.max(1, ...opts.series.flatMap((s) => s.values));
    const pL = opts.x + 56;
    const pT = opts.y + 66;
    const pW = opts.w - 80;
    const pH = Math.max(40, opts.h - 116);
    const gw = pW / Math.max(1, opts.categories.length);
    opts.categories.forEach((cat, ci) => {
      const bw = Math.min(36, (gw * 0.7) / Math.max(1, opts.series.length));
      opts.series.forEach((ser, si) => {
        const v = Math.max(0, ser.values[ci] ?? 0);
        const bh = (v / maxVal) * pH;
        ctx.fillStyle = opts.palette[si % opts.palette.length];
        ctx.fillRect(pL + ci * gw + 10 + si * (bw + 4), pT + pH - bh, bw, bh);
      });
      ctx.fillStyle = opts.muted;
      ctx.font = `500 14px -apple-system, sans-serif`;
      ctx.fillText(cat, pL + ci * gw + 12, pT + pH + 22);
    });
    ctx.restore();
  };

  for (const box of boxes) {
    const x = box.x * pxPerIn;
    const y = box.y * pxPerIn;
    const w = box.w * pxPerIn;
    const h = box.h * pxPerIn;

    if (box.kind === "shape") {
      ctx.save();
      if (typeof box.opacity === "number") ctx.globalAlpha = box.opacity;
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
      drawTextBlock({
        x,
        y,
        w,
        h,
        lines: box.items ? box.items.map((it) => `• ${it}`) : box.text.split("\n"),
        fontSizePt: box.fontSizePt,
        weight: box.fontWeight === "bold" ? "700" : box.fontWeight === "semibold" ? "600" : "400",
        color: box.color,
        lineHeight: box.lineHeight,
        align: box.align,
        isList: Boolean(box.items),
      });
    } else if (box.kind === "chart") {
      drawChartBox({
        x,
        y,
        w,
        h,
        title: box.chart.title,
        categories: box.chart.categories,
        series: box.chart.series,
        palette: box.palette,
        surface: box.surface,
        border: box.border,
        ink: box.ink,
        muted: box.muted,
      });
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
    } else if (box.kind === "image" && box.image && imageResolver) {
      try {
        const res = await imageResolver(box.image, slideIndex);
        if (res?.dataUri) {
          const bmp = await loadBitmapImage(res.dataUri);
          if (bmp) drawImageCover(ctx, bmp, x, y, w, h, 12);
        }
      } catch {
        // skip CORS-blocked image
      }
    }
  }

  // Also render freeform AI elements & user-inserted elements (shapes, text, charts, images)
  for (const el of slide.elements ?? []) {
    const x = el.x * pxPerIn;
    const y = el.y * pxPerIn;
    const w = el.w * pxPerIn;
    const h = el.h * pxPerIn;
    if (el.kind === "shape") {
      ctx.save();
      if (typeof el.opacity === "number") ctx.globalAlpha = el.opacity;
      if (el.shapeType === "ellipse") {
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      } else {
        const r = el.radiusIn ? el.radiusIn * pxPerIn : el.shapeType === "rounded" ? 14 : 0;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
      }
      const fill = el.fill !== undefined ? el.fill : el.stroke ? "transparent" : theme.accent;
      if (fill && fill !== "transparent") {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (el.stroke) {
        ctx.strokeStyle = el.stroke;
        ctx.lineWidth = (el.strokeWidthPt ?? 1.5) * 1.4;
        ctx.stroke();
      }
      ctx.restore();
      if (el.text) {
        drawTextBlock({
          x: x + 8,
          y: y + 8,
          w: Math.max(20, w - 16),
          h: Math.max(20, h - 16),
          lines: el.text.split("\n"),
          fontSizePt: el.fontSizePt ?? 14,
          weight: el.bold ? "700" : "500",
          color: el.color ?? theme.accentInk,
          align: el.align ?? "center",
          opacity: el.opacity,
        });
      }
    } else if (el.kind === "text") {
      if (el.fill && el.fill !== "transparent") {
        ctx.save();
        if (typeof el.opacity === "number") ctx.globalAlpha = el.opacity;
        ctx.fillStyle = el.fill;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, el.radiusIn ? el.radiusIn * pxPerIn : 8);
        ctx.fill();
        ctx.restore();
      }
      drawTextBlock({
        x: x + (el.fill ? 10 : 0),
        y: y + (el.fill ? 8 : 0),
        w: Math.max(20, w - (el.fill ? 20 : 0)),
        h: Math.max(20, h - (el.fill ? 16 : 0)),
        lines: (el.text ?? "").split("\n"),
        fontSizePt: el.fontSizePt ?? 16,
        weight: el.bold ? "700" : "400",
        color: el.color ?? theme.ink,
        lineHeight: el.lineHeight,
        align: el.align,
        opacity: el.opacity,
      });
    } else if (el.kind === "chart" && el.chart) {
      drawChartBox({
        x,
        y,
        w,
        h,
        title: el.chart.title,
        categories: el.chart.categories,
        series: el.chart.series,
        palette: theme.chartPalette,
        surface: el.fill ?? theme.surface,
        border: el.stroke ?? theme.border,
        ink: el.color ?? theme.ink,
        muted: theme.muted,
      });
    } else if (el.kind === "image" && el.image && imageResolver) {
      try {
        const res = await imageResolver(el.image, slideIndex);
        if (res?.dataUri) {
          const bmp = await loadBitmapImage(res.dataUri);
          if (bmp) drawImageCover(ctx, bmp, x, y, w, h, 12);
        }
      } catch {
        // skip CORS-blocked image
      }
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
  imageResolver?: ImageByteResolver,
): Promise<void> {
  const zip = new JSZip();
  for (let i = 0; i < deck.slides.length; i++) {
    const png = await renderSlideToCanvasPng(deck, i, theme, imageResolver);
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
  host: HostPort,
  deck: Deck,
  theme: ThemeConfig,
  imageResolver: ImageByteResolver,
): Promise<void> {
  if (typeof window === "undefined") return;
  const resolvedImages: Record<string, string> = {};
  for (let i = 0; i < deck.slides.length; i++) {
    const s = deck.slides[i];
    if (s.image) {
      try {
        const r = await imageResolver(s.image, i);
        if (r) resolvedImages[s.id] = r.dataUri;
      } catch {
        // skip blocked external image for print view
      }
    }
    for (const el of s.elements ?? []) {
      if (el.kind === "image" && el.image) {
        try {
          const r = await imageResolver(el.image, i);
          if (r) resolvedImages[el.id] = r.dataUri;
        } catch {
          // skip blocked external image
        }
      }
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
    // Fallback if popup blocked in sandboxed iframe: download printable HTML via Anna Host API
    const bytes = new TextEncoder().encode(html);
    const filename = sanitizeFilename(deck.title).replace(/\.pptx$/, "-print.html");
    const apsPath = `exports/${deck.id}/${Date.now()}-print.html`;
    try {
      await host.uploadFileBytes(apsPath, bytes, "text/html");
      await host.downloadFile(apsPath, filename, bytes);
    } catch {
      await host.downloadFile("", filename, bytes);
    }
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  setTimeout(() => win.print(), 350);
}
