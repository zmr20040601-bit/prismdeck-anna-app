import {
  computeSlideLayout,
  getSlideDimensions,
  type ChartBox,
  type LayoutBox,
} from "../layout/engine";
import { getFontSpec, type Deck, type SlideElement, type ThemeConfig } from "../schema/deck";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderChartSvgHtml(box: ChartBox): string {
  const { chart, palette, ink, muted, surface, border } = box;
  const vbW = Math.round(box.w * 96);
  const vbH = Math.round(box.h * 96);
  const padL = 54;
  const padR = 24;
  const padT = 44;
  const padB = 46;
  const plotW = Math.max(80, vbW - padL - padR);
  const plotH = Math.max(80, vbH - padT - padB);
  const cats = chart.categories;
  const series = chart.series;
  const allVals = series.flatMap((s) => s.values);
  const minVal = Math.min(0, ...allVals);
  const maxVal = Math.max(0, ...allVals);
  const span = Math.max(1, maxVal - minVal);
  const valToY = (v: number) => padT + plotH - ((v - minVal) / span) * plotH;
  const zeroY = valToY(0);

  const labelPx = (s: string) =>
    Array.from(s).reduce((w, c) => w + (/[\u4e00-\u9fff\u3000-\u30ff]/.test(c) ? 12 : 7.2), 0);

  let body = `<rect x="0" y="0" width="${vbW}" height="${vbH}" rx="12" fill="${surface}" stroke="${border}" stroke-width="1"/>`;
  body += `<text x="20" y="28" fill="${ink}" font-size="15" font-weight="700">${escapeHtml(chart.title)}</text>`;

  // Legend
  let lx = vbW - 18;
  for (let s = series.length - 1; s >= 0; s--) {
    const label = escapeHtml(series[s].name);
    const estW = labelPx(series[s].name) + 28;
    lx -= estW;
    body += `<rect x="${lx}" y="16" width="10" height="10" rx="2" fill="${palette[s % palette.length]}"/>`;
    body += `<text x="${lx + 15}" y="25" fill="${muted}" font-size="11">${label}</text>`;
  }

  if (chart.type === "doughnut") {
    const vals = series[0]?.values ?? [];
    const total = Math.max(1, vals.reduce((a, b) => a + Math.max(0, b), 0));
    const cx = padL + plotW * 0.36;
    const cy = padT + plotH * 0.5;
    const r = Math.min(plotW * 0.28, plotH * 0.4);
    const circ = 2 * Math.PI * r;
    let offset = 0;
    vals.forEach((v, idx) => {
      const frac = Math.max(0, v) / total;
      const len = frac * circ;
      body += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${palette[idx % palette.length]}" stroke-width="26" stroke-dasharray="${len} ${circ}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"/>`;
      offset += len;
      const ly = padT + 26 + idx * 24;
      body += `<rect x="${padL + plotW * 0.68}" y="${ly - 9}" width="10" height="10" rx="2" fill="${palette[idx % palette.length]}"/>`;
      body += `<text x="${padL + plotW * 0.68 + 16}" y="${ly}" fill="${ink}" font-size="12">${escapeHtml(cats[idx] ?? "")}: ${v}${escapeHtml(chart.unit ?? "")}</text>`;
    });
  } else {
    // Gridlines (supports negative values via zero baseline)
    for (let g = 0; g <= 4; g++) {
      const gv = Math.round(minVal + (span * g) / 4);
      const gy = valToY(gv);
      body += `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${padL + plotW}" y2="${gy.toFixed(1)}" stroke="${border}" stroke-dasharray="3 3"/>`;
      body += `<text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" fill="${muted}" font-size="11">${gv}</text>`;
    }
    if (minVal < 0) {
      body += `<line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${padL + plotW}" y2="${zeroY.toFixed(1)}" stroke="${muted}" stroke-width="1.2"/>`;
    }

    const catCount = Math.max(1, cats.length);
    const groupW = plotW / catCount;

    if (chart.type === "line") {
      series.forEach((ser, sIdx) => {
        const pts = cats.map((_, cIdx) => {
          const val = ser.values[cIdx] ?? 0;
          const x = padL + cIdx * groupW + groupW / 2;
          const y = valToY(val);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        });
        const col = palette[sIdx % palette.length];
        body += `<polyline fill="none" stroke="${col}" stroke-width="2.8" points="${pts.join(" ")}"/>`;
        pts.forEach((pt) => {
          const [px, py] = pt.split(",");
          body += `<circle cx="${px}" cy="${py}" r="4.5" fill="${surface}" stroke="${col}" stroke-width="2.5"/>`;
        });
      });
    } else {
      const barGap = 4;
      const barW = Math.max(
        8,
        Math.min(34, (groupW * 0.72 - barGap * (series.length - 1)) / Math.max(1, series.length)),
      );
      cats.forEach((_, cIdx) => {
        const totalBarsW = series.length * barW + (series.length - 1) * barGap;
        const startX = padL + cIdx * groupW + (groupW - totalBarsW) / 2;
        series.forEach((ser, sIdx) => {
          const val = ser.values[cIdx] ?? 0;
          const vy = valToY(val);
          const by = Math.min(vy, zeroY);
          const bh = Math.max(1, Math.abs(vy - zeroY));
          const bx = startX + sIdx * (barW + barGap);
          body += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${palette[sIdx % palette.length]}"/>`;
        });
      });
    }

    cats.forEach((cat, cIdx) => {
      const cx = padL + cIdx * groupW + groupW / 2;
      body += `<text x="${cx.toFixed(1)}" y="${padT + plotH + 22}" text-anchor="middle" fill="${muted}" font-size="11.5">${escapeHtml(cat)}</text>`;
    });
  }

  return `<svg viewBox="0 0 ${vbW} ${vbH}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

function renderBoxHtml(
  box: LayoutBox,
  resolvedImages: Record<string, string>,
  slideId: string,
  slideW: number,
  slideH: number,
): string {
  const pct = (n: number, base: number) => `${((n / base) * 100).toFixed(4)}%`;
  const posStyle = `position:absolute;left:${pct(box.x, slideW)};top:${pct(box.y, slideH)};width:${pct(box.w, slideW)};height:${pct(box.h, slideH)};box-sizing:border-box;`;

  if (box.kind === "shape") {
    const radius =
      box.shape === "ellipse"
        ? "9999px"
        : box.radiusIn
          ? `${((box.radiusIn / slideW) * 100).toFixed(3)}cqw`
          : "0px";
    const bg = box.fill ? `background:${box.fill};` : "";
    const border = box.stroke
      ? `border:${box.strokeWidthPt ?? 1}px solid ${box.stroke};`
      : "";
    const op = typeof box.opacity === "number" ? `opacity:${box.opacity};` : "";
    return `<div style="${posStyle}${bg}${border}${op}border-radius:${radius};"></div>`;
  }

  if (box.kind === "text") {
    const fw = box.fontWeight === "bold" ? 700 : box.fontWeight === "semibold" ? 600 : 400;
    const align = box.align ?? "left";
    const justify =
      box.valign === "middle"
        ? "center"
        : box.valign === "bottom"
          ? "flex-end"
          : "flex-start";
    const cqwSize = ((box.fontSizePt / 72 / slideW) * 100).toFixed(3);
    const ls = box.letterSpacing ? `letter-spacing:${box.letterSpacing}px;` : "";
    const inner = box.items
      ? `<ul style="margin:0;padding-left:1.15em;display:flex;flex-direction:column;gap:0.45em;">${box.items.map((it) => `<li>${escapeHtml(it)}</li>`).join("")}</ul>`
      : escapeHtml(box.text).replace(/\n/g, "<br/>");
    return `<div style="${posStyle}color:${box.color};font-size:${cqwSize}cqw;font-weight:${fw};line-height:${box.lineHeight ?? 1.35};text-align:${align};display:flex;flex-direction:column;justify-content:${justify};overflow:hidden;${ls}">${inner}</div>`;
  }

  if (box.kind === "chart") {
    return `<div style="${posStyle}">${renderChartSvgHtml(box)}</div>`;
  }

  if (box.kind === "table") {
    const cqwSize = ((box.fontSizePt / 72 / slideW) * 100).toFixed(3);
    const headCells = box.table.headers
      .map(
        (h) =>
          `<th style="background:${box.headerBg};color:${box.headerInk};padding:0.65em 0.85em;text-align:left;font-weight:700;border-bottom:1px solid ${box.border};">${escapeHtml(h)}</th>`,
      )
      .join("");
    const rowsHtml = box.table.rows
      .map((r, rIdx) => {
        const bg = rIdx % 2 === 1 ? box.altRowBg : box.rowBg;
        const cells = r
          .map((cell, cIdx) => {
            const cellBg = cIdx === box.table.highlightCol ? box.highlightBg : bg;
            const fw = cIdx === box.table.highlightCol ? 600 : 400;
            return `<td style="background:${cellBg};color:${box.ink};font-weight:${fw};padding:0.62em 0.85em;border-bottom:1px solid ${box.border};">${escapeHtml(cell)}</td>`;
          })
          .join("");
        return `<tr>${cells}</tr>`;
      })
      .join("");
    return `<div style="${posStyle}overflow:hidden;border-radius:10px;border:1px solid ${box.border};"><table style="width:100%;height:100%;border-collapse:collapse;font-size:${cqwSize}cqw;"><thead><tr>${headCells}</tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
  }

  if (box.kind === "image") {
    const src = resolvedImages[slideId];
    if (src) {
      return `<div style="${posStyle}border-radius:10px;overflow:hidden;border:1px solid ${box.border};background:${box.surface};"><img src="${escapeHtml(src)}" alt="${escapeHtml(box.image?.caption ?? "Slide visual")}" style="width:100%;height:100%;object-fit:cover;display:block;"/></div>`;
    }
    return `<div style="${posStyle}border-radius:10px;border:1px dashed ${box.border};background:${box.surface};color:${box.muted};display:flex;align-items:center;justify-content:center;font-size:1.1cqw;">${escapeHtml(box.placeholderLabel)}</div>`;
  }

  return "";
}

