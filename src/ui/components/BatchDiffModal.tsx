import React, { useState } from "react";
import { Check, X } from "lucide-react";
import type { SlideDiff } from "../../domain/diff/diff";
import type { DensityMode, ThemeConfig } from "../../domain/schema/deck";
import type { UiLocale } from "../i18n/strings";
import { SlideCanvas } from "./SlideCanvas";

interface BatchDiffModalProps {
  locale: UiLocale;
  diffs: SlideDiff[];
  theme: ThemeConfig;
  density: DensityMode;
  onApply: (acceptedIds: Set<string>) => void;
  onClose: () => void;
}

export const BatchDiffModal: React.FC<BatchDiffModalProps> = ({
  locale,
  diffs,
  theme,
  density,
  onApply,
  onClose,
}) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(diffs.map((d) => d.slideId)),
  );

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ background: "var(--surface-1)", borderColor: "var(--border-strong)" }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div>
            <h2 className="m-0 text-sm font-bold">
              {locale === "en"
                ? `Review Batch Revisions (${diffs.length} slides changed)`
                : `审阅批量改稿结果（共 ${diffs.length} 页有改动）`}
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--ink-muted)" }}>
              {locale === "en"
                ? "Uncheck any slide you want to keep unchanged before applying."
                : "可逐页勾选采纳或保留原稿，确认后一次性应用（支持 Undo 撤销）。"}
            </p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded p-1.5 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          {diffs.map((diff) => {
            const accepted = selectedIds.has(diff.slideId);
            return (
              <div
                key={diff.slideId}
                className="rounded-xl border p-4"
                style={{
                  background: "var(--surface-0)",
                  borderColor: accepted ? "var(--brand)" : "var(--border-subtle)",
                }}
              >
                <div className="mb-3 flex items-center justify-between">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={accepted}
                      onChange={() => toggle(diff.slideId)}
                      className="h-4 w-4 accent-blue-600"
                    />
                    <span>
                      Slide {diff.slideIndex + 1} · {diff.changes.map((c) => c.field).join(", ")}
                    </span>
                  </label>
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                    style={{
                      background: accepted ? "var(--brand-soft)" : "var(--surface-2)",
                      color: accepted ? "var(--brand)" : "var(--ink-muted)",
                    }}
                  >
                    {accepted
                      ? locale === "en"
                        ? "Will Apply"
                        : "将采纳"
                      : locale === "en"
                        ? "Keep Original"
                        : "保留原稿"}
                  </span>
                </div>

                {/* Side-by-side visual mini previews */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <div className="mb-1 text-[11px] font-medium" style={{ color: "var(--danger)" }}>
                      {locale === "en" ? "Before" : "修改前"}
                    </div>
                    <SlideCanvas
                      slide={diff.before}
                      theme={theme}
                      density={density}
                      slideNumber={diff.slideIndex + 1}
                      interactive={false}
                    />
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-medium" style={{ color: "var(--ok)" }}>
                      {locale === "en" ? "After (AI Revised)" : "修改后（AI 建议）"}
                    </div>
                    <SlideCanvas
                      slide={diff.after}
                      theme={theme}
                      density={density}
                      slideNumber={diff.slideIndex + 1}
                      interactive={false}
                    />
                  </div>
                </div>

                {/* Field diff summary */}
                <div className="mt-3 flex flex-col gap-1.5 text-xs">
                  {diff.changes.slice(0, 4).map((ch) => (
                    <div
                      key={ch.field}
                      className="rounded-lg border p-2 text-[11px]"
                      style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                    >
                      <div className="font-semibold uppercase opacity-70">{ch.field}</div>
                      {ch.before && (
                        <div className="mt-0.5 line-through opacity-65" style={{ color: "var(--danger)" }}>
                          {ch.before.slice(0, 200)}
                        </div>
                      )}
                      <div className="mt-0.5" style={{ color: "var(--ok)" }}>
                        {ch.after.slice(0, 240)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div
          className="flex items-center justify-end gap-2 border-t px-5 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border px-4 py-2 text-xs font-medium"
            style={{ borderColor: "var(--border-strong)" }}
          >
            {locale === "en" ? "Cancel" : "取消"}
          </button>
          <button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={() => onApply(selectedIds)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-45"
            style={{ background: "var(--brand)" }}
          >
            <Check className="h-3.5 w-3.5" />
            {locale === "en"
              ? `Apply ${selectedIds.size} Slide(s)`
              : `采纳选中的 ${selectedIds.size} 页修改`}
          </button>
        </div>
      </div>
    </div>
  );
};
