import PptxGenJS from "pptxgenjs";
import { computeSlideLayout } from "../domain/layout/engine";
import {
  getFontSpec,
  type Deck,
  type SlideImageRef,
  type ThemeConfig,
} from "../domain/schema/deck";
import type { HostPort } from "../ports/hostPort";

export interface CorsBlockedSlide {
  slideIndex: number;
  url: string;
}

export type ImageByteResolver = (
  image: SlideImageRef,
  slideIndex: number,
) => Promise<{ dataUri: string; mimeType: string } | null>;

function hexNoHash(hex: string): string {
  return hex.replace(/^#/, "").toUpperCase();
}

export function sanitizeFilename(title: string): string {
  const clean = title
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 60)
    .trim();
  return `${clean || "prismdeck-presentation"}.pptx`;
}

export async function exportDeckToPptxBytes(
  deck: Deck,
  theme: ThemeConfig,
  imageResolver: ImageByteResolver,
): Promise<{
  bytes: Uint8Array;
  filename: string;
  corsBlockedSlides: CorsBlockedSlide[];
}> {
  const pptx = new PptxGenJS();
  if (deck.aspectRatio === "9:16") {
    pptx.defineLayout({ name: "PORTRAIT_9_16", width: 7.5, height: 13.333 });
    pptx.layout = "PORTRAIT_9_16";
  } else {
    pptx.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
  }
  pptx.title = deck.title;
  pptx.subject = deck.subtitle ?? "Generated with PrismDeck on Anna";
  pptx.author = "PrismDeck";

  const corsBlockedSlides: CorsBlockedSlide[] = [];
  const deckFontFace = getFontSpec(deck.fontPreset).pptxFace;

  for (let idx = 0; idx < deck.slides.length; idx++) {
    const slideAst = deck.slides[idx];
    const pptSlide = pptx.addSlide();
    pptSlide.background = { color: hexNoHash(theme.bg) };

    const { boxes } = computeSlideLayout(
      slideAst,
      theme,
      deck.density,
      idx + 1,
      deck.aspectRatio ?? "16:9",
    );

    for (const box of boxes) {
      if (box.kind === "shape") {
        const shapeName =
          box.shape === "roundRect"
            ? pptx.ShapeType.roundRect
            : box.shape === "ellipse"
              ? pptx.ShapeType.ellipse
              : pptx.ShapeType.rect;
        const transparency =
          typeof box.opacity === "number"
            ? Math.max(0, Math.min(95, Math.round((1 - box.opacity) * 100)))
            : undefined;
        pptSlide.addShape(shapeName, {
          x: box.x,
          y: box.y,
          w: box.w,
          h: Math.max(0.015, box.h),
          fill: box.fill
            ? { color: hexNoHash(box.fill), ...(transparency ? { transparency } : {}) }
            : undefined,
          line: box.stroke
            ? {
                color: hexNoHash(box.stroke),
                pt: box.strokeWidthPt ?? 1,
                ...(transparency ? { transparency } : {}),
              }
            : { type: "none" },
          rectRadius: box.shape === "roundRect" ? (box.radiusIn ?? 0.1) : undefined,
        });
      } else if (box.kind === "text") {
        const valign =
          box.valign === "middle"
            ? "middle"
            : box.valign === "bottom"
              ? "bottom"
              : "top";

        if (box.items && box.items.length > 0) {
          pptSlide.addText(
            box.items.map((item, itemIdx) => ({
              text: item,
              options: {
                bullet: true,
                breakLine: itemIdx < box.items!.length - 1,
                paraSpaceAfter: 8,
              },
            })),
            {
              x: box.x,
              y: box.y,
              w: box.w,
              h: box.h,
              fontSize: box.fontSizePt,
              bold: box.fontWeight === "bold" || box.fontWeight === "semibold",
              color: hexNoHash(box.color),
              fontFace: deckFontFace,
              align: box.align ?? "left",
              valign,
              lineSpacingMultiple: box.lineHeight ?? 1.35,
              margin: 2,
              wrap: true,
            },
          );
        } else {
          pptSlide.addText(box.text, {
            x: box.x,
            y: box.y,
            w: box.w,
            h: box.h,
            fontSize: box.fontSizePt,
            bold: box.fontWeight === "bold" || box.fontWeight === "semibold",
            color: hexNoHash(box.color),
            fontFace: deckFontFace,
            align: box.align ?? "left",
            valign,
            lineSpacingMultiple: box.lineHeight ?? 1.3,
            margin: 2,
            wrap: true,
            charSpacing: box.letterSpacing,
          });
        }
      } else if (box.kind === "chart") {
        const chartType =
          box.chart.type === "line"
            ? pptx.ChartType.line
            : box.chart.type === "doughnut"
              ? pptx.ChartType.doughnut
              : pptx.ChartType.bar;

        const dataSeries =
          box.chart.type === "doughnut"
            ? [
                {
                  name: box.chart.series[0]?.name ?? "Share",
                  labels: box.chart.categories,
                  values: box.chart.series[0]?.values ?? [],
                },
              ]
            : box.chart.series.map((ser) => ({
                name: ser.name,
                labels: box.chart.categories,
                values: ser.values,
              }));

        pptSlide.addChart(chartType, dataSeries, {
          x: box.x,
          y: box.y,
          w: box.w,
          h: box.h,
          showTitle: Boolean(box.chart.title),
          title: box.chart.title,
          titleColor: hexNoHash(box.ink),
          titleFontSize: 13,
          showLegend: true,
          legendPos: "t",
          legendColor: hexNoHash(box.muted),
          chartColors: box.palette.map(hexNoHash),
          catAxisLabelColor: hexNoHash(box.muted),
          valAxisLabelColor: hexNoHash(box.muted),
          valGridLine: { color: hexNoHash(box.border), style: "dash" },
          plotArea: { fill: { color: hexNoHash(box.surface) } },
          showValue: box.chart.type !== "line",
          dataLabelColor: hexNoHash(box.ink),
          dataLabelFontSize: 9,
        });
      } else if (box.kind === "table") {
        const rows: PptxGenJS.TableRow[] = [
          box.table.headers.map((h) => ({
            text: h,
            options: {
              bold: true,
              fill: { color: hexNoHash(box.headerBg) },
              color: hexNoHash(box.headerInk),
              fontSize: box.fontSizePt,
              fontFace: deckFontFace,
              margin: [6, 8, 6, 8] as [number, number, number, number],
            },
          })),
          ...box.table.rows.map((r, rIdx) =>
            r.map((cell, cIdx) => {
              const isHighlight = cIdx === box.table.highlightCol;
              const bg = isHighlight
                ? box.highlightBg
                : rIdx % 2 === 1
                  ? box.altRowBg
                  : box.rowBg;
              return {
                text: cell,
                options: {
                  bold: isHighlight,
                  fill: { color: hexNoHash(bg) },
                  color: hexNoHash(box.ink),
                  fontSize: box.fontSizePt,
                  fontFace: deckFontFace,
                  margin: [6, 8, 6, 8] as [number, number, number, number],
                },
              };
            }),
          ),
        ];

        pptSlide.addTable(rows, {
          x: box.x,
          y: box.y,
          w: box.w,
          border: { pt: 0.75, color: hexNoHash(box.border) },
          valign: "middle",
        });
      } else if (box.kind === "image" && box.image) {
        try {
          const resolved = await imageResolver(box.image, idx);
          if (resolved) {
            pptSlide.addImage({
              data: resolved.dataUri,
              x: box.x,
              y: box.y,
              w: box.w,
              h: box.h,
              sizing: { type: "cover", w: box.w, h: box.h },
            });
          }
        } catch {
          if (box.image.url) {
            corsBlockedSlides.push({ slideIndex: idx, url: box.image.url });
          }
        }
      }
    }

    // Export user-inserted free elements (text boxes, shapes, floating images, video placeholders) 1:1
    for (const el of slideAst.elements ?? []) {
      if (el.kind === "text") {
        pptSlide.addText(el.text ?? "", {
          x: el.x,
          y: el.y,
          w: el.w,
          h: el.h,
          fontSize: el.fontSizePt ?? 16,
          bold: Boolean(el.bold),
          color: hexNoHash(el.color ?? theme.ink),
          fontFace: deckFontFace,
          align: el.align ?? "left",
          valign: "top",
          fill: el.fill ? { color: hexNoHash(el.fill) } : undefined,
          margin: 4,
          wrap: true,
        });
      } else if (el.kind === "shape") {
        const shapeName =
          el.shapeType === "ellipse"
            ? pptx.ShapeType.ellipse
            : el.shapeType === "rounded"
              ? pptx.ShapeType.roundRect
              : pptx.ShapeType.rect;
        pptSlide.addShape(shapeName, {
          x: el.x,
          y: el.y,
          w: el.w,
          h: el.h,
          fill: { color: hexNoHash(el.fill ?? theme.accent) },
          line: el.stroke ? { color: hexNoHash(el.stroke), pt: 1 } : undefined,
          rectRadius: el.shapeType === "rounded" ? 0.14 : undefined,
        });
        if (el.text?.trim()) {
          pptSlide.addText(el.text, {
            x: el.x,
            y: el.y,
            w: el.w,
            h: el.h,
            fontSize: el.fontSizePt ?? 14,
            bold: Boolean(el.bold),
            color: hexNoHash(el.color ?? theme.accentInk),
            fontFace: deckFontFace,
            align: el.align ?? "center",
            valign: "middle",
            wrap: true,
          });
        }
      } else if (el.kind === "image" && el.image) {
        try {
          const resolved = await imageResolver(el.image, idx);
          if (resolved) {
            pptSlide.addImage({
              data: resolved.dataUri,
              x: el.x,
              y: el.y,
              w: el.w,
              h: el.h,
              sizing: { type: "cover", w: el.w, h: el.h },
            });
          }
        } catch {
          if (el.image.url) {
            corsBlockedSlides.push({ slideIndex: idx, url: el.image.url });
          }
        }
      } else if (el.kind === "video") {
        pptSlide.addShape(pptx.ShapeType.roundRect, {
          x: el.x,
          y: el.y,
          w: el.w,
          h: el.h,
          fill: { color: hexNoHash(theme.surface) },
          line: { color: hexNoHash(theme.border), pt: 1 },
          rectRadius: 0.12,
        });
        pptSlide.addText(
          `▶ ${el.videoLabel || "Video"}${el.videoUrl ? `\n${el.videoUrl}` : ""}`,
          {
            x: el.x + 0.15,
            y: el.y + 0.15,
            w: Math.max(0.5, el.w - 0.3),
            h: Math.max(0.4, el.h - 0.3),
            fontSize: 12,
            color: hexNoHash(theme.ink),
            fontFace: deckFontFace,
            align: "center",
            valign: "middle",
            hyperlink: el.videoUrl?.startsWith("http") ? { url: el.videoUrl } : undefined,
            wrap: true,
          },
        );
      }
    }

    // Speaker notes + source provenance
    const citations = slideAst.citationIds
      .map((cid) => deck.sources.find((s) => s.id === cid))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    const notesParts = [
      slideAst.speakerNotes,
      citations.length > 0
        ? "\nSources:\n" +
          citations
            .map((c) => `[${c.id}] ${c.title}${c.url ? ` (${c.url})` : ""}: ${c.excerpt}`)
            .join("\n")
        : "",
    ].filter(Boolean);
    if (notesParts.length > 0) {
      pptSlide.addNotes(notesParts.join("\n"));
    }
  }

  const out = (await pptx.write({ outputType: "uint8array" })) as Uint8Array;
  return {
    bytes: out,
    filename: sanitizeFilename(deck.title),
    corsBlockedSlides,
  };
}

export async function saveAndDownloadPptx(
  host: HostPort,
  deck: Deck,
  theme: ThemeConfig,
  imageResolver: ImageByteResolver,
): Promise<{ path: string; corsBlockedSlides: CorsBlockedSlide[] }> {
  const { bytes, filename, corsBlockedSlides } = await exportDeckToPptxBytes(
    deck,
    theme,
    imageResolver,
  );
  const apsPath = `exports/${deck.id}/${Date.now()}.pptx`;
  try {
    await host.uploadFileBytes(
      apsPath,
      bytes,
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    );
    await host.downloadFile(apsPath, filename, bytes);
    return { path: apsPath, corsBlockedSlides };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "not_implemented" || code === "unknown_method" || code === "-32601") {
      await host.downloadFile("", filename, bytes);
      return { path: "", corsBlockedSlides };
    }
    throw err;
  }
}
