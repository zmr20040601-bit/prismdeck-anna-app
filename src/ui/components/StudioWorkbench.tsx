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
  Search,
  Share2,
  Square,
  Trash2,
  Undo2,
  Volume2,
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
  type FontPreset,
  type LayoutType,
  type SlideAST,
  type ThemeConfig,
} from "../../domain/schema/deck";
import { BUILT_IN_THEMES, buildBrandTheme } from "../../domain/theme/themes";
import { autoFixSlide, lintDeck } from "../../domain/linter/linter";
import {
  analyzeDeckStory,
  buildInstantCoachQuestions,
  evaluatePacingFit,
  type CoachPersona,
  type QaDefenseItem,
} from "../../domain/analysis/storyAnalysis";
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
  onCustomSlideEdit: (
    instruction: string,
    targetScope: "all" | "title" | "body" | "image",
  ) => void;
  onContinueStream: () => void;
  onSpeakNotes?: (text: string) => Promise<string>;
  onGenerateQaCoach?: (persona: CoachPersona) => Promise<QaDefenseItem[]>;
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
  onCustomSlideEdit,
  onContinueStream,
  onSpeakNotes,
  onGenerateQaCoach,
}) => {
  const t = getStrings(locale);
  const isEn = locale === "en";
  const [rightTab, setRightTab] = useState<"edit" | "style" | "coach">("edit");
  const [editScope, setEditScope] = useState<"all" | "title" | "body" | "image">("all");
  const [designFilter, setDesignFilter] = useState<"all" | "light" | "dark">("all");
  const [coachPersona, setCoachPersona] = useState<CoachPersona>("executive");
  const [targetMinutes, setTargetMinutes] = useState<3 | 5 | 10>(5);
  const [aiQaItems, setAiQaItems] = useState<QaDefenseItem[] | null>(null);
  const [injectedQaIds, setInjectedQaIds] = useState<Set<string>>(() => new Set());
  const [annotationDraft, setAnnotationDraft] = useState("");
  const [showStatusPopover, setShowStatusPopover] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [notesOpen, setNotesOpen] = useState(true);
  const [showCmdPalette, setShowCmdPalette] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [speakingState, setSpeakingState] = useState<"idle" | "loading" | "playing">("idle");
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const pptxThemeInputRef = useRef<HTMLInputElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const statusPopoverRef = useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdQuery("");
        setShowCmdPalette((v) => !v);
      } else if (e.key === "Escape") {
        setShowCmdPalette(false);
        setShowExportMenu(false);
        setShowStatusPopover(false);
      } else if (!isEditingText && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          if (canRedo) onRedo();
        } else {
          if (canUndo) onUndo();
        }
      } else if (!isEditingText && e.altKey && e.key === "ArrowDown") {
        e.preventDefault();
        onSelectSlide(Math.min(deck.slides.length - 1, activeSlideIndex + 1));
      } else if (!isEditingText && e.altKey && e.key === "ArrowUp") {
        e.preventDefault();
        onSelectSlide(Math.max(0, activeSlideIndex - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canUndo, canRedo, onUndo, onRedo, onSelectSlide, activeSlideIndex, deck.slides.length]);

  React.useEffect(() => {
    if (!showExportMenu && !showStatusPopover) return;
    const onPointerDown = (e: MouseEvent) => {
      const node = e.target as Node;
      if (showExportMenu && exportMenuRef.current && !exportMenuRef.current.contains(node)) {
        setShowExportMenu(false);
      }
      if (showStatusPopover && statusPopoverRef.current && !statusPopoverRef.current.contains(node)) {
        setShowStatusPopover(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [showExportMenu, showStatusPopover]);

  React.useEffect(() => {
    return () => {
      audioPlayerRef.current?.pause();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const safeIdx = Math.min(activeSlideIndex, Math.max(0, deck.slides.length - 1));
  const slide = deck.slides[safeIdx];

  const lintIssues = useMemo(() => lintDeck(deck, theme), [deck, theme]);
  const slideIssues = useMemo(
    () => lintIssues.filter((i) => i.slideId === slide?.id),
    [lintIssues, slide?.id],
  );
  const timing = useMemo(() => estimateSpeakingSeconds(deck.slides), [deck.slides]);
  const storyReport = useMemo(() => analyzeDeckStory(deck), [deck]);
  const pacingFit = useMemo(
    () => evaluatePacingFit(storyReport.totalSeconds, targetMinutes),
    [storyReport.totalSeconds, targetMinutes],
  );
  const activeQaItems = useMemo(
    () =>
      aiQaItems && aiQaItems.length > 0
        ? aiQaItems
        : buildInstantCoachQuestions(deck, coachPersona, locale),
    [aiQaItems, deck, coachPersona, locale],
  );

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
    reorderSlide(idx, target);
  };

  const reorderSlide = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || toIdx >= deck.slides.length) return;
    onMutateDeck((prev) => {
      const next = [...prev.slides];
      const [item] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, item);
      return { ...prev, slides: next };
    });
    onSelectSlide(toIdx);
  };

  const stopRehearsal = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingState("idle");
  };

  const handleToggleRehearsal = async () => {
    if (speakingState !== "idle") {
      stopRehearsal();
      return;
    }
    const text = (slide.speakerNotes || slide.title || "").trim();
    if (!text) return;

    if (onSpeakNotes) {
      setSpeakingState("loading");
      try {
        const audioUrl = await onSpeakNotes(text);
        const audio = new Audio(audioUrl);
        audioPlayerRef.current = audio;
        audio.onended = () => setSpeakingState("idle");
        audio.onerror = () => setSpeakingState("idle");
        setSpeakingState("playing");
        await audio.play();
        return;
      } catch {
        // Fallback smoothly to local browser speechSynthesis (0 CU)
      }
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = locale === "en" ? "en-US" : "zh-CN";
      utter.onend = () => setSpeakingState("idle");
      utter.onerror = () => setSpeakingState("idle");
      setSpeakingState("playing");
      window.speechSynthesis.speak(utter);
    } else {
      setSpeakingState("idle");
    }
  };

  const addChartRow = () => {
    onUpdateSlide(slide.id, (prev) => {
      if (!prev.chart) return prev;
      const nextIdx = prev.chart.categories.length + 1;
      return {
        ...prev,
        chart: {
          ...prev.chart,
          categories: [...prev.chart.categories, isEn ? `Item ${nextIdx}` : `项 ${nextIdx}`],
          series: prev.chart.series.map((s) => ({
            ...s,
            values: [...s.values, Math.max(10, s.values[s.values.length - 1] ?? 20)],
          })),
        },
      };
    });
  };

  const removeChartRow = (catIdx: number) => {
    onUpdateSlide(slide.id, (prev) => {
      if (!prev.chart || prev.chart.categories.length <= 2) return prev;
      return {
        ...prev,
        chart: {
          ...prev.chart,
          categories: prev.chart.categories.filter((_, i) => i !== catIdx),
          series: prev.chart.series.map((s) => ({
            ...s,
            values: s.values.filter((_, i) => i !== catIdx),
          })),
        },
      };
    });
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

          <div
            className="inline-flex items-center gap-0.5 rounded-full border p-0.5"
            style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title={`${t.undo} (⌘Z)`}
              className="cir-hover-row cursor-pointer rounded-full p-1.5 opacity-75 transition hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title={`${t.redo} (⌘⇧Z)`}
              className="cir-hover-row cursor-pointer rounded-full p-1.5 opacity-75 transition hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-25"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isBusyAi && (
            <DraftingStatusPill label={isEn ? "Refining slides…" : "正在润色页面…"} />
          )}

          {/* Spotlight Command Palette Trigger */}
          <button
            type="button"
            onClick={() => {
              setCmdQuery("");
              setShowCmdPalette(true);
            }}
            className="cir-btn-ghost hidden lg:inline-flex"
            style={{ height: 34, padding: "0 10px" }}
            title={isEn ? "Quick commands (⌘K)" : "快捷命令面板 (⌘K)"}
          >
            <Search className="h-3.5 w-3.5 opacity-70" />
            <kbd className="cir-kbd" style={{ height: 20, padding: "0 6px", fontSize: 10.5 }}>
              ⌘ K
            </kbd>
          </button>

          {/* Unified Health + Usage Pill (with outside-click dismissal) */}
          <div ref={statusPopoverRef} className="relative">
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

            {showStatusPopover && (
              <div
                className="cir-popover absolute right-0 top-10 z-40 w-80 rounded-2xl border p-4 text-xs"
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
                    className="cir-hover-row cursor-pointer rounded-full p-1 opacity-60 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowStatusPopover(false);
                    setRightTab("style");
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
          </div>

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

          <div ref={exportMenuRef} className="relative">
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
                  className="cir-hover-row flex w-full cursor-pointer flex-col rounded-xl px-3 py-2.5 text-left transition"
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
                  className="cir-hover-row flex w-full cursor-pointer flex-col rounded-xl px-3 py-2.5 text-left transition"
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
                  className="cir-hover-row flex w-full cursor-pointer flex-col rounded-xl px-3 py-2.5 text-left transition"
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
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null && dragIndex !== idx) setDropIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (dropIndex === idx) setDropIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null) reorderSlide(dragIndex, idx);
                    setDragIndex(null);
                    setDropIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDropIndex(null);
                  }}
                  onClick={() => onSelectSlide(idx)}
                  data-selected={isSelected}
                  className="cir-card group cursor-grab p-1.5 active:cursor-grabbing"
                  style={{
                    borderRadius: 12,
                    opacity: dragIndex === idx ? 0.5 : 1,
                    boxShadow:
                      dropIndex === idx
                        ? "0 -3px 0 0 var(--signal), var(--shadow-card)"
                        : undefined,
                  }}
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
                  <div className="relative overflow-hidden rounded-[8px]">
                    <div className="pointer-events-none">
                      <SlideCanvas
                        slide={s}
                        theme={theme}
                        density={deck.density}
                        aspectRatio={deck.aspectRatio}
                        fontPreset={deck.fontPreset}
                        slideNumber={idx + 1}
                        imageUrl={imagePreviewUrls[s.id]}
                        interactive={false}
                      />
                    </div>
                    {/* Floating zero-jitter hover actions */}
                    <div
                      className="absolute right-1 top-1 flex items-center gap-0.5 rounded-full border px-1 py-0.5 opacity-0 shadow-sm backdrop-blur-sm transition-opacity duration-150 group-hover:opacity-100"
                      style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveSlide(idx, -1);
                        }}
                        title={isEn ? "Move up" : "上移"}
                        className="cir-hover-row cursor-pointer rounded-full p-1"
                      >
                        <ArrowUp className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveSlide(idx, 1);
                        }}
                        title={isEn ? "Move down" : "下移"}
                        className="cir-hover-row cursor-pointer rounded-full p-1"
                      >
                        <ArrowDown className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSlide(idx);
                        }}
                        title={isEn ? "Delete slide" : "删除此页"}
                        className="cir-hover-row cursor-pointer rounded-full p-1 text-red-500"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </div>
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

            <div
              key={slide.id}
              className="pd-slide-enter w-full"
              style={{ maxWidth: (deck.aspectRatio ?? "16:9") === "9:16" ? 340 : 896 }}
            >
              <SlideCanvas
                slide={slide}
                theme={theme}
                density={deck.density}
                aspectRatio={deck.aspectRatio}
                fontPreset={deck.fontPreset}
                slideNumber={safeIdx + 1}
                sources={deck.sources}
                imageUrl={imagePreviewUrls[slide.id]}
                onSlideChange={(updater) => onUpdateSlide(slide.id, updater)}
                onSelectBlock={(blk) => {
                  setEditScope(blk);
                  setRightTab("edit");
                }}
                onRequestImagePicker={onOpenImagePicker}
              />
            </div>

            {/* Cirrus Floating Pill Pagination + Subtle Inline-Edit Cue */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              {deck.slides.length > 1 && (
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
              )}
              <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {isEn
                  ? "Click any text on canvas to edit · Drag slides on left to reorder"
                  : "点击画布文字即可直接修改 · 拖拽左侧缩略图可调序"}
              </span>
            </div>
          </div>

          {/* Speaker Notes Drawer */}
          <div
            className="shrink-0 border-t px-5 py-2.5"
            style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setNotesOpen((v) => !v)}
                  className="cursor-pointer font-semibold"
                >
                  {t.speakerNotes} {notesOpen ? "▾" : "▸"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleRehearsal()}
                  disabled={speakingState === "loading"}
                  className="cir-btn-ghost"
                  style={{
                    height: 26,
                    padding: "0 10px",
                    fontSize: 11,
                    borderColor: speakingState === "playing" ? "var(--signal)" : undefined,
                    color: speakingState === "playing" ? "var(--signal)" : undefined,
                  }}
                  title={isEn ? "Listen to this slide's speaker notes" : "语音试听本页演讲备注"}
                >
                  {speakingState === "playing" ? (
                    <Square className="h-3 w-3 fill-current" />
                  ) : (
                    <Volume2 className="h-3 w-3" />
                  )}
                  <span>
                    {speakingState === "loading"
                      ? isEn
                        ? "Preparing…"
                        : "合成中…"
                      : speakingState === "playing"
                        ? isEn
                          ? "Stop"
                          : "停止试听"
                        : isEn
                          ? "Rehearse Audio"
                          : "试听讲稿"}
                  </span>
                </button>
              </div>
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
          {/* 3 Clear, Plain-Language Inspector Tabs */}
          <div
            className="flex items-center justify-center border-b px-3 py-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="cir-tabs w-full" role="tablist" aria-label="Inspector Tabs">
              {[
                {
                  id: "edit",
                  label: isEn ? "Edit Slide" : "AI 改本页",
                  count: deck.annotations.length,
                },
                {
                  id: "style",
                  label: isEn ? "Style & Font" : "配色与字体",
                  count: lintIssues.length,
                },
                {
                  id: "coach",
                  label: isEn ? "Rehearse" : "演讲助手",
                  count: 0,
                },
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
                    style={{ padding: "0 8px", fontSize: 12 }}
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
            {/* TAB 1: DIRECT PER-SLIDE & PER-BLOCK AI EDIT + LAYOUT & MEDIA */}
            {rightTab === "edit" && (
              <>
                <section>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[13px] font-semibold">
                      {isEn ? `Ask AI to Edit Slide ${safeIdx + 1}` : `让 AI 精细修改第 ${safeIdx + 1} 页`}
                    </span>
                  </div>
                  <p className="mt-0 mb-2.5 text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Pick a specific block (or click text on the slide), then tell AI exactly what to add or change."
                      : "选定要改的区块（或直接点画布文字），告诉 AI 具体要加什么、改哪里。"}
                  </p>

                  {/* Target Block Selector */}
                  <div className="mb-2.5 grid grid-cols-4 gap-1">
                    {(
                      [
                        ["all", isEn ? "Whole" : "整页"],
                        ["title", isEn ? "Title" : "标题"],
                        ["body", isEn ? "Content" : "内容区"],
                        ["image", isEn ? "Image" : "配图"],
                      ] as const
                    ).map(([id, label]) => {
                      const active = editScope === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setEditScope(id)}
                          className="cursor-pointer rounded-full border py-1 text-center text-[11.5px] font-medium transition"
                          style={{
                            background: active ? "var(--brand)" : "var(--surface-0)",
                            borderColor: active ? "var(--brand)" : "var(--border-subtle)",
                            color: active ? "var(--brand-fg)" : "var(--ink-secondary)",
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Direct Image Action when Image block is selected */}
                  {editScope === "image" ? (
                    <div
                      className="space-y-2.5 rounded-2xl border p-3.5"
                      style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                    >
                      <div className="text-[12px] font-semibold">
                        {isEn ? "Add, Replace, or AI-Generate Image" : "给本页添加、替换或 AI 生成配图"}
                      </div>
                      <p className="m-0 text-[11px] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                        {isEn
                          ? "Supports local upload, web search, URL, or AI illustration. Automatically switches layout to Image Split if needed."
                          : "支持本地上传、在线搜图或 AI 定制配图；若当前页暂无图位，会自动切换为图文分栏并保留所有文字。"}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          if (slide.layout !== "image-split" && slide.layout !== "cover") {
                            switchLayout("image-split");
                          }
                          onOpenImagePicker();
                        }}
                        className="cir-btn cir-btn-sm w-full"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>{isEn ? "Open Image Studio" : "打开配图工具（上传 / 搜图 / AI 生图）"}</span>
                      </button>
                    </div>
                  ) : (
                    <div
                      className="space-y-2.5 rounded-2xl border p-3"
                      style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                    >
                      <textarea
                        rows={3}
                        value={annotationDraft}
                        onChange={(e) => setAnnotationDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && annotationDraft.trim() && !isBusyAi) {
                            e.preventDefault();
                            const text = annotationDraft.trim();
                            setAnnotationDraft("");
                            onCustomSlideEdit(text, editScope);
                          }
                        }}
                        placeholder={
                          editScope === "title"
                            ? isEn
                              ? "e.g. Make the title punchier with a clear takeaway number…"
                              : "例：把标题改得更有冲击力，加上一个核心数字结论…"
                            : editScope === "body"
                              ? isEn
                                ? "e.g. Add a concrete customer example, or trim bullets to 3…"
                                : "例：给内容区加一个具体案例，或精简成 3 条要点…"
                              : isEn
                                ? "e.g. Add a bottom summary callout, sharpen the tone, or reorganize into 2 columns…"
                                : "例：给这页底部加一条核心结论，或把语气改得更像管理层汇报…"
                        }
                        className="w-full resize-none rounded-xl border p-2.5 text-xs leading-relaxed outline-none focus:border-[var(--signal)]"
                        style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!annotationDraft.trim() || isBusyAi}
                          onClick={() => {
                            const text = annotationDraft.trim();
                            setAnnotationDraft("");
                            onCustomSlideEdit(text, editScope);
                          }}
                          className="cir-btn cir-btn-sm flex-1"
                        >
                          <span>{isBusyAi ? (isEn ? "Editing…" : "修改中…") : isEn ? "Apply Now" : "AI 立即修改"}</span>
                          <CirArrowUpRight />
                        </button>
                        <button
                          type="button"
                          disabled={!annotationDraft.trim()}
                          onClick={addAnnotation}
                          className="cir-btn-ghost"
                          style={{ height: 34, padding: "0 10px", fontSize: 11.5 }}
                          title={
                            isEn
                              ? "Save note to revise multiple slides together in 1 AI call"
                              : "先加入待改清单，多页写完后一次合并改稿更省额度"
                          }
                        >
                          <span>{isEn ? "Queue" : "暂存多页"}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Quick 1-click detail polish pills */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {quickRefineItems.map((item) => (
                      <button
                        key={item.action}
                        type="button"
                        disabled={isBusyAi}
                        onClick={() => onQuickRefine(item.action)}
                        title={item.desc}
                        className="cir-btn-ghost"
                        style={{ height: 28, padding: "0 10px", fontSize: 11.5 }}
                      >
                        {item.title}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        if (slide.layout !== "image-split" && slide.layout !== "cover") {
                          switchLayout("image-split");
                        }
                        onOpenImagePicker();
                      }}
                      className="cir-btn-ghost"
                      style={{ height: 28, padding: "0 10px", fontSize: 11.5 }}
                    >
                      <ImagePlus className="h-3 w-3" />
                      <span>{isEn ? "Add / Edit Image" : "加图 / 换图"}</span>
                    </button>
                  </div>
                </section>

                {/* Queued Multi-Slide Revision Notes (only shown when user queues notes) */}
                {deck.annotations.length > 0 && (
                  <section
                    className="space-y-2 border-t pt-4"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex items-center justify-between text-[12px] font-semibold">
                      <span className="flex items-center gap-1.5">
                        <MessageSquarePlus className="h-3.5 w-3.5" style={{ color: "var(--signal)" }} />
                        {isEn
                          ? `Multi-Slide Queue (${deck.annotations.length})`
                          : `多页待改清单（${deck.annotations.length} 条）`}
                      </span>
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
                      className="cir-btn cir-btn-sm w-full"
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
                  </section>
                )}

                {/* Native Chart Data Editor (when on a chart slide) */}
                {slide.layout === "chart" && slide.chart && (
                  <section
                    className="space-y-3 rounded-2xl border p-3.5"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                  >
                    <div>
                      <div className="text-[12.5px] font-semibold">{t.chartDataEditor}</div>
                      <p className="mt-0.5 mb-0 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                        {isEn
                          ? "Edit numbers live; exports as a native PowerPoint chart."
                          : "改数值实时重绘，导出后在 PPT/WPS 里仍可双击编辑。"}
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
                              <td className="p-0.5">
                                <button
                                  type="button"
                                  disabled={slide.chart!.categories.length <= 2}
                                  onClick={() => removeChartRow(ci)}
                                  className="cir-hover-row cursor-pointer rounded-full p-1 opacity-50 hover:text-red-500 hover:opacity-100 disabled:opacity-20"
                                  title={isEn ? "Remove row" : "删除此行"}
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <button
                      type="button"
                      onClick={addChartRow}
                      className="cir-btn-ghost w-full"
                      style={{ height: 30, fontSize: 11.5 }}
                    >
                      <Plus className="h-3 w-3" />
                      <span>{isEn ? "Add Data Row" : "新增数据项"}</span>
                    </button>
                  </section>
                )}

                {/* Switch Layout (Instant 0 CU) */}
                <section className="border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="mb-0.5 text-[12.5px] font-semibold">
                    {isEn ? "Switch Slide Layout" : "切换本页版式"}
                  </div>
                  <p className="mt-0 mb-2 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Instant layout switch — your existing text stays intact."
                      : "点选切换排版结构，已写文字内容自动保留。"}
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
                          className="cir-card cursor-pointer px-1.5 py-1.5 text-center text-[11px] font-medium"
                          style={{ borderRadius: 10 }}
                        >
                          {LAYOUT_LABELS[locale][l]}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Quick Citation Toggle */}
                {deck.sources.length > 0 && (
                  <section
                    className="space-y-2 rounded-2xl border p-3"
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

            {/* TAB 2: COLORS, FONTS, RATIO & LAYOUT CHECK */}
            {rightTab === "style" && (
              <>
                {/* Font Family Selector (Live Canvas + Real PowerPoint Export!) */}
                <section>
                  <div className="mb-1.5 text-[12.5px] font-semibold">
                    {isEn ? "Typography / Font" : "字体风格"}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: "sans", label: isEn ? "Modern Sans" : "现代黑体", sample: "Aa 演示" },
                        { id: "serif", label: isEn ? "Editorial Serif" : "优雅宋体", sample: "Aa 刊物" },
                        { id: "geometric", label: isEn ? "Clean Round" : "现代圆体", sample: "Aa 产品" },
                        { id: "mono", label: isEn ? "Tech Mono" : "清晰等宽", sample: "01 数据" },
                      ] as Array<{ id: FontPreset; label: string; sample: string }>
                    ).map((fp) => {
                      const active = (deck.fontPreset ?? "sans") === fp.id;
                      const fontCss =
                        fp.id === "serif"
                          ? '"Georgia", "Songti SC", serif'
                          : fp.id === "mono"
                            ? '"SF Mono", monospace'
                            : fp.id === "geometric"
                              ? '"Avenir Next", "Hiragino Sans GB", sans-serif'
                              : undefined;
                      return (
                        <button
                          key={fp.id}
                          type="button"
                          data-selected={active}
                          onClick={() => onMutateDeck((prev) => ({ ...prev, fontPreset: fp.id }))}
                          className="cir-card flex cursor-pointer items-center justify-between px-2.5 py-2 text-left"
                          style={{ borderRadius: 11 }}
                        >
                          <span className="text-[11.5px] font-medium">{fp.label}</span>
                          <span
                            className="text-[11px] opacity-65"
                            style={{ fontFamily: fontCss }}
                          >
                            {fp.sample}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Canvas Aspect Ratio + Text Size */}
                <section className="space-y-3 border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <div>
                    <div className="mb-1.5 text-[12.5px] font-semibold">
                      {isEn ? "Slide Ratio" : "画布比例"}
                    </div>
                    <div className="cir-tabs w-full" role="tablist" aria-label="Slide Ratio">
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
                            className="cir-tab flex-1"
                            style={{ height: 28, fontSize: 12 }}
                          >
                            {r === "16:9"
                              ? isEn
                                ? "16:9 Widescreen"
                                : "横版 16:9"
                              : isEn
                                ? "9:16 Portrait"
                                : "竖版 9:16"}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 text-[12.5px] font-semibold">
                      {isEn ? "Text Size & Density" : "字号大小"}
                    </div>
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
                          style={{ height: 28, padding: "0 6px", fontSize: 11.5 }}
                        >
                          {DENSITY_LABELS[locale][d]}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                <section className="border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold">{t.themeLabel}</span>
                    <div className="cir-tabs" style={{ padding: 2 }}>
                      {(
                        [
                          ["all", isEn ? "All" : "全部"],
                          ["light", isEn ? "Light" : "浅"],
                          ["dark", isEn ? "Dark" : "深"],
                        ] as const
                      ).map(([k, lbl]) => (
                        <button
                          key={k}
                          type="button"
                          data-active={designFilter === k}
                          onClick={() => setDesignFilter(k)}
                          className="cir-tab"
                          style={{ height: 22, padding: "0 8px", fontSize: 10.5 }}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      ...BUILT_IN_THEMES,
                      ...(deck.customTheme ? [deck.customTheme] : []),
                    ]
                      .filter((th) =>
                        designFilter === "light"
                          ? !th.isDark
                          : designFilter === "dark"
                            ? Boolean(th.isDark)
                            : true,
                      )
                      .map((th) => {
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
                          style={{ borderRadius: 11 }}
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

                  <div className="mt-2.5 grid grid-cols-1 gap-1.5">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="cir-btn-ghost w-full"
                      style={{ height: 32, fontSize: 11.5 }}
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
                      style={{ height: 32, fontSize: 11.5 }}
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

                {/* Layout Check */}
                <section className="border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[12.5px] font-semibold">
                      {isEn ? "Layout Check" : "排版体检"}
                    </span>
                    {slideIssues.some((i) => i.autoFixable) && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSlide(slide.id, (prev) => autoFixSlide(prev, deck.density))
                        }
                        className="cir-btn cir-btn-sm"
                        style={{ height: 26, padding: "0 10px", fontSize: 11 }}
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
                          ? "All slides look balanced with no text overflow."
                          : "所有页面排版清晰，没有文字溢出。"}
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

            {/* TAB 3: PLAIN-LANGUAGE PRESENTATION ASSISTANT (TIMING + Q&A PREP) */}
            {rightTab === "coach" && (
              <>
                <section>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[13px] font-semibold">
                      {isEn ? "Speaking Time & Pacing" : "演讲时长与节奏"}
                    </span>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
                      style={{ background: "var(--signal-soft)", color: "var(--signal)" }}
                    >
                      ~{formatDuration(storyReport.totalSeconds)}
                    </span>
                  </div>
                  <p className="mt-0 mb-2.5 text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Click any bar to jump to that slide. Blue bars have charts or metrics."
                      : "点击柱子可跳到对应页；蓝色代表图表/数据页，方便控制整场节奏。"}
                  </p>

                  {/* Interactive Rhythm Bar Strip */}
                  <div
                    className="rounded-2xl border p-3"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex h-14 items-end gap-1.5">
                      {storyReport.rhythm.map((pt) => {
                        const isCur = pt.slideIndex === safeIdx;
                        const barColor =
                          pt.kind === "data"
                            ? "var(--signal)"
                            : pt.kind === "opening" || pt.kind === "visual"
                              ? "var(--ink-primary)"
                              : "var(--border-strong)";
                        return (
                          <button
                            key={pt.slideId}
                            type="button"
                            onClick={() => onSelectSlide(pt.slideIndex)}
                            title={`${pt.slideIndex + 1}. ${pt.title} (~${pt.speakingSec}s)`}
                            className="group flex flex-1 cursor-pointer flex-col items-center gap-1 border-0 bg-transparent p-0"
                          >
                            <span
                              className="w-full rounded-t-md transition-all duration-200 group-hover:opacity-90"
                              style={{
                                height: `${Math.round(pt.intensity * 42)}px`,
                                background: barColor,
                                outline: isCur ? "2px solid var(--signal)" : "none",
                                outlineOffset: 1,
                              }}
                            />
                            <span
                              className="text-[9.5px] font-semibold"
                              style={{ color: isCur ? "var(--signal)" : "var(--ink-muted)" }}
                            >
                              {pt.slideIndex + 1}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div
                      className="mt-2.5 flex items-center justify-between border-t pt-2 text-[11px]"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <span style={{ color: "var(--ink-muted)" }}>
                        {isEn
                          ? `Visual & data slides: ${storyReport.visualRatio}%`
                          : `图表与视觉页占比 ${storyReport.visualRatio}%`}
                      </span>
                      <span
                        className="font-medium"
                        style={{
                          color:
                            pacingFit.status === "on-pace"
                              ? "var(--ok)"
                              : pacingFit.status === "tight"
                                ? "var(--warn)"
                                : "var(--signal)",
                        }}
                      >
                        {pacingFit.status === "on-pace"
                          ? isEn
                            ? "Fits slot well"
                            : "时长刚好"
                          : pacingFit.status === "tight"
                            ? isEn
                              ? `~${Math.ceil(pacingFit.deltaSeconds / 60)}m over`
                              : `偏长约 ${Math.max(1, Math.round(pacingFit.deltaSeconds / 60))} 分钟`
                            : isEn
                              ? "Leaves Q&A time"
                              : "留有充足问答时间"}
                      </span>
                    </div>
                  </div>

                  {/* Target Meeting Time Fit */}
                  <div className="mt-2.5">
                    <div className="mb-1.5 text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                      {isEn ? "Check against your time slot" : "按你的实际演讲时长校准"}
                    </div>
                    <div className="cir-tabs w-full">
                      {([3, 5, 10] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          data-active={targetMinutes === m}
                          onClick={() => setTargetMinutes(m)}
                          className="cir-tab flex-1"
                          style={{ height: 26, fontSize: 11.5 }}
                        >
                          {isEn ? `${m} min` : `${m} 分钟`}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Audience Q&A Prep */}
                <section className="border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="mb-0.5 text-[13px] font-semibold">
                    {isEn ? "Practice Audience Q&A" : "评委提问预演"}
                  </div>
                  <p className="mt-0 mb-2.5 text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Preview tough questions before presenting and save answers right into your speaker notes."
                      : "上台前先看听众可能会追问的问题，参考应答可一键写入对应页的备注。"}
                  </p>

                  <div className="mb-3 grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ["executive", isEn ? "Executive" : "严谨高管"],
                        ["investor", isEn ? "Investor" : "挑剔投资人"],
                        ["academic", isEn ? "Committee" : "答辩评委"],
                        ["technical", isEn ? "Architect" : "技术专家"],
                      ] as const
                    ).map(([id, label]) => {
                      const active = coachPersona === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setCoachPersona(id);
                            setAiQaItems(null);
                          }}
                          className="cursor-pointer rounded-full border px-2.5 py-1.5 text-center text-[11.5px] font-medium transition"
                          style={{
                            background: active ? "var(--brand)" : "var(--surface-0)",
                            borderColor: active ? "var(--brand)" : "var(--border-subtle)",
                            color: active ? "var(--brand-fg)" : "var(--ink-secondary)",
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {onGenerateQaCoach && (
                    <button
                      type="button"
                      disabled={isBusyAi}
                      onClick={async () => {
                        const res = await onGenerateQaCoach(coachPersona);
                        if (res.length > 0) setAiQaItems(res);
                      }}
                      className="cir-btn cir-btn-sm mb-3 w-full"
                    >
                      <span>
                        {isBusyAi
                          ? isEn
                            ? "Simulating Q&A…"
                            : "正在深度推演提问…"
                          : isEn
                            ? "Generate Tailored AI Questions"
                            : "结合全文生成深度追问"}
                      </span>
                      <CirArrowUpRight />
                    </button>
                  )}

                  <div className="space-y-2.5">
                    {activeQaItems.map((qa) => {
                      const targetSlide = deck.slides[qa.slideIndex];
                      const injected = injectedQaIds.has(qa.id);
                      return (
                        <div
                          key={qa.id}
                          className="cir-card p-3"
                          style={{ borderRadius: 14, background: "var(--surface-0)" }}
                        >
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectSlide(qa.slideIndex)}
                              className="cursor-pointer border-0 bg-transparent p-0 text-[11px] font-semibold hover:underline"
                              style={{ color: "var(--signal)" }}
                            >
                              {isEn ? `Jump to Slide ${qa.slideIndex + 1}` : `关联第 ${qa.slideIndex + 1} 页`}
                            </button>
                          </div>
                          <div className="text-[12px] font-semibold leading-snug">
                            {qa.question}
                          </div>
                          {qa.intent && (
                            <div className="mt-1 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                              {isEn ? "Why: " : "考察点："}
                              {qa.intent}
                            </div>
                          )}
                          <div
                            className="mt-2 rounded-xl border p-2 text-[11.5px] leading-relaxed"
                            style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                          >
                            <span className="font-semibold" style={{ color: "var(--ok)" }}>
                              {isEn ? "Defense: " : "建议应答："}
                            </span>
                            {qa.suggestedAnswer}
                          </div>
                          {targetSlide && (
                            <button
                              type="button"
                              disabled={injected}
                              onClick={() => {
                                onUpdateSlide(targetSlide.id, (prev) => ({
                                  ...prev,
                                  speakerNotes: [
                                    prev.speakerNotes.trim(),
                                    `[Q&A 备答] ${qa.question} → ${qa.suggestedAnswer}`,
                                  ]
                                    .filter(Boolean)
                                    .join("\n"),
                                }));
                                setInjectedQaIds((prev) => new Set(prev).add(qa.id));
                              }}
                              className="cir-btn-ghost mt-2 w-full"
                              style={{ height: 28, fontSize: 11 }}
                            >
                              {injected ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  <span>{isEn ? "Added to Speaker Notes" : "已写入该页演讲备注"}</span>
                                </>
                              ) : (
                                <span>
                                  {isEn
                                    ? `+ Save to Slide ${qa.slideIndex + 1} Notes`
                                    : `+ 写入第 ${qa.slideIndex + 1} 页备注`}
                                </span>
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            )}
          </div>
        </aside>
      </div>

      {/* Studio Spotlight Command Palette (⌘K) */}
      {showCmdPalette && (
        <div
          onClick={() => setShowCmdPalette(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 pt-[12vh] p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cir-popover flex w-full max-w-lg flex-col overflow-hidden rounded-[22px] border"
            style={{
              background: "var(--surface-1)",
              borderColor: "var(--border-subtle)",
              boxShadow: "var(--shadow-composer)",
            }}
          >
            <div
              className="flex items-center gap-2.5 border-b px-4 py-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <Search className="h-4 w-4 shrink-0" style={{ color: "var(--ink-muted)" }} />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder={
                  isEn
                    ? "Jump to slide, switch theme, change layout, or export…"
                    : "搜索页面、切换主题风格、切换版式、导出或放映…"
                }
                className="min-w-0 flex-1 border-0 bg-transparent text-[13.5px] outline-none placeholder:text-[#8a93a3]"
              />
              <kbd className="cir-kbd">ESC</kbd>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 text-xs">
              {(() => {
                const q = cmdQuery.trim().toLowerCase();
                const actions: Array<{ id: string; group: string; label: string; run: () => void }> = [
                  {
                    id: "present",
                    group: isEn ? "Actions" : "常用操作",
                    label: isEn ? "Start Fullscreen Presentation" : "开始全屏放映",
                    run: onPresent,
                  },
                  {
                    id: "pptx",
                    group: isEn ? "Actions" : "常用操作",
                    label: isEn ? "Export Editable PowerPoint (.pptx)" : "导出可编辑 PowerPoint (.pptx)",
                    run: onExportPptx,
                  },
                  {
                    id: "pdf",
                    group: isEn ? "Actions" : "常用操作",
                    label: isEn ? "Export Vector PDF" : "导出高清矢量 PDF",
                    run: onExportPdf,
                  },
                  {
                    id: "share",
                    group: isEn ? "Actions" : "常用操作",
                    label: isEn ? "Publish Public Share Link" : "发布公开分享链接",
                    run: onOpenShare,
                  },
                  {
                    id: "add-slide",
                    group: isEn ? "Actions" : "常用操作",
                    label: isEn ? "Insert New Slide After Current" : "在当前页后新增一页",
                    run: addSlideAfter,
                  },
                  ...deck.slides.map((s, idx) => ({
                    id: `slide-${s.id}`,
                    group: isEn ? "Jump to Slide" : "跳转到页面",
                    label: `${String(idx + 1).padStart(2, "0")} · ${s.title}`,
                    run: () => onSelectSlide(idx),
                  })),
                  ...BUILT_IN_THEMES.map((th) => ({
                    id: `theme-${th.id}`,
                    group: isEn ? "Switch Theme" : "切换视觉风格",
                    label: isEn ? `${th.name} (${th.isDark ? "Dark" : "Light"})` : `${th.nameZh} · ${th.taglineZh ?? ""}`,
                    run: () => onMutateDeck((prev) => ({ ...prev, themeId: th.id })),
                  })),
                  ...ALL_LAYOUTS.map((l) => ({
                    id: `layout-${l}`,
                    group: isEn ? "Change Slide Layout" : "切换当前页版式",
                    label: LAYOUT_LABELS[locale][l],
                    run: () => switchLayout(l),
                  })),
                ];

                const filtered = q
                  ? actions.filter((a) => `${a.group} ${a.label}`.toLowerCase().includes(q))
                  : actions.slice(0, 12);

                if (filtered.length === 0) {
                  return (
                    <div className="px-3 py-6 text-center" style={{ color: "var(--ink-muted)" }}>
                      {isEn ? "No matching commands" : "未找到匹配的快捷操作"}
                    </div>
                  );
                }

                return filtered.slice(0, 16).map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      setShowCmdPalette(false);
                      act.run();
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition hover:bg-black/[0.04]"
                  >
                    <span className="truncate font-medium">{act.label}</span>
                    <span className="shrink-0 text-[10.5px]" style={{ color: "var(--ink-muted)" }}>
                      {act.group}
                    </span>
                  </button>
                ));
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
