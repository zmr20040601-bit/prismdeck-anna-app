import React, { useMemo, useState } from "react";
import {
  computeSlideLayout,
  getSlideDimensions,
  type EditTarget,
  type LayoutBox,
  type TextBox,
} from "../../domain/layout/engine";
import {
  getFontSpec,
  type AspectRatio,
  type CitationItem,
  type DensityMode,
  type FontPreset,
  type SlideAST,
  type ThemeConfig,
} from "../../domain/schema/deck";
import { ChartSvg } from "./ChartSvg";

interface SlideCanvasProps {
  slide: SlideAST;
  theme: ThemeConfig;
  density: DensityMode;
  aspectRatio?: AspectRatio;
  fontPreset?: FontPreset;
  slideNumber?: number;
  sources?: CitationItem[];
  imageUrl?: string;
  interactive?: boolean;
  onSlideChange?: (updater: (prev: SlideAST) => SlideAST) => void;
  onSelectBlock?: (blockKind: "all" | "title" | "body" | "image") => void;
  onRequestImagePicker?: () => void;
}

const pct = (n: number, base: number) => `${((n / base) * 100).toFixed(4)}%`;

function applyTextEdit(slide: SlideAST, target: EditTarget, nextValue: string): SlideAST {
  const clean = nextValue.trim();
  switch (target.field) {
    case "title":
      return { ...slide, title: clean || slide.title };
    case "subtitle":
      return { ...slide, subtitle: clean };
    case "eyebrow":
      return { ...slide, eyebrow: clean };
    case "callout":
      return { ...slide, callout: clean };
    case "takeaway":
      return { ...slide, takeaway: clean };
    case "leftTitle":
      return { ...slide, leftTitle: clean };
    case "rightTitle":
      return { ...slide, rightTitle: clean };
    case "bullet": {
      const list = nextValue
        .split(/\n/)
        .map((s) => s.replace(/^[•\-*]\s*/, "").trim())
        .filter(Boolean);
      return { ...slide, bullets: list };
    }
    case "leftPoint": {
      const list = nextValue
        .split(/\n/)
        .map((s) => s.replace(/^[•\-*]\s*/, "").trim())
        .filter(Boolean);
      return { ...slide, leftPoints: list };
    }
    case "rightPoint": {
      const list = nextValue
        .split(/\n/)
        .map((s) => s.replace(/^[•\-*]\s*/, "").trim())
        .filter(Boolean);
      return { ...slide, rightPoints: list };
    }
    case "metricValue":
    case "metricLabel":
    case "metricDelta": {
      const idx = target.index ?? 0;
      const metrics = [...(slide.metrics ?? [])];
      if (!metrics[idx]) return slide;
      const key =
        target.field === "metricValue"
          ? "value"
          : target.field === "metricLabel"
            ? "label"
            : "delta";
      metrics[idx] = { ...metrics[idx], [key]: clean };
      return { ...slide, metrics };
    }
    case "stepPhase":
    case "stepTitle":
    case "stepDetail": {
      const idx = target.index ?? 0;
      const steps = [...(slide.steps ?? [])];
      if (!steps[idx]) return slide;
      const key =
        target.field === "stepPhase"
          ? "phase"
          : target.field === "stepTitle"
            ? "title"
            : "detail";
      steps[idx] = { ...steps[idx], [key]: clean };
      return { ...slide, steps };
    }
  }
}

