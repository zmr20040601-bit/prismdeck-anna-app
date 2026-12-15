import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Layers,
  Maximize2,
  Mic,
  Moon,
  Paperclip,
  Pause,
  PenTool,
  Play,
  RectangleHorizontal,
  RectangleVertical,
  Search,
  SlidersHorizontal,
  Square,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  AspectRatio,
  CitationItem,
  Deck,
  DeckLanguage,
  DeckMeta,
  DensityMode,
  ScenarioType,
  ThemeCategory,
  ThemeConfig,
  ThemeMood,
} from "../../domain/schema/deck";
import { BUILT_IN_THEMES, buildBrandTheme } from "../../domain/theme/themes";
import {
  SHOWCASE_ITEMS,
  createShowcaseDeck,
  type ShowcaseId,
  type ShowcaseMeta,
} from "../../domain/demo/demoDeck";
import {
  extractDominantHexFromImage,
  parseUploadedFile,
} from "../../adapters/fileParsers";
import {
  DENSITY_LABELS,
  SCENARIO_LABELS,
  getStrings,
  type UiLocale,
} from "../i18n/strings";
import type { VoiceDictationHandle } from "../../ports/hostPort";
import { SlideCanvas } from "./SlideCanvas";
import { CirArrowUpRight, DraftingStatusPill, PrismMark } from "./CirrusPrimitives";
import { AutoDesignPosterCard, ThemePosterCard } from "./ThemePosterCard";

export interface CreationRequest {
  topic: string;
  slideCount: number;
  scenario: ScenarioType;
  density: DensityMode;
  aspectRatio: AspectRatio;
  language: DeckLanguage;
  themeId: string;
  freeformDesign?: boolean;
  customTheme?: ThemeConfig;
  useWebSearch: boolean;
  uploadedSources: CitationItem[];
}

export interface AudioTranscribeHandler {
  (args: {
    audioBase64: string;
    format: "webm" | "m4a" | "ogg" | "wav" | "mp3";
    language?: string;
  }): Promise<string>;
}

export interface VoiceSessionStarter {
  (args: {
    language?: string;
    onPartial: (text: string) => void;
    onFinal: (text: string) => void;
    onLevel?: (rms: number) => void;
    onError: (message: string) => void;
    onEnded?: () => void;
  }): Promise<VoiceDictationHandle>;
}

interface CreationHubProps {
  locale: UiLocale;
  uiTheme: "light" | "dark";
  initialTopic?: string;
  prefillNonce?: number;
  recentDecks: DeckMeta[];
  remainingCu: number | null;
  totalSessionCu: number;
  isGenerating: boolean;
  errorMessage: string | null;
  onToggleLocale: () => void;
  onToggleUiTheme: () => void;
  onLoadDemo: (showcaseId?: ShowcaseId, overrideThemeId?: string) => void;
  onCreateBlank: (aspectRatio: AspectRatio, themeId: string) => void;
  onGenerateOutline: (req: CreationRequest) => void;
  onTranscribeAudio?: AudioTranscribeHandler;
  onStartVoiceSession?: VoiceSessionStarter;
  onOpenDeck: (id: string) => void;
  onDeleteDeck: (id: string) => void;
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result ?? "");
      const idx = str.indexOf(",");
      resolve(idx >= 0 ? str.slice(idx + 1) : str);
    };
    reader.onerror = () => reject(new Error("Audio encoding failed"));
    reader.readAsDataURL(blob);
  });
}

/** Transcode recorded browser audio (e.g. webm/opus) to universal 16kHz mono PCM16 WAV for max STT provider compatibility */
async function encodeBlobToWavBase64(
  blob: Blob,
): Promise<{ audioBase64: string; format: "wav" | "webm" | "m4a" | "ogg" | "mp3" }> {
  try {
    const AudioCtx =
      typeof window !== "undefined"
        ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    const OfflineCtx = typeof window !== "undefined" ? window.OfflineAudioContext : undefined;
    if (AudioCtx && OfflineCtx) {
      const arrayBuf = await blob.arrayBuffer();
      const ctx = new AudioCtx();
      try {
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        const targetRate = 16000;
        const length = Math.max(1, Math.ceil(decoded.duration * targetRate));
        const offline = new OfflineCtx(1, length, targetRate);
        const src = offline.createBufferSource();
        src.buffer = decoded;
        src.connect(offline.destination);
        src.start(0);
        const rendered = await offline.startRendering();
        const pcm = rendered.getChannelData(0);
        const wavBuf = new ArrayBuffer(44 + pcm.length * 2);
        const view = new DataView(wavBuf);
        const writeStr = (off: number, s: string) => {
          for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
        };
        writeStr(0, "RIFF");
        view.setUint32(4, 36 + pcm.length * 2, true);
        writeStr(8, "WAVE");
        writeStr(12, "fmt ");
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true); // PCM
        view.setUint16(22, 1, true); // Mono
        view.setUint32(24, targetRate, true);
        view.setUint32(28, targetRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeStr(36, "data");
        view.setUint32(40, pcm.length * 2, true);
        for (let i = 0; i < pcm.length; i++) {
          const s = Math.max(-1, Math.min(1, pcm[i]));
          view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        }
        const wavBase64 = await blobToBase64(new Blob([wavBuf], { type: "audio/wav" }));
        return { audioBase64: wavBase64, format: "wav" };
      } finally {
        void ctx.close().catch(() => {});
      }
    }
  } catch {
    // Fallback to raw recorded container
  }
  return { audioBase64: await blobToBase64(blob), format: detectAudioFormat(blob.type) };
}

function detectAudioFormat(mimeType: string): "webm" | "m4a" | "ogg" | "wav" | "mp3" {
  const lower = mimeType.toLowerCase();
  if (lower.includes("mp4") || lower.includes("m4a") || lower.includes("aac")) return "m4a";
  if (lower.includes("ogg")) return "ogg";
  if (lower.includes("wav")) return "wav";
  if (lower.includes("mpeg") || lower.includes("mp3")) return "mp3";
  return "webm";
}

