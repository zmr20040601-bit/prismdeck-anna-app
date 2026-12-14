import React from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Sparkles, Trash2 } from "lucide-react";
import { ALL_LAYOUTS, type DeckOutline, type LayoutType } from "../../domain/schema/deck";
import { LAYOUT_LABELS, getStrings, type UiLocale } from "../i18n/strings";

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
  step1Cu,
  isGenerating,
  errorMessage,
  onChange,
  onBack,
  onConfirm,
}) => {
  const t = getStrings(locale);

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
          title: locale === "en" ? "New claim-first takeaway" : "新增核心结论页",
          summary: "",
          includeChart: false,
          citationIds: [],
        },
      ],
    });
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 px-6 py-7">
      <div className="flex items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="mb-1 inline-flex cursor-pointer items-center gap-1 text-xs hover:underline"
            style={{ color: "var(--ink-muted)" }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.backHome}
          </button>
          <h1 className="m-0 text-lg font-bold">{t.outlineHeading}</h1>
          <p className="mt-0.5 text-xs" style={{ color: "var(--ink-muted)" }}>
            {t.outlineSub}
          </p>
        </div>

        <div
          className="rounded-full border px-3 py-1 text-xs"
          style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
        >
          Step 1: <strong>{step1Cu} CU</strong>
        </div>
      </div>

      {/* Narrative Arc & Deck Title */}
      <div
        className="rounded-xl border p-4"
        style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
      >
        <input
          value={outline.title}
          onChange={(e) => onChange({ ...outline, title: e.target.value })}
          className="w-full bg-transparent text-base font-bold outline-none"
        />
        <div className="mt-2 flex items-start gap-2 text-xs" style={{ color: "var(--ink-secondary)" }}>
          <span className="shrink-0 font-semibold" style={{ color: "var(--brand)" }}>
            {t.narrativeArc}:
          </span>
          <span>{outline.narrativeArc || outline.subtitle}</span>
        </div>
      </div>

      {/* Editable Slide Cards */}
      <div className="flex flex-col gap-2.5">
        {outline.slides.map((s, idx) => (
          <div
            key={idx}
            className="flex flex-wrap items-start gap-3 rounded-xl border p-3.5"
            style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
          >
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold"
              style={{ background: "var(--surface-2)", color: "var(--ink-secondary)" }}
            >
              {idx + 1}
            </span>

            <div className="min-w-[240px] flex-1">
              <input
                value={s.title}
                onChange={(e) => updateSlide(idx, { title: e.target.value })}
                className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-sm font-semibold outline-none focus:border-blue-500"
              />
              <input
                value={s.summary}
                onChange={(e) => updateSlide(idx, { summary: e.target.value })}
                placeholder="Key evidence / talking points…"
                className="mt-1 w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-xs outline-none focus:border-blue-500"
                style={{ color: "var(--ink-muted)" }}
              />
              {s.citationIds.length > 0 && (
                <div className="mt-1 flex gap-1">
                  {s.citationIds.map((cid) => (
                    <span
                      key={cid}
                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{ background: "var(--brand-soft)", color: "var(--brand)" }}
                    >
                      [{cid}]
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <select
                value={s.layout}
                onChange={(e) =>
                  updateSlide(idx, {
                    layout: e.target.value as LayoutType,
                    includeChart: e.target.value === "chart",
                  })
                }
                className="rounded-lg border px-2 py-1 text-xs"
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
                className="rounded p-1.5 opacity-70 hover:opacity-100 disabled:opacity-25"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveSlide(idx, 1)}
                disabled={idx === outline.slides.length - 1}
                className="rounded p-1.5 opacity-70 hover:opacity-100 disabled:opacity-25"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => removeSlide(idx)}
                disabled={outline.slides.length <= 2}
                className="rounded p-1.5 opacity-70 hover:opacity-100 disabled:opacity-25"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {errorMessage && (
        <div
          className="rounded-xl border px-4 py-2.5 text-xs"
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
        <button
          type="button"
          onClick={addSlide}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition hover:opacity-90"
          style={{ background: "var(--surface-1)", borderColor: "var(--border-strong)" }}
        >
          <Plus className="h-3.5 w-3.5" />
          {t.addSlide}
        </button>

        <button
          type="button"
          disabled={isGenerating}
          onClick={onConfirm}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition disabled:opacity-50"
          style={{ background: "var(--brand)" }}
        >
          <Sparkles className="h-4 w-4" />
          {isGenerating ? t.generatingDeck : t.confirmGenerate}
        </button>
      </div>
    </div>
  );
};
