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
  const isEn = locale === "en";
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div
        className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-[22px] border"
        style={{
          background: "var(--surface-1)",
          borderColor: "var(--border-subtle)",
          boxShadow: "var(--shadow-composer)",
        }}
      >
        <div
          className="flex items-center justify-between border-b px-6 py-4"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div>
            <h2 className="m-0 text-[15px] font-semibold tracking-tight">
              {isEn
                ? `Review Revisions (${diffs.length} slide${diffs.length > 1 ? "s" : ""})`
                : `确认修改效果（共 ${diffs.length} 页）`}
            </h2>
            <p className="mt-0.5 mb-0 text-xs" style={{ color: "var(--ink-muted)" }}>
              {isEn
                ? "Uncheck any slide you prefer to keep unchanged. You can undo anytime after applying."
                : "勾选你想采纳的页面，取消勾选则保留原稿，应用后仍支持一键撤销。"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full p-1.5 opacity-65 transition hover:bg-black/5 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-6">
          {diffs.map((diff) => {
            const accepted = selectedIds.has(diff.slideId);
            return (
              <div
                key={diff.slideId}
                data-selected={accepted}
                className="cir-card p-4"
                style={{ background: "var(--surface-0)" }}
              >
                <div className="mb-3 flex items-center justify-between">
                  <label className="cir-check text-[13px] font-semibold">
                    <input
                      type="checkbox"
                      checked={accepted}
                      onChange={() => toggle(diff.slideId)}
                    />
                    <span className="cir-check__box" aria-hidden="true" />
                    <span>
                      {isEn ? `Slide ${diff.slideIndex + 1}` : `第 ${diff.slideIndex + 1} 页`} ·{" "}
                      {diff.changes.map((c) => c.field).join(", ")}
                    </span>
                  </label>
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                    style={{
                      background: accepted ? "var(--signal-soft)" : "var(--surface-2)",
                      color: accepted ? "var(--signal)" : "var(--ink-muted)",
                    }}
                  >
                    {accepted
                      ? isEn
                        ? "Will Apply"
                        : "采纳新版本"
                      : isEn
                        ? "Keep Original"
                        : "保留原稿"}
                  </span>
                </div>

                {/* Side-by-side visual mini previews */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <div className="mb-1.5 text-[11px] font-medium" style={{ color: "var(--ink-muted)" }}>
                      {isEn ? "Before" : "修改前"}
                    </div>
                    <div className="overflow-hidden rounded-xl">
                      <SlideCanvas
                        slide={diff.before}
                        theme={theme}
                        density={density}
                        slideNumber={diff.slideIndex + 1}
                        interactive={false}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 text-[11px] font-medium" style={{ color: "var(--ok)" }}>
                      {isEn ? "After" : "修改后"}
                    </div>
                    <div className="overflow-hidden rounded-xl">
                      <SlideCanvas
                        slide={diff.after}
                        theme={theme}
                        density={density}
                        slideNumber={diff.slideIndex + 1}
                        interactive={false}
                      />
                    </div>
                  </div>
                </div>

                {/* Field diff summary */}
                <div className="mt-3 flex flex-col gap-1.5 text-xs">
                  {diff.changes.slice(0, 4).map((ch) => (
                    <div
                      key={ch.field}
                      className="rounded-xl border p-2.5 text-[11.5px]"
                      style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                    >
                      <div className="font-semibold uppercase opacity-60">{ch.field}</div>
                      {ch.before && (
                        <div className="mt-0.5 line-through opacity-60" style={{ color: "var(--danger)" }}>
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
          className="flex items-center justify-end gap-2.5 border-t px-6 py-3.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button type="button" onClick={onClose} className="cir-btn-ghost">
            <span>{isEn ? "Cancel" : "取消"}</span>
          </button>
          <button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={() => onApply(selectedIds)}
            className="cir-btn cir-btn-sm"
          >
            <Check className="h-3.5 w-3.5" />
            <span>
              {isEn
                ? `Apply ${selectedIds.size} Slide${selectedIds.size > 1 ? "s" : ""}`
                : `采纳选中的 ${selectedIds.size} 页`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
