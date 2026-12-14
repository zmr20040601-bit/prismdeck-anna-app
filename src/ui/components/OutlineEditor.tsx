import React from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from "lucide-react";
import { ALL_LAYOUTS, type DeckOutline, type LayoutType } from "../../domain/schema/deck";
import { LAYOUT_LABELS, getStrings, type UiLocale } from "../i18n/strings";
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

  const updateSlide = (idx: number, patch: Partial<DeckOutline["slides"][number]>) => {
    const nextSlides = outline.slides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChange({ ...outline, slides: nextSlides });
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= outline.slides.length) return;
    const copy = [...outline.slides];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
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
    <div className="mx-auto flex max-w-4xl flex-col gap-5 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="cir-btn-ghost mb-3"
            style={{ height: 32, padding: "0 12px" }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t.backHome}</span>
          </button>
          <h1 className="m-0 text-xl font-semibold tracking-tight">{t.outlineHeading}</h1>
          <p className="mt-1 mb-0 text-[13px]" style={{ color: "var(--ink-muted)" }}>
            {t.outlineSub}
          </p>
        </div>

        {isGenerating && <DraftingStatusPill label={t.generatingDeck} />}
      </div>

      {/* Narrative Arc & Deck Title */}
      <div className="cir-card p-5">
        <input
          value={outline.title}
          onChange={(e) => onChange({ ...outline, title: e.target.value })}
          className="w-full bg-transparent text-[17px] font-semibold tracking-tight outline-none"
        />
        <div
          className="mt-2 flex items-start gap-2 text-[12.5px] leading-relaxed"
          style={{ color: "var(--ink-secondary)" }}
        >
          <span className="shrink-0 font-semibold" style={{ color: "var(--signal)" }}>
            {t.narrativeArc}：
          </span>
          <span>{outline.narrativeArc || outline.subtitle}</span>
        </div>
      </div>

      {/* Editable Slide Cards */}
      <div className="flex flex-col gap-2.5">
        {outline.slides.map((s, idx) => (
          <div key={idx} className="cir-card flex flex-wrap items-start gap-3.5 p-4">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
              style={{ background: "var(--surface-2)", color: "var(--ink-primary)" }}
            >
              {idx + 1}
            </span>

            <div className="min-w-[240px] flex-1">
              <input
                value={s.title}
                onChange={(e) => updateSlide(idx, { title: e.target.value })}
                className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-[14px] font-semibold outline-none focus:border-[var(--signal)]"
              />
              <input
                value={s.summary}
                onChange={(e) => updateSlide(idx, { summary: e.target.value })}
                placeholder={isEn ? "Key points or supporting data…" : "本页关键论据或数据要点…"}
                className="mt-1 w-full rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-[12.5px] outline-none focus:border-[var(--signal)]"
                style={{ color: "var(--ink-muted)" }}
              />
              {s.citationIds.length > 0 && (
                <div className="mt-1.5 flex gap-1.5 px-1.5">
                  {s.citationIds.map((cid) => (
                    <span
                      key={cid}
                      className="rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                      style={{ background: "var(--signal-soft)", color: "var(--signal)" }}
                    >
                      [{cid}]
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1">
              <select
                value={s.layout}
                onChange={(e) =>
                  updateSlide(idx, {
                    layout: e.target.value as LayoutType,
                    includeChart: e.target.value === "chart",
                  })
                }
                className="cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium outline-none"
                style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
              >
                {ALL_LAYOUTS.map((l) => (
                  <option key={l} value={l}>
                    {LAYOUT_LABELS[locale][l]}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => moveSlide(idx, -1)}
                disabled={idx === 0}
                className="cursor-pointer rounded-full p-1.5 opacity-65 transition hover:bg-black/5 hover:opacity-100 disabled:opacity-25"
                title={isEn ? "Move up" : "上移"}
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveSlide(idx, 1)}
                disabled={idx === outline.slides.length - 1}
                className="cursor-pointer rounded-full p-1.5 opacity-65 transition hover:bg-black/5 hover:opacity-100 disabled:opacity-25"
                title={isEn ? "Move down" : "下移"}
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => removeSlide(idx)}
                disabled={outline.slides.length <= 2}
                className="cursor-pointer rounded-full p-1.5 opacity-65 transition hover:bg-black/5 hover:text-red-500 hover:opacity-100 disabled:opacity-25"
                title={isEn ? "Remove slide" : "删除"}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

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

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button type="button" onClick={addSlide} className="cir-btn-ghost">
          <Plus className="h-3.5 w-3.5" />
          <span>{t.addSlide}</span>
        </button>

        <button
          type="button"
          disabled={isGenerating}
          onClick={onConfirm}
          className="cir-btn"
        >
          <span>{isGenerating ? t.generatingDeck : t.confirmGenerate}</span>
          <CirArrowUpRight />
        </button>
      </div>
    </div>
  );
};
