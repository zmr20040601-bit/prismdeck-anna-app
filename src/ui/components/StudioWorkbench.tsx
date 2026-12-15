import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Bold,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Film,
  ImagePlus,
  LayoutGrid,
  Palette,
  Paperclip,
  PenTool,
  Play,
  Plus,
  Presentation,
  Redo2,
  Search,
  Shapes,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Type,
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
  type SlideElement,
  type SlideTransition,
  type ThemeConfig,
} from "../../domain/schema/deck";
import { BUILT_IN_THEMES, buildBrandTheme } from "../../domain/theme/themes";
import { autoFixSlide, lintDeck } from "../../domain/linter/linter";
import {
  analyzeDeckStory,
  buildInstantCoachQuestions,
  evaluatePacingFit,
  type QaDefenseItem,
} from "../../domain/analysis/storyAnalysis";
import {
  extractDominantHexFromImage,
  parseUploadedFile,
} from "../../adapters/fileParsers";
import type { CorsBlockedSlide } from "../../adapters/pptxExporter";
import type { AiChatAttachment } from "../../ports/hostPort";
import {
  DENSITY_LABELS,
  LAYOUT_LABELS,
  getStrings,
  type UiLocale,
} from "../i18n/strings";
import { SlideCanvas } from "./SlideCanvas";
import { CirArrowUpRight, DraftingStatusPill, PrismMark } from "./CirrusPrimitives";
import {
  formatLassoInstruction,
  type LassoSelection,
} from "../../domain/layout/lassoHitTest";

interface StudioWorkbenchProps {
  locale: UiLocale;
  deck: Deck;
  theme: ThemeConfig;
  activeSlideIndex: number;
  imagePreviewUrls: Record<string, string>;
  elementImageUrls?: Record<string, string>;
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
  onOpenImagePicker: (mode?: "layout" | "element") => void;
  onRunBatchAnnotations: () => void;
  onFreeformAiCommand: (instruction: string, attachments?: AiChatAttachment[]) => Promise<string>;
  onContinueStream: () => void;
  onSpeakNotes?: (text: string) => Promise<string>;
  onGenerateQaCoach?: (audience: string) => Promise<QaDefenseItem[]>;
}

type OpenPopover = null | "insert" | "layout" | "transition" | "export" | "status";
type OpenDrawer = null | "ai" | "style" | "coach" | "chart";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  attachments?: AiChatAttachment[];
}

async function readImageFileForVision(file: File): Promise<AiChatAttachment> {
  const allowedMimes = new Set([
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "image/bmp",
    "image/svg+xml",
  ]);
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.readAsDataURL(file);
  });

  // Downscale large images (>350KB) client-side so vision calls stay fast & well under 20MB
  let finalDataUrl = rawDataUrl;
  let mimeType = allowedMimes.has(file.type) ? file.type : "image/png";
  if (
    file.size > 350_000 &&
    typeof document !== "undefined" &&
    typeof Image !== "undefined" &&
    file.type !== "image/svg+xml" &&
    file.type !== "image/gif"
  ) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error("decode timeout")), 1500);
        const el = new Image();
        el.onload = () => {
          window.clearTimeout(timer);
          resolve(el);
        };
        el.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error("decode failed"));
        };
        el.src = rawDataUrl;
      });
      const maxDim = 1600;
      if (img.naturalWidth > maxDim || img.naturalHeight > maxDim) {
        const scale = maxDim / Math.max(img.naturalWidth, img.naturalHeight);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          mimeType = file.type === "image/png" ? "image/png" : "image/jpeg";
          finalDataUrl = canvas.toDataURL(mimeType, 0.88);
        }
      }
    } catch {
      // Keep original data URL when canvas decode is unavailable or times out
    }
  }

  const comma = finalDataUrl.indexOf(",");
  const dataBase64 = comma >= 0 ? finalDataUrl.slice(comma + 1) : finalDataUrl;
  return {
    id: createId("att"),
    kind: "image",
    name: file.name || "image.png",
    mimeType,
    dataBase64,
    previewUrl: finalDataUrl,
  };
}

