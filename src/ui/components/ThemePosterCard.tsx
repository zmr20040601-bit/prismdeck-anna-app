import React from "react";
import { Check } from "lucide-react";
import type { ThemeConfig } from "../../domain/schema/deck";

interface ThemePosterCardProps {
  theme: ThemeConfig;
  selected: boolean;
  isEn: boolean;
  onSelect: () => void;
  onPreview?: () => void;
}

/**
 * Renders 6 genuinely distinct editorial cover-poster compositions in pure CSS/SVG
 * (zero external images, 100% Anna CSP-safe) so every visual style has real personality.
 */
export const ThemePosterCard: React.FC<ThemePosterCardProps> = ({
  theme,
  selected,
  isEn,
  onSelect,
  onPreview,
}) => {
  const variant = theme.posterStyle ?? "swiss";
  const title = isEn ? theme.name : theme.nameZh;
  const sub = isEn ? theme.tagline : theme.taglineZh;

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={onPreview}
      data-selected={selected}
      className="cir-card pd-lift group relative flex cursor-pointer flex-col overflow-hidden p-2 text-left"
    >
      {/* Miniature Bespoke Cover Poster */}
      <div
        className="relative aspect-[16/10] w-full overflow-hidden rounded-[10px]"
        style={{ background: theme.bg, color: theme.ink }}
      >
        {variant === "swiss" && (
          <div className="flex h-full w-full flex-col justify-between p-3.5">
            <div className="flex items-center gap-2">
              <span className="h-1 w-9 rounded-full" style={{ background: theme.accent }} />
              <span className="text-[9px] font-semibold tracking-widest opacity-55">01 / 26</span>
            </div>
            <div className="grid grid-cols-[1.35fr_0.65fr] items-end gap-2">
              <div>
                <div className="text-[14px] font-bold leading-tight tracking-tight">{title}</div>
                <div className="mt-1 h-1 w-14 rounded-full opacity-25" style={{ background: theme.ink }} />
              </div>
              <div
                className="flex h-11 flex-col justify-between rounded-md p-1.5"
                style={{ background: theme.accent, color: theme.accentInk }}
              >
                <span className="text-[8px] font-bold opacity-80">KPI</span>
                <span className="text-[12px] font-extrabold leading-none">+58%</span>
              </div>
            </div>
          </div>
        )}

        {variant === "split" && (
          <div className="grid h-full w-full grid-cols-[1.15fr_0.85fr]">
            <div className="flex flex-col justify-between p-3.5">
              <span
                className="inline-block w-fit rounded-full px-1.5 py-0.5 text-[8px] font-bold tracking-wide"
                style={{ background: theme.surface, color: theme.accent, border: `1px solid ${theme.border}` }}
              >
                REPORT
              </span>
              <div>
                <div className="text-[13.5px] font-bold leading-tight tracking-tight">{title}</div>
                <div className="mt-1.5 flex gap-1">
                  {theme.chartPalette.slice(0, 3).map((c, i) => (
                    <span key={i} className="h-1.5 w-4 rounded-full" style={{ background: c }} />
                  ))}
                </div>
              </div>
            </div>
            <div
              className="relative flex flex-col justify-between p-3"
              style={{ background: theme.accent, color: theme.accentInk }}
            >
              <span className="text-[9px] font-semibold opacity-75">2026</span>
              <div className="text-[20px] font-black leading-none tracking-tighter opacity-95">Q4</div>
            </div>
          </div>
        )}

        {variant === "keynote" && (
          <div className="relative flex h-full w-full flex-col justify-between p-3.5">
            {/* Subtle geometric accent arc */}
            <svg
              viewBox="0 0 180 110"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
              aria-hidden="true"
            >
              <circle cx="152" cy="22" r="46" fill="none" stroke={theme.accent} strokeWidth="1.2" />
              <circle cx="152" cy="22" r="28" fill={theme.accent} fillOpacity="0.22" />
            </svg>
            <span
              className="relative z-10 w-fit rounded-full border px-2 py-0.5 text-[8px] font-semibold tracking-wider uppercase"
              style={{ borderColor: theme.border, color: theme.accent }}
            >
              KEYNOTE
            </span>
            <div className="relative z-10">
              <div className="text-[15px] font-bold leading-tight tracking-tight">{title}</div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <span className="h-1 w-8 rounded-full" style={{ background: theme.accent }} />
                <span className="h-1 w-4 rounded-full opacity-35" style={{ background: theme.ink }} />
              </div>
            </div>
          </div>
        )}

        {variant === "data" && (
          <div className="flex h-full w-full flex-col justify-between p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-bold tracking-tight">{title}</span>
              <span className="h-2 w-2 rounded-full" style={{ background: theme.accent }} />
            </div>
            <div className="flex items-end justify-between gap-2">
              <div className="flex items-end gap-1">
                {[32, 54, 44, 72, 92].map((h, i) => (
                  <span
                    key={i}
                    className="w-2.5 rounded-t-sm"
                    style={{
                      height: Math.round(h * 0.36),
                      background: i === 4 ? theme.accent : theme.chartPalette[i % theme.chartPalette.length],
                      opacity: i === 4 ? 1 : 0.72,
                    }}
                  />
                ))}
              </div>
              <div className="text-right">
                <div className="text-[15px] font-extrabold leading-none" style={{ color: theme.accent }}>
                  3.2×
                </div>
                <div className="mt-0.5 text-[8px] opacity-60">ROI INDEX</div>
              </div>
            </div>
          </div>
        )}

        {variant === "editorial" && (
          <div className="flex h-full w-full flex-col justify-between p-3.5">
            <div
              className="flex items-center justify-between border-b pb-1.5 text-[8.5px] font-semibold tracking-widest uppercase"
              style={{ borderColor: theme.border, color: theme.muted }}
            >
              <span>EDITION · 26</span>
              <span style={{ color: theme.accent }}>●</span>
            </div>
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="text-[14px] font-bold leading-tight tracking-tight">{title}</div>
                <div className="mt-1 text-[9px] opacity-65">Narrative & Craft</div>
              </div>
              <div
                className="h-9 w-9 shrink-0 rounded-full"
                style={{
                  background: `radial-gradient(circle at 35% 35%, ${theme.accent}, ${theme.chartPalette[1] ?? theme.ink})`,
                  opacity: 0.9,
                }}
              />
            </div>
          </div>
        )}

        {variant === "minimal" && (
          <div className="flex h-full w-full flex-col justify-between p-3.5">
            <div className="flex items-center justify-between">
              <span
                className="flex h-5 w-5 items-center justify-center rounded-sm text-[9px] font-bold"
                style={{ background: theme.accent, color: theme.accentInk }}
              >
                印
              </span>
              <span className="h-[1px] flex-1 mx-2 opacity-25" style={{ background: theme.ink }} />
              <span className="text-[8.5px] opacity-55">MONO</span>
            </div>
            <div className="flex items-end justify-between">
              <div className="text-[15px] font-bold leading-tight tracking-tight">{title}</div>
              <div className="flex gap-1">
                {theme.chartPalette.slice(0, 3).map((c, i) => (
                  <span key={i} className="h-2 w-2 rounded-full" style={{ background: c }} />
                ))}
              </div>
            </div>
          </div>
        )}

        {selected && (
          <span
            className="absolute right-2 top-2 z-20 flex h-5 w-5 items-center justify-center rounded-full text-white shadow-sm"
            style={{ background: "var(--signal)" }}
          >
            <Check className="h-3 w-3" />
          </span>
        )}
      </div>

      {/* Caption Row */}
      <div className="mt-2 px-1 pb-0.5">
        <div className="flex items-center justify-between gap-1 text-[12.5px]">
          <span className="truncate font-semibold">{title}</span>
          <span className="shrink-0 text-[10.5px]" style={{ color: "var(--ink-muted)" }}>
            {theme.isDark ? (isEn ? "Dark" : "深色") : isEn ? "Light" : "浅色"}
          </span>
        </div>
        {sub && (
          <div className="mt-0.5 truncate text-[11px]" style={{ color: "var(--ink-muted)" }}>
            {sub}
          </div>
        )}
      </div>
    </button>
  );
};
