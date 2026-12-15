import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";
import { ALL_LAYOUTS, type DeckOutline, type LayoutType } from "../../domain/schema/deck";
import { getStrings, type UiLocale } from "../i18n/strings";
import { CirArrowUpRight, DraftingStatusPill } from "./CirrusPrimitives";

interface OutlineEditorProps {
  locale: UiLocale;
  outline: DeckOutline;
  step1Cu: number;
  isGenerating: boolean;
  errorMessage?: string | null;
  onChange: (next: DeckOutline) => void;
  onBack: () => void;
  onConfirm: () => void;
}

const PLAIN_LAYOUT_NAMES: Record<UiLocale, Record<LayoutType, string>> = {
  "zh-CN": {
    cover: "封面",
    section: "章节过渡",
    bullets: "要点列表",
    "two-column": "左右对比",
    metrics: "核心数字",
    chart: "柱状图表",
    timeline: "步骤流程",
    table: "对比表格",
    "image-split": "图文混排",
    freeform: "自由构图",
  },
  en: {
    cover: "Cover",
    section: "Divider",
    bullets: "Key Points",
    "two-column": "2 Columns",
    metrics: "Key Numbers",
    chart: "Chart",
    timeline: "Steps",
    table: "Table",
    "image-split": "Image + Text",
    freeform: "Freeform",
  },
};