function renderFreeElementHtml(
  el: SlideElement,
  theme: ThemeConfig,
  slideW: number,
  slideH: number,
  resolvedImages: Record<string, string>,
): string {
  const pct = (n: number, base: number) => `${((n / base) * 100).toFixed(4)}%`;
  const pos = `position:absolute;left:${pct(el.x, slideW)};top:${pct(el.y, slideH)};width:${pct(el.w, slideW)};height:${pct(el.h, slideH)};box-sizing:border-box;`;
  const cqw = (((el.fontSizePt ?? 16) / 72 / slideW) * 100).toFixed(3);
  const op = typeof el.opacity === "number" ? `opacity:${el.opacity};` : "";
  if (el.kind === "text") {
    const bg = el.fill ? `background:${el.fill};padding:0.4em 0.6em;border-radius:${el.radiusIn ? `${((el.radiusIn / slideW) * 100).toFixed(3)}cqw` : "8px"};` : "";
    const jc = el.valign === "middle" ? "center" : el.valign === "bottom" ? "flex-end" : "flex-start";
    return `<div style="${pos}${bg}${op}color:${el.color ?? theme.ink};font-size:${cqw}cqw;font-weight:${el.bold ? 700 : 400};text-align:${el.align ?? "left"};line-height:${el.lineHeight ?? 1.32};display:flex;flex-direction:column;justify-content:${jc};white-space:pre-wrap;overflow:hidden;">${escapeHtml(el.text ?? "")}</div>`;
  }
  if (el.kind === "shape") {
    const rad =
      el.shapeType === "ellipse"
        ? "9999px"
        : el.radiusIn
          ? `${((el.radiusIn / slideW) * 100).toFixed(3)}cqw`
          : el.shapeType === "rounded"
            ? "1.1cqw"
            : "0.2cqw";
    const bg = el.fill !== undefined ? `background:${el.fill};` : el.stroke ? "" : `background:${theme.accent};`;
    const border = el.stroke ? `border:${el.strokeWidthPt ?? 1.2}px solid ${el.stroke};` : "";
    return `<div style="${pos}${bg}${border}${op}border-radius:${rad};color:${el.color ?? theme.accentInk};font-size:${cqw}cqw;font-weight:${el.bold ? 700 : 500};display:flex;align-items:center;justify-content:center;text-align:center;padding:0.4em;">${escapeHtml(el.text ?? "")}</div>`;
  }
  if (el.kind === "chart" && el.chart) {
    return `<div style="${pos}">${renderChartSvgHtml({ id: el.id, kind: "chart", x: el.x, y: el.y, w: el.w, h: el.h, chart: el.chart, palette: theme.chartPalette, ink: el.color ?? theme.ink, muted: theme.muted, surface: el.fill ?? theme.surface, border: el.stroke ?? theme.border })}</div>`;
  }
  if (el.kind === "image") {
    const src = resolvedImages[el.id] ?? el.image?.url;
    if (src) {
      return `<div style="${pos}border-radius:10px;overflow:hidden;"><img src="${escapeHtml(src)}" alt="${escapeHtml(el.image?.caption ?? "")}" style="width:100%;height:100%;object-fit:cover;display:block;"/></div>`;
    }
  }
  if (el.kind === "video") {
    return `<div style="${pos}border-radius:10px;border:1px solid ${theme.border};background:${theme.surface};color:${theme.ink};display:flex;align-items:center;justify-content:center;font-size:1.2cqw;padding:0.5em;">▶ ${escapeHtml(el.videoLabel || "Video")}</div>`;
  }
  return "";
}

