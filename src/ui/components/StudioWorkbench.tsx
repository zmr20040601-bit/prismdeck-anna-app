import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ImagePlus,
  MessageSquarePlus,
  Play,
  Plus,
  Redo2,
  Share2,
  Trash2,
  Undo2,
  X,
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
import { CirArrowUpRight, DraftingStatusPill } from "./CirrusPrimitives";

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
  const isEn = locale === "en";
  const [rightTab, setRightTab] = useState<"layout" | "refine" | "design">("layout");
  const [annotationDraft, setAnnotationDraft] = useState("");
  const [showStatusPopover, setShowStatusPopover] = useState(false);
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

  const quickRefineItems: Array<{
    action: QuickRefineAction;
    title: string;
    desc: string;
  }> = [
    {
      action: "concise",
      title: t.refineConcise,
      desc: isEn ? "Trim wordy phrasing, keep key points" : "删减冗长句，保留核心论点",
    },
    {
      action: "expand",
      title: t.refineExpand,
      desc: isEn ? "Add concrete proof & examples" : "补充具体数据与案例支撑",
    },
    {
      action: "executive",
      title: t.refineExecutive,
      desc: isEn ? "Lead with decisive conclusions" : "结论前置，表达更利落",
    },
    {
      action: "takeaway",
      title: t.refineTakeaway,
      desc: isEn ? "Add a bottom summary bar" : "页底加一句行动总结条",
    },
  ];

  // Compact pagination numbers for Cirrus floating pill
  const paginationIndices = useMemo(() => {
    const total = deck.slides.length;
    if (total <= 7) return Array.from({ length: total }, (_, i) => i);
    const set = new Set<number>([0, total - 1, safeIdx]);
    if (safeIdx > 0) set.add(safeIdx - 1);
    if (safeIdx < total - 1) set.add(safeIdx + 1);
    return Array.from(set).sort((a, b) => a - b);
  }, [deck.slides.length, safeIdx]);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Calm, Decluttered Top Studio Bar */}
      <header
        className="relative flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2.5 text-xs"
        style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBackHome}
            className="cir-btn-ghost"
            style={{ height: 34, padding: "0 12px" }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t.backHome}</span>
          </button>

          <input
            value={deck.title}
            onChange={(e) => onMutateDeck((prev) => ({ ...prev, title: e.target.value }))}
            className="w-44 truncate rounded-lg border border-transparent bg-transparent px-2 py-1 text-[14px] font-semibold tracking-tight outline-none transition focus:border-[var(--signal)] sm:w-64"
            aria-label="Deck title"
          />

          <span className="hidden text-[11.5px] sm:inline" style={{ color: "var(--ink-muted)" }}>
            {saveStatus === "saving"
              ? isEn
                ? "Saving…"
                : "保存中…"
              : saveStatus === "saved"
                ? isEn
                  ? "Saved"
                  : "已保存"
                : ""}
          </span>

          <div className="flex items-center gap-0.5 pl-1">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title={t.undo}
              className="cursor-pointer rounded-full p-1.5 opacity-70 transition hover:bg-black/[0.05] hover:opacity-100 disabled:opacity-25"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title={t.redo}
              className="cursor-pointer rounded-full p-1.5 opacity-70 transition hover:bg-black/[0.05] hover:opacity-100 disabled:opacity-25"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isBusyAi && (
            <DraftingStatusPill label={isEn ? "Refining slides…" : "正在润色页面…"} />
          )}

          {/* Clean Cirrus Aspect Ratio Toggle */}
          <div className="cir-tabs" role="tablist" aria-label="Slide Ratio">
            {(["16:9", "9:16"] as AspectRatio[]).map((r) => {
              const active = (deck.aspectRatio ?? "16:9") === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-active={active}
                  onClick={() => onMutateDeck((prev) => ({ ...prev, aspectRatio: r }))}
                  className="cir-tab"
                  style={{ height: 26, padding: "0 10px", fontSize: 11.5 }}
                >
                  {r}
                </button>
              );
            })}
          </div>

          {/* Unified Health + Usage Pill */}
          <button
            type="button"
            onClick={() => {
              setShowExportMenu(false);
              setShowStatusPopover((v) => !v);
            }}
            className="cir-btn-ghost"
            style={{ height: 34, padding: "0 12px" }}
            title={isEn ? "Layout check & credit usage" : "排版状态与额度明细"}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: lintIssues.length > 0 ? "var(--warn)" : "var(--ok)" }}
            />
            <span>
              {lintIssues.length > 0
                ? `${lintIssues.length} ${t.healthIssues}`
                : t.healthOk}
            </span>
            <span style={{ color: "var(--border-strong)" }}>·</span>
            <span style={{ color: "var(--ink-muted)" }}>{totalSessionCu} CU</span>
          </button>

          {/* Delivery Group */}
          <button
            type="button"
            onClick={onPresent}
            className="cir-btn-ghost"
            style={{ height: 34, padding: "0 12px" }}
          >
            <Play className="h-3.5 w-3.5" />
            <span>{t.present}</span>
          </button>

          <button
            type="button"
            onClick={onOpenShare}
            className="cir-btn-ghost"
            style={{ height: 34, padding: "0 12px" }}
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>{t.share}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                setShowStatusPopover(false);
                setShowExportMenu((v) => !v);
              }}
              className="cir-btn cir-btn-sm"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isExporting ? t.exporting : isEn ? "Export" : "导出"}</span>
            </button>
            {showExportMenu && (
              <div
                className="cir-popover absolute right-0 top-10 z-40 w-60 overflow-hidden rounded-2xl border p-1.5 text-xs shadow-xl"
                style={{
                  background: "var(--surface-1)",
                  borderColor: "var(--border-subtle)",
                  boxShadow: "var(--shadow-composer)",
                  transformOrigin: "top right",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    onExportPptx();
                  }}
                  className="flex w-full cursor-pointer flex-col rounded-xl px-3 py-2.5 text-left transition hover:bg-black/[0.04]"
                >
                  <span className="font-semibold">
                    {isEn ? "PowerPoint (.pptx)" : "PowerPoint 文稿 (.pptx)"}
                  </span>
                  <span className="mt-0.5 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Fully editable text, native charts & speaker notes"
                      : "兼容 PowerPoint / WPS / Keynote，文字图表均可编辑"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    onExportPdf();
                  }}
                  className="flex w-full cursor-pointer flex-col rounded-xl px-3 py-2.5 text-left transition hover:bg-black/[0.04]"
                >
                  <span className="font-semibold">
                    {isEn ? "Vector PDF" : "高清矢量 PDF"}
                  </span>
                  <span className="mt-0.5 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn ? "Print-ready crisp typography & charts" : "高清矢量排版，适合打印与邮件附件"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    onExportPngZip();
                  }}
                  className="flex w-full cursor-pointer flex-col rounded-xl px-3 py-2.5 text-left transition hover:bg-black/[0.04]"
                >
                  <span className="font-semibold">
                    {isEn ? "PNG Image Pack (.zip)" : "逐页高清图片 (.zip)"}
                  </span>
                  <span className="mt-0.5 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn ? "High-res images for social & mobile" : "适合微信、小红书或移动端直接分享"}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Unified Health & Usage Popover */}
        {showStatusPopover && (
          <div
            className="cir-popover absolute right-4 top-13 z-40 w-80 rounded-2xl border p-4 text-xs"
            style={{
              background: "var(--surface-1)",
              borderColor: "var(--border-subtle)",
              boxShadow: "var(--shadow-composer)",
              transformOrigin: "top right",
            }}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[13px] font-semibold">
                {isEn ? "Deck Status & Usage" : "排版检查与额度明细"}
              </span>
              <button
                type="button"
                onClick={() => setShowStatusPopover(false)}
                className="cursor-pointer rounded-full p-1 opacity-60 hover:bg-black/5 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowStatusPopover(false);
                setRightTab("design");
              }}
              className="mb-3 flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-left transition hover:border-[var(--border-strong)]"
              style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
            >
              <span className="flex items-center gap-2 font-medium">
                {lintIssues.length > 0 ? (
                  <AlertTriangle className="h-3.5 w-3.5" style={{ color: "var(--warn)" }} />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" style={{ color: "var(--ok)" }} />
                )}
                {lintIssues.length > 0
                  ? isEn
                    ? `${lintIssues.length} layout suggestions`
                    : `发现 ${lintIssues.length} 项排版优化建议`
                  : isEn
                    ? "All slides pass layout checks"
                    : "所有页面排版密度与字号均正常"}
              </span>
              <span className="text-[11px]" style={{ color: "var(--signal)" }}>
                {isEn ? "View" : "查看"}
              </span>
            </button>

            <div className="mb-2 flex items-center justify-between text-[11.5px]">
              <span style={{ color: "var(--ink-muted)" }}>{t.cuSpent}</span>
              <strong>
                {totalSessionCu} CU
                {remainingCu !== null ? ` · ${t.cuRemaining} ${remainingCu}` : ""}
              </strong>
            </div>

            {ledger.length === 0 ? (
              <div
                className="rounded-xl px-3 py-2.5 text-[11.5px]"
                style={{ background: "var(--surface-0)", color: "var(--ink-muted)" }}
              >
                {isEn
                  ? "Manual editing, theme switches, charts, and exports never use credits."
                  : "手动编辑文字、图表、切换主题和导出均不消耗额度。"}
              </div>
            ) : (
              <div className="flex max-h-44 flex-col gap-1.5 overflow-y-auto">
                {ledger.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-[11px]"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                  >
                    <div>
                      <div className="font-medium">{item.action}</div>
                      <div className="opacity-60">{item.model}</div>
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
          className="flex w-44 shrink-0 flex-col border-r lg:w-52"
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
                  data-selected={isSelected}
                  className="cir-card group cursor-pointer p-1.5"
                  style={{ borderRadius: 12 }}
                >
                  <div className="mb-1 flex items-center justify-between px-1 text-[10.5px]">
                    <span
                      className="font-semibold"
                      style={{ color: isSelected ? "var(--signal)" : "var(--ink-muted)" }}
                    >
                      {String(idx + 1).padStart(2, "0")} · {LAYOUT_LABELS[locale][s.layout]}
                    </span>
                    <div className="flex items-center gap-1">
                      {annCount > 0 && (
                        <span
                          className="rounded-full px-1.5 text-[9.5px] font-semibold text-white"
                          style={{ background: "var(--signal)" }}
                        >
                          {annCount}
                        </span>
                      )}
                      {hasErr && <AlertTriangle className="h-3 w-3 text-amber-500" />}
                    </div>
                  </div>
                  <div className="pointer-events-none overflow-hidden rounded-[8px]">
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
                  <div className="mt-1 hidden items-center justify-end gap-0.5 group-hover:flex">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveSlide(idx, -1);
                      }}
                      title={isEn ? "Move up" : "上移"}
                      className="cursor-pointer rounded-full p-1 hover:bg-black/[0.06]"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveSlide(idx, 1);
                      }}
                      title={isEn ? "Move down" : "下移"}
                      className="cursor-pointer rounded-full p-1 hover:bg-black/[0.06]"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSlide(idx);
                      }}
                      title={isEn ? "Delete slide" : "删除此页"}
                      className="cursor-pointer rounded-full p-1 text-red-500 hover:bg-black/[0.06]"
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
              className="cir-btn-ghost flex-1"
              style={{ height: 34 }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.addSlide}</span>
            </button>
            <button
              type="button"
              onClick={duplicateSlide}
              title={isEn ? "Duplicate slide" : "复制当前页"}
              className="cir-btn-ghost"
              style={{ height: 34, width: 34, padding: 0 }}
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </aside>

        {/* Center Stage + Floating Cirrus Pill Pagination + Speaker Notes */}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-5">
            {hasTruncatedStream && (
              <div
                className="mb-3 flex w-full max-w-4xl items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs"
                style={{
                  borderColor: "var(--warn)",
                  background: "var(--surface-1)",
                  boxShadow: "var(--shadow-card)",
                }}
              >
                <span>
                  {isEn
                    ? "Some slides are still remaining — click to finish drafting the rest."
                    : "还有部分页面未生成完，点击即可接着补全剩余页面。"}
                </span>
                <button
                  type="button"
                  disabled={isBusyAi}
                  onClick={onContinueStream}
                  className="cir-btn cir-btn-sm"
                >
                  <span>{t.continueRemaining}</span>
                  <CirArrowUpRight />
                </button>
              </div>
            )}

            {exportCorsBlocked.length > 0 && (
              <div
                className="mb-3 flex w-full max-w-4xl items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs"
                style={{
                  borderColor: "var(--warn)",
                  background: "var(--surface-1)",
                  boxShadow: "var(--shadow-card)",
                }}
              >
                <span>
                  {isEn
                    ? `${exportCorsBlocked.length} external image(s) restricted by source host during export.`
                    : `有 ${exportCorsBlocked.length} 张外链图片受原网站防盗链限制，转存后即可完整嵌入导出。`}
                </span>
                <button
                  type="button"
                  onClick={() => onImportCorsImages(exportCorsBlocked)}
                  className="cir-btn cir-btn-sm"
                >
                  <span>{isEn ? "Save & Embed Images" : "一键转存图片"}</span>
                </button>
              </div>
            )}

            {errorMessage && (
              <div
                className="mb-3 w-full max-w-4xl rounded-2xl border px-4 py-2.5 text-xs"
                style={{
                  borderColor: "var(--danger)",
                  color: "var(--danger)",
                  background: "var(--surface-1)",
                }}
              >
                {errorMessage}
              </div>
            )}

            <div key={slide.id} className="pd-slide-enter w-full max-w-4xl">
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

            {/* Cirrus Floating Pill Pagination (Screenshot 2) */}
            {deck.slides.length > 1 && (
              <div className="mt-4">
                <div className="cir-tabs" role="navigation" aria-label="Slide Pagination">
                  <button
                    type="button"
                    disabled={safeIdx === 0}
                    onClick={() => onSelectSlide(Math.max(0, safeIdx - 1))}
                    className="cir-tab disabled:opacity-30"
                    style={{ width: 30, padding: 0 }}
                    aria-label={isEn ? "Previous slide" : "上一页"}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  {paginationIndices.map((idx, pos) => {
                    const prevIdx = paginationIndices[pos - 1];
                    const showEllipsis = prevIdx !== undefined && idx - prevIdx > 1;
                    return (
                      <React.Fragment key={idx}>
                        {showEllipsis && (
                          <span className="px-1 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                            …
                          </span>
                        )}
                        <button
                          type="button"
                          data-active={idx === safeIdx}
                          onClick={() => onSelectSlide(idx)}
                          className="cir-tab"
                          style={{ minWidth: 30, padding: "0 9px", fontSize: 12 }}
                        >
                          {idx + 1}
                        </button>
                      </React.Fragment>
                    );
                  })}
                  <button
                    type="button"
                    disabled={safeIdx >= deck.slides.length - 1}
                    onClick={() => onSelectSlide(Math.min(deck.slides.length - 1, safeIdx + 1))}
                    className="cir-tab disabled:opacity-30"
                    style={{ width: 30, padding: 0 }}
                    aria-label={isEn ? "Next slide" : "下一页"}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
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
              <span className="text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                {t.estDuration}: ~{formatDuration(timing.perSlide[safeIdx] ?? 20)} ·{" "}
                {isEn ? "Total" : "总计"} {formatDuration(timing.total)}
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
                placeholder={
                  isEn
                    ? "Add speaker notes (exported to PowerPoint notes & Presenter View)…"
                    : "填写演讲提词备注（将同步导出到 PowerPoint 备注栏与演讲者视图）…"
                }
                className="w-full resize-none rounded-xl border px-3 py-2 text-xs leading-relaxed outline-none transition focus:border-[var(--signal)]"
                style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
              />
            )}
          </div>
        </main>

        {/* Right Self-Explanatory Inspector */}
        <aside
          className="flex w-72 shrink-0 flex-col border-l lg:w-80"
          style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
        >
          {/* Cirrus Pill Tabs */}
          <div
            className="flex items-center justify-center border-b px-3 py-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="cir-tabs w-full" role="tablist" aria-label="Inspector Tabs">
              {[
                { id: "layout", label: t.tabLayout, count: 0 },
                { id: "refine", label: t.tabRefine, count: deck.annotations.length },
                { id: "design", label: t.tabDesign, count: lintIssues.length },
              ].map((tb) => {
                const active = rightTab === tb.id;
                return (
                  <button
                    key={tb.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-active={active}
                    onClick={() => setRightTab(tb.id as typeof rightTab)}
                    className="cir-tab flex-1"
                  >
                    <span>{tb.label}</span>
                    {tb.count > 0 && (
                      <span
                        className="rounded-full px-1.5 text-[10px] font-semibold"
                        style={{
                          background: active ? "rgba(255,255,255,0.22)" : "var(--signal-soft)",
                          color: active ? "var(--brand-fg)" : "var(--signal)",
                        }}
                      >
                        {tb.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
            {/* TAB 1: LAYOUT, DENSITY, CHART DATA & MEDIA */}
            {rightTab === "layout" && (
              <>
                <section>
                  <div className="mb-0.5 text-[13px] font-semibold">
                    {isEn ? "Slide Layout" : "当前页版式"}
                  </div>
                  <p className="mt-0 mb-2.5 text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Switch structure instantly while preserving your text."
                      : "点击切换排版结构，已写文字内容自动保留。"}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ALL_LAYOUTS.map((l) => {
                      const sel = slide.layout === l;
                      return (
                        <button
                          key={l}
                          type="button"
                          onClick={() => switchLayout(l)}
                          data-selected={sel}
                          className="cir-card cursor-pointer px-2 py-2 text-center text-[11.5px] font-medium"
                          style={{ borderRadius: 11 }}
                        >
                          {LAYOUT_LABELS[locale][l]}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Text Density Segmented Control (moved cleanly out of top bar) */}
                <section className="border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="mb-0.5 text-[13px] font-semibold">{t.density}</div>
                  <p className="mt-0 mb-2.5 text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Adjust typography scale across the whole deck."
                      : "一键调节整份文稿的字号与留白比例。"}
                  </p>
                  <div className="cir-tabs w-full" role="tablist" aria-label={t.density}>
                    {(["big-bold", "presenting", "reading"] as DensityMode[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        role="tab"
                        aria-selected={deck.density === d}
                        data-active={deck.density === d}
                        onClick={() => onMutateDeck((prev) => ({ ...prev, density: d }))}
                        className="cir-tab flex-1"
                        style={{ padding: "0 6px", fontSize: 11.5 }}
                      >
                        {DENSITY_LABELS[locale][d]}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Image Picker Action Card */}
                {(slide.layout === "image-split" || slide.layout === "cover") && (
                  <section className="border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                    <button
                      type="button"
                      onClick={onOpenImagePicker}
                      className="cir-card flex w-full cursor-pointer items-center gap-3 p-3 text-left"
                    >
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                        style={{ background: "var(--signal-soft)", color: "var(--signal)" }}
                      >
                        <ImagePlus className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[12.5px] font-semibold">{t.imageManage}</span>
                        <span
                          className="mt-0.5 block text-[11px]"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          {isEn
                            ? "Upload, paste URL, web search, or generate"
                            : "本地上传、图片链接、在线搜图或 AI 生成"}
                        </span>
                      </span>
                    </button>
                  </section>
                )}

                {/* Native Chart Data Editor */}
                {slide.layout === "chart" && slide.chart && (
                  <section
                    className="space-y-3 rounded-2xl border p-3.5"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                  >
                    <div>
                      <div className="text-[12.5px] font-semibold">{t.chartDataEditor}</div>
                      <p className="mt-0.5 mb-0 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                        {isEn
                          ? "Changes update the canvas and exported PowerPoint chart."
                          : "修改数值实时重绘，导出后仍为可编辑图表。"}
                      </p>
                    </div>

                    <div className="cir-tabs w-full">
                      {(["bar", "line", "doughnut"] as ChartType[]).map((ct) => (
                        <button
                          key={ct}
                          type="button"
                          data-active={slide.chart?.type === ct}
                          onClick={() =>
                            onUpdateSlide(slide.id, (prev) =>
                              prev.chart ? { ...prev, chart: { ...prev.chart, type: ct } } : prev,
                            )
                          }
                          className="cir-tab flex-1 capitalize"
                          style={{ height: 26, fontSize: 11.5 }}
                        >
                          {ct === "bar"
                            ? isEn
                              ? "Bar"
                              : "柱状"
                            : ct === "line"
                              ? isEn
                                ? "Line"
                                : "折线"
                              : isEn
                                ? "Donut"
                                : "环形"}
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
                      className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none focus:border-[var(--signal)]"
                      style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                    />

                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-[11px]">
                        <thead>
                          <tr>
                            <th className="p-1 text-left font-medium opacity-65">
                              {isEn ? "Label" : "类别"}
                            </th>
                            {slide.chart.series.map((s, si) => (
                              <th key={si} className="p-1 text-left font-medium opacity-65">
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
                                  className="w-16 rounded-lg border px-1.5 py-1 outline-none focus:border-[var(--signal)]"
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
                                    className="w-14 rounded-lg border px-1.5 py-1 outline-none focus:border-[var(--signal)]"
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
                  </section>
                )}

                {/* Quick Citation Toggle */}
                {deck.sources.length > 0 && (
                  <section
                    className="space-y-2 rounded-2xl border p-3.5"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                  >
                    <div className="font-semibold">
                      {isEn ? "Slide Citations" : "本页标注来源"}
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
                            className="cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition"
                            style={{
                              background: linked ? "var(--brand)" : "var(--surface-1)",
                              borderColor: linked ? "var(--brand)" : "var(--border-subtle)",
                              color: linked ? "var(--brand-fg)" : "var(--ink-secondary)",
                            }}
                          >
                            [{src.id}]
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )}

            {/* TAB 2: CLEAR AI POLISH & BATCH REVISION NOTES */}
            {rightTab === "refine" && (
              <>
                {/* Self-Explanatory Quick Refine Cards */}
                <section>
                  <div className="mb-0.5 text-[13px] font-semibold">{t.quickRefine}</div>
                  <p className="mt-0 mb-2.5 text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Polishes this slide and shows a before/after preview before applying."
                      : "只改当前这一页，改完后弹出左右对比窗口供你确认。"}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {quickRefineItems.map((item) => (
                      <button
                        key={item.action}
                        type="button"
                        disabled={isBusyAi}
                        onClick={() => onQuickRefine(item.action)}
                        className="cir-card flex cursor-pointer flex-col p-2.5 text-left disabled:opacity-45"
                        style={{ borderRadius: 12 }}
                      >
                        <span className="text-[12.5px] font-semibold">{item.title}</span>
                        <span
                          className="mt-1 text-[11px] leading-snug"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          {item.desc}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Cross-Slide Revision Queue */}
                <section className="border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="mb-0.5 flex items-center gap-1.5 text-[13px] font-semibold">
                    <MessageSquarePlus className="h-3.5 w-3.5" style={{ color: "var(--signal)" }} />
                    <span>
                      {isEn ? "Multi-Slide Revision Notes" : "跨页批注，一次打包改稿"}
                    </span>
                  </div>
                  <p className="mt-0 mb-2.5 text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? `Pin notes on Slide ${safeIdx + 1} or other slides, then apply them all together.`
                      : `先给第 ${safeIdx + 1} 页或其他页面记下修改意见，全部写完后再统一修改。`}
                  </p>
                  <div
                    className="space-y-2.5 rounded-2xl border p-3"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                  >
                    <textarea
                      rows={3}
                      value={annotationDraft}
                      onChange={(e) => setAnnotationDraft(e.target.value)}
                      placeholder={t.addAnnotationPlaceholder}
                      className="w-full resize-none rounded-xl border p-2.5 text-xs leading-relaxed outline-none focus:border-[var(--signal)]"
                      style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                    />
                    <button
                      type="button"
                      disabled={!annotationDraft.trim()}
                      onClick={addAnnotation}
                      className="cir-btn-ghost w-full"
                      style={{ height: 34 }}
                    >
                      <span>{t.addAnnotationBtn}</span>
                    </button>
                  </div>
                </section>

                {deck.annotations.length > 0 && (
                  <section className="space-y-2">
                    <div className="text-[12px] font-semibold">
                      {isEn
                        ? `Queued Notes (${deck.annotations.length})`
                        : `待改清单（${deck.annotations.length} 条）`}
                    </div>
                    {deck.annotations.map((ann) => {
                      const idx = deck.slides.findIndex((s) => s.id === ann.slideId);
                      return (
                        <div
                          key={ann.id}
                          className="flex items-start justify-between gap-2 rounded-xl border p-2.5 text-[11.5px]"
                          style={{
                            background: "var(--surface-0)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => idx >= 0 && onSelectSlide(idx)}
                            className="cursor-pointer text-left leading-relaxed"
                          >
                            <span className="font-semibold" style={{ color: "var(--signal)" }}>
                              {isEn ? `Slide ${idx + 1}:` : `第 ${idx + 1} 页：`}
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
                            className="cursor-pointer rounded-full p-0.5 opacity-55 hover:opacity-100"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      disabled={isBusyAi}
                      onClick={onRunBatchAnnotations}
                      className="cir-btn w-full"
                    >
                      <span>
                        {isBusyAi
                          ? isEn
                            ? "Revising…"
                            : "正在改稿…"
                          : `${t.applyBatchBtn} (${deck.annotations.length})`}
                      </span>
                      <CirArrowUpRight />
                    </button>
                    <p className="m-0 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      {t.applyBatchSub}
                    </p>
                  </section>
                )}
              </>
            )}

            {/* TAB 3: VISUAL STYLE, BRAND MATCHING & LAYOUT CHECK */}
            {rightTab === "design" && (
              <>
                <section>
                  <div className="mb-0.5 text-[13px] font-semibold">{t.themeLabel}</div>
                  <p className="mt-0 mb-2.5 text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Switch palette across all slides instantaneously."
                      : "一键更换整份演示文稿的色彩风格。"}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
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
                          data-selected={sel}
                          className="cir-card flex cursor-pointer items-center gap-2 p-2 text-left text-[11.5px]"
                          style={{ borderRadius: 12 }}
                        >
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                            style={{ background: th.bg, borderColor: th.border }}
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ background: th.accent }}
                            />
                          </span>
                          <span className="truncate font-medium">
                            {isEn ? th.name : th.nameZh}
                          </span>
                          {sel && (
                            <Check
                              className="ml-auto h-3.5 w-3.5 shrink-0"
                              style={{ color: "var(--signal)" }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="cir-btn-ghost w-full"
                      style={{ height: 34 }}
                    >
                      <span>{t.uploadLogo}</span>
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
                      className="cir-btn-ghost w-full"
                      style={{ height: 34 }}
                    >
                      <span>{t.uploadPptxTheme}</span>
                    </button>
                    <input
                      ref={pptxThemeInputRef}
                      type="file"
                      accept=".pptx,.potx"
                      className="hidden"
                      onChange={(e) => void handlePptxThemeExtract(e.target.files?.[0])}
                    />
                  </div>
                </section>

                {/* Live Layout Check */}
                <section className="border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[13px] font-semibold">
                      {isEn ? "Layout Check" : "实时排版检查"}
                    </span>
                    {slideIssues.some((i) => i.autoFixable) && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSlide(slide.id, (prev) => autoFixSlide(prev, deck.density))
                        }
                        className="cir-btn cir-btn-sm"
                        style={{ height: 28, padding: "0 10px", fontSize: 11 }}
                      >
                        {t.autoFix}
                      </button>
                    )}
                  </div>
                  {lintIssues.length === 0 ? (
                    <div
                      className="flex items-center gap-2 rounded-2xl border p-3 text-[11.5px]"
                      style={{
                        background: "var(--surface-0)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--ok)",
                      }}
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        {isEn
                          ? "Every slide looks balanced and readable."
                          : "所有页面字数、溢出与标题结构均表现良好。"}
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {lintIssues.map((issue, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onSelectSlide(issue.slideIndex)}
                          className="cir-card w-full cursor-pointer p-2.5 text-left text-[11.5px]"
                          style={{
                            borderRadius: 12,
                            borderColor:
                              issue.severity === "error" ? "var(--danger)" : "var(--warn)",
                          }}
                        >
                          <div className="font-semibold">
                            {isEn ? `Slide ${issue.slideIndex + 1}` : `第 ${issue.slideIndex + 1} 页`}
                          </div>
                          <div className="mt-0.5 leading-snug" style={{ color: "var(--ink-muted)" }}>
                            {issue.detail}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
