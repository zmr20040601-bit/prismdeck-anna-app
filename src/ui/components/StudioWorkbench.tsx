import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  ImagePlus,
  MessageSquarePlus,
  Palette,
  Play,
  Plus,
  Redo2,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
} from "lucide-react";
import {
  ALL_LAYOUTS,
  createEmptySlide,
  createId,
  estimateSpeakingSeconds,
  type AspectRatio,
  type ChartType,
  type CuLedgerEntry,
  type Deck,
  type DensityMode,
  type LayoutType,
  type SlideAST,
  type ThemeConfig,
} from "../../domain/schema/deck";
import { BUILT_IN_THEMES, buildBrandTheme } from "../../domain/theme/themes";
import { autoFixSlide, lintDeck } from "../../domain/linter/linter";
import type { QuickRefineAction } from "../../domain/prompts/prompts";
import {
  extractDominantHexFromImage,
  parseUploadedFile,
} from "../../adapters/fileParsers";
import type { CorsBlockedSlide } from "../../adapters/pptxExporter";
import {
  DENSITY_LABELS,
  LAYOUT_LABELS,
  getStrings,
  type UiLocale,
} from "../i18n/strings";
import { SlideCanvas } from "./SlideCanvas";

interface StudioWorkbenchProps {
  locale: UiLocale;
  deck: Deck;
  theme: ThemeConfig;
  activeSlideIndex: number;
  imagePreviewUrls: Record<string, string>;
  ledger: CuLedgerEntry[];
  totalSessionCu: number;
  remainingCu: number | null;
  saveStatus: "idle" | "saving" | "saved" | "error";
  canUndo: boolean;
  canRedo: boolean;
  isBusyAi: boolean;
  isExporting: boolean;
  hasTruncatedStream: boolean;
  errorMessage: string | null;
  exportCorsBlocked: CorsBlockedSlide[];
  onBackHome: () => void;
  onSelectSlide: (idx: number) => void;
  onMutateDeck: (updater: (prev: Deck) => Deck) => void;
  onUpdateSlide: (slideId: string, updater: (prev: SlideAST) => SlideAST) => void;
  onUndo: () => void;
  onRedo: () => void;
  onPresent: () => void;
  onOpenShare: () => void;
  onExportPptx: () => void;
  onExportPngZip: () => void;
  onExportPdf: () => void;
  onImportCorsImages: (slides: CorsBlockedSlide[]) => void;
  onOpenImagePicker: () => void;
  onRunBatchAnnotations: () => void;
  onQuickRefine: (action: QuickRefineAction) => void;
  onContinueStream: () => void;
}