/** Crisp 16:10 miniature visual schematic so users immediately SEE what each slide looks like */
const LayoutMiniThumb: React.FC<{ layout: LayoutType; active?: boolean }> = ({
  layout,
  active,
}) => {
  const accent = active ? "#2e7def" : "#0e1116";
  const soft = active ? "rgba(46,125,239,0.22)" : "rgba(14,17,22,0.14)";
  const pale = active ? "rgba(46,125,239,0.10)" : "rgba(14,17,22,0.06)";

  return (
    <svg
      viewBox="0 0 80 50"
      className="block h-full w-full"
      aria-hidden="true"
    >
      <rect x="0.5" y="0.5" width="79" height="49" rx="5" fill="#ffffff" stroke={active ? "#2e7def" : "#dce2ea"} />
      {layout === "cover" && (
        <>
          <rect x="0.5" y="0.5" width="5" height="49" rx="2" fill={accent} />
          <rect x="11" y="15" width="36" height="5" rx="2" fill={accent} />
          <rect x="11" y="23" width="28" height="3.5" rx="1.5" fill={soft} />
          <rect x="11" y="30" width="20" height="2.5" rx="1.2" fill={pale} />
          <rect x="54" y="10" width="19" height="30" rx="3" fill={pale} stroke={soft} />
          <rect x="57" y="24" width="13" height="13" rx="2" fill={accent} opacity="0.85" />
        </>
      )}
      {layout === "section" && (
        <>
          <rect x="14" y="14" width="12" height="3" rx="1.5" fill={accent} />
          <rect x="14" y="21" width="44" height="6" rx="2" fill={accent} />
          <rect x="14" y="31" width="32" height="3" rx="1.5" fill={soft} />
        </>
      )}
      {layout === "bullets" && (
        <>
          <rect x="8" y="8" width="42" height="4.5" rx="1.5" fill={accent} />
          <rect x="8" y="16" width="64" height="26" rx="3" fill={pale} />
          <circle cx="14" cy="23" r="1.6" fill={accent} />
          <rect x="19" y="21.5" width="44" height="2.8" rx="1.2" fill={soft} />
          <circle cx="14" cy="29.5" r="1.6" fill={accent} />
          <rect x="19" y="28" width="38" height="2.8" rx="1.2" fill={soft} />
          <circle cx="14" cy="36" r="1.6" fill={accent} />
          <rect x="19" y="34.5" width="42" height="2.8" rx="1.2" fill={soft} />
        </>
      )}
      {layout === "two-column" && (
        <>
          <rect x="8" y="8" width="40" height="4.5" rx="1.5" fill={accent} />
          <rect x="8" y="17" width="30" height="25" rx="3" fill={pale} stroke={soft} />
          <rect x="12" y="21" width="16" height="3" rx="1.2" fill={accent} />
          <rect x="12" y="27" width="21" height="2.4" rx="1" fill={soft} />
          <rect x="12" y="32" width="18" height="2.4" rx="1" fill={soft} />
          <rect x="42" y="17" width="30" height="25" rx="3" fill={pale} stroke={soft} />
          <rect x="46" y="21" width="16" height="3" rx="1.2" fill={accent} />
          <rect x="46" y="27" width="21" height="2.4" rx="1" fill={soft} />
          <rect x="46" y="32" width="18" height="2.4" rx="1" fill={soft} />
        </>
      )}
      {layout === "metrics" && (
        <>
          <rect x="8" y="8" width="40" height="4.5" rx="1.5" fill={accent} />
          {[8, 30, 52].map((x) => (
            <g key={x}>
              <rect x={x} y="18" width="19" height="24" rx="3" fill={pale} stroke={soft} />
              <rect x={x + 3.5} y="23" width="12" height="5" rx="1.5" fill={accent} />
              <rect x={x + 3.5} y="31" width="10" height="2.4" rx="1" fill={soft} />
              <rect x={x + 3.5} y="35.5" width="8" height="2" rx="1" fill={soft} opacity="0.6" />
            </g>
          ))}
        </>
      )}
      {layout === "chart" && (
        <>
          <rect x="8" y="8" width="42" height="4.5" rx="1.5" fill={accent} />
          <rect x="8" y="17" width="42" height="25" rx="3" fill={pale} />
          <rect x="14" y="31" width="5" height="8" rx="1" fill={soft} />
          <rect x="22" y="26" width="5" height="13" rx="1" fill={soft} />
          <rect x="30" y="28" width="5" height="11" rx="1" fill={soft} />
          <rect x="38" y="21" width="5" height="18" rx="1" fill={accent} />
          <rect x="54" y="20" width="18" height="3" rx="1.2" fill={soft} />
          <rect x="54" y="26" width="15" height="2.5" rx="1" fill={soft} opacity="0.7" />
          <rect x="54" y="32" width="17" height="2.5" rx="1" fill={soft} opacity="0.7" />
        </>
      )}
      {layout === "timeline" && (
        <>
          <rect x="8" y="8" width="40" height="4.5" rx="1.5" fill={accent} />
          <line x1="15" y1="24" x2="65" y2="24" stroke={soft} strokeWidth="1.8" />
          {[15, 40, 65].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="24" r="3.5" fill={accent} />
              <rect x={cx - 8} y="31" width="16" height="3" rx="1.2" fill={soft} />
              <rect x={cx - 6} y="36" width="12" height="2.2" rx="1" fill={pale} />
            </g>
          ))}
        </>
      )}
      {layout === "table" && (
        <>
          <rect x="8" y="8" width="40" height="4.5" rx="1.5" fill={accent} />
          <rect x="8" y="17" width="64" height="6" rx="2" fill={accent} opacity="0.85" />
          <rect x="8" y="25" width="64" height="5" rx="1" fill={pale} />
          <rect x="8" y="32" width="64" height="5" rx="1" fill={soft} opacity="0.5" />
          <rect x="8" y="39" width="64" height="4" rx="1" fill={pale} />
        </>
      )}
      {layout === "image-split" && (
        <>
          <rect x="8" y="8" width="40" height="4.5" rx="1.5" fill={accent} />
          <rect x="8" y="17" width="32" height="25" rx="3" fill={soft} />
          <circle cx="17" cy="24" r="3" fill="#ffffff" opacity="0.8" />
          <polygon points="10,40 21,29 29,36 34,32 39,40" fill={accent} opacity="0.55" />
          <rect x="44" y="20" width="26" height="3.2" rx="1.2" fill={accent} />
          <rect x="44" y="26.5" width="24" height="2.4" rx="1" fill={soft} />
          <rect x="44" y="31.5" width="20" height="2.4" rx="1" fill={soft} />
          <rect x="44" y="36.5" width="22" height="2.4" rx="1" fill={soft} />
        </>
      )}
      {layout === "freeform" && (
        <>
          <rect x="0.5" y="0.5" width="28" height="49" rx="3" fill={accent} opacity="0.85" />
          <circle cx="62" cy="18" r="10" fill={soft} />
          <rect x="34" y="12" width="22" height="4.5" rx="1.5" fill={accent} />
          <rect x="34" y="21" width="36" height="20" rx="3" fill={pale} stroke={soft} />
          <rect x="39" y="27" width="24" height="3" rx="1.2" fill={soft} />
          <rect x="39" y="33" width="18" height="2.5" rx="1" fill={soft} opacity="0.7" />
        </>
      )}
    </svg>
  );
};