export const SlideCanvas: React.FC<SlideCanvasProps> = ({
  slide,
  theme,
  density,
  aspectRatio = "16:9",
  fontPreset = "sans",
  slideNumber,
  sources = [],
  imageUrl,
  interactive = true,
  onSlideChange,
  onSelectBlock,
  onRequestImagePicker,
}) => {
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [openCitationId, setOpenCitationId] = useState<string | null>(null);
  const dims = getSlideDimensions(aspectRatio);
  const fontSpec = getFontSpec(fontPreset);

  const { boxes } = useMemo(
    () => computeSlideLayout(slide, theme, density, slideNumber, aspectRatio),
    [slide, theme, density, slideNumber, aspectRatio],
  );

  const slideCitations = useMemo(
    () =>
      slide.citationIds
        .map((cid) => sources.find((s) => s.id === cid))
        .filter((s): s is CitationItem => Boolean(s)),
    [slide.citationIds, sources],
  );

  const startEdit = (box: TextBox) => {
    if (!interactive || !onSlideChange || !box.editTarget) return;
    if (onSelectBlock) {
      const f = box.editTarget.field;
      onSelectBlock(f === "title" || f === "subtitle" || f === "eyebrow" ? "title" : "body");
    }
    setEditingBoxId(box.id);
    setDraftText(box.items ? box.items.join("\n") : box.text);
  };

  const commitEdit = (box: TextBox) => {
    if (onSlideChange && box.editTarget) {
      onSlideChange((prev) => applyTextEdit(prev, box.editTarget!, draftText));
    }
    setEditingBoxId(null);
  };

  const renderBox = (box: LayoutBox) => {
    const style: React.CSSProperties = {
      position: "absolute",
      left: pct(box.x, dims.w),
      top: pct(box.y, dims.h),
      width: pct(box.w, dims.w),
      height: pct(box.h, dims.h),
    };

    if (box.kind === "shape") {
      return (
        <div
          key={box.id}
          style={{
            ...style,
            background: box.fill,
            border: box.stroke ? `${box.strokeWidthPt ?? 1}px solid ${box.stroke}` : undefined,
            borderRadius:
              box.shape === "ellipse"
                ? "9999px"
                : box.radiusIn
                  ? `${Math.round(box.radiusIn * 72)}px`
                  : undefined,
            pointerEvents: "none",
          }}
        />
      );
    }

    if (box.kind === "text") {
      const cqw = `${((box.fontSizePt / 72 / dims.w) * 100).toFixed(3)}cqw`;
      const isEditing = editingBoxId === box.id;
      const canEdit = Boolean(interactive && onSlideChange && box.editTarget);

      if (box.id === "footer-citations" && interactive && slideCitations.length > 0) {
        return (
          <div
            key={box.id}
            style={{ ...style, fontSize: cqw, color: box.color }}
            className="flex items-center gap-1.5"
          >
            <span className="opacity-75">Sources:</span>
            {slideCitations.map((cit) => (
              <button
                key={cit.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenCitationId((cur) => (cur === cit.id ? null : cit.id));
                }}
                className="rounded px-1.5 py-0.5 font-semibold transition hover:opacity-80"
                style={{ background: theme.surface, border: `1px solid ${theme.border}`, color: theme.accent }}
              >
                [{cit.id}]
              </button>
            ))}
          </div>
        );
      }

      if (isEditing) {
        return (
          <textarea
            key={box.id}
            autoFocus
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onBlur={() => commitEdit(box)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setEditingBoxId(null);
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") commitEdit(box);
            }}
            style={{
              ...style,
              fontSize: cqw,
              color: box.color,
              background: theme.surface,
              border: `2px solid ${theme.accent}`,
              lineHeight: box.lineHeight ?? 1.35,
            }}
            className="z-20 resize-none rounded p-1 outline-none"
          />
        );
      }

      return (
        <div
          key={box.id}
          onClick={() => startEdit(box)}
          title={canEdit ? "Click to edit" : undefined}
          style={{
            ...style,
            color: box.color,
            fontSize: cqw,
            fontWeight:
              box.fontWeight === "bold" ? 700 : box.fontWeight === "semibold" ? 600 : 400,
            lineHeight: box.lineHeight ?? 1.35,
            textAlign: box.align ?? "left",
            justifyContent:
              box.valign === "middle"
                ? "center"
                : box.valign === "bottom"
                  ? "flex-end"
                  : "flex-start",
            letterSpacing: box.letterSpacing ? `${box.letterSpacing}px` : undefined,
          }}
          className={`flex flex-col overflow-hidden ${
            canEdit
              ? "cursor-text rounded-md transition hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#2e7def]/75 hover:bg-[#2e7def]/[0.04]"
              : ""
          }`}
        >
          {box.items ? (
            <ul className="m-0 flex list-disc flex-col gap-[0.42em] pl-[1.15em]">
              {box.items.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          ) : (
            <span className="whitespace-pre-wrap">{box.text}</span>
          )}
        </div>
      );
    }

    if (box.kind === "chart") {
      return (
        <div key={box.id} style={style}>
          <ChartSvg box={box} />
        </div>
      );
    }

    if (box.kind === "table") {
      const cqw = `${((box.fontSizePt / 72 / dims.w) * 100).toFixed(3)}cqw`;
      return (
        <div
          key={box.id}
          style={{ ...style, border: `1px solid ${box.border}` }}
          className="overflow-hidden rounded-[0.8cqw]"
        >
          <table className="h-full w-full border-collapse" style={{ fontSize: cqw }}>
            <thead>
              <tr>
                {box.table.headers.map((h, i) => (
                  <th
                    key={i}
                    style={{
                      background: box.headerBg,
                      color: box.headerInk,
                      borderBottom: `1px solid ${box.border}`,
                    }}
                    className="px-[0.8em] py-[0.55em] text-left font-bold"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {box.table.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => {
                    const isHi = cIdx === box.table.highlightCol;
                    const bg = isHi
                      ? box.highlightBg
                      : rIdx % 2 === 1
                        ? box.altRowBg
                        : box.rowBg;
                    return (
                      <td
                        key={cIdx}
                        style={{
                          background: bg,
                          color: box.ink,
                          borderBottom: `1px solid ${box.border}`,
                        }}
                        className={`px-[0.8em] py-[0.55em] ${isHi ? "font-semibold" : ""}`}
                      >
                        {cell}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (box.kind === "image") {
      const src = imageUrl || box.image?.url;
      return (
        <div
          key={box.id}
          onClick={() => interactive && onRequestImagePicker?.()}
          style={{
            ...style,
            border: src ? `1px solid ${box.border}` : `1.5px dashed ${box.border}`,
            background: box.surface,
            color: box.muted,
          }}
          className={`flex items-center justify-center overflow-hidden rounded-[0.8cqw] ${
            interactive ? "cursor-pointer transition hover:opacity-90" : ""
          }`}
        >
          {src ? (
            <img
              src={src}
              alt={box.image?.caption || "Slide visual"}
              className="h-full w-full object-cover"
            />
          ) : (
            <span style={{ fontSize: "1.15cqw" }} className="px-3 text-center font-medium">
              {box.placeholderLabel}
            </span>
          )}
        </div>
      );
    }

    return null;
  };

  const activeCitation = openCitationId
    ? slideCitations.find((c) => c.id === openCitationId)
    : null;

  return (
    <div
      key={interactive ? `${slide.id}-${aspectRatio}` : undefined}
      className={`relative w-full overflow-hidden rounded-xl shadow-lg ${interactive ? "pd-slide-enter" : ""}`}
      style={{
        aspectRatio: aspectRatio === "9:16" ? "9 / 16" : "16 / 9",
        maxWidth: aspectRatio === "9:16" && interactive ? "410px" : undefined,
        margin: aspectRatio === "9:16" && interactive ? "0 auto" : undefined,
        containerType: "inline-size",
        background: theme.bg,
        border: `1px solid ${theme.border}`,
        fontFamily: fontSpec.cssFamily,
      }}
      onClick={() => openCitationId && setOpenCitationId(null)}
    >
      {boxes.map(renderBox)}

      {interactive && activeCitation && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-10 left-6 z-30 max-w-md rounded-lg border p-3 text-xs shadow-xl"
          style={{
            background: "var(--surface-1)",
            borderColor: "var(--border-strong)",
            color: "var(--ink-primary)",
          }}
        >
          <div className="mb-1 flex items-center justify-between gap-2 font-semibold">
            <span>
              [{activeCitation.id}] {activeCitation.title}
            </span>
            <button
              type="button"
              onClick={() => setOpenCitationId(null)}
              className="text-[11px] opacity-60 hover:opacity-100"
            >
              ✕
            </button>
          </div>
          <p className="m-0 leading-relaxed opacity-85">{activeCitation.excerpt}</p>
          {activeCitation.url && (
            <a
              href={activeCitation.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 inline-block text-[11px] underline"
              style={{ color: "var(--brand)" }}
            >
              {activeCitation.url}
            </a>
          )}
        </div>
      )}
    </div>
  );
};
