import React from "react";
import type { ChartBox } from "../../domain/layout/engine";

export const ChartSvg: React.FC<{ box: ChartBox }> = ({ box }) => {
  const { chart, palette, ink, muted, surface, border } = box;
  const vbW = Math.round(box.w * 96);
  const vbH = Math.round(box.h * 96);
  const padL = 52;
  const padR = 22;
  const padT = 46;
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
    Array.from(s).reduce((w, c) => w + (/[\u4e00-\u9fff\u3000-\u30ff]/.test(c) ? 12 : 7.5), 0);

  return (
    <svg
      viewBox={`0 0 ${vbW} ${vbH}`}
      className="h-full w-full select-none"
      role="img"
      aria-label={chart.title || "Slide chart"}
    >
      <rect
        x={0.5}
        y={0.5}
        width={vbW - 1}
        height={vbH - 1}
        rx={12}
        fill={surface}
        stroke={border}
        strokeWidth={1}
      />
      <text x={20} y={28} fill={ink} fontSize={15} fontWeight={700}>
        {chart.title}
      </text>

      {/* Top-right Legend */}
      {(() => {
        let lx = vbW - 18;
        return [...series].reverse().map((ser, revIdx) => {
          const sIdx = series.length - 1 - revIdx;
          const estW = labelPx(ser.name) + 28;
          lx -= estW;
          const curX = lx;
          return (
            <g key={ser.name + sIdx}>
              <rect
                x={curX}
                y={16}
                width={10}
                height={10}
                rx={2.5}
                fill={palette[sIdx % palette.length]}
              />
              <text x={curX + 15} y={25} fill={muted} fontSize={11.5}>
                {ser.name}
              </text>
            </g>
          );
        });
      })()}

      {chart.type === "doughnut" ? (
        (() => {
          const vals = series[0]?.values ?? [];
          const total = Math.max(1, vals.reduce((a, b) => a + Math.max(0, b), 0));
          const cx = padL + plotW * 0.34;
          const cy = padT + plotH * 0.5;
          const r = Math.min(plotW * 0.28, plotH * 0.4);
          const circ = 2 * Math.PI * r;
          let offset = 0;

          return (
            <g>
              {vals.map((v, idx) => {
                const frac = Math.max(0, v) / total;
                const len = frac * circ;
                const curOffset = offset;
                offset += len;
                const ly = padT + 26 + idx * 24;
                return (
                  <g key={idx}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="none"
                      stroke={palette[idx % palette.length]}
                      strokeWidth={26}
                      strokeDasharray={`${len} ${circ}`}
                      strokeDashoffset={-curOffset}
                      transform={`rotate(-90 ${cx} ${cy})`}
                    />
                    <rect
                      x={padL + plotW * 0.66}
                      y={ly - 9}
                      width={10}
                      height={10}
                      rx={2.5}
                      fill={palette[idx % palette.length]}
                    />
                    <text x={padL + plotW * 0.66 + 16} y={ly} fill={ink} fontSize={12}>
                      {cats[idx] ?? ""}: {v}
                      {chart.unit ?? ""}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })()
      ) : (
        <g>
          {[0, 1, 2, 3, 4].map((g) => {
            const gv = Math.round(minVal + (span * g) / 4);
            const gy = valToY(gv);
            return (
              <g key={g}>
                <line
                  x1={padL}
                  y1={gy}
                  x2={padL + plotW}
                  y2={gy}
                  stroke={border}
                  strokeDasharray="3 3"
                />
                <text x={padL - 8} y={gy + 4} textAnchor="end" fill={muted} fontSize={11}>
                  {gv}
                </text>
              </g>
            );
          })}
          {minVal < 0 && (
            <line x1={padL} y1={zeroY} x2={padL + plotW} y2={zeroY} stroke={muted} strokeWidth={1.2} />
          )}

          {(() => {
            const catCount = Math.max(1, cats.length);
            const groupW = plotW / catCount;

            if (chart.type === "line") {
              return series.map((ser, sIdx) => {
                const col = palette[sIdx % palette.length];
                const coords = cats.map((_, cIdx) => {
                  const val = ser.values[cIdx] ?? 0;
                  return {
                    x: padL + cIdx * groupW + groupW / 2,
                    y: valToY(val),
                    val,
                  };
                });
                return (
                  <g key={sIdx}>
                    <polyline
                      fill="none"
                      stroke={col}
                      strokeWidth={2.8}
                      points={coords.map((c) => `${c.x},${c.y}`).join(" ")}
                    />
                    {coords.map((c, idx) => (
                      <circle
                        key={idx}
                        cx={c.x}
                        cy={c.y}
                        r={4.5}
                        fill={surface}
                        stroke={col}
                        strokeWidth={2.5}
                      />
                    ))}
                  </g>
                );
              });
            }

            const barGap = 4;
            const barW = Math.max(
              8,
              Math.min(
                36,
                (groupW * 0.72 - barGap * (series.length - 1)) / Math.max(1, series.length),
              ),
            );
            return cats.map((_, cIdx) => {
              const totalBarsW = series.length * barW + (series.length - 1) * barGap;
              const startX = padL + cIdx * groupW + (groupW - totalBarsW) / 2;
              return (
                <g key={cIdx}>
                  {series.map((ser, sIdx) => {
                    const val = ser.values[cIdx] ?? 0;
                    const vy = valToY(val);
                    const by = Math.min(vy, zeroY);
                    const bh = Math.max(1, Math.abs(vy - zeroY));
                    const bx = startX + sIdx * (barW + barGap);
                    return (
                      <g key={sIdx}>
                        <rect
                          x={bx}
                          y={by}
                          width={barW}
                          height={bh}
                          rx={4}
                          fill={palette[sIdx % palette.length]}
                        />
                        {bh > 16 && (
                          <text
                            x={bx + barW / 2}
                            y={val >= 0 ? by - 5 : by + bh + 11}
                            textAnchor="middle"
                            fill={muted}
                            fontSize={10}
                          >
                            {val}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            });
          })()}

          {cats.map((cat, cIdx) => {
            const groupW = plotW / Math.max(1, cats.length);
            const cx = padL + cIdx * groupW + groupW / 2;
            return (
              <text
                key={cIdx}
                x={cx}
                y={padT + plotH + 22}
                textAnchor="middle"
                fill={muted}
                fontSize={11.5}
              >
                {cat}
              </text>
            );
          })}
        </g>
      )}
    </svg>
  );
};