export function buildShareHtml(
  deck: Deck,
  theme: ThemeConfig,
  resolvedImages: Record<string, string>,
): string {
  const ratio = deck.aspectRatio ?? "16:9";
  const dims = getSlideDimensions(ratio);
  const slidesHtml = deck.slides
    .map((slide, idx) => {
      const { boxes } = computeSlideLayout(slide, theme, deck.density, idx + 1, ratio);
      const inner =
        boxes
          .map((b) => renderBoxHtml(b, resolvedImages, slide.id, dims.w, dims.h))
          .join("") +
        (slide.elements ?? [])
          .map((el) => renderFreeElementHtml(el, theme, dims.w, dims.h, resolvedImages))
          .join("");
      const citations = slide.citationIds
        .map((cid) => deck.sources.find((s) => s.id === cid))
        .filter((s): s is NonNullable<typeof s> => Boolean(s));
      const notesBlock = [
        slide.speakerNotes,
        citations.length > 0
          ? "Sources: " + citations.map((c) => `[${c.id}] ${c.title}: ${c.excerpt.slice(0, 140)}`).join(" | ")
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      return `<section class="pd-slide" data-index="${idx}" data-transition="${slide.transition ?? "none"}" data-notes="${escapeHtml(notesBlock)}"><div class="pd-frame" style="background:${slide.bgOverride || theme.bg};font-family:${escapeHtml(getFontSpec(deck.fontPreset).cssFamily)};">${inner}</div></section>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="${deck.language === "en" ? "en" : "zh-CN"}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(deck.title)} — PrismDeck</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#0f1218;color:#eef2f6;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;min-height:100vh;display:flex;flex-direction:column}
  .pd-top{display:flex;align-items:center;justify-content:space-between;padding:10px 18px;background:#161b24;border-bottom:1px solid #263042;gap:12px}
  .pd-title{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pd-controls{display:flex;align-items:center;gap:8px;flex-shrink:0}
  button{background:#232c3d;color:#eef2f6;border:1px solid #35435c;border-radius:7px;padding:6px 11px;font-size:12px;cursor:pointer}
  button:hover{background:#2f3b52}
  .pd-stage{flex:1;display:flex;align-items:center;justify-content:center;padding:18px}
  .pd-slide{display:none;width:100%;max-width:${ratio === "9:16" ? "440px" : "1180px"}}
  .pd-slide.active{display:block}
  @keyframes pdFade{from{opacity:0}to{opacity:1}}
  @keyframes pdSlide{from{opacity:0;transform:translateX(14%)}to{opacity:1;transform:translateX(0)}}
  @keyframes pdZoom{from{opacity:0;transform:scale(0.82)}to{opacity:1;transform:scale(1)}}
  @keyframes pdLift{from{opacity:0;transform:translateY(12%) scale(0.96)}to{opacity:1;transform:translateY(0) scale(1)}}
  .pd-slide.active[data-transition="fade"]{animation:pdFade 620ms ease-out both}
  .pd-slide.active[data-transition="slide"]{animation:pdSlide 560ms cubic-bezier(.22,1,.36,1) both}
  .pd-slide.active[data-transition="zoom"]{animation:pdZoom 560ms cubic-bezier(.16,1,.3,1) both}
  .pd-slide.active[data-transition="lift"]{animation:pdLift 580ms cubic-bezier(.16,1,.3,1) both}
  .pd-frame{position:relative;width:100%;aspect-ratio:${ratio === "9:16" ? "9/16" : "16/9"};container-type:inline-size;border-radius:12px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.45)}
  .pd-notes{display:none;max-width:1180px;width:calc(100% - 36px);margin:0 auto 16px;padding:12px 16px;border-radius:10px;background:#161b24;border:1px solid #263042;font-size:13px;line-height:1.55;white-space:pre-wrap;color:#cbd5e1}
  .pd-notes.open{display:block}
  @media (max-width: 720px){
    .pd-stage{display:block;padding:12px}
    .pd-slide{display:block;margin-bottom:14px}
    .pd-nav-only{display:none}
  }
</style>
</head>
<body>
<header class="pd-top">
  <div class="pd-title">${escapeHtml(deck.title)}</div>
  <div class="pd-controls">
    <button class="pd-nav-only" id="prevBtn">← Prev</button>
    <span class="pd-nav-only" id="counter" style="font-size:12px;color:#94a3b8">1 / ${deck.slides.length}</span>
    <button class="pd-nav-only" id="nextBtn">Next →</button>
    <button id="notesBtn">Notes</button>
  </div>
</header>
<main class="pd-stage">
${slidesHtml}
</main>
<aside class="pd-notes" id="notesPanel"></aside>
<script>
(function(){
  var slides = Array.prototype.slice.call(document.querySelectorAll('.pd-slide'));
  var counter = document.getElementById('counter');
  var notes = document.getElementById('notesPanel');
  var idx = 0;
  function show(n){
    idx = Math.max(0, Math.min(slides.length - 1, n));
    slides.forEach(function(el, i){ el.classList.toggle('active', i === idx); });
    if (counter) counter.textContent = (idx + 1) + ' / ' + slides.length;
    if (notes) notes.textContent = slides[idx].getAttribute('data-notes') || '';
  }
  document.getElementById('prevBtn').onclick = function(){ show(idx - 1); };
  document.getElementById('nextBtn').onclick = function(){ show(idx + 1); };
  document.getElementById('notesBtn').onclick = function(){ notes.classList.toggle('open'); };
  document.addEventListener('keydown', function(e){
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); show(idx + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(idx - 1); }
  });
  show(0);
})();
</script>
</body>
</html>`;
}