function formatRelativeTime(iso: string, isEn: boolean): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return isEn ? "Just now" : "刚刚";
  if (diffMin < 60) return isEn ? `${diffMin}m ago` : `${diffMin} 分钟前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isEn ? `${diffHr}h ago` : `${diffHr} 小时前`;
  const diffDay = Math.floor(diffHr / 24);
  return isEn ? `${diffDay}d ago` : `${diffDay} 天前`;
}

const ShowcaseGridCard: React.FC<{
  item: ShowcaseMeta;
  deck: Deck;
  theme: ThemeConfig;
  cardIndex: number;
  isEn: boolean;
  slidesUnit: string;
  activeInStage: boolean;
  onOpen: () => void;
  onInspect: () => void;
  onStagePreview: () => void;
}> = ({
  item,
  deck,
  theme,
  cardIndex,
  isEn,
  slidesUnit,
  activeInStage,
  onOpen,
  onInspect,
  onStagePreview,
}) => {
  const [slideIdx, setSlideIdx] = useState(() =>
    deck.slides.length > 1 ? [1, 2, 1, 1, 1, 1, 1, 1][cardIndex % 8] % deck.slides.length : 0,
  );
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || deck.slides.length <= 1) return;
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    let intervalId: number | undefined;
    const startTimeout = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        setSlideIdx((prev) => (prev + 1) % deck.slides.length);
      }, 3400);
    }, cardIndex * 480);

    return () => {
      window.clearTimeout(startTimeout);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [paused, deck.slides.length, cardIndex]);

  const activeSlide = deck.slides[slideIdx] ?? deck.slides[0];

  return (
    <div
      onMouseEnter={() => {
        setPaused(true);
        onStagePreview();
      }}
      onMouseLeave={() => setPaused(false)}
      data-selected={activeInStage}
      className="cir-card pd-lift group flex flex-col overflow-hidden p-2 text-left"
    >
      <div className="relative w-full overflow-hidden rounded-[10px]">
        <button
          type="button"
          onClick={onOpen}
          className="block w-full cursor-pointer border-0 bg-transparent p-0 text-left"
          aria-label={isEn ? `Open ${item.labelEn}` : `打开 ${item.labelZh}`}
        >
          <div key={activeSlide.id} className="pd-showcase-swap pointer-events-none">
            <SlideCanvas
              slide={activeSlide}
              theme={theme}
              density={deck.density}
              slideNumber={slideIdx + 1}
              interactive={false}
            />
          </div>
        </button>

        {/* Pill progress dots */}
        <div className="pointer-events-none absolute inset-x-0 bottom-2 flex items-center justify-center">
          <div className="flex items-center gap-1 rounded-full bg-black/45 px-2 py-1 backdrop-blur-sm">
            {deck.slides.slice(0, 7).map((s, idx) => (
              <span
                key={s.id}
                className="h-1 rounded-full transition-all duration-300"
                style={{
                  width: idx === slideIdx ? 12 : 4,
                  background: idx === slideIdx ? "#ffffff" : "rgba(255,255,255,0.45)",
                }}
              />
            ))}
          </div>
        </div>

        {/* Hover Quick-Inspect & Open pills */}
        <div className="absolute right-2 top-2 flex translate-y-1 items-center gap-1 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspect();
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#0e1116] shadow-sm transition hover:bg-white"
            title={isEn ? "Scrub & inspect slides" : "放大预览并拖动翻页"}
          >
            <Maximize2 className="h-3 w-3" />
            <span>{isEn ? "Preview" : "预览"}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
            className="inline-flex cursor-pointer items-center gap-0.5 rounded-full bg-[#0e1116]/92 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm transition hover:bg-[#0e1116]"
            title={isEn ? "Open directly in Studio" : "直接打开编辑"}
          >
            <span>{isEn ? "Edit" : "编辑"}</span>
            <CirArrowUpRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="mt-2.5 flex items-baseline justify-between gap-1 px-1 pb-0.5">
        <button
          type="button"
          onClick={onOpen}
          className="cursor-pointer truncate border-0 bg-transparent p-0 text-[13px] font-semibold tracking-tight hover:underline"
          style={{ color: "var(--ink-primary)" }}
        >
          {isEn ? item.labelEn : item.labelZh}
        </button>
        <span className="shrink-0 text-[11px]" style={{ color: "var(--ink-muted)" }}>
          {deck.slides.length} {slidesUnit}
        </span>
      </div>
    </div>
  );
};

export const CreationHub: React.FC<CreationHubProps> = ({
  locale,
  uiTheme,
  initialTopic = "",
  prefillNonce = 0,
  recentDecks,
  remainingCu,
  totalSessionCu,
  isGenerating,
  errorMessage,
  onToggleLocale,
  onToggleUiTheme,
  onLoadDemo,
  onCreateBlank,
  onGenerateOutline,
  onTranscribeAudio,
  onStartVoiceSession,
  onOpenDeck,
  onDeleteDeck,
}) => {
  const t = getStrings(locale);
  const isEn = locale === "en";

  const [navView, setNavView] = useState<"create" | "templates" | "decks">("create");
  const [topic, setTopic] = useState(initialTopic);
  const [isManualTopic, setIsManualTopic] = useState(Boolean(initialTopic.trim()));
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [slideCount, setSlideCount] = useState(8);
  const [customSlideInput, setCustomSlideInput] = useState("");
  const [scenario, setScenario] = useState<ScenarioType>("executive");
  const [customScenario, setCustomScenario] = useState("");
  const [density, setDensity] = useState<DensityMode>("presenting");
  const [language, setLanguage] = useState<DeckLanguage>("auto");
  const [customLanguageMode, setCustomLanguageMode] = useState(false);
  const [customLanguage, setCustomLanguage] = useState("");
  const [themeId, setThemeId] = useState("auto");
  const [customTheme, setCustomTheme] = useState<ThemeConfig | undefined>(undefined);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);

  // Gallery filters & search
  const [plazaTab, setPlazaTab] = useState<"all" | "styles" | "starters">("all");
  const [themeFilter, setThemeFilter] = useState<"all" | "light" | "dark">("all");
  const [moodFilter, setMoodFilter] = useState<"all" | ThemeMood>("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ThemeCategory>("all");
  const [styleQuery, setStyleQuery] = useState("");

  // Live Interactive Preview Stage state (right column of editorial hero)
  const [stageShowcaseId, setStageShowcaseId] = useState<ShowcaseId>("executive-review");
  const [stageSlideIdx, setStageSlideIdx] = useState(2); // Start on rich native chart slide!
  const [stageAutoPlay, setStageAutoPlay] = useState(true);
  const [stageFollowTheme, setStageFollowTheme] = useState(true);

  // Full Scrubbable Lightbox Preview Modal
  const [lightboxId, setLightboxId] = useState<ShowcaseId | null>(null);
  const [lightboxSlideIdx, setLightboxSlideIdx] = useState(0);

  // Voice Dictation State (Anna Realtime audio.session primary + browser SpeechRecognition fallback)
  const [voiceState, setVoiceState] = useState<"idle" | "connecting" | "recording" | "transcribing">("idle");
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [voicePartial, setVoicePartial] = useState("");
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const voiceSessionRef = useRef<VoiceDictationHandle | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const speechRecRef = useRef<any>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voicePartialRef = useRef("");
  const preferBrowserFallbackRef = useRef(false);

  // Uploads
  const [uploadedSources, setUploadedSources] = useState<CitationItem[]>([]);
  const [uploadedFileNames, setUploadedFileNames] = useState<string[]>([]);
  const [parseWarning, setParseWarning] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const prefsRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (initialTopic) {
      setTopic(initialTopic);
      setIsManualTopic(true);
    }
  }, [initialTopic, prefillNonce]);

  // Close preferences popover on outside click / Escape
  useEffect(() => {
    if (!showPrefs) return;
    const onPointerDown = (e: MouseEvent) => {
      if (prefsRef.current && !prefsRef.current.contains(e.target as Node)) {
        setShowPrefs(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowPrefs(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [showPrefs]);

  // Global Cmd/Ctrl+K focuses style search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (navView !== "templates" && navView !== "create") setNavView("templates");
        setTimeout(() => searchInputRef.current?.focus(), 40);
      } else if (e.key === "Escape" && lightboxId) {
        setLightboxId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navView, lightboxId]);

  // Recording timer
  useEffect(() => {
    if (voiceState !== "recording") {
      setVoiceSeconds(0);
      return;
    }
    const id = window.setInterval(() => setVoiceSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [voiceState]);

  // Cleanup active mic / voice session on unmount
  useEffect(() => {
    return () => {
      void voiceSessionRef.current?.stop();
      voiceSessionRef.current = null;
      mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const showcasePreviews = useMemo(
    () =>
      SHOWCASE_ITEMS.map((item) => {
        const deck = createShowcaseDeck(item.id, locale);
        const theme = BUILT_IN_THEMES.find((th) => th.id === item.themeId) ?? BUILT_IN_THEMES[0];
        return { item, deck, theme };
      }),
    [locale],
  );

  const allThemes = useMemo(
    () => [...BUILT_IN_THEMES, ...(customTheme ? [customTheme] : [])],
    [customTheme],
  );

  const resolveAutoThemeId = (rawTopic: string, scen: ScenarioType): string => {
    const q = `${rawTopic} ${scen}`.toLowerCase();
    if (/医疗|健康|生物|临床|医药|biotech|health|clinic/.test(q)) return "clinical-teal";
    if (/学术|论文|答辩|科研|研究|thesis|paper|academic/.test(q)) return "academic-paper";
    if (/课程|教学|讲义|教育|环保|esg|course|lecture/.test(q)) return "forest-monograph";
    if (/融资|路演|投研|财报|并购|series|pitch|investor|finance/.test(q)) return "midnight-finance";
    if (/工业|制造|新能源|硬件|汽车|芯片|ev|hardware/.test(q)) return "carbon-industrial";
    if (/安全|开源|研发|云原生|运维|架构|devops|infra|security/.test(q)) return "cyber-mint";
    if (/文化|国风|东方|美学|艺术|文旅|culture/.test(q)) return "ink-rice-paper";
    if (/品牌|营销|消费|传播|时尚|活动|brand|campaign|launch/.test(q)) return "sunset-atelier";
    if (/发布|ai|agent|大模型|科技|产品|saas|keynote|product/.test(q)) return "obsidian-tech";
    if (/提案|政企|咨询|战略|board|strategy|consulting/.test(q)) return "executive-slate";
    return "swiss-editorial";
  };

  const effectiveThemeId =
    themeId === "auto"
      ? resolveAutoThemeId(topic, customScenario.trim() || scenario)
      : themeId;

  const selectedTheme = useMemo(
    () => allThemes.find((th) => th.id === effectiveThemeId) ?? allThemes[0],
    [allThemes, effectiveThemeId],
  );

  const activeStageEntry = useMemo(
    () => showcasePreviews.find((s) => s.item.id === stageShowcaseId) ?? showcasePreviews[1],
    [showcasePreviews, stageShowcaseId],
  );

  const stageTheme = stageFollowTheme ? selectedTheme : activeStageEntry.theme;
  const stageTotal = activeStageEntry.deck.slides.length;
  const safeStageIdx = Math.min(stageSlideIdx, Math.max(0, stageTotal - 1));
  const stageSlide = activeStageEntry.deck.slides[safeStageIdx] ?? activeStageEntry.deck.slides[0];

  // Auto-advance Live Stage smoothly unless paused
  useEffect(() => {
    if (!stageAutoPlay || stageTotal <= 1 || navView !== "create") return;
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setStageSlideIdx((prev) => (prev + 1) % stageTotal);
    }, 3600);
    return () => window.clearInterval(id);
  }, [stageAutoPlay, stageTotal, navView]);

  const filteredThemes = useMemo(() => {
    const q = styleQuery.trim().toLowerCase();
    return allThemes.filter((th) => {
      if (themeFilter === "light" && th.isDark) return false;
      if (themeFilter === "dark" && !th.isDark) return false;
      if (moodFilter !== "all" && th.mood && th.mood !== moodFilter) return false;
      if (categoryFilter !== "all" && th.category && th.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = [
        th.name,
        th.nameZh,
        th.tagline ?? "",
        th.taglineZh ?? "",
        ...(th.tags ?? []),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allThemes, themeFilter, moodFilter, categoryFilter, styleQuery]);

  const filteredShowcases = useMemo(() => {
    const q = styleQuery.trim().toLowerCase();
    return showcasePreviews.filter(({ item, deck }) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (!q) return true;
      return `${item.labelZh} ${item.labelEn} ${deck.title}`.toLowerCase().includes(q);
    });
  }, [showcasePreviews, categoryFilter, styleQuery]);

  const lightboxEntry = useMemo(
    () => (lightboxId ? showcasePreviews.find((s) => s.item.id === lightboxId) ?? null : null),
    [lightboxId, showcasePreviews],
  );

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setParseWarning(null);
    let nextIdx = uploadedSources.length + 1;
    const added: CitationItem[] = [];
    const names: string[] = [];
    const warnings: string[] = [];

    for (const file of Array.from(files)) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const res = await parseUploadedFile({ name: file.name, bytes }, nextIdx);
      if (res.citations.length > 0) {
        added.push(...res.citations);
        nextIdx += res.citations.length;
        names.push(file.name);
      }
      if (res.extractedTheme) {
        setCustomTheme(res.extractedTheme);
        setThemeId(res.extractedTheme.id);
        setStageFollowTheme(true);
      }
      if (res.warning) warnings.push(`${file.name}: ${res.warning}`);
    }

    if (added.length > 0) {
      setUploadedSources((prev) => [...prev, ...added]);
      setUploadedFileNames((prev) => [...prev, ...names]);
    }
    if (warnings.length > 0) setParseWarning(warnings.join(" | "));
  };

  const handleLogoExtract = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (/\.(pptx|potx)$/i.test(file.name)) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const parsed = await parseUploadedFile({ name: file.name, bytes });
        if (parsed.extractedTheme) {
          setCustomTheme(parsed.extractedTheme);
          setThemeId(parsed.extractedTheme.id);
          setStageFollowTheme(true);
          return;
        }
      }
      const hex = await extractDominantHexFromImage(file);
      const custom = buildBrandTheme(hex, file.name.replace(/\.[^.]+$/, ""));
      setCustomTheme(custom);
      setThemeId(custom.id);
      setStageFollowTheme(true);
    } catch {
      setParseWarning(
        isEn
          ? "Could not extract colors from that file."
          : "无法从该文件提取品牌风格，请尝试常见图片或 .pptx 文件。",
      );
    }
  };

  const appendTranscript = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTopic((prev) => (prev.trim() ? `${prev.trim()} ${clean}` : clean));
    setIsManualTopic(true);
    textareaRef.current?.focus();
  };

  const stopVoiceDictation = async () => {
    if (voiceSessionRef.current) {
      const handle = voiceSessionRef.current;
      voiceSessionRef.current = null;
      setVoiceState("transcribing");
      setVoiceLevel(0);
      try {
        await handle.stop();
      } finally {
        // Commit any lingering partial caption if asr_final did not arrive before close
        if (voicePartialRef.current.trim()) {
          appendTranscript(voicePartialRef.current);
          voicePartialRef.current = "";
          setVoicePartial("");
        }
        setVoiceState("idle");
      }
      return;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
      if (voicePartialRef.current.trim()) {
        appendTranscript(voicePartialRef.current);
        voicePartialRef.current = "";
        setVoicePartial("");
      }
      setVoiceState("idle");
      return;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const toggleVoiceDictation = async () => {
    setVoiceNotice(null);
    if (voiceState === "transcribing" || voiceState === "connecting") return;
    if (voiceState === "recording") {
      await stopVoiceDictation();
      return;
    }

    // 1. Primary on Anna Platform: official realtime streaming ASR (`anna.audio.session({ llm: 'none' })` + `anna.audio.mic`)
    // Works reliably in China & Anna Desktop with live partial subtitles and mic level feedback!
    if (onStartVoiceSession && !preferBrowserFallbackRef.current) {
      setVoiceState("connecting");
      voicePartialRef.current = "";
      setVoicePartial("");
      try {
        const handle = await onStartVoiceSession({
          language: locale === "en" ? "en" : "zh",
          onPartial: (text) => {
            voicePartialRef.current = text;
            setVoicePartial(text);
          },
          onFinal: (text) => {
            voicePartialRef.current = "";
            setVoicePartial("");
            appendTranscript(text);
          },
          onLevel: (rms) => {
            setVoiceLevel(Math.min(1, rms * 8));
          },
          onError: (msg) => {
            setVoiceNotice(
              isEn ? `Voice error: ${msg}` : `实时语音识别提示：${msg}`,
            );
          },
          onEnded: () => {
            voiceSessionRef.current = null;
            setVoiceLevel(0);
            setVoiceState("idle");
          },
        });
        voiceSessionRef.current = handle;
        setVoiceState("recording");
        return;
      } catch (err) {
        setVoiceState("idle");
        const code = (err as { code?: string })?.code ?? "";
        const msg = err instanceof Error ? err.message : String(err);
        // If user denied microphone permission, stop immediately with clear message
        if (/NotAllowedError|Permission denied|denied/i.test(msg)) {
          setVoiceNotice(
            isEn
              ? "Microphone permission was denied. Please allow microphone access and try again."
              : "麦克风权限被拒绝，请在浏览器或系统设置中允许麦克风访问后重试。",
          );
          return;
        }
        // Only fall back when audio.session is unsupported on an older host
        if (code === "not_implemented" || code === "unknown_method" || /unavailable|not_supported/i.test(msg)) {
          preferBrowserFallbackRef.current = true;
        } else {
          setVoiceNotice(
            isEn
              ? `Realtime voice unavailable (${msg.slice(0, 80)}).`
              : `实时语音连接失败（${msg.slice(0, 60)}），请重试或直接输入文字。`,
          );
          return;
        }
      }
    }

    // 2. Fallback: Browser Web Speech API with continuous + interimResults so words appear live
    const SpeechRecCtor =
      typeof window !== "undefined"
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (SpeechRecCtor) {
      try {
        const rec = new SpeechRecCtor();
        rec.lang = locale === "en" ? "en-US" : "zh-CN";
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        let receivedAnySpeech = false;
        rec.onresult = (ev: any) => {
          receivedAnySpeech = true;
          let interim = "";
          for (let i = ev.resultIndex ?? 0; i < (ev.results?.length ?? 0); i++) {
            const res = ev.results[i];
            const txt = String(res?.[0]?.transcript ?? "");
            if (res?.isFinal) {
              if (txt.trim()) appendTranscript(txt);
            } else {
              interim += txt;
            }
          }
          voicePartialRef.current = interim;
          setVoicePartial(interim);
        };
        rec.onerror = (ev: any) => {
          const errCode = String(ev?.error ?? "");
          if (errCode !== "aborted") {
            setVoiceNotice(
              isEn
                ? `Browser speech error (${errCode || "network"}). Check mic/network or type directly.`
                : errCode === "network" || errCode === "service-not-allowed"
                  ? "浏览器内置语音服务当前无法连接（常见于国内网络环境），请检查麦克风或直接键入主题。"
                  : `语音识别中断（${errCode || "请重试"}）。`,
            );
          }
          setVoiceState("idle");
          speechRecRef.current = null;
        };
        rec.onend = () => {
          if (voicePartialRef.current.trim()) {
            appendTranscript(voicePartialRef.current);
            voicePartialRef.current = "";
            setVoicePartial("");
          } else if (!receivedAnySpeech) {
            setVoiceNotice(
              isEn
                ? "No speech recognized. Check microphone input device or network."
                : "未识别到文字，请确认麦克风输入设备正常，或稍后重试。",
            );
          }
          setVoiceState("idle");
          speechRecRef.current = null;
        };
        speechRecRef.current = rec;
        rec.start();
        setVoiceState("recording");
        return;
      } catch {
        // Fall through to MediaRecorder + cloud STT
      }
    }

    // 3. Final fallback: MediaRecorder + cloud audio.transcribe
    if (
      onTranscribeAudio &&
      typeof navigator !== "undefined" &&
      navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined"
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        voiceChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) voiceChunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((tr) => tr.stop());
          mediaStreamRef.current = null;
          mediaRecorderRef.current = null;
          const blob = new Blob(voiceChunksRef.current, { type: recorder.mimeType || "audio/webm" });
          if (blob.size < 256) {
            setVoiceState("idle");
            return;
          }
          setVoiceState("transcribing");
          try {
            const { audioBase64: b64, format: fmt } = await encodeBlobToWavBase64(blob);
            const text = await onTranscribeAudio({
              audioBase64: b64,
              format: fmt,
              language: locale === "en" ? "en" : "zh",
            });
            if (text) {
              appendTranscript(text);
            } else {
              setVoiceNotice(isEn ? "No speech detected. Try speaking closer to the mic." : "未识别到清晰语音，请靠近麦克风重试。");
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            setVoiceNotice(
              isEn
                ? `Voice transcription unavailable right now (${msg.slice(0, 90)}).`
                : "当前云端语音转写服务暂时不可用，请稍后重试或直接键入主题。",
            );
          } finally {
            setVoiceState("idle");
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
        setVoiceState("recording");
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setVoiceNotice(
          isEn
            ? `Microphone access unavailable (${msg}). Please allow microphone permission.`
            : `无法访问麦克风（${msg}），请检查浏览器或系统麦克风权限。`,
        );
        return;
      }
    }

    setVoiceNotice(
      isEn
        ? "Voice input is not supported in this browser environment."
        : "当前浏览器环境暂不支持语音录入，请直接输入文字或上传文档。",
    );
  };

  const getPromptSeedForTheme = (targetThemeId: string, fallbackMeta?: ShowcaseMeta): string => {
    const directShowcase = SHOWCASE_ITEMS.find((s) => s.themeId === targetThemeId);
    if (directShowcase) {
      return isEn ? directShowcase.promptSeedEn : directShowcase.promptSeedZh;
    }
    const th = allThemes.find((item) => item.id === targetThemeId);
    if (th) {
      return isEn
        ? `${th.name} presentation (${th.tagline ?? "structured deck"}): key thesis, supporting data, and next-step plan`
        : `${th.nameZh}主题演示（${th.taglineZh ?? "专业汇报"}）：核心观点、关键数据支撑与落地路线`;
    }
    if (fallbackMeta) {
      return isEn ? fallbackMeta.promptSeedEn : fallbackMeta.promptSeedZh;
    }
    return "";
  };

  const selectVisualStyle = (nextThemeId: string, switchToCreate = false) => {
    setThemeId(nextThemeId);
    setStageFollowTheme(true);
    if (nextThemeId === "auto") {
      if (!isManualTopic && topic.trim()) {
        setTopic("");
      }
    } else {
      const matchingShowcase = SHOWCASE_ITEMS.find((s) => s.themeId === nextThemeId);
      if (matchingShowcase) {
        setStageShowcaseId(matchingShowcase.id);
        setStageSlideIdx(0);
      }
      // Keep an auto-filled template prompt in sync when switching styles; never overwrite user-typed text
      if (!isManualTopic && topic.trim()) {
        setTopic(getPromptSeedForTheme(nextThemeId, matchingShowcase ?? activeStageEntry.item));
      }
    }
    if (switchToCreate) setNavView("create");
  };

  const applyTemplateToComposer = (meta: ShowcaseMeta, overrideThemeId?: string) => {
    const targetThemeId = overrideThemeId ?? meta.themeId;
    setNavView("create");
    if (!overrideThemeId || !isManualTopic) {
      setTopic(
        overrideThemeId
          ? getPromptSeedForTheme(targetThemeId, meta)
          : isEn
            ? meta.promptSeedEn
            : meta.promptSeedZh,
      );
      setIsManualTopic(false);
    }
    setThemeId(targetThemeId);
    const matchingShowcase = SHOWCASE_ITEMS.find((s) => s.themeId === targetThemeId);
    setStageShowcaseId(matchingShowcase ? matchingShowcase.id : meta.id);
    setStageSlideIdx(0);
    setStageFollowTheme(true);
    const scenCategory = matchingShowcase?.category ?? meta.category;
    setScenario(
      scenCategory === "pitch" || scenCategory === "brand"
        ? "pitch"
        : scenCategory === "academic" || scenCategory === "education"
          ? "academic"
          : "executive",
    );
    setCustomScenario("");
    setLightboxId(null);
    setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const composerPlaceholder =
    themeId === "auto"
      ? t.promptPlaceholder
      : getPromptSeedForTheme(effectiveThemeId, activeStageEntry.item) || t.promptPlaceholder;

  const canSubmit = (topic.trim().length > 0 || uploadedSources.length > 0) && !isGenerating;
  const effectiveScenario: ScenarioType = customScenario.trim() || scenario;
  const effectiveLanguage: DeckLanguage = customLanguageMode
    ? customLanguage.trim() || "auto"
    : language;

  const submitOutline = () => {
    if (!canSubmit) return;
    onGenerateOutline({
      topic: topic.trim() || uploadedFileNames.join(", "),
      slideCount: Math.max(2, Math.min(30, Math.round(slideCount) || 8)),
      scenario: effectiveScenario,
      density,
      aspectRatio,
      language: effectiveLanguage,
      themeId: effectiveThemeId,
      freeformDesign: themeId === "auto",
      customTheme,
      useWebSearch,
      uploadedSources,
    });
  };

  const scenarioDisplay = SCENARIO_LABELS[locale][effectiveScenario] ?? effectiveScenario;
  const densitySuffix =
    density === "presenting" ? "" : ` · ${DENSITY_LABELS[locale][density]}`;
  const langSuffix =
    effectiveLanguage === "auto"
      ? ""
      : effectiveLanguage === "zh-CN"
        ? " · 中文"
        : effectiveLanguage === "en"
          ? " · EN"
          : ` · ${effectiveLanguage}`;
  const prefSummary = `${slideCount}${isEn ? "p" : "页"} · ${scenarioDisplay}${densitySuffix}${langSuffix}`;

  const categoryOptions: Array<{ id: "all" | ThemeCategory; label: string }> = [
    { id: "all", label: isEn ? "All" : "全部" },
    { id: "strategy", label: isEn ? "Strategy" : "战略汇报" },
    { id: "pitch", label: isEn ? "Pitch & IR" : "融资路演" },
    { id: "product", label: isEn ? "Product & AI" : "产品发布" },
    { id: "data", label: isEn ? "Data & Bio" : "数据分析" },
    { id: "academic", label: isEn ? "Academic" : "学术答辩" },
    { id: "education", label: isEn ? "Education" : "教育课程" },
    { id: "brand", label: isEn ? "Brand & Art" : "品牌营销" },
    { id: "engineering", label: isEn ? "Engineering" : "工程架构" },
  ];

  const formatTimer = (sec: number) =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Original Top Cloud Bar (Breaks completely away from AnnaDeck's left-text-sidebar layout) */}
      <header
        className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-5"
        style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={() => setNavView("create")}
          className="flex cursor-pointer items-center gap-2.5 border-0 bg-transparent p-0 text-left"
        >
          <PrismMark size={30} />
          <div className="leading-tight">
            <div className="text-[14.5px] font-semibold tracking-tight">PrismDeck</div>
            <div className="text-[10.5px]" style={{ color: "var(--ink-muted)" }}>
              {isEn ? "Editorial Slide Studio" : "棱镜演示工作室"}
            </div>
          </div>
        </button>

        {/* Center Cirrus Segmented Navigation (3 clean, non-overlapping destinations) */}
        <nav className="cir-tabs" role="tablist" aria-label="Workspace Views">
          {(
            [
              ["create", isEn ? "Studio" : "创作台", 0],
              ["templates", isEn ? "Templates & Styles" : "模板广场", 0],
              ["decks", isEn ? "My Decks" : "我的作品", recentDecks.length],
            ] as const
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={navView === id}
              data-active={navView === id}
              onClick={() => setNavView(id)}
              className="cir-tab"
            >
              <span>{label}</span>
              {count > 0 && (
                <span
                  className="rounded-full px-1.5 text-[10px] font-semibold"
                  style={{
                    background:
                      navView === id ? "rgba(255,255,255,0.2)" : "var(--signal-soft)",
                    color: navView === id ? "var(--brand-fg)" : "var(--signal)",
                  }}
                >
                  {count}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* Right Utility Pill Group */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onCreateBlank(aspectRatio, effectiveThemeId)}
            className="cir-btn-ghost hidden sm:inline-flex"
            style={{ height: 32, padding: "0 12px", fontSize: 12 }}
            title={isEn ? "Start editing from a blank slide" : "跳过 AI，从空白画布手动制作"}
          >
            <PenTool className="h-3.5 w-3.5" />
            <span>{isEn ? "Blank Canvas" : "空白画布"}</span>
          </button>

          <div
            className="hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium md:inline-flex"
            style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
            title={`${t.cuSpent}: ${totalSessionCu} CU`}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--ok)" }} />
            <span>
              {remainingCu !== null ? `${remainingCu.toLocaleString()} CU` : `${totalSessionCu} CU`}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleLocale}
            className="cir-btn-ghost"
            style={{ height: 32, padding: "0 11px", fontSize: 12 }}
            title="Switch Language"
          >
            {isEn ? "EN" : "中"}
          </button>

          <button
            type="button"
            onClick={onToggleUiTheme}
            className="cir-btn-ghost"
            style={{ height: 32, width: 32, padding: 0 }}
            title="Toggle Light/Dark"
          >
            {uiTheme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".md,.txt,.csv,.docx,.pptx,.potx,.pdf"
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*,.pptx,.potx"
        className="hidden"
        onChange={(e) => {
          void handleLogoExtract(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {/* Clean Open Workspace Canvas (Zero duplicate sidebar/dock) */}
      <main className="min-h-0 flex-1 overflow-y-auto">
          {navView === "create" && (
            <div className="mx-auto flex w-full max-w-[1140px] flex-col gap-9 px-6 py-7 sm:px-8">
              {/* Asymmetric 2-Column Editorial Studio Hero */}
              <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.18fr_0.82fr]">
                {/* LEFT COLUMN: Editorial Headline + Command Composer + Voice + Options */}
                <div className="flex flex-col gap-4">
                  <div>
                    <div
                      className="mb-2.5 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11.5px] font-medium"
                      style={{
                        background: "var(--surface-1)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--ink-secondary)",
                      }}
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--signal)" }} />
                      <span>
                        {isEn
                          ? "Outline-first · Native editable .pptx · Live web share"
                          : "大纲先行 · 1:1 可编辑 .pptx · 实时风格预览"}
                      </span>
                    </div>
                    <h1
                      className="m-0 text-[26px] font-semibold leading-[1.18] tracking-tight sm:text-[31px]"
                      style={{ letterSpacing: "-0.03em" }}
                    >
                      {isEn
                        ? "State your thesis. We craft the stage-ready deck."
                        : "说清你的观点，剩下的交给我们排版。"}
                    </h1>
                    <p
                      className="mt-2 mb-0 max-w-xl text-[13.5px] leading-relaxed"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {isEn
                        ? "Type, dictate by voice, or drop reports & old .pptx files. Preview your visual style live on the right before generating."
                        : "支持输入主题、语音口述，或拖入文档与旧 PPT 翻新；右侧可实时预演所选风格的真实版式与图表效果。"}
                    </p>
                  </div>

                  {/* Flagship Command Composer with Live Drag-Over Feedback */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!isDraggingFile) setIsDraggingFile(true);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setIsDraggingFile(false);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(false);
                      void handleFiles(e.dataTransfer.files);
                    }}
                    className="relative flex flex-col rounded-[22px] border p-4 transition-all sm:p-5"
                    style={{
                      background: "var(--surface-1)",
                      borderColor: isDraggingFile
                        ? "var(--signal)"
                        : voiceState === "recording"
                          ? "var(--danger)"
                          : "var(--border-subtle)",
                      boxShadow: isDraggingFile
                        ? "0 0 0 3px var(--signal-ring), var(--shadow-composer)"
                        : "var(--shadow-composer)",
                    }}
                  >
                    {isDraggingFile && (
                      <div
                        className="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-1.5 rounded-[16px] border-2 border-dashed backdrop-blur-[2px]"
                        style={{
                          background: "var(--signal-soft)",
                          borderColor: "var(--signal)",
                          color: "var(--signal)",
                        }}
                      >
                        <Upload className="h-5 w-5" />
                        <span className="text-[13px] font-semibold">
                          {isEn
                            ? "Drop .pptx, .docx, .pdf, .csv or .md to attach"
                            : "松开即可导入参考文档（旧 .pptx 自动提取品牌配色）"}
                        </span>
                      </div>
                    )}
                    <textarea
                      ref={textareaRef}
                      rows={4}
                      value={topic}
                      onChange={(e) => {
                        setTopic(e.target.value);
                        setIsManualTopic(e.target.value.trim().length > 0);
                      }}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                          e.preventDefault();
                          submitOutline();
                        }
                      }}
                      placeholder={composerPlaceholder}
                      className="w-full resize-none bg-transparent text-[14.5px] leading-relaxed outline-none placeholder:text-[#8a93a3]"
                      style={{ color: "var(--ink-primary)" }}
                    />

                    {/* Live Voice Recording / Streaming ASR / Transcribing / Generating Feedback */}
                    {(voiceState !== "idle" || isGenerating) && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {voiceState === "connecting" && (
                          <DraftingStatusPill
                            label={isEn ? "Connecting realtime voice…" : "正在连接实时语音…"}
                          />
                        )}
                        {voiceState === "recording" && (
                          <button
                            type="button"
                            onClick={() => void stopVoiceDictation()}
                            className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-medium"
                            style={{
                              background: "rgba(220, 38, 38, 0.08)",
                              borderColor: "var(--danger)",
                              color: "var(--danger)",
                            }}
                          >
                            <span className="inline-flex h-3 items-center gap-0.5" aria-hidden="true">
                              {[0.6, 1, 0.85, 0.55].map((scale, i) => (
                                <span
                                  key={i}
                                  className="cir-voice-bar"
                                  style={
                                    voiceLevel > 0.02
                                      ? {
                                          animation: "none",
                                          height: `${Math.max(3, Math.round(voiceLevel * scale * 12))}px`,
                                        }
                                      : undefined
                                  }
                                />
                              ))}
                            </span>
                            <span>
                              {isEn
                                ? `Listening ${formatTimer(voiceSeconds)} · Click to finish`
                                : `正在聆听 ${formatTimer(voiceSeconds)} · 点击结束`}
                            </span>
                            <Square className="h-3 w-3 fill-current" />
                          </button>
                        )}
                        {voiceState === "recording" && voicePartial && (
                          <span
                            className="max-w-full truncate rounded-full px-3 py-1 text-[12px]"
                            style={{ background: "var(--surface-2)", color: "var(--ink-secondary)" }}
                          >
                            “{voicePartial}”
                          </span>
                        )}
                        {voiceState === "transcribing" && (
                          <DraftingStatusPill
                            label={isEn ? "Finalizing transcript…" : "正在整理语音内容…"}
                          />
                        )}
                        {isGenerating && <DraftingStatusPill label={t.generatingOutline} />}
                      </div>
                    )}

                    {uploadedFileNames.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {uploadedFileNames.map((name, i) => (
                          <span
                            key={name + i}
                            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium"
                            style={{ background: "var(--signal-soft)", color: "var(--signal)" }}
                          >
                            <FileText className="h-3 w-3" />
                            {name}
                          </span>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setUploadedSources([]);
                            setUploadedFileNames([]);
                          }}
                          className="inline-flex cursor-pointer items-center gap-0.5 rounded-full px-2 py-1 text-[11.5px] hover:bg-black/5"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          <X className="h-3 w-3" />
                          {isEn ? "Clear" : "清空"}
                        </button>
                      </div>
                    )}

                    {/* Primary Action Bar inside Composer */}
                    <div
                      className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        {/* Aspect Ratio Segmented Pill */}
                        <div className="cir-tabs" role="tablist" aria-label="Aspect Ratio">
                          <button
                            type="button"
                            role="tab"
                            aria-selected={aspectRatio === "16:9"}
                            data-active={aspectRatio === "16:9"}
                            onClick={() => setAspectRatio("16:9")}
                            className="cir-tab"
                            style={{ height: 26, padding: "0 8px", fontSize: 11.5 }}
                          >
                            <RectangleHorizontal className="h-3 w-3" />
                            <span>16:9</span>
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={aspectRatio === "9:16"}
                            data-active={aspectRatio === "9:16"}
                            onClick={() => setAspectRatio("9:16")}
                            className="cir-tab"
                            style={{ height: 26, padding: "0 8px", fontSize: 11.5 }}
                          >
                            <RectangleVertical className="h-3 w-3" />
                            <span>9:16</span>
                          </button>
                        </div>

                        {/* Zero-Layout-Shift Floating Preferences Popover */}
                        <div ref={prefsRef} className="relative">
                          <button
                            type="button"
                            aria-expanded={showPrefs}
                            aria-haspopup="dialog"
                            onClick={() => setShowPrefs((v) => !v)}
                            className="cir-btn-ghost"
                            style={{
                              height: 34,
                              padding: "0 11px",
                              fontSize: 12,
                              ...(showPrefs
                                ? {
                                    borderColor: "var(--signal)",
                                    color: "var(--signal)",
                                    boxShadow: "0 0 0 3px var(--signal-ring)",
                                  }
                                : {}),
                            }}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                            <span className="max-w-[164px] truncate">{prefSummary}</span>
                          </button>

                          {showPrefs && (
                            <div
                              role="dialog"
                              aria-label={isEn ? "Deck Preferences" : "生成偏好设置"}
                              className="cir-popover absolute left-0 top-[calc(100%+10px)] z-40 w-[372px] max-w-[calc(100vw-3rem)] rounded-[20px] border p-4 text-left"
                              style={{
                                background: "var(--surface-1)",
                                borderColor: "var(--border-subtle)",
                                boxShadow: "var(--shadow-composer)",
                              }}
                            >
                              <div className="space-y-4 text-[12px]">
                                {/* Slide count: quick pills + custom number */}
                                <div>
                                  <div className="mb-1.5 flex items-center justify-between">
                                    <span className="font-medium" style={{ color: "var(--ink-muted)" }}>
                                      {t.slideCount}
                                    </span>
                                    <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                                      {isEn ? "Custom 2–30 slides" : "支持自定义 2–30 页"}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <div className="cir-tabs flex-1" role="tablist" aria-label={t.slideCount}>
                                      {[5, 8, 10, 12].map((n) => (
                                        <button
                                          key={n}
                                          type="button"
                                          role="tab"
                                          aria-selected={slideCount === n && !customSlideInput}
                                          data-active={slideCount === n && !customSlideInput}
                                          onClick={() => {
                                            setSlideCount(n);
                                            setCustomSlideInput("");
                                          }}
                                          className="cir-tab flex-1"
                                          style={{ height: 28, padding: "0 4px", fontSize: 12 }}
                                        >
                                          {n} {t.slidesUnit}
                                        </button>
                                      ))}
                                    </div>
                                    <div
                                      className="cir-input-pill shrink-0"
                                      style={{
                                        height: 36,
                                        width: 92,
                                        padding: "0 10px",
                                        borderColor: customSlideInput ? "var(--signal)" : undefined,
                                        boxShadow: customSlideInput
                                          ? "0 0 0 3px var(--signal-ring)"
                                          : undefined,
                                      }}
                                    >
                                      <input
                                        type="number"
                                        min={2}
                                        max={30}
                                        value={customSlideInput}
                                        onChange={(e) => {
                                          const raw = e.target.value;
                                          setCustomSlideInput(raw);
                                          const parsed = Number(raw);
                                          if (Number.isFinite(parsed) && parsed >= 2 && parsed <= 30) {
                                            setSlideCount(Math.round(parsed));
                                          }
                                        }}
                                        onBlur={() => {
                                          if (!customSlideInput.trim()) return;
                                          const clamped = Math.max(
                                            2,
                                            Math.min(30, Math.round(Number(customSlideInput) || 8)),
                                          );
                                          setSlideCount(clamped);
                                          setCustomSlideInput(String(clamped));
                                        }}
                                        placeholder={isEn ? "Custom" : "自定义"}
                                        aria-label={isEn ? "Custom slide count" : "自定义页数"}
                                        className="w-full border-0 bg-transparent text-center text-[12px] font-medium outline-none"
                                      />
                                      <span className="shrink-0 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                                        {t.slidesUnit}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                {/* Scenario: preset chips + custom free-text */}
                                <div>
                                  <div className="mb-1.5 font-medium" style={{ color: "var(--ink-muted)" }}>
                                    {t.scenario}
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {Object.entries(SCENARIO_LABELS[locale]).map(([k, v]) => {
                                      const active = !customScenario.trim() && scenario === k;
                                      return (
                                        <button
                                          key={k}
                                          type="button"
                                          onClick={() => {
                                            setScenario(k as ScenarioType);
                                            setCustomScenario("");
                                          }}
                                          className="cursor-pointer rounded-full border px-3 py-1.5 text-[12px] font-medium transition"
                                          style={{
                                            background: active ? "var(--brand)" : "var(--surface-0)",
                                            borderColor: active ? "var(--brand)" : "var(--border-subtle)",
                                            color: active ? "var(--brand-fg)" : "var(--ink-secondary)",
                                          }}
                                        >
                                          {v}
                                        </button>
                                      );
                                    })}
                                  </div>
                                  <div
                                    className="cir-input-pill mt-2 w-full"
                                    style={{
                                      height: 36,
                                      padding: "0 12px",
                                      borderColor: customScenario.trim() ? "var(--signal)" : undefined,
                                    }}
                                  >
                                    <input
                                      type="text"
                                      value={customScenario}
                                      onChange={(e) => setCustomScenario(e.target.value)}
                                      placeholder={
                                        isEn
                                          ? "Or custom scenario (e.g. Thesis defense, Sales pitch…)"
                                          : "或自定义场景（如：毕业答辩、客户售前方案、培训课件…）"
                                      }
                                      aria-label={isEn ? "Custom scenario" : "自定义使用场景"}
                                      className="w-full border-0 bg-transparent text-[12px] outline-none placeholder:text-[#8a93a3]"
                                    />
                                    {customScenario && (
                                      <button
                                        type="button"
                                        onClick={() => setCustomScenario("")}
                                        className="cursor-pointer rounded-full p-0.5 opacity-55 hover:opacity-100"
                                        aria-label="Clear custom scenario"
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Density */}
                                <div>
                                  <div className="mb-1.5 font-medium" style={{ color: "var(--ink-muted)" }}>
                                    {t.density}
                                  </div>
                                  <div className="cir-tabs w-full" role="tablist" aria-label={t.density}>
                                    {Object.entries(DENSITY_LABELS[locale]).map(([k, v]) => (
                                      <button
                                        key={k}
                                        type="button"
                                        role="tab"
                                        aria-selected={density === k}
                                        data-active={density === k}
                                        onClick={() => setDensity(k as DensityMode)}
                                        className="cir-tab flex-1"
                                        style={{ height: 28, padding: "0 6px", fontSize: 12 }}
                                      >
                                        {v}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {/* Language */}
                                <div>
                                  <div className="mb-1.5 font-medium" style={{ color: "var(--ink-muted)" }}>
                                    {t.language}
                                  </div>
                                  <div className="cir-tabs w-full" role="tablist" aria-label={t.language}>
                                    {(
                                      [
                                        ["auto", isEn ? "Auto" : "跟随主题"],
                                        ["zh-CN", "中文"],
                                        ["en", "English"],
                                      ] as const
                                    ).map(([k, v]) => (
                                      <button
                                        key={k}
                                        type="button"
                                        role="tab"
                                        aria-selected={!customLanguageMode && language === k}
                                        data-active={!customLanguageMode && language === k}
                                        onClick={() => {
                                          setCustomLanguageMode(false);
                                          setLanguage(k);
                                        }}
                                        className="cir-tab flex-1"
                                        style={{ height: 28, padding: "0 6px", fontSize: 12 }}
                                      >
                                        {v}
                                      </button>
                                    ))}
                                    <button
                                      type="button"
                                      role="tab"
                                      aria-selected={customLanguageMode}
                                      data-active={customLanguageMode}
                                      onClick={() => setCustomLanguageMode(true)}
                                      className="cir-tab flex-1"
                                      style={{ height: 28, padding: "0 6px", fontSize: 12 }}
                                    >
                                      {isEn ? "Custom" : "其他语言"}
                                    </button>
                                  </div>
                                  {customLanguageMode && (
                                    <div
                                      className="cir-input-pill mt-2 w-full"
                                      style={{
                                        height: 36,
                                        padding: "0 12px",
                                        borderColor: customLanguage.trim() ? "var(--signal)" : undefined,
                                      }}
                                    >
                                      <input
                                        type="text"
                                        autoFocus
                                        value={customLanguage}
                                        onChange={(e) => setCustomLanguage(e.target.value)}
                                        placeholder={
                                          isEn
                                            ? "e.g. Japanese, Bilingual EN/ZH, Français…"
                                            : "输入目标语言（如：日语、中英双语、法语…）"
                                        }
                                        aria-label={isEn ? "Custom language" : "自定义文稿语言"}
                                        className="w-full border-0 bg-transparent text-[12px] outline-none placeholder:text-[#8a93a3]"
                                      />
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Voice Dictation Button */}
                        <button
                          type="button"
                          onClick={() => void toggleVoiceDictation()}
                          disabled={voiceState === "transcribing" || voiceState === "connecting"}
                          className="cir-btn-ghost"
                          style={{
                            height: 34,
                            padding: "0 10px",
                            fontSize: 12,
                            ...(voiceState === "recording"
                              ? {
                                  borderColor: "var(--danger)",
                                  color: "var(--danger)",
                                  background: "rgba(220, 38, 38, 0.06)",
                                }
                              : {}),
                          }}
                          title={isEn ? "Dictate topic by voice" : "点击语音口述主题"}
                        >
                          <Mic className="h-3.5 w-3.5" />
                          <span>
                            {voiceState === "connecting"
                              ? isEn
                                ? "Connecting…"
                                : "连接中…"
                              : voiceState === "recording"
                                ? isEn
                                  ? "Stop"
                                  : "结束"
                                : isEn
                                  ? "Voice"
                                  : "语音"}
                          </span>
                        </button>

                        {/* Attach Docs */}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="cir-btn-ghost"
                          style={{ height: 34, padding: "0 10px", fontSize: 12 }}
                          title={t.dropFiles}
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          <span>{isEn ? "Docs" : "材料"}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={!canSubmit}
                        onClick={submitOutline}
                        className="cir-btn cir-btn-sm"
                        style={{ height: 36, padding: "0 16px" }}
                      >
                        <span>{isGenerating ? t.generatingOutline : t.generateOutline}</span>
                        <CirArrowUpRight />
                      </button>
                    </div>
                  </div>

                  {/* Tactile Web Search Toggle + Direct Old-PPT Import Entry (Zero duplicate template chips) */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={useWebSearch}
                      onClick={() => setUseWebSearch((v) => !v)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3.5 py-2 text-left transition hover:border-[var(--border-strong)]"
                      style={{
                        background: "var(--surface-1)",
                        borderColor: useWebSearch ? "var(--signal)" : "var(--border-subtle)",
                      }}
                    >
                      <span className="cir-switch" data-checked={useWebSearch} aria-hidden="true">
                        <span className="cir-switch__thumb" />
                      </span>
                      <span>
                        <span className="block text-[12.5px] font-medium leading-tight">
                          {isEn ? "Live Web Research" : "联网实时查证"}
                        </span>
                        <span
                          className="mt-0.5 block text-[11px]"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          {isEn
                            ? "Auto-fetch verified web facts & source links"
                            : "自动检索最新公开数据并在页脚标注来源"}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="cir-btn-ghost"
                      style={{ height: 36 }}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{isEn ? "Import .pptx / Report" : "导入旧 PPT / 文档翻新"}</span>
                    </button>
                  </div>

                  {(voiceNotice || parseWarning || errorMessage) && (
                    <div
                      className="rounded-2xl border px-4 py-2.5 text-[12.5px]"
                      style={{
                        borderColor: errorMessage ? "var(--danger)" : "var(--warn)",
                        color: errorMessage ? "var(--danger)" : "var(--warn)",
                        background: "var(--surface-1)",
                      }}
                    >
                      {errorMessage || voiceNotice || parseWarning}
                    </div>
                  )}
                </div>

                {/* RIGHT COLUMN: Signature Live Interactive Preview Stage */}
                <div
                  className="cir-card flex flex-col gap-3 p-4"
                  style={{ borderRadius: 22, boxShadow: "var(--shadow-composer)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-semibold">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: stageTheme.accent }}
                      />
                      <span className="truncate">
                        {isEn ? activeStageEntry.item.labelEn : activeStageEntry.item.labelZh}
                      </span>
                      <span style={{ color: "var(--border-strong)" }}>·</span>
                      <span className="truncate font-normal" style={{ color: "var(--ink-muted)" }}>
                        {isEn ? stageTheme.name : stageTheme.nameZh}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setStageAutoPlay((v) => !v)}
                        className="cir-hover-row cursor-pointer rounded-full p-1.5 transition"
                        style={{ color: "var(--ink-muted)" }}
                        title={stageAutoPlay ? (isEn ? "Pause preview" : "暂停轮播") : isEn ? "Play preview" : "自动轮播"}
                      >
                        {stageAutoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLightboxId(activeStageEntry.item.id);
                          setLightboxSlideIdx(safeStageIdx);
                        }}
                        className="cir-hover-row cursor-pointer rounded-full p-1.5 transition"
                        style={{ color: "var(--ink-muted)" }}
                        title={isEn ? "Expand preview" : "放大预览"}
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Live Morphed Slide Canvas (Reacts instantly to Theme + 16:9 / 9:16!) */}
                  <div
                    className="flex items-center justify-center overflow-hidden rounded-2xl border p-2.5"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                  >
                    <div
                      key={`${stageSlide.id}-${stageTheme.id}-${aspectRatio}`}
                      className="pd-showcase-swap pointer-events-none w-full"
                      style={{ maxWidth: aspectRatio === "9:16" ? 185 : "100%" }}
                    >
                      <SlideCanvas
                        slide={stageSlide}
                        theme={stageTheme}
                        density={density}
                        aspectRatio={aspectRatio}
                        fontPreset={stageTheme.recommendedFont ?? "sans"}
                        slideNumber={safeStageIdx + 1}
                        interactive={false}
                      />
                    </div>
                  </div>

                  {/* Interactive Scrubbing Timeline Slider */}
                  <div className="flex items-center gap-2.5 px-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setStageAutoPlay(false);
                        setStageSlideIdx((prev) => (prev - 1 + stageTotal) % stageTotal);
                      }}
                      className="cursor-pointer rounded-full p-1 hover:bg-black/[0.05]"
                      aria-label={isEn ? "Previous preview slide" : "上一页预览"}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, stageTotal - 1)}
                      value={safeStageIdx}
                      onChange={(e) => {
                        setStageAutoPlay(false);
                        setStageSlideIdx(Number(e.target.value));
                      }}
                      className="cir-scrubber flex-1"
                      aria-label={isEn ? "Scrub slide preview" : "拖动切换预览页"}
                    />
                    <span className="w-10 text-right text-[11px] font-medium" style={{ color: "var(--ink-muted)" }}>
                      {safeStageIdx + 1} / {stageTotal}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setStageAutoPlay(false);
                        setStageSlideIdx((prev) => (prev + 1) % stageTotal);
                      }}
                      className="cursor-pointer rounded-full p-1 hover:bg-black/[0.05]"
                      aria-label={isEn ? "Next preview slide" : "下一页预览"}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Direct Stage Actions */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onLoadDemo(activeStageEntry.item.id, stageTheme.id)}
                      className="cir-btn-ghost flex-1"
                      style={{ height: 34 }}
                    >
                      <span>{t.demoBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyTemplateToComposer(activeStageEntry.item, stageTheme.id)}
                      className="cir-btn cir-btn-sm flex-1"
                    >
                      <span>{isEn ? "Use This Style" : "套用同款风格"}</span>
                      <CirArrowUpRight />
                    </button>
                  </div>
                </div>
              </section>

              {/* Conditional Zero-Click Resume Strip (only appears when user has saved decks) */}
              {recentDecks.length > 0 && (
                <section>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <h2 className="m-0 text-[15.5px] font-semibold tracking-tight">
                        {isEn ? "Continue Editing" : "继续编辑"}
                      </h2>
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                        style={{ background: "var(--surface-2)", color: "var(--ink-muted)" }}
                      >
                        {recentDecks.length}
                      </span>
                    </div>
                    {recentDecks.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setNavView("decks")}
                        className="cir-btn-ghost"
                        style={{ height: 30, padding: "0 11px", fontSize: 12 }}
                      >
                        <span>{isEn ? "View All" : "查看全部"}</span>
                        <CirArrowUpRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {recentDecks.slice(0, 4).map((item) => {
                      const deckTheme =
                        allThemes.find((th) => th.id === item.themeId) ?? BUILT_IN_THEMES[0];
                      return (
                        <div
                          key={item.id}
                          onClick={() => onOpenDeck(item.id)}
                          className="cir-card pd-lift group relative flex cursor-pointer items-center gap-3 p-3 text-left"
                          style={{ borderRadius: 16 }}
                        >
                          {/* Theme Color Swatch Badge */}
                          <span
                            className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl border"
                            style={{
                              background: deckTheme.bg,
                              borderColor: deckTheme.border,
                            }}
                            aria-hidden="true"
                          >
                            <span
                              className="h-1.5 w-5 rounded-full"
                              style={{ background: deckTheme.accent }}
                            />
                            <span
                              className="mt-1 h-1 w-3.5 rounded-full opacity-40"
                              style={{ background: deckTheme.ink }}
                            />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-semibold leading-snug">
                              {item.title}
                            </div>
                            <div
                              className="mt-0.5 flex items-center gap-1.5 text-[11.5px]"
                              style={{ color: "var(--ink-muted)" }}
                            >
                              <span>
                                {item.slideCount} {t.slidesUnit}
                              </span>
                              <span>·</span>
                              <span className="truncate">
                                {formatRelativeTime(item.updatedAt, isEn)}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteDeck(item.id);
                            }}
                            className="cir-hover-row cursor-pointer rounded-full p-1.5 opacity-0 transition group-hover:opacity-70 hover:!opacity-100 hover:text-red-500"
                            title={isEn ? "Delete deck" : "删除文稿"}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Unified High-Craft Visual Styles Gallery (Zero confusing duplicate starter row on Home!) */}
              <section className="pb-6">
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="m-0 text-[16px] font-semibold tracking-tight">
                      {isEn ? "Visual Styles" : "选择演示风格"}
                    </h2>
                    <p className="mt-0.5 mb-0 text-[12.5px]" style={{ color: "var(--ink-muted)" }}>
                      {isEn
                        ? "Pick a curated look (live preview above) or let AI curate automatically."
                        : "点选即刻在上方实时换装（配色 + 字体联动），也可交给 AI 自动设计。"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="cir-tabs" role="tablist" aria-label="Theme Polarity">
                      {(
                        [
                          ["all", isEn ? "All" : "全部"],
                          ["light", isEn ? "Light" : "浅色"],
                          ["dark", isEn ? "Dark" : "深色"],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          aria-selected={themeFilter === key}
                          data-active={themeFilter === key}
                          onClick={() => setThemeFilter(key)}
                          className="cir-tab"
                          style={{ height: 26, padding: "0 11px", fontSize: 12 }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="cir-btn-ghost"
                      style={{ height: 32, padding: "0 12px", fontSize: 12 }}
                    >
                      <span>{isEn ? "+ Logo / .pptx" : "+ Logo / 旧 PPT 提取"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNavView("templates")}
                      className="cir-btn-ghost"
                      style={{ height: 32, padding: "0 12px", fontSize: 12 }}
                    >
                      <span>{isEn ? "All 16 Styles & Decks" : "全部 16 套风格与成品样稿"}</span>
                      <CirArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                  <AutoDesignPosterCard
                    selected={themeId === "auto"}
                    isEn={isEn}
                    onSelect={() => selectVisualStyle("auto")}
                  />
                  {filteredThemes.slice(0, 7).map((th) => (
                    <ThemePosterCard
                      key={th.id}
                      theme={th}
                      selected={themeId === th.id}
                      isEn={isEn}
                      onSelect={() => selectVisualStyle(th.id)}
                    />
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* Dedicated Templates & Styles Explorer View */}
          {navView === "templates" && (
            <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-6 px-6 py-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="m-0 text-xl font-semibold tracking-tight">
                      {isEn ? "Templates & Visual Styles" : "模板广场"}
                    </h1>
                    <div className="cir-tabs" role="tablist" aria-label="Plaza View Mode">
                      {(
                        [
                          ["all", isEn ? "All" : "全部"],
                          ["styles", isEn ? `Styles (${allThemes.length})` : `视觉风格 (${allThemes.length})`],
                          ["starters", isEn ? `Starter Decks (${SHOWCASE_ITEMS.length})` : `成品样稿 (${SHOWCASE_ITEMS.length})`],
                        ] as const
                      ).map(([id, lbl]) => (
                        <button
                          key={id}
                          type="button"
                          role="tab"
                          data-active={plazaTab === id}
                          onClick={() => setPlazaTab(id)}
                          className="cir-tab"
                          style={{ height: 26, padding: "0 12px", fontSize: 12 }}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="mt-1.5 mb-0 text-[12.5px]" style={{ color: "var(--ink-muted)" }}>
                    {plazaTab === "styles"
                      ? isEn
                        ? "Visual Styles set the colors, typography & cover mood for your new AI presentation."
                        : "视觉风格决定 AI 生成新 PPT 的配色、字体与封面美学，点击直接应用到创作台。"
                      : plazaTab === "starters"
                        ? isEn
                          ? "Starter Decks are complete multi-slide examples — preview full slides or open to edit directly."
                          : "成品样稿是已写好内容的多页完整 PPT，可直接大图翻页参考或一键打开改字。"
                        : isEn
                          ? "Visual Styles customize how AI designs your deck; Starter Decks are full multi-slide examples you can edit directly."
                          : "「视觉风格」用于设定 AI 生成新 PPT 的外观与字体；「成品样稿」是已写好内容的多页完整示例，可直接打开改字。"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="cir-input-pill w-56" style={{ height: 34 }}>
                    <Search className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--ink-muted)" }} />
                    <input
                      ref={searchInputRef}
                      type="search"
                      value={styleQuery}
                      onChange={(e) => setStyleQuery(e.target.value)}
                      placeholder={isEn ? "Search…" : "搜索行业、风格…"}
                      className="min-w-0 flex-1 border-0 bg-transparent text-[12.5px] outline-none placeholder:text-[#8a93a3]"
                    />
                    <kbd className="cir-kbd">⌘ K</kbd>
                  </label>
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="cir-btn-ghost"
                    style={{ height: 34, fontSize: 12 }}
                  >
                    <span>{isEn ? "+ Logo / .pptx" : "+ Logo / 旧 PPT 提取"}</span>
                  </button>
                </div>
              </div>

              {/* Refined 8-Scenario Filter + Visual Mood Filter */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {categoryOptions.map((cat) => {
                    const active = categoryFilter === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryFilter(cat.id)}
                        className="cursor-pointer rounded-full border px-3 py-1 text-[12px] font-medium transition"
                        style={{
                          background: active ? "var(--brand)" : "var(--surface-1)",
                          borderColor: active ? "var(--brand)" : "var(--border-subtle)",
                          color: active ? "var(--brand-fg)" : "var(--ink-secondary)",
                        }}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                {plazaTab !== "starters" && (
                  <div className="cir-tabs">
                    {(
                      [
                        ["all", isEn ? "All Moods" : "全部氛围"],
                        ["minimal", isEn ? "Light" : "浅色简约"],
                        ["dark", isEn ? "Dark" : "深色科技"],
                        ["warm", isEn ? "Warm" : "暖调刊物"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        data-active={moodFilter === key}
                        onClick={() => {
                          setMoodFilter(key);
                          setThemeFilter("all");
                        }}
                        className="cir-tab"
                        style={{ height: 26, padding: "0 10px", fontSize: 11.5 }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {(plazaTab === "all" || plazaTab === "styles") && (
                <section>
                  <div className="mb-3 flex items-baseline justify-between">
                    <h2 className="m-0 text-[15px] font-semibold">
                      {isEn
                        ? `Visual Styles (${filteredThemes.length})`
                        : `视觉风格主题（${filteredThemes.length} 套）`}
                    </h2>
                    <span className="text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                      {isEn ? "Controls palette & font for AI generation" : "设定配色与字体 · 生成你的专属内容"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                    {categoryFilter === "all" && moodFilter === "all" && !styleQuery.trim() && (
                      <AutoDesignPosterCard
                        selected={themeId === "auto"}
                        isEn={isEn}
                        onSelect={() => selectVisualStyle("auto", true)}
                      />
                    )}
                    {filteredThemes.map((th) => (
                      <ThemePosterCard
                        key={th.id}
                        theme={th}
                        selected={themeId === th.id}
                        isEn={isEn}
                        onSelect={() => selectVisualStyle(th.id, true)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {(plazaTab === "all" || plazaTab === "starters") && filteredShowcases.length > 0 && (
                <section>
                  <div className="mb-3 flex items-baseline justify-between">
                    <h2 className="m-0 text-[15px] font-semibold">
                      {isEn
                        ? `Multi-Slide Starter Decks (${filteredShowcases.length})`
                        : `多页成品样稿（${filteredShowcases.length} 套）`}
                    </h2>
                    <span className="text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                      {isEn ? "Complete example decks you can preview or edit directly" : "含完整内容结构 · 可翻页预览或直接改字"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                    {filteredShowcases.map(({ item, deck, theme }, cardIndex) => (
                      <ShowcaseGridCard
                        key={item.id}
                        item={item}
                        deck={deck}
                        theme={theme}
                        cardIndex={cardIndex}
                        isEn={isEn}
                        slidesUnit={t.slidesUnit}
                        activeInStage={false}
                        onOpen={() => onLoadDemo(item.id)}
                        onInspect={() => {
                          setLightboxId(item.id);
                          setLightboxSlideIdx(0);
                        }}
                        onStagePreview={() => {}}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* My Decks View */}
          {navView === "decks" && (
            <div className="mx-auto max-w-5xl px-8 py-8">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <h1 className="m-0 text-xl font-semibold tracking-tight">
                    {isEn ? "My Saved Decks" : "我的云端作品"}
                  </h1>
                  <p className="mt-1 mb-0 text-[13px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Stored automatically in Anna cloud storage."
                      : "所有修改自动保存到云端，随时继续编辑或导出。"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNavView("create")}
                  className="cir-btn cir-btn-sm"
                >
                  <span>{isEn ? "New Deck" : "新建演示"}</span>
                  <CirArrowUpRight />
                </button>
              </div>
              {recentDecks.length === 0 ? (
                <div
                  className="cir-card p-12 text-center text-[13px]"
                  style={{ color: "var(--ink-muted)" }}
                >
                  <Layers className="mx-auto mb-3 h-7 w-7 opacity-40" />
                  {t.noRecentDecks}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {recentDecks.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => onOpenDeck(item.id)}
                      className="cir-card pd-lift flex cursor-pointer flex-col justify-between p-4"
                    >
                      <div>
                        <div className="line-clamp-2 text-[14.5px] font-semibold">{item.title}</div>
                        {item.subtitle && (
                          <div className="mt-1 line-clamp-2 text-[12.5px]" style={{ color: "var(--ink-muted)" }}>
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                      <div
                        className="mt-4 flex items-center justify-between text-[12px]"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        <span>
                          {item.slideCount} {t.slidesUnit}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteDeck(item.id);
                          }}
                          className="cir-hover-row cursor-pointer rounded-full p-1.5 hover:text-red-500"
                          title={isEn ? "Delete deck" : "删除文稿"}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
      </main>

      {/* Scrubbable Full-Size Showcase Preview Lightbox */}
      {lightboxEntry && (
        <div
          onClick={() => setLightboxId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="cir-popover flex w-full max-w-4xl flex-col gap-4 rounded-[24px] border p-5"
            style={{
              background: "var(--surface-1)",
              borderColor: "var(--border-subtle)",
              boxShadow: "var(--shadow-composer)",
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="m-0 text-[15.5px] font-semibold">
                  {isEn ? lightboxEntry.item.labelEn : lightboxEntry.item.labelZh}
                </h3>
                <p className="mt-0.5 mb-0 text-[12px]" style={{ color: "var(--ink-muted)" }}>
                  {lightboxEntry.deck.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxId(null)}
                className="cursor-pointer rounded-full p-1.5 opacity-65 transition hover:bg-black/5 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="pointer-events-none overflow-hidden rounded-2xl">
              <SlideCanvas
                slide={
                  lightboxEntry.deck.slides[
                    Math.min(lightboxSlideIdx, lightboxEntry.deck.slides.length - 1)
                  ]
                }
                theme={lightboxEntry.theme}
                density={lightboxEntry.deck.density}
                slideNumber={lightboxSlideIdx + 1}
                interactive={false}
              />
            </div>

            {/* Scrubber & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-[220px] flex-1 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxSlideIdx(
                      (prev) =>
                        (prev - 1 + lightboxEntry.deck.slides.length) %
                        lightboxEntry.deck.slides.length,
                    )
                  }
                  className="cir-btn-ghost"
                  style={{ height: 32, width: 32, padding: 0 }}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, lightboxEntry.deck.slides.length - 1)}
                  value={lightboxSlideIdx}
                  onChange={(e) => setLightboxSlideIdx(Number(e.target.value))}
                  className="cir-scrubber flex-1"
                />
                <span className="w-12 text-center text-[12px] font-medium" style={{ color: "var(--ink-muted)" }}>
                  {lightboxSlideIdx + 1} / {lightboxEntry.deck.slides.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxSlideIdx((prev) => (prev + 1) % lightboxEntry.deck.slides.length)
                  }
                  className="cir-btn-ghost"
                  style={{ height: 32, width: 32, padding: 0 }}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const id = lightboxEntry.item.id;
                    setLightboxId(null);
                    onLoadDemo(id);
                  }}
                  className="cir-btn-ghost"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{isEn ? "Open in Studio" : "打开编辑 / 放映"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyTemplateToComposer(lightboxEntry.item)}
                  className="cir-btn cir-btn-sm"
                >
                  <span>{isEn ? "Create Similar Deck" : "创建类似演示文稿"}</span>
                  <CirArrowUpRight />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
