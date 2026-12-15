import React, { useMemo, useRef, useState } from "react";
import {
  computeSlideLayout,
  getSlideDimensions,
  type EditTarget,
  type LayoutBox,
  type TextBox,
} from "../../domain/layout/engine";
import {
  buildSmoothSvgPath,
  hitTestLassoSelection,
  type LassoSelection,
  type NormPoint,
} from "../../domain/layout/lassoHitTest";
import {
  getFontSpec,
  type AspectRatio,
  type CitationItem,
  type DensityMode,
  type FontPreset,
  type SlideAST,
  type SlideElement,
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
  elementImageUrls?: Record<string, string>;
  interactive?: boolean;
  selectedElementId?: string | null;
  transitionNonce?: number;
  lassoMode?: boolean;
  activeLasso?: LassoSelection | null;
  locale?: "zh-CN" | "en";
  onSelectElement?: (id: string | null) => void;
  onSlideChange?: (updater: (prev: SlideAST) => SlideAST) => void;
  onSelectBlock?: (blockKind: "all" | "title" | "body" | "image") => void;
  onRequestImagePicker?: () => void;
  onLassoComplete?: (selection: LassoSelection) => void;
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
  elementImageUrls = {},
  interactive = true,
  selectedElementId = null,
  transitionNonce = 0,
  lassoMode = false,
  activeLasso = null,
  locale = "zh-CN",
  onSelectElement,
  onSlideChange,
  onSelectBlock,
  onRequestImagePicker,
  onLassoComplete,
}) => {
  const [editingBoxId, setEditingBoxId] = useState<string | null>(null);
  const [editingElId, setEditingElId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [openCitationId, setOpenCitationId] = useState<string | null>(null);
  const [liveLassoPts, setLiveLassoPts] = useState<NormPoint[] | null>(null);
  const liveLassoPtsRef = useRef<NormPoint[] | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const dims = getSlideDimensions(aspectRatio);
  const fontSpec = getFontSpec(fontPreset);

  const updateElement = (elId: string, patch: Partial<SlideElement>) => {
    if (!onSlideChange) return;
    onSlideChange((prev) => ({
      ...prev,
      elements: (prev.elements ?? []).map((e) => (e.id === elId ? { ...e, ...patch } : e)),
    }));
  };

  const beginPointerDrag = (
    e: React.PointerEvent,
    el: SlideElement,
    mode: "move" | "resize",
  ) => {
    if (!interactive || !onSlideChange || !frameRef.current) return;
    e.stopPropagation();
    onSelectElement?.(el.id);
    const rect = frameRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { x: el.x, y: el.y, w: el.w, h: el.h };

    const onMove = (ev: PointerEvent) => {
      const dxIn = ((ev.clientX - startX) / rect.width) * dims.w;
      const dyIn = ((ev.clientY - startY) / rect.height) * dims.h;
      if (mode === "move") {
        const nx = Math.max(0, Math.min(dims.w - orig.w, orig.x + dxIn));
        const ny = Math.max(0, Math.min(dims.h - orig.h, orig.y + dyIn));
        updateElement(el.id, { x: Number(nx.toFixed(3)), y: Number(ny.toFixed(3)) });
      } else {
        const nw = Math.max(0.8, Math.min(dims.w - orig.x, orig.w + dxIn));
        const nh = Math.max(0.45, Math.min(dims.h - orig.y, orig.h + dyIn));
        updateElement(el.id, { w: Number(nw.toFixed(3)), h: Number(nh.toFixed(3)) });
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const renderFreeElement = (el: SlideElement) => {
    const isSel = Boolean(interactive && selectedElementId === el.id);
    const isEditing = Boolean(interactive && editingElId === el.id);
    const cqw = `${(((el.fontSizePt ?? 16) / 72 / dims.w) * 100).toFixed(3)}cqw`;
    const posStyle: React.CSSProperties = {
      position: "absolute",
      left: pct(el.x, dims.w),
      top: pct(el.y, dims.h),
      width: pct(el.w, dims.w),
      height: pct(el.h, dims.h),
    };

    const imgSrc = el.image ? elementImageUrls[el.id] || el.image.url : undefined;

    return (
      <div
        key={el.id}
        style={{
          ...posStyle,
          outline: isSel ? "2px solid #2e7def" : undefined,
          outlineOffset: 1,
        }}
        onPointerDown={(e) => {
          if (isEditing) return;
          beginPointerDrag(e, el, "move");
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (interactive) onSelectElement?.(el.id);
        }}
        onDoubleClick={(e) => {
          if (!interactive || !onSlideChange) return;
          if (el.kind === "text" || el.kind === "shape") {
            e.stopPropagation();
            onSelectElement?.(el.id);
            setEditingElId(el.id);
            setDraftText(el.text ?? "");
          }
        }}
        className={`z-20 ${interactive ? "cursor-move select-none" : ""}`}
      >
        {el.kind === "text" &&
          (isEditing ? (
            <textarea
              autoFocus
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onBlur={() => {
                updateElement(el.id, { text: draftText });
                setEditingElId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") setEditingElId(null);
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  updateElement(el.id, { text: draftText });
                  setEditingElId(null);
                }
              }}
              style={{
                fontSize: cqw,
                color: el.color ?? theme.ink,
                background: el.fill ?? theme.surface,
                fontWeight: el.bold ? 700 : 400,
                textAlign: el.align ?? "left",
              }}
              className="h-full w-full resize-none rounded-md border border-[#2e7def] p-1 outline-none"
            />
          ) : (
            <div
              style={{
                fontSize: cqw,
                color: el.color ?? theme.ink,
                background: el.fill,
                fontWeight: el.bold ? 700 : 400,
                textAlign: el.align ?? "left",
                lineHeight: el.lineHeight ?? 1.32,
                letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
                borderRadius: el.radiusIn ? `${((el.radiusIn / dims.w) * 100).toFixed(3)}cqw` : "6px",
                opacity: el.opacity,
                padding: el.fill ? "0.35em 0.55em" : "0.08em 0.14em",
                display: "flex",
                flexDirection: "column",
                justifyContent:
                  el.valign === "middle"
                    ? "center"
                    : el.valign === "bottom"
                      ? "flex-end"
                      : "flex-start",
              }}
              className="h-full w-full overflow-hidden whitespace-pre-wrap"
            >
              {el.text || (interactive ? "双击输入文字" : "")}
            </div>
          ))}

        {el.kind === "shape" && (
          <div
            style={{
              background: el.fill !== undefined ? el.fill : el.stroke ? "transparent" : theme.accent,
              border: el.stroke ? `${el.strokeWidthPt ?? 1.5}px solid ${el.stroke}` : undefined,
              borderRadius:
                el.shapeType === "ellipse"
                  ? "9999px"
                  : el.radiusIn
                    ? `${((el.radiusIn / dims.w) * 100).toFixed(3)}cqw`
                    : el.shapeType === "rounded"
                      ? "1.1cqw"
                      : "0.25cqw",
              opacity: el.opacity,
              color: el.color ?? theme.accentInk,
              fontSize: cqw,
              fontWeight: el.bold ? 700 : 500,
              textAlign: el.align ?? "center",
            }}
            className="flex h-full w-full items-center justify-center overflow-hidden p-2"
          >
            {isEditing ? (
              <textarea
                autoFocus
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onBlur={() => {
                  updateElement(el.id, { text: draftText });
                  setEditingElId(null);
                }}
                style={{
                  fontSize: cqw,
                  color: el.color ?? theme.accentInk,
                  textAlign: el.align ?? "center",
                }}
                className="h-full w-full resize-none bg-transparent outline-none"
              />
            ) : (
              <span className="whitespace-pre-wrap">{el.text ?? ""}</span>
            )}
          </div>
        )}

        {el.kind === "image" && (
          <div
            className="h-full w-full overflow-hidden rounded-lg border"
            style={{ borderColor: theme.border, background: theme.surface }}
          >
            {imgSrc ? (
              <img
                src={imgSrc}
                alt={el.image?.caption ?? "Inserted visual"}
                draggable={false}
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center text-[11px]"
                style={{ color: theme.muted }}
              >
                Image
              </div>
            )}
          </div>
        )}

        {el.kind === "chart" && el.chart && (
          <div className="h-full w-full overflow-hidden rounded-[0.8cqw]">
            <ChartSvg
              box={{
                id: el.id,
                kind: "chart",
                x: el.x,
                y: el.y,
                w: el.w,
                h: el.h,
                chart: el.chart,
                palette: theme.chartPalette,
                ink: el.color ?? theme.ink,
                muted: theme.muted,
                surface: el.fill ?? theme.surface,
                border: el.stroke ?? theme.border,
              }}
            />
          </div>
        )}

        {el.kind === "video" && (
          <div
            className="flex h-full w-full flex-col overflow-hidden rounded-lg border shadow-sm"
            style={{ borderColor: theme.border, background: "#0b0f17" }}
          >
            {interactive && (
              <div className="flex items-center justify-between bg-black/75 px-2 py-0.5 text-[10px] text-white/80">
                <span className="truncate">▶ {el.videoLabel || "Video"}</span>
                <span className="opacity-60">拖此条移动</span>
              </div>
            )}
            {el.videoUrl ? (
              <video
                src={el.videoUrl}
                controls={interactive}
                playsInline
                onPointerDown={(e) => e.stopPropagation()}
                className="min-h-0 flex-1 w-full bg-black object-contain"
              />
            ) : (
              <div className="flex flex-1 items-center justify-center text-[11px] text-white/70">
                ▶ {el.videoLabel || "Video"}
              </div>
            )}
          </div>
        )}

        {/* Bottom-right Figma-style resize handle */}
        {isSel && !isEditing && (
          <div
            onPointerDown={(e) => beginPointerDrag(e, el, "resize")}
            className="absolute -bottom-1.5 -right-1.5 z-30 h-3.5 w-3.5 cursor-nwse-resize rounded-full border-2 border-white bg-[#2e7def] shadow"
            title="拖拽缩放尺寸"
          />
        )}
      </div>
    );
  };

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
                  ? `${((box.radiusIn / dims.w) * 100).toFixed(3)}cqw`
                  : undefined,
            opacity: box.opacity,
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
            <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
              <svg
                viewBox="0 0 320 220"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden="true"
              >
                <circle cx="235" cy="68" r="78" fill={theme.accent} fillOpacity="0.16" />
                <circle cx="92" cy="175" r="95" fill={theme.chartPalette[1] ?? theme.accent} fillOpacity="0.12" />
                <path
                  d="M 0 185 Q 95 110 175 152 T 320 118 L 320 220 L 0 220 Z"
                  fill={theme.accent}
                  fillOpacity="0.22"
                />
                <circle cx="235" cy="68" r="24" fill={theme.accent} fillOpacity="0.72" />
              </svg>
              {interactive && (
                <span
                  style={{
                    fontSize: "1.1cqw",
                    background: theme.surface,
                    color: theme.ink,
                    border: `1px solid ${theme.border}`,
                  }}
                  className="relative z-10 rounded-full px-3 py-1 font-medium shadow-sm"
                >
                  {box.placeholderLabel}
                </span>
              )}
            </div>
          )}
        </div>
      );
    }

    return null;
  };

  const activeCitation = openCitationId
    ? slideCitations.find((c) => c.id === openCitationId)
    : null;

  const transitionClass =
    interactive || transitionNonce > 0
      ? slide.transition === "fade"
        ? "pd-trans-fade"
        : slide.transition === "slide"
          ? "pd-trans-slide"
          : slide.transition === "zoom"
            ? "pd-trans-zoom"
            : slide.transition === "lift"
              ? "pd-trans-lift"
              : slide.transition === "none"
                ? "pd-trans-none"
                : interactive
                  ? "pd-slide-enter"
                  : ""
      : "";

  return (
    <div
      ref={frameRef}
      key={interactive ? `${slide.id}-${aspectRatio}-${transitionNonce}` : undefined}
      className={`relative w-full overflow-hidden rounded-xl shadow-lg ${transitionClass}`}
      style={{
        aspectRatio: aspectRatio === "9:16" ? "9 / 16" : "16 / 9",
        maxWidth: aspectRatio === "9:16" && interactive ? "410px" : undefined,
        margin: aspectRatio === "9:16" && interactive ? "0 auto" : undefined,
        containerType: "inline-size",
        background: slide.bgOverride || theme.bg,
        border: `1px solid ${theme.border}`,
        fontFamily: fontSpec.cssFamily,
      }}
      onClick={() => {
        if (openCitationId) setOpenCitationId(null);
        if (interactive && selectedElementId) onSelectElement?.(null);
      }}
    >
      {boxes.map(renderBox)}
      {(slide.elements ?? []).map(renderFreeElement)}

      {/* Freehand Circle-to-Edit Lasso Overlay */}
      {interactive && (lassoMode || activeLasso) && (
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          className={`absolute inset-0 z-30 h-full w-full ${
            lassoMode ? "cursor-crosshair touch-none" : "pointer-events-none"
          }`}
          onPointerDown={(e) => {
            if (!lassoMode || !frameRef.current) return;
            e.stopPropagation();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore synthetic pointer events without active pointerId
            }
            const rect = frameRef.current.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const pt: NormPoint = {
              x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
              y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
            };
            liveLassoPtsRef.current = [pt];
            setLiveLassoPts([pt]);
          }}
          onPointerMove={(e) => {
            const cur = liveLassoPtsRef.current;
            if (!cur || !frameRef.current) return;
            const rect = frameRef.current.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
            const prev = cur[cur.length - 1];
            if (Math.hypot(nx - prev.x, ny - prev.y) < 0.004) return;
            const next = [...cur, { x: nx, y: ny }];
            liveLassoPtsRef.current = next;
            setLiveLassoPts(next);
          }}
          onPointerUp={(e) => {
            const pts = liveLassoPtsRef.current;
            if (!pts) return;
            e.stopPropagation();
            liveLassoPtsRef.current = null;
            setLiveLassoPts(null);
            const sel = hitTestLassoSelection({
              points: pts,
              boxes,
              elements: slide.elements ?? [],
              dims,
              locale,
            });
            onLassoComplete?.(sel);
          }}
          onPointerCancel={() => {
            liveLassoPtsRef.current = null;
            setLiveLassoPts(null);
          }}
        >
          {liveLassoPts && liveLassoPts.length > 1 && (
            <path
              d={buildSmoothSvgPath(liveLassoPts)}
              fill="rgba(46, 125, 239, 0.10)"
              stroke="#2e7def"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {!liveLassoPts && activeLasso && (
            <>
              <rect
                x={activeLasso.normBox.x * 1000}
                y={activeLasso.normBox.y * 1000}
                width={activeLasso.normBox.w * 1000}
                height={activeLasso.normBox.h * 1000}
                rx="10"
                fill="rgba(46, 125, 239, 0.06)"
                stroke="#2e7def"
                strokeWidth="2"
                strokeDasharray="6 5"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={activeLasso.svgPath}
                fill="rgba(46, 125, 239, 0.08)"
                stroke="#2e7def"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </svg>
      )}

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
