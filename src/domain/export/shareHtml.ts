import {
  SLIDE_H,
  SLIDE_W,
  computeSlideLayout,
  type ChartBox,
  type LayoutBox,
} from "../layout/engine";
import type { Deck, ThemeConfig } from "../schema/deck";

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
  const maxVal = Math.max(1, ...allVals);

  let body = `<rect x="0" y="0" width="${vbW}" height="${vbH}" rx="12" fill="${surface}" stroke="${border}" stroke-width="1"/>`;
  body += `<text x="20" y="28" fill="${ink}" font-size="15" font-weight="700">${escapeHtml(chart.title)}</text>`;

  // Legend
  let lx = vbW - 18;
  for (let s = series.length - 1; s >= 0; s--) {
    const label = escapeHtml(series[s].name);
    const estW = label.length * 8 + 26;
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
    // Gridlines
    for (let g = 0; g <= 4; g++) {
      const gy = padT + plotH - (g / 4) * plotH;
      const gv = Math.round((maxVal * g) / 4);
      body += `<line x1="${padL}" y1="${gy}" x2="${padL + plotW}" y2="${gy}" stroke="${border}" stroke-dasharray="3 3"/>`;
      body += `<text x="${padL - 8}" y="${gy + 4}" text-anchor="end" fill="${muted}" font-size="11">${gv}</text>`;
    }

    const catCount = Math.max(1, cats.length);
    const groupW = plotW / catCount;

    if (chart.type === "line") {
      series.forEach((ser, sIdx) => {
        const pts = cats.map((_, cIdx) => {
          const val = ser.values[cIdx] ?? 0;
          const x = padL + cIdx * groupW + groupW / 2;
          const y = padT + plotH - (val / maxVal) * plotH;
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
          const bh = (Math.max(0, val) / maxVal) * plotH;
          const bx = startX + sIdx * (barW + barGap);
          const by = padT + plotH - bh;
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

function renderBoxHtml(box: LayoutBox, resolvedImages: Record<string, string>, slideId: string): string {
  const pct = (n: number, base: number) => `${((n / base) * 100).toFixed(4)}%`;
  const posStyle = `position:absolute;left:${pct(box.x, SLIDE_W)};top:${pct(box.y, SLIDE_H)};width:${pct(box.w, SLIDE_W)};height:${pct(box.h, SLIDE_H)};box-sizing:border-box;`;

  if (box.kind === "shape") {
    const radius =
      box.shape === "ellipse"
        ? "9999px"
        : box.radiusIn
          ? `${Math.round(box.radiusIn * 72)}px`
          : "0px";
    const bg = box.fill ? `background:${box.fill};` : "";
    const border = box.stroke
      ? `border:${box.strokeWidthPt ?? 1}px solid ${box.stroke};`
      : "";
    return `<div style="${posStyle}${bg}${border}border-radius:${radius};"></div>`;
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
    const cqwSize = ((box.fontSizePt / 72 / SLIDE_W) * 100).toFixed(3);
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
    const cqwSize = ((box.fontSizePt / 72 / SLIDE_W) * 100).toFixed(3);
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

export function buildShareHtml(
  deck: Deck,
  theme: ThemeConfig,
  resolvedImages: Record<string, string>,
): string {
  const slidesHtml = deck.slides
    .map((slide, idx) => {
      const { boxes } = computeSlideLayout(slide, theme, deck.density, idx + 1);
      const inner = boxes.map((b) => renderBoxHtml(b, resolvedImages, slide.id)).join("");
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

      return `<section class="pd-slide" data-index="${idx}" data-notes="${escapeHtml(notesBlock)}"><div class="pd-frame" style="background:${theme.bg};">${inner}</div></section>`;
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
  .pd-slide{display:none;width:100%;max-width:1180px}
  .pd-slide.active{display:block}
  .pd-frame{position:relative;width:100%;aspect-ratio:16/9;container-type:inline-size;border-radius:12px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.45)}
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