export const StudioWorkbench: React.FC<StudioWorkbenchProps> = ({
  locale,
  deck,
  theme,
  activeSlideIndex,
  imagePreviewUrls,
  elementImageUrls = {},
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
  onFreeformAiCommand,
  onContinueStream,
  onSpeakNotes,
  onGenerateQaCoach,
}) => {
  const t = getStrings(locale);
  const isEn = locale === "en";

  const [drawer, setDrawer] = useState<OpenDrawer>(null);
  const [popover, setPopover] = useState<OpenPopover>(null);
  const [insertSub, setInsertSub] = useState<"root" | "shape" | "video">("root");
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [transitionNonce, setTransitionNonce] = useState(0);
  const [lassoMode, setLassoMode] = useState(false);
  const [activeLasso, setActiveLasso] = useState<LassoSelection | null>(null);
  const [lassoPrompt, setLassoPrompt] = useState("");
  const [aiToast, setAiToast] = useState<string | null>(null);

  // Freeform AI conversational state (zero canned presets!)
  const [aiDraft, setAiDraft] = useState("");
  const [aiAttachments, setAiAttachments] = useState<AiChatAttachment[]>([]);
  const [aiAttachError, setAiAttachError] = useState<string | null>(null);
  const [isDraggingAiFile, setIsDraggingAiFile] = useState(false);
  const [chatLog, setChatLog] = useState<ChatTurn[]>([]);
  const aiFileInputRef = useRef<HTMLInputElement | null>(null);

  // Style / Coach / Video state
  const [designFilter, setDesignFilter] = useState<"all" | "light" | "dark">("all");
  const [audienceInput, setAudienceInput] = useState("");
  const [targetMinutes, setTargetMinutes] = useState<number>(5);
  const [aiQaItems, setAiQaItems] = useState<QaDefenseItem[] | null>(null);
  const [injectedQaIds, setInjectedQaIds] = useState<Set<string>>(() => new Set());
  const [videoUrlDraft, setVideoUrlDraft] = useState("");

  // Chrome & Utilities
  const [notesOpen, setNotesOpen] = useState(false);
  const [showCmdPalette, setShowCmdPalette] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [speakingState, setSpeakingState] = useState<"idle" | "loading" | "playing">("idle");

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const pptxThemeInputRef = useRef<HTMLInputElement | null>(null);
  const videoFileRef = useRef<HTMLInputElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const headerActionsRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const safeIdx = Math.min(activeSlideIndex, Math.max(0, deck.slides.length - 1));
  const slide = deck.slides[safeIdx];

  const selectedElement = useMemo(
    () => (slide?.elements ?? []).find((e) => e.id === selectedElId) ?? null,
    [slide?.elements, selectedElId],
  );

  React.useEffect(() => {
    setSelectedElId(null);
    setActiveLasso(null);
  }, [slide?.id]);

  React.useEffect(() => {
    if (!aiToast) return;
    const timer = window.setTimeout(() => setAiToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [aiToast]);

  React.useEffect(() => {
    chatEndRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [chatLog.length, isBusyAi]);

  // Keyboard shortcuts
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdQuery("");
        setShowCmdPalette((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setDrawer((d) => (d === "ai" ? null : "ai"));
      } else if (e.key === "Escape") {
        setShowCmdPalette(false);
        setPopover(null);
        if (activeLasso) setActiveLasso(null);
        else if (lassoMode) setLassoMode(false);
        else if (selectedElId) setSelectedElId(null);
        else setDrawer(null);
      } else if (!isTyping && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        setSelectedElId(null);
        setPopover(null);
        setLassoMode((v) => {
          if (v) setActiveLasso(null);
          return !v;
        });
      } else if (!isTyping && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          if (canRedo) onRedo();
        } else if (canUndo) {
          onUndo();
        }
      } else if (!isTyping && (e.key === "Backspace" || e.key === "Delete") && selectedElId && slide) {
        e.preventDefault();
        onUpdateSlide(slide.id, (prev) => ({
          ...prev,
          elements: (prev.elements ?? []).filter((el) => el.id !== selectedElId),
        }));
        setSelectedElId(null);
      } else if (!isTyping && e.altKey && e.key === "ArrowDown") {
        e.preventDefault();
        onSelectSlide(Math.min(deck.slides.length - 1, activeSlideIndex + 1));
      } else if (!isTyping && e.altKey && e.key === "ArrowUp") {
        e.preventDefault();
        onSelectSlide(Math.max(0, activeSlideIndex - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canUndo, canRedo, onUndo, onRedo, onSelectSlide, activeSlideIndex, deck.slides.length, selectedElId, slide, onUpdateSlide, activeLasso, lassoMode]);

  React.useEffect(() => {
    if (!popover) return;
    const onPointerDown = (e: MouseEvent) => {
      const node = e.target as Node;
      if (!toolbarRef.current?.contains(node) && !headerActionsRef.current?.contains(node)) {
        setPopover(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [popover]);

  React.useEffect(() => {
    return () => {
      audioPlayerRef.current?.pause();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const lintIssues = useMemo(() => lintDeck(deck, theme), [deck, theme]);
  const slideIssues = useMemo(
    () => lintIssues.filter((i) => i.slideId === slide?.id),
    [lintIssues, slide?.id],
  );
  const timing = useMemo(() => estimateSpeakingSeconds(deck.slides), [deck.slides]);
  const storyReport = useMemo(() => analyzeDeckStory(deck), [deck]);
  const pacingFit = useMemo(
    () => evaluatePacingFit(storyReport.totalSeconds, Math.max(1, targetMinutes)),
    [storyReport.totalSeconds, targetMinutes],
  );
  const activeQaItems = useMemo(
    () =>
      aiQaItems && aiQaItems.length > 0
        ? aiQaItems
        : buildInstantCoachQuestions(deck, "executive", locale).slice(0, 2),
    [aiQaItems, deck, locale],
  );

  const paginationIndices = useMemo(() => {
    const total = deck.slides.length;
    if (total <= 7) return Array.from({ length: total }, (_, i) => i);
    const set = new Set<number>([0, total - 1, safeIdx]);
    if (safeIdx > 0) set.add(safeIdx - 1);
    if (safeIdx < total - 1) set.add(safeIdx + 1);
    return Array.from(set).sort((a, b) => a - b);
  }, [deck.slides.length, safeIdx]);

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
  };

  if (!slide) return null;

  const isPortrait = (deck.aspectRatio ?? "16:9") === "9:16";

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

  // === Manual PPT Element Insertion ===
  const insertTextBox = () => {
    const id = createId("el");
    const el: SlideElement = {
      id,
      kind: "text",
      x: isPortrait ? 1.0 : 4.2,
      y: isPortrait ? 5.6 : 3.1,
      w: isPortrait ? 5.4 : 4.6,
      h: 1.05,
      text: isEn ? "Double-click to edit" : "双击编辑文字",
      fontSizePt: 18,
      bold: false,
      color: theme.ink,
      fill: theme.surface,
      align: "left",
    };
    onUpdateSlide(slide.id, (prev) => ({ ...prev, elements: [...(prev.elements ?? []), el] }));
    setSelectedElId(id);
    setPopover(null);
  };

  const insertShape = (preset: "card" | "badge" | "circle" | "highlight") => {
    const id = createId("el");
    const base: SlideElement =
      preset === "badge"
        ? {
            id,
            kind: "shape",
            shapeType: "rounded",
            x: isPortrait ? 1.6 : 8.6,
            y: isPortrait ? 4.8 : 1.1,
            w: 2.6,
            h: 0.62,
            text: isEn ? "KEY POINT" : "核心亮点",
            fontSizePt: 13,
            bold: true,
            fill: theme.accent,
            color: theme.accentInk,
            align: "center",
          }
        : preset === "circle"
          ? {
              id,
              kind: "shape",
              shapeType: "ellipse",
              x: isPortrait ? 2.8 : 9.4,
              y: isPortrait ? 6.0 : 4.4,
              w: 1.8,
              h: 1.8,
              text: "100%",
              fontSizePt: 22,
              bold: true,
              fill: theme.accent,
              color: theme.accentInk,
              align: "center",
            }
          : preset === "highlight"
            ? {
                id,
                kind: "shape",
                shapeType: "rect",
                x: isPortrait ? 0.9 : 1.0,
                y: isPortrait ? 9.8 : 5.7,
                w: isPortrait ? 5.6 : 11.3,
                h: 0.82,
                text: isEn ? "Key takeaway" : "双击编辑结论条",
                fontSizePt: 14,
                bold: true,
                fill: theme.accent,
                color: theme.accentInk,
                align: "center",
              }
            : {
                id,
                kind: "shape",
                shapeType: "rounded",
                x: isPortrait ? 1.1 : 7.8,
                y: isPortrait ? 6.4 : 2.3,
                w: isPortrait ? 5.2 : 4.2,
                h: 2.2,
                text: isEn ? "Note card" : "双击输入内容",
                fontSizePt: 15,
                bold: false,
                fill: theme.surface,
                stroke: theme.border,
                color: theme.ink,
                align: "center",
              };
    onUpdateSlide(slide.id, (prev) => ({ ...prev, elements: [...(prev.elements ?? []), base] }));
    setSelectedElId(id);
    setPopover(null);
  };

  const insertVideo = (url: string, label: string) => {
    const clean = url.trim();
    if (!clean) return;
    const id = createId("el");
    const el: SlideElement = {
      id,
      kind: "video",
      x: isPortrait ? 0.9 : 6.8,
      y: isPortrait ? 5.4 : 2.1,
      w: isPortrait ? 5.6 : 5.4,
      h: isPortrait ? 3.4 : 3.4,
      videoUrl: clean,
      videoLabel: label || (isEn ? "Video" : "视频"),
    };
    onUpdateSlide(slide.id, (prev) => ({ ...prev, elements: [...(prev.elements ?? []), el] }));
    setSelectedElId(id);
    setVideoUrlDraft("");
    setPopover(null);
  };

  const updateSelectedElement = (patch: Partial<SlideElement>) => {
    if (!selectedElId) return;
    onUpdateSlide(slide.id, (prev) => ({
      ...prev,
      elements: (prev.elements ?? []).map((e) => (e.id === selectedElId ? { ...e, ...patch } : e)),
    }));
  };

  const bringSelectedToFront = () => {
    if (!selectedElId) return;
    onUpdateSlide(slide.id, (prev) => {
      const list = prev.elements ?? [];
      const target = list.find((e) => e.id === selectedElId);
      if (!target) return prev;
      return { ...prev, elements: [...list.filter((e) => e.id !== selectedElId), target] };
    });
  };

  const deleteSelectedElement = () => {
    if (!selectedElId) return;
    onUpdateSlide(slide.id, (prev) => ({
      ...prev,
      elements: (prev.elements ?? []).filter((e) => e.id !== selectedElId),
    }));
    setSelectedElId(null);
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

  const moveSlide = (idx: number, dir: -1 | 1) => reorderSlide(idx, idx + dir);

  // Queue current text for multi-slide batch execution
  const queueAnnotation = () => {
    if (!aiDraft.trim()) return;
    onMutateDeck((prev) => ({
      ...prev,
      annotations: [
        ...prev.annotations,
        {
          id: createId("ann"),
          slideId: slide.id,
          note: aiDraft.trim(),
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    setAiDraft("");
  };

  const addAiFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setAiAttachError(null);
    const list = Array.from(files);
    const added: AiChatAttachment[] = [];
    const errors: string[] = [];
    let currentImageCount = aiAttachments.filter((a) => a.kind === "image").length;

    for (const file of list) {
      if (file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name)) {
        if (currentImageCount >= 4) {
          errors.push(isEn ? "Up to 4 images per message." : "单条消息最多附带 4 张图片。");
          continue;
        }
        if (file.size > 18 * 1024 * 1024) {
          errors.push(isEn ? `${file.name} exceeds 18MB.` : `${file.name} 超过 18MB 上限。`);
          continue;
        }
        try {
          const att = await readImageFileForVision(file);
          added.push(att);
          currentImageCount++;
        } catch {
          errors.push(isEn ? `Could not read ${file.name}.` : `无法读取图片 ${file.name}。`);
        }
      } else {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const parsed = await parseUploadedFile({ name: file.name, bytes });
          const excerpt = parsed.citations.map((c) => c.excerpt).join("\n").trim();
          if (excerpt) {
            added.push({
              id: createId("att"),
              kind: "document",
              name: file.name,
              mimeType: file.type || "text/plain",
              docExcerpt: excerpt.slice(0, 4000),
            });
          } else {
            errors.push(parsed.warning || (isEn ? `No readable text in ${file.name}.` : `未能从 ${file.name} 提取有效文本。`));
          }
        } catch {
          errors.push(isEn ? `Unsupported file ${file.name}.` : `暂不支持解析 ${file.name}。`);
        }
      }
    }

    if (added.length > 0) {
      setAiAttachments((prev) => [...prev, ...added]);
    }
    if (errors.length > 0) {
      setAiAttachError(errors.join(" "));
    }
  };

  // Send ANY freeform command (with optional vision images/docs) to the omnipotent AI Deck Agent
  const submitFreeformAi = async () => {
    const raw = aiDraft.trim();
    const sentAttachments = [...aiAttachments];
    if ((!raw && sentAttachments.length === 0) || isBusyAi) return;
    setAiDraft("");
    setAiAttachments([]);
    setAiAttachError(null);
    const displayText =
      raw ||
      (isEn ? "Analyze the attached image(s)" : "请分析我导入的图片内容");
    setChatLog((prev) => [
      ...prev,
      {
        id: createId("u"),
        role: "user",
        text: displayText,
        attachments: sentAttachments.length > 0 ? sentAttachments : undefined,
      },
    ]);
    const promptWithSelection =
      selectedElement && raw
        ? `${raw}\n(Context: user selected canvas ${selectedElement.kind} element id="${selectedElement.id}" with text="${selectedElement.text ?? ""}")`
        : raw;
    const reply = await onFreeformAiCommand(promptWithSelection, sentAttachments);
    setChatLog((prev) => [
      ...prev,
      {
        id: createId("a"),
        role: "assistant",
        text: reply || (isEn ? "Done." : "已完成调整。"),
      },
    ]);
  };

  // Execute surgical AI edit on the circled region
  const submitLassoAi = async () => {
    const raw = lassoPrompt.trim();
    if (!raw || !activeLasso || isBusyAi) return;
    const targetsSummary = activeLasso.targets.map((x) => x.label).join("、");
    const fullInstruction = formatLassoInstruction(activeLasso, raw);
    setLassoPrompt("");
    setChatLog((prev) => [
      ...prev,
      {
        id: createId("u"),
        role: "user",
        text: targetsSummary ? `[${targetsSummary}] ${raw}` : raw,
      },
    ]);
    const reply = await onFreeformAiCommand(fullInstruction);
    const doneText = reply || (isEn ? "Updated the circled region." : "已完成圈选区域优化。");
    setChatLog((prev) => [...prev, { id: createId("a"), role: "assistant", text: doneText }]);
    setActiveLasso(null);
    setLassoMode(false);
    setAiToast(doneText);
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
        // Fallback to local speech synthesis
      }
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = isEn ? "en-US" : "zh-CN";
      utter.onend = () => setSpeakingState("idle");
      utter.onerror = () => setSpeakingState("idle");
      setSpeakingState("playing");
      window.speechSynthesis.speak(utter);
    } else {
      setSpeakingState("idle");
    }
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

  const transitionLabels: Record<SlideTransition, string> = {
    none: isEn ? "None" : "无动效",
    fade: isEn ? "Fade" : "淡入",
    slide: isEn ? "Slide" : "推进",
    zoom: isEn ? "Zoom" : "缩放",
    lift: isEn ? "Lift" : "上浮",
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <input
        ref={videoFileRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) insertVideo(URL.createObjectURL(f), f.name);
          e.target.value = "";
        }}
      />

      {/* Calm Minimal Top Bar */}
      <header
        className="relative flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 text-xs"
        style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBackHome}
            className="cir-btn-ghost"
            style={{ height: 32, padding: "0 11px" }}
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

          {saveStatus === "saving" && (
            <span className="hidden text-[11px] sm:inline" style={{ color: "var(--ink-muted)" }}>
              {isEn ? "Saving…" : "保存中…"}
            </span>
          )}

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

        <div ref={headerActionsRef} className="flex items-center gap-2">
          {isBusyAi && <DraftingStatusPill label={isEn ? "Working…" : "AI 处理中…"} />}

          <button
            type="button"
            onClick={() => {
              setCmdQuery("");
              setShowCmdPalette(true);
            }}
            className="cir-btn-ghost hidden lg:inline-flex"
            style={{ height: 32, padding: "0 10px" }}
            title="⌘K"
          >
            <Search className="h-3.5 w-3.5 opacity-70" />
            <kbd className="cir-kbd" style={{ height: 18, padding: "0 6px", fontSize: 10 }}>
              ⌘ K
            </kbd>
          </button>

          {/* Compact Status / CU Dot Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setPopover((p) => (p === "status" ? null : "status"))}
              className="cir-btn-ghost"
              style={{ height: 32, padding: "0 10px" }}
              title={isEn ? "Status & Usage" : "状态与用量"}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: lintIssues.length > 0 ? "var(--warn)" : "var(--ok)" }}
              />
              <span style={{ color: "var(--ink-muted)" }}>{totalSessionCu} CU</span>
            </button>

            {popover === "status" && (
              <div
                className="cir-popover absolute right-0 top-10 z-50 w-72 rounded-2xl border p-3.5 text-xs"
                style={{
                  background: "var(--surface-1)",
                  borderColor: "var(--border-subtle)",
                  boxShadow: "var(--shadow-composer)",
                  transformOrigin: "top right",
                }}
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="font-semibold">
                    {isEn ? "Status & Usage" : "状态与用量"}
                  </span>
                  <strong className="text-[11.5px]">
                    {totalSessionCu} CU
                    {remainingCu !== null ? ` / ${remainingCu}` : ""}
                  </strong>
                </div>
                {lintIssues.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPopover(null);
                      setDrawer("style");
                    }}
                    className="mb-2.5 flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-left"
                    style={{ background: "var(--surface-0)", borderColor: "var(--warn)" }}
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="h-3.5 w-3.5" style={{ color: "var(--warn)" }} />
                      {isEn ? `${lintIssues.length} layout tips` : `${lintIssues.length} 项排版建议`}
                    </span>
                    <span className="text-[11px]" style={{ color: "var(--signal)" }}>
                      {isEn ? "Fix" : "查看"}
                    </span>
                  </button>
                )}
                {ledger.length === 0 ? (
                  <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn ? "No AI credits spent yet." : "本次会话尚未消耗额度。"}
                  </div>
                ) : (
                  <div className="flex max-h-36 flex-col gap-1 overflow-y-auto">
                    {ledger.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px]"
                        style={{ background: "var(--surface-0)" }}
                      >
                        <span className="truncate">{item.action}</span>
                        <strong>{item.cu} CU</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onPresent}
            className="cir-btn-ghost"
            style={{ height: 32, padding: "0 11px" }}
          >
            <Play className="h-3.5 w-3.5" />
            <span>{t.present}</span>
          </button>

          <button
            type="button"
            onClick={onOpenShare}
            className="cir-btn-ghost"
            style={{ height: 32, padding: "0 11px" }}
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>{t.share}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => setPopover((p) => (p === "export" ? null : "export"))}
              className="cir-btn cir-btn-sm"
              style={{ height: 32 }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isExporting ? t.exporting : isEn ? "Export" : "导出"}</span>
            </button>
            {popover === "export" && (
              <div
                className="cir-popover absolute right-0 top-10 z-50 w-52 overflow-hidden rounded-2xl border p-1.5 text-xs"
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
                    setPopover(null);
                    onExportPptx();
                  }}
                  className="cir-hover-row flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left font-medium transition"
                >
                  <span>PowerPoint</span>
                  <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>.pptx</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPopover(null);
                    onExportPdf();
                  }}
                  className="cir-hover-row flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left font-medium transition"
                >
                  <span>{isEn ? "Vector PDF" : "矢量 PDF"}</span>
                  <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>.pdf</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPopover(null);
                    onExportPngZip();
                  }}
                  className="cir-hover-row flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left font-medium transition"
                >
                  <span>{isEn ? "PNG Pack" : "高清图片"}</span>
                  <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>.zip</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Slide Rail */}
        <aside
          className="flex w-44 shrink-0 flex-col border-r lg:w-48"
          style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
        >
          <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
            {deck.slides.map((s, idx) => {
              const isSelected = idx === safeIdx;
              const annCount = deck.annotations.filter((a) => a.slideId === s.id).length;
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
                      className="truncate font-semibold"
                      style={{ color: isSelected ? "var(--signal)" : "var(--ink-muted)" }}
                    >
                      {String(idx + 1).padStart(2, "0")} · {LAYOUT_LABELS[locale][s.layout]}
                    </span>
                    {annCount > 0 && (
                      <span
                        className="rounded-full px-1.5 text-[9.5px] font-semibold text-white"
                        style={{ background: "var(--signal)" }}
                      >
                        {annCount}
                      </span>
                    )}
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
                        elementImageUrls={elementImageUrls}
                        interactive={false}
                      />
                    </div>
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
                        className="cir-hover-row cursor-pointer rounded-full p-1"
                        title={isEn ? "Move up" : "上移"}
                      >
                        <ArrowUp className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          moveSlide(idx, 1);
                        }}
                        className="cir-hover-row cursor-pointer rounded-full p-1"
                        title={isEn ? "Move down" : "下移"}
                      >
                        <ArrowDown className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSlide(idx);
                        }}
                        className="cir-hover-row cursor-pointer rounded-full p-1 text-red-500"
                        title={isEn ? "Delete" : "删除"}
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
              style={{ height: 32, fontSize: 12 }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.addSlide}</span>
            </button>
            <button
              type="button"
              onClick={duplicateSlide}
              title={isEn ? "Duplicate" : "复制页"}
              className="cir-btn-ghost"
              style={{ height: 32, width: 32, padding: 0 }}
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </aside>

        {/* Center Full-Focus Stage */}
        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Minimal 5-Control Floating Toolbar */}
          <div
            ref={toolbarRef}
            className="relative z-30 flex shrink-0 items-center justify-center px-4 pt-3.5 pb-1"
          >
            <div
              className="inline-flex items-center gap-0.5 rounded-full border px-1.5 py-1 text-[12px]"
              style={{
                background: "var(--surface-1)",
                borderColor: "var(--border-subtle)",
                boxShadow: "var(--shadow-card)",
              }}
            >
              {/* 1. Unified "+ 插入" Popover (Text / Image / Shape / Video) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setInsertSub("root");
                    setPopover((p) => (p === "insert" ? null : "insert"));
                  }}
                  className="cir-hover-row inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition"
                  style={popover === "insert" ? { color: "var(--signal)" } : undefined}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isEn ? "Insert" : "插入"}</span>
                </button>
                {popover === "insert" && (
                  <div
                    className="cir-popover absolute left-0 top-10 z-50 w-64 rounded-2xl border p-2 text-xs"
                    style={{
                      background: "var(--surface-1)",
                      borderColor: "var(--border-subtle)",
                      boxShadow: "var(--shadow-composer)",
                    }}
                  >
                    {insertSub === "root" && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={insertTextBox}
                          className="cir-hover-row flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-left font-medium transition"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <Type className="h-3.5 w-3.5" />
                          <span>{isEn ? "Text Box" : "文本框"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPopover(null);
                            onOpenImagePicker("element");
                          }}
                          className="cir-hover-row flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-left font-medium transition"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>{isEn ? "Image" : "图片"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setInsertSub("shape")}
                          className="cir-hover-row flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-left font-medium transition"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <Shapes className="h-3.5 w-3.5" />
                          <span>{isEn ? "Shape" : "形状"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setInsertSub("video")}
                          className="cir-hover-row flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-left font-medium transition"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <Film className="h-3.5 w-3.5" />
                          <span>{isEn ? "Video" : "视频"}</span>
                        </button>
                      </div>
                    )}

                    {insertSub === "shape" && (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => setInsertSub("root")}
                          className="flex cursor-pointer items-center gap-1 px-1 text-[11px]"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          <ArrowLeft className="h-3 w-3" />
                          <span>{isEn ? "Shape" : "选择形状"}</span>
                        </button>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              ["card", isEn ? "Card" : "圆角卡片"],
                              ["badge", isEn ? "Pill Tag" : "强调标签"],
                              ["circle", isEn ? "Circle" : "圆形徽章"],
                              ["highlight", isEn ? "Banner" : "结论横条"],
                            ] as const
                          ).map(([kind, label]) => (
                            <button
                              key={kind}
                              type="button"
                              onClick={() => insertShape(kind)}
                              className="cir-hover-row cursor-pointer rounded-xl border px-2.5 py-2 text-left font-medium"
                              style={{ borderColor: "var(--border-subtle)" }}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {insertSub === "video" && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => setInsertSub("root")}
                          className="flex cursor-pointer items-center gap-1 px-1 text-[11px]"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          <ArrowLeft className="h-3 w-3" />
                          <span>{isEn ? "Video" : "插入视频"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => videoFileRef.current?.click()}
                          className="cir-btn-ghost w-full"
                          style={{ height: 32 }}
                        >
                          <span>{isEn ? "Local MP4 / WebM" : "上传本地视频"}</span>
                        </button>
                        <div className="flex items-center gap-1.5">
                          <input
                            value={videoUrlDraft}
                            onChange={(e) => setVideoUrlDraft(e.target.value)}
                            placeholder={isEn ? "Paste video URL…" : "或粘贴视频链接…"}
                            className="min-w-0 flex-1 rounded-full border px-3 py-1.5 text-[11.5px] outline-none focus:border-[var(--signal)]"
                            style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                          />
                          <button
                            type="button"
                            disabled={!videoUrlDraft.trim()}
                            onClick={() => insertVideo(videoUrlDraft, isEn ? "Video" : "视频")}
                            className="cir-btn cir-btn-sm"
                            style={{ height: 30, padding: "0 11px", fontSize: 11.5 }}
                          >
                            {isEn ? "Add" : "添加"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 1b. Freehand Circle-to-Edit AI Pen */}
              <button
                type="button"
                onClick={() => {
                  setPopover(null);
                  setSelectedElId(null);
                  setLassoMode((v) => {
                    if (v) setActiveLasso(null);
                    return !v;
                  });
                }}
                className="cir-hover-row inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition"
                style={
                  lassoMode
                    ? { background: "var(--signal)", color: "#ffffff" }
                    : undefined
                }
                title={isEn ? "Circle any area to edit with AI (D)" : "用笔圈选任意区域让 AI 定点修改 (D)"}
              >
                <PenTool className="h-3.5 w-3.5" />
                <span>{lassoMode ? (isEn ? "Circling" : "圈选中") : isEn ? "Circle Edit" : "圈选改"}</span>
              </button>

              {/* 2. Layout Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPopover((p) => (p === "layout" ? null : "layout"))}
                  className="cir-hover-row inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition"
                  style={popover === "layout" ? { color: "var(--signal)" } : undefined}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>{isEn ? "Layout" : "版式"}</span>
                </button>
                {popover === "layout" && (
                  <div
                    className="cir-popover absolute left-1/2 top-10 z-50 w-64 -translate-x-1/2 rounded-2xl border p-2.5 text-xs"
                    style={{
                      background: "var(--surface-1)",
                      borderColor: "var(--border-subtle)",
                      boxShadow: "var(--shadow-composer)",
                    }}
                  >
                    <div className="grid grid-cols-3 gap-1.5">
                      {ALL_LAYOUTS.map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => {
                            switchLayout(l);
                            setPopover(null);
                          }}
                          data-selected={slide.layout === l}
                          className="cir-card cursor-pointer px-1.5 py-1.5 text-center text-[11px] font-medium"
                          style={{ borderRadius: 10 }}
                        >
                          {LAYOUT_LABELS[locale][l]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Contextual Chart Data trigger (only on chart slides) */}
              {slide.layout === "chart" && slide.chart && (
                <button
                  type="button"
                  onClick={() => setDrawer((d) => (d === "chart" ? null : "chart"))}
                  className="cir-hover-row inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition"
                  style={
                    drawer === "chart"
                      ? { background: "var(--brand)", color: "var(--brand-fg)" }
                      : undefined
                  }
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>{isEn ? "Data" : "数据"}</span>
                </button>
              )}

              {/* 3. Motion Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPopover((p) => (p === "transition" ? null : "transition"))}
                  className="cir-hover-row inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition"
                  style={popover === "transition" ? { color: "var(--signal)" } : undefined}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {slide.transition && slide.transition !== "none"
                      ? transitionLabels[slide.transition]
                      : isEn
                        ? "Motion"
                        : "动效"}
                  </span>
                </button>
                {popover === "transition" && (
                  <div
                    className="cir-popover absolute left-1/2 top-10 z-50 w-40 -translate-x-1/2 space-y-0.5 rounded-2xl border p-1.5 text-xs"
                    style={{
                      background: "var(--surface-1)",
                      borderColor: "var(--border-subtle)",
                      boxShadow: "var(--shadow-composer)",
                    }}
                  >
                    {(["none", "fade", "slide", "zoom", "lift"] as SlideTransition[]).map((tr) => {
                      const active = (slide.transition ?? "none") === tr;
                      return (
                        <button
                          key={tr}
                          type="button"
                          onClick={() => {
                            onUpdateSlide(slide.id, (prev) => ({ ...prev, transition: tr }));
                            setTransitionNonce((n) => n + 1);
                            setPopover(null);
                          }}
                          className="cir-hover-row flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-left font-medium"
                          style={active ? { color: "var(--signal)" } : undefined}
                        >
                          <span>{transitionLabels[tr]}</span>
                          {active && <Check className="h-3.5 w-3.5" />}
                        </button>
                      );
                    })}
                    <div className="mt-1 border-t pt-1" style={{ borderColor: "var(--border-subtle)" }}>
                      <button
                        type="button"
                        onClick={() => {
                          const cur = slide.transition ?? "none";
                          onMutateDeck((prev) => ({
                            ...prev,
                            slides: prev.slides.map((s) => ({ ...s, transition: cur })),
                          }));
                          setTransitionNonce((n) => n + 1);
                          setPopover(null);
                        }}
                        className="cir-hover-row w-full cursor-pointer rounded-xl px-2.5 py-1.5 text-left text-[11px] font-medium"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {isEn ? "Apply to all slides" : "应用到全部页"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <span className="mx-1 h-4 w-[1px]" style={{ background: "var(--border-subtle)" }} />

              {/* 4. Style Drawer */}
              <button
                type="button"
                onClick={() => {
                  setPopover(null);
                  setDrawer((d) => (d === "style" ? null : "style"));
                }}
                className="cir-hover-row inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition"
                style={
                  drawer === "style"
                    ? { background: "var(--brand)", color: "var(--brand-fg)" }
                    : undefined
                }
              >
                <Palette className="h-3.5 w-3.5" />
                <span>{isEn ? "Style" : "外观"}</span>
              </button>

              {/* 5. Rehearse Drawer */}
              <button
                type="button"
                onClick={() => {
                  setPopover(null);
                  setDrawer((d) => (d === "coach" ? null : "coach"));
                }}
                className="cir-hover-row inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition"
                style={
                  drawer === "coach"
                    ? { background: "var(--brand)", color: "var(--brand-fg)" }
                    : undefined
                }
              >
                <Presentation className="h-3.5 w-3.5" />
                <span>{isEn ? "Rehearse" : "演讲"}</span>
              </button>
            </div>
          </div>

          {/* Contextual Floating Element Format Bar (Only when a free element is selected) */}
          {selectedElement && (
            <div className="z-20 flex shrink-0 justify-center px-4 pt-1.5">
              <div
                className="cir-popover inline-flex flex-wrap items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px]"
                style={{
                  background: "var(--surface-1)",
                  borderColor: "var(--signal)",
                  boxShadow: "0 0 0 3px var(--signal-ring), var(--shadow-card)",
                }}
              >
                {(selectedElement.kind === "text" || selectedElement.kind === "shape") && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElement({
                          fontSizePt: Math.max(10, (selectedElement.fontSizePt ?? 16) - 2),
                        })
                      }
                      className="cir-hover-row cursor-pointer rounded-full px-2 py-0.5 font-semibold"
                    >
                      A−
                    </button>
                    <span className="w-6 text-center text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      {selectedElement.fontSizePt ?? 16}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElement({
                          fontSizePt: Math.min(48, (selectedElement.fontSizePt ?? 16) + 2),
                        })
                      }
                      className="cir-hover-row cursor-pointer rounded-full px-2 py-0.5 font-semibold"
                    >
                      A+
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSelectedElement({ bold: !selectedElement.bold })}
                      className="cir-hover-row cursor-pointer rounded-full p-1"
                      style={
                        selectedElement.bold
                          ? { background: "var(--brand)", color: "var(--brand-fg)" }
                          : undefined
                      }
                    >
                      <Bold className="h-3 w-3" />
                    </button>
                    {(["left", "center", "right"] as const).map((al) => {
                      const Icon =
                        al === "left" ? AlignLeft : al === "center" ? AlignCenter : AlignRight;
                      return (
                        <button
                          key={al}
                          type="button"
                          onClick={() => updateSelectedElement({ align: al })}
                          className="cir-hover-row cursor-pointer rounded-full p-1"
                          style={
                            selectedElement.align === al
                              ? { background: "var(--surface-2)", color: "var(--signal)" }
                              : undefined
                          }
                        >
                          <Icon className="h-3 w-3" />
                        </button>
                      );
                    })}
                    <span className="h-3.5 w-[1px]" style={{ background: "var(--border-subtle)" }} />
                    {[theme.accent, theme.ink, theme.surface, theme.chartPalette[1] ?? "#2e7def"].map(
                      (hex, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            selectedElement.kind === "shape"
                              ? updateSelectedElement({
                                  fill: hex,
                                  color: hex === theme.surface ? theme.ink : theme.accentInk,
                                })
                              : updateSelectedElement({ color: hex })
                          }
                          className="h-4 w-4 cursor-pointer rounded-full border transition hover:scale-110"
                          style={{ background: hex, borderColor: "var(--border-strong)" }}
                        />
                      ),
                    )}
                    <span className="h-3.5 w-[1px]" style={{ background: "var(--border-subtle)" }} />
                  </>
                )}
                <button
                  type="button"
                  onClick={bringSelectedToFront}
                  className="cir-hover-row cursor-pointer rounded-full px-2 py-0.5 text-[11px]"
                >
                  {isEn ? "Front" : "置顶"}
                </button>
                <button
                  type="button"
                  onClick={deleteSelectedElement}
                  className="cir-hover-row cursor-pointer rounded-full p-1 text-red-500"
                  title="Backspace"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Huge Clean Slide Stage */}
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-4">
            {hasTruncatedStream && (
              <div
                className="mb-3 flex w-full max-w-4xl items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs"
                style={{ borderColor: "var(--warn)", background: "var(--surface-1)" }}
              >
                <span>
                  {isEn ? "More slides remaining." : "还有剩余页面未生成完。"}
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
                style={{ borderColor: "var(--warn)", background: "var(--surface-1)" }}
              >
                <span>
                  {isEn
                    ? `${exportCorsBlocked.length} external image(s) need local saving before export.`
                    : `${exportCorsBlocked.length} 张外链图片需转存后才能完整导出。`}
                </span>
                <button
                  type="button"
                  onClick={() => onImportCorsImages(exportCorsBlocked)}
                  className="cir-btn cir-btn-sm"
                >
                  <span>{isEn ? "Save Images" : "一键转存"}</span>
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

            <div className="relative w-full" style={{ maxWidth: isPortrait ? 340 : drawer ? 840 : 980 }}>
              <SlideCanvas
                slide={slide}
                theme={theme}
                density={deck.density}
                aspectRatio={deck.aspectRatio}
                fontPreset={deck.fontPreset}
                slideNumber={safeIdx + 1}
                sources={deck.sources}
                imageUrl={imagePreviewUrls[slide.id]}
                elementImageUrls={elementImageUrls}
                selectedElementId={selectedElId}
                transitionNonce={transitionNonce}
                lassoMode={lassoMode}
                activeLasso={activeLasso}
                locale={locale}
                onSelectElement={setSelectedElId}
                onSlideChange={(updater) => onUpdateSlide(slide.id, updater)}
                onRequestImagePicker={() => onOpenImagePicker("layout")}
                onLassoComplete={(sel) => {
                  setActiveLasso(sel);
                  setLassoPrompt("");
                }}
              />

              {/* Subtle Top Hint Pill while Pen Mode is armed */}
              {lassoMode && !activeLasso && (
                <div
                  className="cir-popover pointer-events-none absolute left-1/2 top-3 z-40 -translate-x-1/2 rounded-full border px-3.5 py-1 text-[11.5px] font-medium shadow-md"
                  style={{
                    background: "var(--surface-1)",
                    borderColor: "var(--signal)",
                    color: "var(--signal)",
                  }}
                >
                  {isEn ? "Draw around any text, image, or shape to edit" : "在画布上圈出任意文字、图片或图形"}
                </div>
              )}

              {/* Floating Inline AI Prompt right next to the circled area */}
              {activeLasso && (() => {
                const { x, y, w, h } = activeLasso.normBox;
                const leftPct = Math.max(3, Math.min(54, Math.round((x + w * 0.1) * 100)));
                const placeBelow = y + h < 0.72;
                const verticalStyle: React.CSSProperties = placeBelow
                  ? { top: `${Math.min(82, Math.round((y + h) * 100) + 2)}%` }
                  : { bottom: `${Math.min(82, Math.round((1 - y) * 100) + 2)}%` };
                const labels = activeLasso.targets.slice(0, 4).map((tItem) => tItem.label);
                return (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => e.stopPropagation()}
                    className="cir-popover absolute z-40 w-[360px] max-w-[92%] rounded-2xl border p-2.5 text-xs"
                    style={{
                      left: `${leftPct}%`,
                      ...verticalStyle,
                      background: "var(--surface-1)",
                      borderColor: "var(--signal)",
                      boxShadow: "0 0 0 3px var(--signal-ring), var(--shadow-composer)",
                    }}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1">
                        {labels.length > 0 ? (
                          labels.map((lbl, idx) => (
                            <span
                              key={idx}
                              className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                              style={{ background: "var(--signal-soft)", color: "var(--signal)" }}
                            >
                              {lbl}
                            </span>
                          ))
                        ) : (
                          <span
                            className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                            style={{ background: "var(--signal-soft)", color: "var(--signal)" }}
                          >
                            {isEn ? "Selected Area" : "选定区域"}
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {activeLasso.hasImageTarget && (
                          <button
                            type="button"
                            onClick={() => {
                              const hasLayoutImg = activeLasso.targets.some((ti) => ti.kind === "image");
                              setActiveLasso(null);
                              setLassoMode(false);
                              onOpenImagePicker(hasLayoutImg ? "layout" : "element");
                            }}
                            className="cir-btn-ghost"
                            style={{ height: 22, padding: "0 8px", fontSize: 10.5 }}
                          >
                            <ImagePlus className="h-3 w-3" />
                            <span>{isEn ? "Swap Image" : "换图"}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveLasso(null)}
                          className="cir-hover-row cursor-pointer rounded-full p-1 opacity-60 hover:opacity-100"
                          title="Esc"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        autoFocus
                        value={lassoPrompt}
                        onChange={(e) => setLassoPrompt(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void submitLassoAi();
                          }
                        }}
                        placeholder={
                          isEn ? "Tell AI how to edit this…" : "告诉 AI 怎么改这里…"
                        }
                        className="min-w-0 flex-1 rounded-full border px-3 py-1.5 text-[12px] outline-none focus:border-[var(--signal)]"
                        style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                      />
                      <button
                        type="button"
                        disabled={!lassoPrompt.trim() || isBusyAi}
                        onClick={() => void submitLassoAi()}
                        className="cir-btn cir-btn-sm shrink-0"
                        style={{ height: 32, padding: "0 12px", fontSize: 11.5 }}
                      >
                        <span>{isBusyAi ? "…" : isEn ? "Edit" : "改这里"}</span>
                        <CirArrowUpRight />
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Brief Floating Confirmation Toast after Lasso Edit */}
            {aiToast && (
              <div
                className="cir-popover absolute bottom-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2.5 rounded-full border px-4 py-2 text-xs shadow-lg"
                style={{
                  background: "var(--surface-1)",
                  borderColor: "var(--border-subtle)",
                  boxShadow: "var(--shadow-composer)",
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--ok)" }} />
                <span className="max-w-xs truncate font-medium">{aiToast}</span>
                {canUndo && (
                  <button
                    type="button"
                    onClick={() => {
                      onUndo();
                      setAiToast(null);
                    }}
                    className="cursor-pointer border-0 bg-transparent p-0 font-semibold"
                    style={{ color: "var(--signal)" }}
                  >
                    {isEn ? "Undo" : "撤回"}
                  </button>
                )}
              </div>
            )}

            {deck.slides.length > 1 && (
              <div className="mt-3.5 flex items-center justify-center">
                <div className="cir-tabs" role="navigation" aria-label="Slide Pagination">
                  <button
                    type="button"
                    disabled={safeIdx === 0}
                    onClick={() => onSelectSlide(Math.max(0, safeIdx - 1))}
                    className="cir-tab disabled:opacity-30"
                    style={{ width: 28, height: 28, padding: 0 }}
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
                          style={{ minWidth: 28, height: 28, padding: "0 8px", fontSize: 12 }}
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
                    style={{ width: 28, height: 28, padding: 0 }}
                    aria-label={isEn ? "Next slide" : "下一页"}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Floating Monochrome Obsidian AI Trigger Pill (⌘J) — shifts left of any open side drawer so never obscured */}
          {drawer !== "ai" && (
            <button
              type="button"
              onClick={() => setDrawer("ai")}
              className="cir-btn absolute bottom-14 z-30 transition-all duration-200"
              style={{
                height: 40,
                padding: "0 16px 0 12px",
                right: drawer ? 356 : 20,
              }}
              title="⌘J"
            >
              <PrismMark size={20} animated={false} />
              <span>{isEn ? "AI Assistant" : "AI 助手"}</span>
              {deck.annotations.length > 0 && (
                <span
                  className="rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white"
                  style={{ background: "var(--signal)" }}
                >
                  {deck.annotations.length}
                </span>
              )}
              <CirArrowUpRight />
            </button>
          )}

          {/* Slim Collapsible Speaker Notes Footer */}
          <div
            className="shrink-0 border-t px-5 py-2"
            style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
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
                    height: 24,
                    padding: "0 9px",
                    fontSize: 11,
                    borderColor: speakingState === "playing" ? "var(--signal)" : undefined,
                    color: speakingState === "playing" ? "var(--signal)" : undefined,
                  }}
                >
                  {speakingState === "playing" ? (
                    <Square className="h-2.5 w-2.5 fill-current" />
                  ) : (
                    <Volume2 className="h-3 w-3" />
                  )}
                  <span>
                    {speakingState === "loading"
                      ? isEn
                        ? "Loading…"
                        : "合成中…"
                      : speakingState === "playing"
                        ? isEn
                          ? "Stop"
                          : "停止"
                        : isEn
                          ? "Listen"
                          : "试听"}
                  </span>
                </button>
              </div>
              <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                ~{formatDuration(timing.perSlide[safeIdx] ?? 20)} / {formatDuration(timing.total)}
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
                placeholder={isEn ? "Speaker notes…" : "演讲备注…"}
                className="mt-1.5 w-full resize-none rounded-xl border px-3 py-1.5 text-xs leading-relaxed outline-none focus:border-[var(--signal)]"
                style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
              />
            )}
          </div>
        </main>

        {/* On-Demand Right Slide-Over Drawer (Zero clutter, minimal copy) */}
        {drawer && (
          <aside
            className="cir-popover flex w-80 shrink-0 flex-col border-l"
            style={{
              background: "var(--surface-1)",
              borderColor: "var(--border-subtle)",
              transformOrigin: "top right",
            }}
          >
            {/* Drawer Header */}
            <div
              className="flex items-center justify-between border-b px-4 py-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center gap-2 text-[13.5px] font-semibold">
                {drawer === "ai" && <PrismMark size={20} animated={false} />}
                <span>
                  {drawer === "ai"
                    ? isEn
                      ? "AI Assistant"
                      : "AI 助手"
                    : drawer === "style"
                      ? isEn
                        ? "Style"
                        : "外观"
                      : drawer === "chart"
                        ? isEn
                          ? "Chart Data"
                          : "图表数据"
                        : isEn
                          ? "Rehearse"
                          : "演讲"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawer(null)}
                className="cir-hover-row cursor-pointer rounded-full p-1.5 opacity-65 hover:opacity-100"
                title="Esc"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* DRAWER: OMNIPOTENT MULTIMODAL FREEFORM AI ASSISTANT */}
            {drawer === "ai" && (
              <div
                className="relative flex min-h-0 flex-1 flex-col"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingAiFile(true);
                }}
                onDragLeave={() => setIsDraggingAiFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingAiFile(false);
                  void addAiFiles(e.dataTransfer.files);
                }}
              >
                {isDraggingAiFile && (
                  <div
                    className="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed text-xs font-semibold backdrop-blur-[2px]"
                    style={{
                      background: "rgba(46, 125, 239, 0.08)",
                      borderColor: "var(--signal)",
                      color: "var(--signal)",
                    }}
                  >
                    <ImagePlus className="h-5 w-5" />
                    <span>{isEn ? "Drop images or files to analyze" : "松开导入图片或文件给 AI 分析"}</span>
                  </div>
                )}

                <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4 text-xs">
                  {chatLog.length === 0 && deck.annotations.length === 0 && (
                    <div className="my-auto flex flex-col items-center gap-2.5 px-4 text-center">
                      <PrismMark size={30} animated={false} />
                      <p className="text-[12.5px] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                        {isEn
                          ? "Ask me to edit any slide, or drop / paste images & docs to analyze or turn into slides."
                          : "直接说你想怎么改，或导入 / 粘贴截图与文档，让 AI 帮你分析并融入 PPT。"}
                      </p>
                    </div>
                  )}

                  {chatLog.map((msg, idx) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                    >
                      <div
                        className="max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[12px] leading-relaxed whitespace-pre-wrap"
                        style={
                          msg.role === "user"
                            ? { background: "var(--brand)", color: "var(--brand-fg)" }
                            : {
                                background: "var(--surface-0)",
                                border: "1px solid var(--border-subtle)",
                              }
                        }
                      >
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="mb-2 flex flex-wrap gap-1.5">
                            {msg.attachments.map((att) =>
                              att.kind === "image" && att.previewUrl ? (
                                <img
                                  key={att.id}
                                  src={att.previewUrl}
                                  alt={att.name}
                                  className="h-16 max-w-[140px] rounded-lg border border-white/20 object-cover"
                                />
                              ) : (
                                <span
                                  key={att.id}
                                  className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-0.5 text-[10.5px]"
                                >
                                  <FileText className="h-3 w-3" />
                                  <span className="max-w-[120px] truncate">{att.name}</span>
                                </span>
                              ),
                            )}
                          </div>
                        )}
                        {msg.text}
                      </div>
                      {msg.role === "assistant" && idx === chatLog.length - 1 && canUndo && (
                        <button
                          type="button"
                          onClick={onUndo}
                          className="mt-1 cursor-pointer border-0 bg-transparent px-1 text-[11px] opacity-65 hover:opacity-100"
                        >
                          {isEn ? "Undo" : "撤回上一步"}
                        </button>
                      )}
                    </div>
                  ))}

                  {isBusyAi && (
                    <div className="flex items-start">
                      <DraftingStatusPill label={isEn ? "Applying changes…" : "正在修改…"} />
                    </div>
                  )}

                  {/* Optional multi-slide queue (only visible when user queued notes) */}
                  {deck.annotations.length > 0 && (
                    <div
                      className="mt-auto space-y-2 border-t pt-3"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      {deck.annotations.map((ann) => {
                        const idx = deck.slides.findIndex((s) => s.id === ann.slideId);
                        return (
                          <div
                            key={ann.id}
                            className="flex items-start justify-between gap-2 rounded-xl border p-2 text-[11.5px]"
                            style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                          >
                            <button
                              type="button"
                              onClick={() => idx >= 0 && onSelectSlide(idx)}
                              className="cursor-pointer text-left"
                            >
                              <span className="font-semibold" style={{ color: "var(--signal)" }}>
                                P{idx + 1}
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
                              className="cursor-pointer opacity-55 hover:opacity-100"
                            >
                              <X className="h-3 w-3" />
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
                          {isEn
                            ? `Run Queue (${deck.annotations.length})`
                            : `一起执行 (${deck.annotations.length})`}
                        </span>
                        <CirArrowUpRight />
                      </button>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Clean Multimodal Conversational Input */}
                <div
                  className="border-t p-3"
                  style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                >
                  <input
                    ref={aiFileInputRef}
                    type="file"
                    multiple
                    accept="image/*,.pdf,.docx,.xlsx,.csv,.md,.txt"
                    className="hidden"
                    aria-label={isEn ? "Attach images or files" : "导入图片或文档"}
                    onChange={(e) => {
                      void addAiFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />

                  {aiAttachments.length > 0 && (
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      {aiAttachments.map((att) => (
                        <div
                          key={att.id}
                          className="group relative flex items-center gap-1.5 rounded-xl border p-1 pr-2 text-[11px]"
                          style={{
                            background: "var(--surface-1)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          {att.kind === "image" && att.previewUrl ? (
                            <img
                              src={att.previewUrl}
                              alt={att.name}
                              className="h-10 w-10 rounded-lg object-cover"
                            />
                          ) : (
                            <span
                              className="flex h-8 w-8 items-center justify-center rounded-lg"
                              style={{ background: "var(--surface-2)" }}
                            >
                              <FileText className="h-4 w-4" />
                            </span>
                          )}
                          <span className="max-w-[96px] truncate" style={{ color: "var(--ink-secondary)" }}>
                            {att.name}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setAiAttachments((prev) => prev.filter((a) => a.id !== att.id))
                            }
                            className="cursor-pointer rounded-full p-0.5 opacity-60 hover:opacity-100"
                            aria-label={isEn ? `Remove ${att.name}` : `移除 ${att.name}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {aiAttachError && (
                    <div className="mb-2 text-[11px]" style={{ color: "var(--danger)" }}>
                      {aiAttachError}
                    </div>
                  )}

                  <textarea
                    rows={3}
                    value={aiDraft}
                    onChange={(e) => setAiDraft(e.target.value)}
                    onPaste={(e) => {
                      const items = e.clipboardData?.items;
                      if (!items) return;
                      const pastedImages: File[] = [];
                      for (const item of Array.from(items)) {
                        if (item.kind === "file" && item.type.startsWith("image/")) {
                          const f = item.getAsFile();
                          if (f) pastedImages.push(f);
                        }
                      }
                      if (pastedImages.length > 0) {
                        e.preventDefault();
                        void addAiFiles(pastedImages);
                      }
                    }}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                        e.preventDefault();
                        void submitFreeformAi();
                      }
                    }}
                    placeholder={
                      isEn
                        ? "Edit a slide, or paste/attach an image to analyze or turn into a chart…"
                        : "说你想怎么改，或粘贴/导入图片、表格截图让 AI 分析并生成内容…"
                    }
                    className="w-full resize-none rounded-xl border p-2.5 text-xs leading-relaxed outline-none focus:border-[var(--signal)]"
                    style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                  />
                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusyAi}
                      onClick={() => aiFileInputRef.current?.click()}
                      className="cir-btn-ghost"
                      style={{ height: 34, padding: "0 10px", fontSize: 11.5 }}
                      title={isEn ? "Attach images or documents (also supports paste & drag)" : "导入图片或文档（也支持直接粘贴截图或拖入）"}
                      aria-label={isEn ? "Attach images or files" : "导入图片或文件"}
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      <span>{isEn ? "Image" : "传图"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={(!aiDraft.trim() && aiAttachments.length === 0) || isBusyAi}
                      onClick={() => void submitFreeformAi()}
                      className="cir-btn cir-btn-sm flex-1"
                    >
                      <span>{isEn ? "Send" : "发送"}</span>
                      <CirArrowUpRight />
                    </button>
                    <button
                      type="button"
                      disabled={!aiDraft.trim()}
                      onClick={queueAnnotation}
                      className="cir-btn-ghost"
                      style={{ height: 34, padding: "0 10px", fontSize: 11.5 }}
                      title={isEn ? "Queue for multi-slide batch" : "暂存后多页一起改"}
                    >
                      {isEn ? "Queue" : "暂存"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* DRAWER: CHART DATA */}
            {drawer === "chart" && slide.chart && (
              <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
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
                      className="cir-tab flex-1"
                      style={{ height: 28, fontSize: 12 }}
                    >
                      {ct === "bar" ? (isEn ? "Bar" : "柱状") : ct === "line" ? (isEn ? "Line" : "折线") : isEn ? "Donut" : "环形"}
                    </button>
                  ))}
                </div>

                <input
                  value={slide.chart.title}
                  onChange={(e) =>
                    onUpdateSlide(slide.id, (prev) =>
                      prev.chart ? { ...prev, chart: { ...prev.chart, title: e.target.value } } : prev,
                    )
                  }
                  className="w-full rounded-xl border px-3 py-1.5 text-xs outline-none focus:border-[var(--signal)]"
                  style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                />

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-[11px]">
                    <thead>
                      <tr>
                        <th className="p-1 text-left font-medium opacity-65">{isEn ? "Label" : "类别"}</th>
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
                              style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                            />
                          </td>
                          {slide.chart!.series.map((ser, si) => (
                            <td key={si} className="p-0.5">
                              <input
                                type="number"
                                value={ser.values[ci] ?? 0}
                                onChange={(e) => updateChartValue(si, ci, Number(e.target.value))}
                                className="w-14 rounded-lg border px-1.5 py-1 outline-none focus:border-[var(--signal)]"
                                style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                              />
                            </td>
                          ))}
                          <td className="p-0.5">
                            <button
                              type="button"
                              disabled={slide.chart!.categories.length <= 2}
                              onClick={() => removeChartRow(ci)}
                              className="cir-hover-row cursor-pointer rounded-full p-1 opacity-50 hover:text-red-500 hover:opacity-100 disabled:opacity-20"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <button type="button" onClick={addChartRow} className="cir-btn-ghost w-full" style={{ height: 32 }}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isEn ? "Add Row" : "新增一行"}</span>
                </button>
              </div>
            )}

            {/* DRAWER: STYLE (Crisp, visual, minimal text) */}
            {drawer === "style" && (
              <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
                <section>
                  <div className="mb-1.5 text-[12px] font-semibold">{isEn ? "Font" : "字体"}</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: "sans", label: isEn ? "Sans" : "现代黑体", sample: "Aa" },
                        { id: "serif", label: isEn ? "Serif" : "优雅宋体", sample: "Aa" },
                        { id: "geometric", label: isEn ? "Round" : "现代圆体", sample: "Aa" },
                        { id: "mono", label: isEn ? "Mono" : "等宽字体", sample: "01" },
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
                          <span className="text-[11px] opacity-60" style={{ fontFamily: fontCss }}>
                            {fp.sample}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="space-y-3 border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="cir-tabs w-full">
                    {(["16:9", "9:16"] as AspectRatio[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        data-active={(deck.aspectRatio ?? "16:9") === r}
                        onClick={() => onMutateDeck((prev) => ({ ...prev, aspectRatio: r }))}
                        className="cir-tab flex-1"
                        style={{ height: 28, fontSize: 12 }}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <div className="cir-tabs w-full">
                    {(["big-bold", "presenting", "reading"] as DensityMode[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        data-active={deck.density === d}
                        onClick={() => onMutateDeck((prev) => ({ ...prev, density: d }))}
                        className="cir-tab flex-1"
                        style={{ height: 28, padding: "0 6px", fontSize: 11.5 }}
                      >
                        {DENSITY_LABELS[locale][d]}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold">{isEn ? "Theme" : "主题"}</span>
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
                    {[...BUILT_IN_THEMES, ...(deck.customTheme ? [deck.customTheme] : [])]
                      .filter((th) =>
                        designFilter === "light" ? !th.isDark : designFilter === "dark" ? Boolean(th.isDark) : true,
                      )
                      .map((th) => {
                        const sel = th.id === deck.themeId;
                        return (
                          <button
                            key={th.id}
                            type="button"
                            onClick={() =>
                              onMutateDeck((prev) => ({
                                ...prev,
                                themeId: th.id,
                                fontPreset: th.recommendedFont ?? prev.fontPreset,
                              }))
                            }
                            data-selected={sel}
                            className="cir-card flex cursor-pointer items-center gap-2 p-2 text-left text-[11.5px]"
                            style={{ borderRadius: 11 }}
                          >
                            <span
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                              style={{ background: th.bg, borderColor: th.border }}
                            >
                              <span className="h-2 w-2 rounded-full" style={{ background: th.accent }} />
                            </span>
                            <span className="truncate font-medium">{isEn ? th.name : th.nameZh}</span>
                          </button>
                        );
                      })}
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="cir-btn-ghost"
                      style={{ height: 30, fontSize: 11 }}
                    >
                      {isEn ? "Logo Colors" : "Logo 取色"}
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
                      className="cir-btn-ghost"
                      style={{ height: 30, fontSize: 11 }}
                    >
                      {isEn ? "Import .pptx" : "提取母版"}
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

                <section className="border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[12px] font-semibold">{isEn ? "Layout Check" : "排版体检"}</span>
                    {slideIssues.some((i) => i.autoFixable) && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSlide(slide.id, (prev) => autoFixSlide(prev, deck.density))
                        }
                        className="cir-btn cir-btn-sm"
                        style={{ height: 24, padding: "0 9px", fontSize: 11 }}
                      >
                        {t.autoFix}
                      </button>
                    )}
                  </div>
                  {lintIssues.length === 0 ? (
                    <div className="flex items-center gap-1.5 text-[11.5px]" style={{ color: "var(--ok)" }}>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>{isEn ? "No issues" : "排版正常"}</span>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {lintIssues.map((issue, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onSelectSlide(issue.slideIndex)}
                          className="cir-card w-full cursor-pointer p-2 text-left text-[11px]"
                          style={{
                            borderRadius: 10,
                            borderColor: issue.severity === "error" ? "var(--danger)" : "var(--warn)",
                          }}
                        >
                          <span className="font-semibold">P{issue.slideIndex + 1} · </span>
                          <span style={{ color: "var(--ink-muted)" }}>{issue.detail}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* DRAWER: REHEARSE (Freeform audience + custom target duration, zero rigid presets) */}
            {drawer === "coach" && (
              <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
                <section>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[12px] font-semibold">
                      {isEn ? "Pacing" : "时长节奏"} · ~{formatDuration(storyReport.totalSeconds)}
                    </span>
                    <label className="inline-flex items-center gap-1 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      <span>{isEn ? "Target" : "目标"}</span>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={targetMinutes}
                        onChange={(e) => setTargetMinutes(Math.max(1, Math.min(90, Number(e.target.value) || 5)))}
                        className="w-11 rounded-full border px-2 py-0.5 text-center text-[11px] font-semibold outline-none focus:border-[var(--signal)]"
                        style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)", color: "var(--ink-primary)" }}
                      />
                      <span>{isEn ? "min" : "分"}</span>
                    </label>
                  </div>
                  <div
                    className="rounded-2xl border p-3"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex h-12 items-end gap-1.5">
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
                            className="flex flex-1 cursor-pointer flex-col items-center gap-1 border-0 bg-transparent p-0"
                          >
                            <span
                              className="w-full rounded-t-md transition-all"
                              style={{
                                height: `${Math.round(pt.intensity * 36)}px`,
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
                      className="mt-2 flex items-center justify-between border-t pt-2 text-[11px]"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <span style={{ color: "var(--ink-muted)" }}>
                        {isEn ? `Visual ${storyReport.visualRatio}%` : `视觉占比 ${storyReport.visualRatio}%`}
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
                            ? "On pace"
                            : "刚刚好"
                          : pacingFit.status === "tight"
                            ? isEn
                              ? "Slightly long"
                              : "偏长"
                            : isEn
                              ? "Room for Q&A"
                              : "留有问答时间"}
                      </span>
                    </div>
                  </div>
                </section>

                <section className="border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="mb-2 text-[12px] font-semibold">
                    {isEn ? "Audience Q&A" : "提问预演"}
                  </div>
                  {onGenerateQaCoach && (
                    <div className="mb-3 flex items-center gap-1.5">
                      <input
                        value={audienceInput}
                        onChange={(e) => setAudienceInput(e.target.value)}
                        onKeyDown={async (e) => {
                          if (e.key === "Enter" && !isBusyAi) {
                            const res = await onGenerateQaCoach(audienceInput.trim() || "评审专家");
                            if (res.length > 0) setAiQaItems(res);
                          }
                        }}
                        placeholder={isEn ? "Who is the audience?" : "输入听众（如：产品VP、答辩导师）"}
                        className="min-w-0 flex-1 rounded-full border px-3 py-1.5 text-[11.5px] outline-none focus:border-[var(--signal)]"
                        style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                      />
                      <button
                        type="button"
                        disabled={isBusyAi}
                        onClick={async () => {
                          const res = await onGenerateQaCoach(audienceInput.trim() || "评审专家");
                          if (res.length > 0) setAiQaItems(res);
                        }}
                        className="cir-btn cir-btn-sm shrink-0"
                        style={{ height: 30, padding: "0 11px", fontSize: 11.5 }}
                      >
                        <span>{isBusyAi ? "…" : isEn ? "Ask" : "模拟"}</span>
                        <CirArrowUpRight />
                      </button>
                    </div>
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
                          <div className="mb-1 flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => onSelectSlide(qa.slideIndex)}
                              className="cursor-pointer border-0 bg-transparent p-0 text-[11px] font-semibold hover:underline"
                              style={{ color: "var(--signal)" }}
                            >
                              P{qa.slideIndex + 1}
                            </button>
                            {targetSlide && (
                              <button
                                type="button"
                                disabled={injected}
                                onClick={() => {
                                  onUpdateSlide(targetSlide.id, (prev) => ({
                                    ...prev,
                                    speakerNotes: [
                                      prev.speakerNotes.trim(),
                                      `[Q&A] ${qa.question} → ${qa.suggestedAnswer}`,
                                    ]
                                      .filter(Boolean)
                                      .join("\n"),
                                  }));
                                  setInjectedQaIds((prev) => new Set(prev).add(qa.id));
                                }}
                                className="cursor-pointer border-0 bg-transparent p-0 text-[11px] font-medium disabled:opacity-50"
                                style={{ color: injected ? "var(--ok)" : "var(--ink-muted)" }}
                              >
                                {injected ? (isEn ? "Saved" : "已写备注") : isEn ? "+ Note" : "+ 写入备注"}
                              </button>
                            )}
                          </div>
                          <div className="text-[12px] font-semibold leading-snug">{qa.question}</div>
                          <div className="mt-1.5 text-[11.5px] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                            {qa.suggestedAnswer}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Spotlight Command Palette (⌘K) */}
      {showCmdPalette && (
        <div
          onClick={() => setShowCmdPalette(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-4 pt-[12vh] backdrop-blur-[2px]"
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
                placeholder={isEn ? "Jump to slide, insert, theme, export…" : "跳转页面、插入元素、切换风格、导出…"}
                className="min-w-0 flex-1 border-0 bg-transparent text-[13.5px] outline-none placeholder:text-[#8a93a3]"
              />
              <kbd className="cir-kbd">ESC</kbd>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 text-xs">
              {(() => {
                const q = cmdQuery.trim().toLowerCase();
                const actions: Array<{ id: string; group: string; label: string; run: () => void }> = [
                  { id: "ins-text", group: isEn ? "Insert" : "插入", label: isEn ? "Text Box" : "插入文本框", run: insertTextBox },
                  { id: "ins-img", group: isEn ? "Insert" : "插入", label: isEn ? "Image" : "插入图片", run: () => onOpenImagePicker("element") },
                  { id: "ins-badge", group: isEn ? "Insert" : "插入", label: isEn ? "Shape Tag" : "插入强调标签", run: () => insertShape("badge") },
                  { id: "lasso-pen", group: "AI", label: isEn ? "Circle to Edit Pen (D)" : "画笔圈选定点修改 (D)", run: () => setLassoMode(true) },
                  { id: "ai-drawer", group: "AI", label: isEn ? "AI Assistant (⌘J)" : "打开 AI 助手 (⌘J)", run: () => setDrawer("ai") },
                  { id: "present", group: isEn ? "Action" : "操作", label: isEn ? "Present" : "全屏放映", run: onPresent },
                  { id: "pptx", group: isEn ? "Export" : "导出", label: "PowerPoint (.pptx)", run: onExportPptx },
                  { id: "pdf", group: isEn ? "Export" : "导出", label: "PDF", run: onExportPdf },
                  { id: "share", group: isEn ? "Action" : "操作", label: isEn ? "Share Link" : "发布分享链接", run: onOpenShare },
                  ...deck.slides.map((s, idx) => ({
                    id: `slide-${s.id}`,
                    group: isEn ? "Slide" : "页面",
                    label: `${String(idx + 1).padStart(2, "0")} · ${s.title}`,
                    run: () => onSelectSlide(idx),
                  })),
                  ...BUILT_IN_THEMES.map((th) => ({
                    id: `theme-${th.id}`,
                    group: isEn ? "Theme" : "主题",
                    label: isEn ? th.name : th.nameZh,
                    run: () => onMutateDeck((prev) => ({ ...prev, themeId: th.id })),
                  })),
                ];
                const filtered = q
                  ? actions.filter((a) => `${a.group} ${a.label}`.toLowerCase().includes(q))
                  : actions.slice(0, 12);
                if (filtered.length === 0) {
                  return (
                    <div className="px-3 py-6 text-center" style={{ color: "var(--ink-muted)" }}>
                      {isEn ? "No matches" : "无匹配项"}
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
                    className="cir-hover-row flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition"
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