export const StudioWorkbench: React.FC<StudioWorkbenchProps> = ({
  locale,
  deck,
  theme,
  activeSlideIndex,
  imagePreviewUrls,
  ledger,
  totalSessionCu,
  remainingCu,
  saveStatus,
  canUndo,
  canRedo,
  isBusyAi,
  isExporting,
  hasTruncatedStream,
  errorMessage,
  exportCorsBlocked,
  onBackHome,
  onSelectSlide,
  onMutateDeck,
  onUpdateSlide,
  onUndo,
  onRedo,
  onPresent,
  onOpenShare,
  onExportPptx,
  onExportPngZip,
  onExportPdf,
  onImportCorsImages,
  onOpenImagePicker,
  onRunBatchAnnotations,
  onQuickRefine,
  onContinueStream,
}) => {
  const t = getStrings(locale);
  const [rightTab, setRightTab] = useState<"layout" | "refine" | "design">("layout");
  const [annotationDraft, setAnnotationDraft] = useState("");
  const [showLedger, setShowLedger] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [notesOpen, setNotesOpen] = useState(true);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const pptxThemeInputRef = useRef<HTMLInputElement | null>(null);

  const safeIdx = Math.min(activeSlideIndex, Math.max(0, deck.slides.length - 1));
  const slide = deck.slides[safeIdx];

  const lintIssues = useMemo(() => lintDeck(deck, theme), [deck, theme]);
  const slideIssues = useMemo(
    () => lintIssues.filter((i) => i.slideId === slide?.id),
    [lintIssues, slide?.id],
  );
  const timing = useMemo(() => estimateSpeakingSeconds(deck.slides), [deck.slides]);

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
  };

  if (!slide) return null;

  const switchLayout = (nextLayout: LayoutType) => {
    onUpdateSlide(slide.id, (prev) => {
      const defaults = createEmptySlide(nextLayout, prev.id);
      return {
        ...defaults,
        ...prev,
        layout: nextLayout,
        bullets: prev.bullets?.length ? prev.bullets : defaults.bullets,
        leftTitle: prev.leftTitle || defaults.leftTitle,
        leftPoints: prev.leftPoints?.length ? prev.leftPoints : defaults.leftPoints,
        rightTitle: prev.rightTitle || defaults.rightTitle,
        rightPoints: prev.rightPoints?.length ? prev.rightPoints : defaults.rightPoints,
        metrics: prev.metrics?.length ? prev.metrics : defaults.metrics,
        steps: prev.steps?.length ? prev.steps : defaults.steps,
        chart: prev.chart ?? defaults.chart,
        table: prev.table ?? defaults.table,
      };
    });
  };

  const addSlideAfter = () => {
    const fresh = createEmptySlide("bullets");
    onMutateDeck((prev) => {
      const next = [...prev.slides];
      next.splice(safeIdx + 1, 0, fresh);
      return { ...prev, slides: next };
    });
    onSelectSlide(safeIdx + 1);
  };

  const duplicateSlide = () => {
    const copy: SlideAST = { ...structuredClone(slide), id: createId("slide") };
    onMutateDeck((prev) => {
      const next = [...prev.slides];
      next.splice(safeIdx + 1, 0, copy);
      return { ...prev, slides: next };
    });
    onSelectSlide(safeIdx + 1);
  };

  const deleteSlide = (idx: number) => {
    if (deck.slides.length <= 1) return;
    const removedId = deck.slides[idx].id;
    onMutateDeck((prev) => ({
      ...prev,
      slides: prev.slides.filter((_, i) => i !== idx),
      annotations: prev.annotations.filter((a) => a.slideId !== removedId),
    }));
    onSelectSlide(Math.max(0, idx - 1));
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= deck.slides.length) return;
    onMutateDeck((prev) => {
      const next = [...prev.slides];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, slides: next };
    });
    onSelectSlide(target);
  };

  const addAnnotation = () => {
    if (!annotationDraft.trim()) return;
    onMutateDeck((prev) => ({
      ...prev,
      annotations: [
        ...prev.annotations,
        {
          id: createId("ann"),
          slideId: slide.id,
          note: annotationDraft.trim(),
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    setAnnotationDraft("");
  };

  const handleLogoExtract = async (file: File | undefined) => {
    if (!file) return;
    const hex = await extractDominantHexFromImage(file);
    const custom = buildBrandTheme(hex, file.name.replace(/\.[^.]+$/, ""));
    onMutateDeck((prev) => ({ ...prev, customTheme: custom, themeId: custom.id }));
  };

  const handlePptxThemeExtract = async (file: File | undefined) => {
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const parsed = await parseUploadedFile({ name: file.name, bytes });
    if (parsed.extractedTheme) {
      onMutateDeck((prev) => ({
        ...prev,
        customTheme: parsed.extractedTheme,
        themeId: parsed.extractedTheme!.id,
      }));
    }
  };

  const updateChartValue = (seriesIdx: number, catIdx: number, val: number) => {
    onUpdateSlide(slide.id, (prev) => {
      if (!prev.chart) return prev;
      const series = prev.chart.series.map((s, si) =>
        si === seriesIdx
          ? {
              ...s,
              values: s.values.map((v, ci) => (ci === catIdx ? (Number.isFinite(val) ? val : 0) : v)),
            }
          : s,
      );
      return { ...prev, chart: { ...prev.chart, series } };
    });
  };

  const updateChartCategory = (catIdx: number, name: string) => {
    onUpdateSlide(slide.id, (prev) => {
      if (!prev.chart) return prev;
      return {
        ...prev,
        chart: {
          ...prev.chart,
          categories: prev.chart.categories.map((c, i) => (i === catIdx ? name : c)),
        },
      };
    });
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Top Studio Bar */}
      <header
        className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
        style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium transition hover:opacity-85"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.backHome}
          </button>

          <input
            value={deck.title}
            onChange={(e) => onMutateDeck((prev) => ({ ...prev, title: e.target.value }))}
            className="w-48 truncate rounded border border-transparent bg-transparent px-1.5 py-1 text-sm font-bold outline-none focus:border-blue-500 sm:w-64"
          />

          <span className="hidden text-[11px] sm:inline" style={{ color: "var(--ink-muted)" }}>
            {saveStatus === "saving" ? "Saving…" : saveStatus === "saved" ? "Saved" : ""}
          </span>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title={t.undo}
              className="cursor-pointer rounded p-1.5 opacity-75 hover:opacity-100 disabled:opacity-25"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title={t.redo}
              className="cursor-pointer rounded p-1.5 opacity-75 hover:opacity-100 disabled:opacity-25"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 16:9 / 9:16 Aspect Ratio quick switch (0 CU) */}
          <div
            className="inline-flex rounded-lg p-0.5 text-[11px]"
            style={{ background: "var(--surface-2)" }}
          >
            {(["16:9", "9:16"] as AspectRatio[]).map((r) => {
              const active = (deck.aspectRatio ?? "16:9") === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => onMutateDeck((prev) => ({ ...prev, aspectRatio: r }))}
                  className="cursor-pointer rounded-md px-2 py-0.5 font-semibold"
                  style={{
                    background: active ? "var(--surface-1)" : "transparent",
                    color: active ? "var(--brand)" : "var(--ink-muted)",
                  }}
                >
                  {r}
                </button>
              );
            })}
          </div>

          {/* Density quick switch (0 CU) */}
          <select
            value={deck.density}
            onChange={(e) =>
              onMutateDeck((prev) => ({ ...prev, density: e.target.value as DensityMode }))
            }
            className="rounded-lg border px-2 py-1 text-xs"
            style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
            title={t.density}
          >
            {Object.entries(DENSITY_LABELS[locale]).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          {/* Layout Health Badge */}
          <button
            type="button"
            onClick={() => setRightTab("design")}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
            style={{
              background: "var(--surface-0)",
              borderColor: lintIssues.length > 0 ? "var(--warn)" : "var(--ok)",
              color: lintIssues.length > 0 ? "var(--warn)" : "var(--ok)",
            }}
          >
            {lintIssues.length > 0 ? (
              <>
                <AlertTriangle className="h-3 w-3" />
                {lintIssues.length} {t.healthIssues}
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3 w-3" />
                {t.healthOk}
              </>
            )}
          </button>

          {/* CU Ledger Pill */}
          <button
            type="button"
            onClick={() => setShowLedger((v) => !v)}
            className="cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium"
            style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
          >
            {totalSessionCu} CU
            {remainingCu !== null ? ` / ${remainingCu}` : ""}
          </button>

          {/* Delivery Actions */}
          <button
            type="button"
            onClick={onPresent}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <Play className="h-3.5 w-3.5" />
            {t.present}
          </button>

          <button
            type="button"
            onClick={onOpenShare}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <Share2 className="h-3.5 w-3.5" />
            {t.share}
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => setShowExportMenu((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold text-white disabled:opacity-50"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Download className="h-3.5 w-3.5" />
              {isExporting ? t.exporting : locale === "en" ? "Export ▾" : "导出 ▾"}
            </button>
            {showExportMenu && (
              <div
                className="absolute right-0 top-9 z-40 w-52 overflow-hidden rounded-xl border py-1 text-xs shadow-xl"
                style={{ background: "var(--surface-1)", borderColor: "var(--border-strong)" }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    onExportPptx();
                  }}
                  className="flex w-full cursor-pointer flex-col px-3.5 py-2 text-left hover:bg-black/5"
                >
                  <span className="font-semibold">
                    {locale === "en" ? "PowerPoint (.pptx)" : "原生可编辑 PowerPoint (.pptx)"}
                  </span>
                  <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    {locale === "en" ? "Editable text, charts & notes" : "文字/图表/备注 1:1 可二次编辑"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    onExportPdf();
                  }}
                  className="flex w-full cursor-pointer flex-col px-3.5 py-2 text-left hover:bg-black/5"
                >
                  <span className="font-semibold">
                    {locale === "en" ? "Vector PDF (Print)" : "高清矢量 PDF（打印导出）"}
                  </span>
                  <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    {locale === "en" ? "Crisp vector text & SVG charts" : "矢量排版与 SVG 图表零失真"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    onExportPngZip();
                  }}
                  className="flex w-full cursor-pointer flex-col px-3.5 py-2 text-left hover:bg-black/5"
                >
                  <span className="font-semibold">
                    {locale === "en" ? "High-Res PNG Pack (.zip)" : "高清图片包 PNG (.zip)"}
                  </span>
                  <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    {locale === "en" ? "Ready for social & mobile sharing" : "适合微信/小红书/LinkedIn 传播"}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Expandable CU Ledger Popover */}
        {showLedger && (
          <div
            className="absolute right-4 top-12 z-40 w-80 rounded-xl border p-3 text-xs shadow-xl"
            style={{ background: "var(--surface-1)", borderColor: "var(--border-strong)" }}
          >
            <div className="mb-2 flex items-center justify-between font-semibold">
              <span>{t.cuSpent}: {totalSessionCu} CU</span>
              <button type="button" onClick={() => setShowLedger(false)} className="cursor-pointer opacity-60">✕</button>
            </div>
            {ledger.length === 0 ? (
              <div className="py-2 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                0 CU spent this session (editing, themes, charts & export are free).
              </div>
            ) : (
              <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto">
                {ledger.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded border px-2 py-1.5 text-[11px]"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                  >
                    <div>
                      <div className="font-semibold">{item.action}</div>
                      <div className="opacity-65">{item.model}</div>
                    </div>
                    <strong>{item.cu} CU</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main 3-Pane Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Slide Navigator */}
        <aside
          className="flex w-40 shrink-0 flex-col border-r lg:w-52"
          style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
        >
          <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
            {deck.slides.map((s, idx) => {
              const isSelected = idx === safeIdx;
              const annCount = deck.annotations.filter((a) => a.slideId === s.id).length;
              const hasErr = lintIssues.some((i) => i.slideId === s.id && i.severity === "error");
              return (
                <div
                  key={s.id}
                  onClick={() => onSelectSlide(idx)}
                  className="group cursor-pointer rounded-lg border p-1.5 transition"
                  style={{
                    background: isSelected ? "var(--brand-soft)" : "var(--surface-0)",
                    borderColor: isSelected ? "var(--brand)" : "var(--border-subtle)",
                  }}
                >
                  <div className="mb-1 flex items-center justify-between px-0.5 text-[10px]">
                    <span className="font-bold">
                      {String(idx + 1).padStart(2, "0")} · {LAYOUT_LABELS[locale][s.layout]}
                    </span>
                    <div className="flex items-center gap-1">
                      {annCount > 0 && (
                        <span className="rounded bg-blue-600 px-1 text-[9px] text-white">
                          {annCount}
                        </span>
                      )}
                      {hasErr && <AlertTriangle className="h-3 w-3 text-amber-500" />}
                    </div>
                  </div>
                  <div className="pointer-events-none">
                    <SlideCanvas
                      slide={s}
                      theme={theme}
                      density={deck.density}
                      aspectRatio={deck.aspectRatio}
                      slideNumber={idx + 1}
                      imageUrl={imagePreviewUrls[s.id]}
                      interactive={false}
                    />
                  </div>
                  <div className="mt-1 hidden items-center justify-end gap-1 group-hover:flex">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveSlide(idx, -1);
                      }}
                      className="rounded p-0.5 hover:bg-black/10"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveSlide(idx, 1);
                      }}
                      className="rounded p-0.5 hover:bg-black/10"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSlide(idx);
                      }}
                      className="rounded p-0.5 text-red-500 hover:bg-black/10"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div
            className="flex items-center gap-1.5 border-t p-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={addSlideAfter}
              className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-medium"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <Plus className="h-3.5 w-3.5" />
              {t.addSlide}
            </button>
            <button
              type="button"
              onClick={duplicateSlide}
              title="Duplicate slide"
              className="cursor-pointer rounded-lg border p-1.5"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </aside>

        {/* Center 16:9 Stage + Speaker Notes */}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-5">
            {hasTruncatedStream && (
              <div
                className="mb-3 flex w-full max-w-4xl items-center justify-between rounded-lg border px-3.5 py-2 text-xs"
                style={{ borderColor: "var(--warn)", background: "var(--surface-1)" }}
              >
                <span>
                  {locale === "en"
                    ? "Generation reached maxTokens early — continue remaining slides without re-generating completed ones."
                    : "流式生成触发输出上限，可续写剩余页面，不会重复消耗已完成页的额度。"}
                </span>
                <button
                  type="button"
                  disabled={isBusyAi}
                  onClick={onContinueStream}
                  className="cursor-pointer rounded-md px-3 py-1 font-semibold text-white"
                  style={{ background: "var(--brand)" }}
                >
                  {t.continueRemaining}
                </button>
              </div>
            )}

            {exportCorsBlocked.length > 0 && (
              <div
                className="mb-3 flex w-full max-w-4xl items-center justify-between rounded-lg border px-3.5 py-2 text-xs"
                style={{ borderColor: "var(--warn)", background: "var(--surface-1)" }}
              >
                <span>
                  {locale === "en"
                    ? `${exportCorsBlocked.length} external image URL(s) blocked by CORS during export.`
                    : `导出时有 ${exportCorsBlocked.length} 张外链图片被第三方 CORS 拦截未能嵌入。`}
                </span>
                <button
                  type="button"
                  onClick={() => onImportCorsImages(exportCorsBlocked)}
                  className="cursor-pointer rounded-md px-3 py-1 font-semibold text-white"
                  style={{ background: "var(--brand)" }}
                >
                  {locale === "en"
                    ? `Fetch via Anna (~${exportCorsBlocked.length} CU)`
                    : `托管到 Anna (~${exportCorsBlocked.length} CU)`}
                </button>
              </div>
            )}

            {errorMessage && (
              <div
                className="mb-3 w-full max-w-4xl rounded-lg border px-3.5 py-2 text-xs"
                style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
              >
                {errorMessage}
              </div>
            )}

            <div className="w-full max-w-4xl">
              <SlideCanvas
                slide={slide}
                theme={theme}
                density={deck.density}
                aspectRatio={deck.aspectRatio}
                slideNumber={safeIdx + 1}
                sources={deck.sources}
                imageUrl={imagePreviewUrls[slide.id]}
                onSlideChange={(updater) => onUpdateSlide(slide.id, updater)}
                onRequestImagePicker={onOpenImagePicker}
              />
            </div>
          </div>

          {/* Speaker Notes Drawer */}
          <div
            className="shrink-0 border-t px-5 py-2.5"
            style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
          >
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setNotesOpen((v) => !v)}
                className="cursor-pointer font-semibold"
              >
                {t.speakerNotes} {notesOpen ? "▾" : "▸"}
              </button>
              <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {t.estDuration}: ~{formatDuration(timing.perSlide[safeIdx] ?? 20)} · Total{" "}
                {formatDuration(timing.total)}
              </span>
            </div>
            {notesOpen && (
              <textarea
                rows={2}
                value={slide.speakerNotes}
                onChange={(e) =>
                  onUpdateSlide(slide.id, (prev) => ({
                    ...prev,
                    speakerNotes: e.target.value,
                  }))
                }
                placeholder="Speaker notes exported into PowerPoint notes…"
                className="w-full resize-none rounded-lg border px-3 py-1.5 text-xs outline-none"
                style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
              />
            )}
          </div>
        </main>

        {/* Right 3-Tab Inspector */}
        <aside
          className="flex w-68 shrink-0 flex-col border-l lg:w-80"
          style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
        >
          <div
            className="grid grid-cols-3 border-b text-xs"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {[
              { id: "layout", label: t.tabLayout },
              {
                id: "refine",
                label:
                  deck.annotations.length > 0
                    ? `${t.tabRefine} (${deck.annotations.length})`
                    : t.tabRefine,
              },
              { id: "design", label: t.tabDesign },
            ].map((tb) => {
              const active = rightTab === tb.id;
              return (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setRightTab(tb.id as typeof rightTab)}
                  className="cursor-pointer border-b-2 py-2.5 text-[11px] font-semibold transition"
                  style={{
                    borderColor: active ? "var(--brand)" : "transparent",
                    color: active ? "var(--brand)" : "var(--ink-muted)",
                  }}
                >
                  {tb.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
            {/* TAB 1: LAYOUT, CHART DATA & IMAGE */}
            {rightTab === "layout" && (
              <>
                <div>
                  <div className="mb-1.5 font-semibold">{t.tabLayout} (0 CU)</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ALL_LAYOUTS.map((l) => {
                      const sel = slide.layout === l;
                      return (
                        <button
                          key={l}
                          type="button"
                          onClick={() => switchLayout(l)}
                          className="cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-medium transition"
                          style={{
                            background: sel ? "var(--brand-soft)" : "var(--surface-0)",
                            borderColor: sel ? "var(--brand)" : "var(--border-subtle)",
                            color: sel ? "var(--brand)" : "var(--ink-primary)",
                          }}
                        >
                          {LAYOUT_LABELS[locale][l]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Image button (for cover or image-split or any slide) */}
                {(slide.layout === "image-split" || slide.layout === "cover") && (
                  <button
                    type="button"
                    onClick={onOpenImagePicker}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-semibold transition hover:opacity-90"
                    style={{
                      background: "var(--surface-0)",
                      borderColor: "var(--border-strong)",
                    }}
                  >
                    <ImagePlus className="h-4 w-4" style={{ color: "var(--brand)" }} />
                    {t.imageManage}
                  </button>
                )}

                {/* Native Chart Data Editor */}
                {slide.layout === "chart" && slide.chart && (
                  <div
                    className="space-y-2.5 rounded-xl border p-3"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                  >
                    <div className="font-semibold">{t.chartDataEditor}</div>
                    <div className="flex gap-1.5">
                      {(["bar", "line", "doughnut"] as ChartType[]).map((ct) => (
                        <button
                          key={ct}
                          type="button"
                          onClick={() =>
                            onUpdateSlide(slide.id, (prev) =>
                              prev.chart ? { ...prev, chart: { ...prev.chart, type: ct } } : prev,
                            )
                          }
                          className="flex-1 cursor-pointer rounded border py-1 text-[11px] capitalize"
                          style={{
                            borderColor:
                              slide.chart?.type === ct ? "var(--brand)" : "var(--border-subtle)",
                            background:
                              slide.chart?.type === ct ? "var(--brand-soft)" : "transparent",
                          }}
                        >
                          {ct}
                        </button>
                      ))}
                    </div>

                    <input
                      value={slide.chart.title}
                      onChange={(e) =>
                        onUpdateSlide(slide.id, (prev) =>
                          prev.chart
                            ? { ...prev, chart: { ...prev.chart, title: e.target.value } }
                            : prev,
                        )
                      }
                      className="w-full rounded border px-2 py-1 text-xs"
                      style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                    />

                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-[11px]">
                        <thead>
                          <tr>
                            <th className="p-1 text-left opacity-70">Label</th>
                            {slide.chart.series.map((s, si) => (
                              <th key={si} className="p-1 text-left opacity-70">
                                {s.name}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {slide.chart.categories.map((cat, ci) => (
                            <tr key={ci}>
                              <td className="p-0.5">
                                <input
                                  value={cat}
                                  onChange={(e) => updateChartCategory(ci, e.target.value)}
                                  className="w-16 rounded border px-1 py-0.5"
                                  style={{
                                    background: "var(--surface-1)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                />
                              </td>
                              {slide.chart!.series.map((ser, si) => (
                                <td key={si} className="p-0.5">
                                  <input
                                    type="number"
                                    value={ser.values[ci] ?? 0}
                                    onChange={(e) =>
                                      updateChartValue(si, ci, Number(e.target.value))
                                    }
                                    className="w-14 rounded border px-1 py-0.5"
                                    style={{
                                      background: "var(--surface-1)",
                                      borderColor: "var(--border-subtle)",
                                    }}
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Quick Citation Toggle for this slide */}
                {deck.sources.length > 0 && (
                  <div
                    className="space-y-1.5 rounded-xl border p-3"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                  >
                    <div className="font-semibold">
                      {locale === "en" ? "Slide Citations" : "本页关联出处"}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {deck.sources.map((src) => {
                        const linked = slide.citationIds.includes(src.id);
                        return (
                          <button
                            key={src.id}
                            type="button"
                            onClick={() =>
                              onUpdateSlide(slide.id, (prev) => ({
                                ...prev,
                                citationIds: linked
                                  ? prev.citationIds.filter((c) => c !== src.id)
                                  : [...prev.citationIds, src.id],
                              }))
                            }
                            className="cursor-pointer rounded border px-2 py-0.5 text-[11px] font-medium"
                            style={{
                              background: linked ? "var(--brand-soft)" : "transparent",
                              borderColor: linked ? "var(--brand)" : "var(--border-subtle)",
                              color: linked ? "var(--brand)" : "var(--ink-muted)",
                            }}
                          >
                            [{src.id}]
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* TAB 2: CROSS-SLIDE BATCH ANNOTATIONS & QUICK REFINE */}
            {rightTab === "refine" && (
              <>
                <div
                  className="space-y-2.5 rounded-xl border p-3"
                  style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <MessageSquarePlus className="h-4 w-4" style={{ color: "var(--brand)" }} />
                    <span>
                      {locale === "en"
                        ? `Pin Note on Slide ${safeIdx + 1}`
                        : `给第 ${safeIdx + 1} 页添加批注`}
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    value={annotationDraft}
                    onChange={(e) => setAnnotationDraft(e.target.value)}
                    placeholder={t.addAnnotationPlaceholder}
                    className="w-full resize-none rounded-lg border p-2 text-xs outline-none"
                    style={{ background: "var(--surface-1)", borderColor: "var(--border-strong)" }}
                  />
                  <button
                    type="button"
                    disabled={!annotationDraft.trim()}
                    onClick={addAnnotation}
                    className="w-full cursor-pointer rounded-lg border py-1.5 font-semibold disabled:opacity-40"
                    style={{ borderColor: "var(--brand)", color: "var(--brand)" }}
                  >
                    {t.addAnnotationBtn}
                  </button>
                </div>

                {/* Queued Annotations Across All Slides */}
                {deck.annotations.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-semibold">
                      {locale === "en"
                        ? `Annotation Queue (${deck.annotations.length})`
                        : `待批改队列（${deck.annotations.length} 条）`}
                    </div>
                    {deck.annotations.map((ann) => {
                      const idx = deck.slides.findIndex((s) => s.id === ann.slideId);
                      return (
                        <div
                          key={ann.id}
                          className="flex items-start justify-between gap-2 rounded-lg border p-2 text-[11px]"
                          style={{
                            background: "var(--surface-0)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => idx >= 0 && onSelectSlide(idx)}
                            className="cursor-pointer text-left"
                          >
                            <span className="font-bold" style={{ color: "var(--brand)" }}>
                              Slide {idx + 1}:
                            </span>{" "}
                            {ann.note}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onMutateDeck((prev) => ({
                                ...prev,
                                annotations: prev.annotations.filter((a) => a.id !== ann.id),
                              }))
                            }
                            className="cursor-pointer opacity-60 hover:opacity-100"
                          >
                            ✕
                          </button>
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      disabled={isBusyAi}
                      onClick={onRunBatchAnnotations}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 font-semibold text-white disabled:opacity-50"
                      style={{ background: "var(--brand)" }}
                    >
                      <Sparkles className="h-4 w-4" />
                      {isBusyAi
                        ? "..."
                        : `${t.applyBatchBtn} (${deck.annotations.length})`}
                    </button>
                    <p className="m-0 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      {t.applyBatchSub}
                    </p>
                  </div>
                )}

                {/* Quick Single-Slide Refine */}
                <div className="border-t pt-3" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="mb-2 flex items-center gap-1.5 font-semibold">
                    <Wand2 className="h-3.5 w-3.5" style={{ color: "var(--brand)" }} />
                    <span>{t.quickRefine}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ["concise", t.refineConcise],
                        ["expand", t.refineExpand],
                        ["executive", t.refineExecutive],
                        ["takeaway", t.refineTakeaway],
                      ] as Array<[QuickRefineAction, string]>
                    ).map(([action, label]) => (
                      <button
                        key={action}
                        type="button"
                        disabled={isBusyAi}
                        onClick={() => onQuickRefine(action)}
                        className="cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition hover:opacity-85 disabled:opacity-45"
                        style={{
                          background: "var(--surface-0)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* TAB 3: THEME, BRAND EXTRACTOR & LIVE LINTER */}
            {rightTab === "design" && (
              <>
                <div>
                  <div className="mb-2 flex items-center gap-1.5 font-semibold">
                    <Palette className="h-3.5 w-3.5" style={{ color: "var(--brand)" }} />
                    <span>{t.themeLabel} (0 CU)</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      ...BUILT_IN_THEMES,
                      ...(deck.customTheme ? [deck.customTheme] : []),
                    ].map((th) => {
                      const sel = th.id === deck.themeId;
                      return (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() =>
                            onMutateDeck((prev) => ({ ...prev, themeId: th.id }))
                          }
                          className="flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-left text-[11px]"
                          style={{
                            background: "var(--surface-0)",
                            borderColor: sel ? "var(--brand)" : "var(--border-subtle)",
                          }}
                        >
                          <span
                            className="flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                            style={{ background: th.bg, borderColor: th.border }}
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ background: th.accent }}
                            />
                          </span>
                          <span className="truncate">
                            {locale === "en" ? th.name : th.nameZh}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="cursor-pointer rounded-lg border py-1.5 text-[11px] font-medium"
                      style={{ borderColor: "var(--border-strong)" }}
                    >
                      {t.uploadLogo}
                    </button>
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleLogoExtract(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      onClick={() => pptxThemeInputRef.current?.click()}
                      className="cursor-pointer rounded-lg border py-1.5 text-[11px] font-medium"
                      style={{ borderColor: "var(--border-strong)" }}
                    >
                      {t.uploadPptxTheme}
                    </button>
                    <input
                      ref={pptxThemeInputRef}
                      type="file"
                      accept=".pptx,.potx"
                      className="hidden"
                      onChange={(e) => void handlePptxThemeExtract(e.target.files?.[0])}
                    />
                  </div>
                </div>

                {/* Live Slide Linter */}
                <div className="border-t pt-3" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="mb-2 flex items-center justify-between font-semibold">
                    <span>Slide Linter (0 CU)</span>
                    {slideIssues.some((i) => i.autoFixable) && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSlide(slide.id, (prev) => autoFixSlide(prev, deck.density))
                        }
                        className="cursor-pointer rounded px-2 py-0.5 text-[11px] font-semibold text-white"
                        style={{ background: "var(--brand)" }}
                      >
                        {t.autoFix}
                      </button>
                    )}
                  </div>
                  {lintIssues.length === 0 ? (
                    <div
                      className="rounded-lg border p-3 text-[11px]"
                      style={{ borderColor: "var(--ok)", color: "var(--ok)" }}
                    >
                      ✓ All slides pass overflow, density, and claim-title checks.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {lintIssues.map((issue, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onSelectSlide(issue.slideIndex)}
                          className="w-full cursor-pointer rounded-lg border p-2 text-left text-[11px]"
                          style={{
                            background: "var(--surface-0)",
                            borderColor:
                              issue.severity === "error" ? "var(--danger)" : "var(--warn)",
                          }}
                        >
                          <div className="font-semibold">
                            Slide {issue.slideIndex + 1} · {issue.code}
                          </div>
                          <div className="mt-0.5 opacity-80">{issue.detail}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