export const OutlineEditor: React.FC<OutlineEditorProps> = ({
  locale,
  outline,
  isGenerating,
  errorMessage,
  onChange,
  onBack,
  onConfirm,
}) => {
  const t = getStrings(locale);
  const isEn = locale === "en";
  const [openPickerIdx, setOpenPickerIdx] = useState<number | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (openPickerIdx === null) return;
    const onDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setOpenPickerIdx(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenPickerIdx(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openPickerIdx]);

  const updateSlide = (idx: number, patch: Partial<DeckOutline["slides"][number]>) => {
    const nextSlides = outline.slides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChange({ ...outline, slides: nextSlides });
  };

  const reorderSlide = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= outline.slides.length) return;
    const copy = [...outline.slides];
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    onChange({
      ...outline,
      slides: copy.map((s, i) => ({ ...s, index: i + 1 })),
    });
  };

  const removeSlide = (idx: number) => {
    if (outline.slides.length <= 2) return;
    onChange({
      ...outline,
      slides: outline.slides
        .filter((_, i) => i !== idx)
        .map((s, i) => ({ ...s, index: i + 1 })),
    });
  };

  const addSlide = () => {
    onChange({
      ...outline,
      slides: [
        ...outline.slides,
        {
          index: outline.slides.length + 1,
          layout: "bullets",
          title: isEn ? "New slide headline" : "新增页面标题",
          summary: "",
          includeChart: false,
          citationIds: [],
        },
      ],
    });
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Sticky Minimal Top Action Bar — Primary CTA always within reach */}
      <header
        className="flex shrink-0 items-center justify-between gap-3 border-b px-5 py-3"
        style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="cir-btn-ghost"
            style={{ height: 32, padding: "0 11px", fontSize: 12 }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isEn ? "Back" : "返回"}</span>
          </button>
          <div className="flex items-baseline gap-2">
            <h1 className="m-0 text-[15px] font-semibold tracking-tight">{t.outlineHeading}</h1>
            <span className="text-[12px]" style={{ color: "var(--ink-muted)" }}>
              {outline.slides.length} {t.slidesUnit}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isGenerating && <DraftingStatusPill label={t.generatingDeck} />}
          <button
            type="button"
            onClick={addSlide}
            className="cir-btn-ghost"
            style={{ height: 34, padding: "0 12px", fontSize: 12 }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.addSlide}</span>
          </button>
          <button
            type="button"
            disabled={isGenerating}
            onClick={onConfirm}
            className="cir-btn cir-btn-sm"
            style={{ height: 34, padding: "0 16px" }}
          >
            <span>{isGenerating ? t.generatingDeck : t.confirmGenerate}</span>
            <CirArrowUpRight />
          </button>
        </div>
      </header>

      {/* Calm Unified Outline Sheet */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-7">
        <div className="mx-auto flex max-w-[820px] flex-col gap-5">
          {errorMessage && (
            <div
              className="rounded-2xl border px-4 py-3 text-xs"
              style={{
                background: "var(--surface-1)",
                borderColor: "var(--danger)",
                color: "var(--danger)",
              }}
            >
              {errorMessage}
            </div>
          )}

          {/* Cohesive Deck Outline Paper */}
          <div className="cir-card overflow-visible" style={{ borderRadius: 20 }}>
            {/* Title & Storyline Header */}
            <div className="border-b px-6 py-5" style={{ borderColor: "var(--border-subtle)" }}>
              <input
                value={outline.title}
                onChange={(e) => onChange({ ...outline, title: e.target.value })}
                className="w-full bg-transparent text-[20px] font-semibold tracking-tight outline-none"
                aria-label={isEn ? "Presentation title" : "演示文稿主标题"}
              />
              {(outline.narrativeArc || outline.subtitle) && (
                <p
                  className="mt-1.5 mb-0 text-[13px] leading-relaxed"
                  style={{ color: "var(--ink-muted)" }}
                >
                  {outline.narrativeArc || outline.subtitle}
                </p>
              )}
              {outline.artDirection && (
                <div
                  className="mt-3 flex flex-wrap items-center gap-2.5 rounded-xl border px-3 py-2 text-[11.5px]"
                  style={{
                    background: "var(--surface-0)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span className="flex items-center gap-1" aria-hidden="true">
                    {[
                      outline.artDirection.bg,
                      outline.artDirection.surface,
                      outline.artDirection.ink,
                      outline.artDirection.accent,
                    ].map((hex, i) => (
                      <span
                        key={i}
                        className="h-3.5 w-3.5 rounded-full border"
                        style={{ background: hex, borderColor: "rgba(0,0,0,0.14)" }}
                      />
                    ))}
                  </span>
                  <span className="font-semibold" style={{ color: "var(--ink-primary)" }}>
                    {isEn ? "AI Art Direction:" : "AI 原创视觉定调："}
                    {outline.artDirection.styleName}
                  </span>
                  {outline.artDirection.visualBrief && (
                    <span className="truncate" style={{ color: "var(--ink-muted)" }}>
                      · {outline.artDirection.visualBrief}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Clean Slide Rows with Visual Miniature Layout Previews */}
            <div>
              {outline.slides.map((s, idx) => (
                <div
                  key={idx}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragIdx !== null && dragIdx !== idx) setDropIdx(idx);
                  }}
                  onDragLeave={() => {
                    if (dropIdx === idx) setDropIdx(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIdx !== null) reorderSlide(dragIdx, idx);
                    setDragIdx(null);
                    setDropIdx(null);
                  }}
                  onDragEnd={() => {
                    setDragIdx(null);
                    setDropIdx(null);
                  }}
                  className={`group relative flex items-center gap-4 px-5 py-3.5 transition hover:bg-black/[0.018] ${idx > 0 ? "border-t" : ""}`}
                  style={{
                    borderColor: "var(--border-subtle)",
                    opacity: dragIdx === idx ? 0.45 : 1,
                    boxShadow: dropIdx === idx ? "inset 0 2px 0 0 var(--signal)" : undefined,
                  }}
                >
                  {/* Subtle Drag Handle + Page Number */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    <GripVertical
                      className="h-3.5 w-3.5 cursor-grab opacity-25 transition group-hover:opacity-65"
                      aria-hidden="true"
                    />
                    <span
                      className="w-5 text-center text-[11.5px] font-semibold tabular-nums"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                  </div>

                  {/* Clickable Visual Miniature Layout Preview (Zero opaque jargon!) */}
                  <div className="relative shrink-0" ref={openPickerIdx === idx ? pickerRef : undefined}>
                    <button
                      type="button"
                      onClick={() => setOpenPickerIdx((cur) => (cur === idx ? null : idx))}
                      className="group/thumb flex w-[76px] cursor-pointer flex-col items-center gap-1 rounded-xl border-0 bg-transparent p-0 transition hover:scale-[1.03]"
                      title={isEn ? "Click to change slide layout visually" : "点击可视化切换本页排版样式"}
                    >
                      <span className="block aspect-[16/10] w-full overflow-hidden rounded-[6px] shadow-xs">
                        <LayoutMiniThumb layout={s.layout} active={openPickerIdx === idx} />
                      </span>
                      <span
                        className="text-[10px] font-medium"
                        style={{ color: openPickerIdx === idx ? "var(--signal)" : "var(--ink-muted)" }}
                      >
                        {PLAIN_LAYOUT_NAMES[locale][s.layout]}
                      </span>
                    </button>

                    {/* Visual 3x3 Graphic Layout Picker Popover */}
                    {openPickerIdx === idx && (
                      <div
                        className="cir-popover absolute left-0 top-14 z-50 w-[280px] rounded-2xl border p-2.5"
                        style={{
                          background: "var(--surface-1)",
                          borderColor: "var(--border-subtle)",
                          boxShadow: "var(--shadow-composer)",
                        }}
                      >
                        <div className="grid grid-cols-3 gap-2">
                          {ALL_LAYOUTS.map((l) => {
                            const selected = s.layout === l;
                            return (
                              <button
                                key={l}
                                type="button"
                                onClick={() => {
                                  updateSlide(idx, { layout: l, includeChart: l === "chart" });
                                  setOpenPickerIdx(null);
                                }}
                                className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border p-1.5 transition hover:border-[var(--signal)]"
                                style={{
                                  borderColor: selected ? "var(--signal)" : "var(--border-subtle)",
                                  background: selected ? "var(--signal-soft)" : "var(--surface-0)",
                                }}
                              >
                                <span className="block aspect-[16/10] w-full overflow-hidden rounded-[4px]">
                                  <LayoutMiniThumb layout={l} active={selected} />
                                </span>
                                <span
                                  className="text-[10.5px] font-medium"
                                  style={{ color: selected ? "var(--signal)" : "var(--ink-secondary)" }}
                                >
                                  {PLAIN_LAYOUT_NAMES[locale][l]}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Direct Editable Title + Brief Supporting Point */}
                  <div className="min-w-0 flex-1">
                    <input
                      value={s.title}
                      onChange={(e) => updateSlide(idx, { title: e.target.value })}
                      className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-[14.5px] font-semibold tracking-tight outline-none focus:border-[var(--signal)]"
                    />
                    <input
                      value={s.summary}
                      onChange={(e) => updateSlide(idx, { summary: e.target.value })}
                      placeholder={isEn ? "Key supporting point (optional)…" : "补充本页要点（可选）…"}
                      className="mt-0.5 w-full rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-[12.5px] outline-none focus:border-[var(--signal)]"
                      style={{ color: "var(--ink-muted)" }}
                    />
                    {s.citationIds.length > 0 && (
                      <div className="mt-1 flex gap-1.5 px-1.5">
                        {s.citationIds.map((cid) => (
                          <span
                            key={cid}
                            className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                            style={{ background: "var(--signal-soft)", color: "var(--signal)" }}
                          >
                            [{cid}]
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quiet Hover-Only Reorder & Delete Actions (Zero resting clutter!) */}
                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                    <button
                      type="button"
                      onClick={() => reorderSlide(idx, idx - 1)}
                      disabled={idx === 0}
                      className="cir-hover-row cursor-pointer rounded-full p-1.5 opacity-70 hover:opacity-100 disabled:opacity-20"
                      title={isEn ? "Move up" : "上移"}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => reorderSlide(idx, idx + 1)}
                      disabled={idx === outline.slides.length - 1}
                      className="cir-hover-row cursor-pointer rounded-full p-1.5 opacity-70 hover:opacity-100 disabled:opacity-20"
                      title={isEn ? "Move down" : "下移"}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSlide(idx)}
                      disabled={outline.slides.length <= 2}
                      className="cir-hover-row cursor-pointer rounded-full p-1.5 opacity-70 hover:text-red-500 hover:opacity-100 disabled:opacity-20"
                      title={isEn ? "Remove slide" : "删除"}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pb-4 text-center text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
            {isEn
              ? "Drag any row to reorder · Click any thumbnail to switch layout visually"
              : "支持拖拽调整顺序 · 点击左侧小图可直观切换每页版式"}
          </div>
        </div>
      </div>
    </div>
  );
};
