import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Moon,
  Paperclip,
  PenTool,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
  SlidersHorizontal,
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
  ThemeConfig,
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
import { SlideCanvas } from "./SlideCanvas";
import { CirArrowUpRight, DraftingStatusPill, PrismMark } from "./CirrusPrimitives";

export interface CreationRequest {
  topic: string;
  slideCount: number;
  scenario: ScenarioType;
  density: DensityMode;
  aspectRatio: AspectRatio;
  language: DeckLanguage;
  themeId: string;
  customTheme?: ThemeConfig;
  useWebSearch: boolean;
  uploadedSources: CitationItem[];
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
  onLoadDemo: (showcaseId?: ShowcaseId) => void;
  onCreateBlank: (aspectRatio: AspectRatio, themeId: string) => void;
  onGenerateOutline: (req: CreationRequest) => void;
  onOpenDeck: (id: string) => void;
  onDeleteDeck: (id: string) => void;
}

const ShowcaseCard: React.FC<{
  item: ShowcaseMeta;
  deck: Deck;
  theme: ThemeConfig;
  cardIndex: number;
  isEn: boolean;
  slidesUnit: string;
  onSelect: () => void;
}> = ({ item, deck, theme, cardIndex, isEn, slidesUnit, onSelect }) => {
  const [slideIdx, setSlideIdx] = useState(() =>
    deck.slides.length > 1 ? [1, 2, 1, 1, 1][cardIndex] % deck.slides.length : 0,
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
      }, 3100);
    }, cardIndex * 580);

    return () => {
      window.clearTimeout(startTimeout);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [paused, deck.slides.length, cardIndex]);

  const activeSlide = deck.slides[slideIdx] ?? deck.slides[0];

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="cir-card pd-lift group flex cursor-pointer flex-col overflow-hidden p-2 text-left"
    >
      <div className="relative w-full overflow-hidden rounded-[10px]">
        <div key={activeSlide.id} className="pd-showcase-swap pointer-events-none">
          <SlideCanvas
            slide={activeSlide}
            theme={theme}
            density={deck.density}
            slideNumber={slideIdx + 1}
            interactive={false}
          />
        </div>

        {/* Subtle bottom pill progress indicator */}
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

        {/* Hover preview CTA pill */}
        <div className="pointer-events-none absolute right-2 top-2 translate-y-1 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium shadow-sm"
            style={{ background: "var(--brand)", color: "var(--brand-fg)" }}
          >
            {isEn ? "Open" : "打开"}
            <CirArrowUpRight className="h-3 w-3" />
          </span>
        </div>
      </div>

      <div className="mt-2.5 flex items-baseline justify-between gap-1 px-1 pb-0.5">
        <span className="truncate text-[13px] font-semibold tracking-tight">
          {isEn ? item.labelEn : item.labelZh}
        </span>
        <span className="shrink-0 text-[11px]" style={{ color: "var(--ink-muted)" }}>
          {deck.slides.length} {slidesUnit}
        </span>
      </div>
    </button>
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
  onOpenDeck,
  onDeleteDeck,
}) => {
  const t = getStrings(locale);
  const isEn = locale === "en";
  const [navView, setNavView] = useState<"create" | "decks" | "assets">("create");
  const [topic, setTopic] = useState(initialTopic);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [slideCount, setSlideCount] = useState(8);
  const [customSlideInput, setCustomSlideInput] = useState("");
  const [scenario, setScenario] = useState<ScenarioType>("executive");
  const [customScenario, setCustomScenario] = useState("");
  const [density, setDensity] = useState<DensityMode>("presenting");
  const [language, setLanguage] = useState<DeckLanguage>("auto");
  const [customLanguageMode, setCustomLanguageMode] = useState(false);
  const [customLanguage, setCustomLanguage] = useState("");
  const [themeId, setThemeId] = useState("swiss-editorial");
  const [themeFilter, setThemeFilter] = useState<"all" | "light" | "dark">("all");
  const [customTheme, setCustomTheme] = useState<ThemeConfig | undefined>(undefined);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [uploadedSources, setUploadedSources] = useState<CitationItem[]>([]);
  const [uploadedFileNames, setUploadedFileNames] = useState<string[]>([]);
  const [parseWarning, setParseWarning] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const prefsRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (initialTopic) setTopic(initialTopic);
  }, [initialTopic, prefillNonce]);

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

  const filteredThemes = useMemo(
    () =>
      allThemes.filter((th) => {
        if (themeFilter === "light") return !th.isDark;
        if (themeFilter === "dark") return Boolean(th.isDark);
        return true;
      }),
    [allThemes, themeFilter],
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
      const hex = await extractDominantHexFromImage(file);
      const custom = buildBrandTheme(hex, file.name.replace(/\.[^.]+$/, ""));
      setCustomTheme(custom);
      setThemeId(custom.id);
    } catch {
      setParseWarning(isEn ? "Could not read logo image colors." : "无法读取该 Logo 图片的颜色。");
    }
  };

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
      themeId,
      customTheme,
      useWebSearch,
      uploadedSources,
    });
  };

  const scenarioDisplay =
    SCENARIO_LABELS[locale][effectiveScenario] ?? effectiveScenario;
  const langSuffix =
    effectiveLanguage === "auto"
      ? ""
      : effectiveLanguage === "zh-CN"
        ? " · 中文"
        : effectiveLanguage === "en"
          ? " · EN"
          : ` · ${effectiveLanguage}`;
  const prefSummary = `${slideCount} ${t.slidesUnit} · ${scenarioDisplay} · ${DENSITY_LABELS[locale][density]}${langSuffix}`;

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left Navigation Rail */}
      <aside
        className="flex w-48 shrink-0 flex-col border-r xl:w-56"
        style={{ background: "var(--sidebar-bg)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2.5 px-4 py-4">
          <PrismMark size={30} />
          <div className="min-w-0">
            <div className="truncate text-[14.5px] font-semibold tracking-tight">PrismDeck</div>
            <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
              {isEn ? "Slide Studio" : "棱镜演示工作台"}
            </div>
          </div>
        </div>

        <nav className="flex flex-col gap-1 px-3 text-[13px]">
          <button
            type="button"
            onClick={() => setNavView("create")}
            className="flex cursor-pointer items-center gap-2.5 rounded-full px-3.5 py-2 font-medium transition"
            style={{
              background: navView === "create" ? "var(--brand)" : "transparent",
              color: navView === "create" ? "var(--brand-fg)" : "var(--ink-secondary)",
            }}
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>{isEn ? "New Deck" : "新建演示"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNavView("create");
              fileInputRef.current?.click();
            }}
            className="flex cursor-pointer items-center gap-2.5 rounded-full px-3.5 py-2 font-medium transition hover:bg-black/[0.04]"
            style={{ color: "var(--ink-secondary)" }}
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span>{isEn ? "Import File" : "导入文档 / PPT"}</span>
          </button>

          <button
            type="button"
            onClick={() => onCreateBlank(aspectRatio, themeId)}
            className="flex cursor-pointer items-center gap-2.5 rounded-full px-3.5 py-2 font-medium transition hover:bg-black/[0.04]"
            style={{ color: "var(--ink-secondary)" }}
          >
            <PenTool className="h-4 w-4 shrink-0" />
            <span>{isEn ? "Blank Canvas" : "空白画布"}</span>
          </button>

          <button
            type="button"
            onClick={() => setNavView("decks")}
            className="flex cursor-pointer items-center justify-between rounded-full px-3.5 py-2 font-medium transition"
            style={{
              background: navView === "decks" ? "var(--brand)" : "transparent",
              color: navView === "decks" ? "var(--brand-fg)" : "var(--ink-secondary)",
            }}
          >
            <span className="flex items-center gap-2.5">
              <FolderOpen className="h-4 w-4 shrink-0" />
              <span>{isEn ? "My Decks" : "我的作品"}</span>
            </span>
            {recentDecks.length > 0 && (
              <span className="text-[11px] opacity-70">{recentDecks.length}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setNavView("assets")}
            className="flex cursor-pointer items-center justify-between rounded-full px-3.5 py-2 font-medium transition"
            style={{
              background: navView === "assets" ? "var(--brand)" : "transparent",
              color: navView === "assets" ? "var(--brand-fg)" : "var(--ink-secondary)",
            }}
          >
            <span className="flex items-center gap-2.5">
              <ImageIcon className="h-4 w-4 shrink-0" />
              <span>{isEn ? "Sources" : "参考素材"}</span>
            </span>
            {uploadedSources.length > 0 && (
              <span className="text-[11px] opacity-70">{uploadedSources.length}</span>
            )}
          </button>
        </nav>

        {/* Recent Works inside sidebar */}
        <div
          className="mt-4 flex-1 overflow-y-auto border-t px-4 py-3.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="mb-2 text-[11.5px] font-medium" style={{ color: "var(--ink-muted)" }}>
            {isEn ? "Recent" : "最近打开"}
          </div>
          {recentDecks.length === 0 ? (
            <p className="m-0 text-[12px] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
              {isEn ? "No saved decks yet." : "暂无保存的文稿"}
            </p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {recentDecks.slice(0, 8).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenDeck(item.id)}
                  className="cursor-pointer truncate rounded-lg px-2 py-1.5 text-left text-[12.5px] transition hover:bg-black/[0.04]"
                  style={{ color: "var(--ink-secondary)" }}
                  title={item.title}
                >
                  {item.title}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Utility Bar */}
        <div
          className="flex items-center justify-between border-t px-3.5 py-3 text-[12px]"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium"
            style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
            title={`${t.cuSpent}: ${totalSessionCu} CU`}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--ok)" }} />
            <span>
              {remainingCu !== null ? `${remainingCu.toLocaleString()} CU` : `${totalSessionCu} CU`}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleLocale}
              className="cursor-pointer rounded-full px-2 py-1 text-[12px] font-medium transition hover:bg-black/[0.05]"
              style={{ color: "var(--ink-secondary)" }}
              title="Switch Language"
            >
              {isEn ? "EN" : "中"}
            </button>
            <button
              type="button"
              onClick={onToggleUiTheme}
              className="cursor-pointer rounded-full p-1.5 transition hover:bg-black/[0.05]"
              style={{ color: "var(--ink-secondary)" }}
              title="Toggle Light/Dark"
            >
              {uiTheme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </aside>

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
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleLogoExtract(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {/* Right Main Workspace */}
      <main className="min-w-0 flex-1 overflow-y-auto">
        {navView === "create" && (
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-9 px-6 py-8 sm:px-8">
            {/* Calm Editorial Hero */}
            <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
              <div className="mb-3.5">
                <PrismMark size={44} />
              </div>
              <h1
                className="m-0 text-2xl font-semibold tracking-tight sm:text-[28px]"
                style={{ letterSpacing: "-0.028em" }}
              >
                {isEn ? "Turn Ideas & Docs Into Clear Presentations" : "把想法与材料，变成可直接上台的演示文稿"}
              </h1>
              <p className="mt-2 max-w-lg text-[13.5px] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                {isEn
                  ? "Review the narrative outline first, edit native charts inline, and export 1:1 PowerPoint or live web decks."
                  : "先确认结论型大纲再逐页生成，支持直接编辑图表与导出 1:1 可编辑 .pptx。"}
              </p>

              {isGenerating && (
                <div className="mt-4">
                  <DraftingStatusPill label={t.generatingOutline} />
                </div>
              )}
            </div>

            {/* Clean Focused Composer */}
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFiles(e.dataTransfer.files);
                }}
                className="flex flex-col rounded-[22px] border p-4 sm:p-5"
                style={{
                  background: "var(--surface-1)",
                  borderColor: "var(--border-subtle)",
                  boxShadow: "var(--shadow-composer)",
                }}
              >
                <textarea
                  rows={3}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      submitOutline();
                    }
                  }}
                  placeholder={t.promptPlaceholder}
                  className="w-full resize-none bg-transparent text-[14.5px] leading-relaxed outline-none placeholder:text-[#8a93a3]"
                  style={{ color: "var(--ink-primary)" }}
                />

                {uploadedFileNames.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {uploadedFileNames.map((name, i) => (
                      <span
                        key={name + i}
                        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium"
                        style={{
                          background: "var(--signal-soft)",
                          borderColor: "transparent",
                          color: "var(--signal)",
                        }}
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

                {/* Calm Primary Action Bar */}
                <div
                  className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t pt-3.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Cirrus Segmented Aspect Ratio */}
                    <div className="cir-tabs" role="tablist" aria-label="Aspect Ratio">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={aspectRatio === "16:9"}
                        data-active={aspectRatio === "16:9"}
                        onClick={() => setAspectRatio("16:9")}
                        className="cir-tab"
                      >
                        <RectangleHorizontal className="h-3.5 w-3.5" />
                        <span>{isEn ? "16:9" : "横版 16:9"}</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={aspectRatio === "9:16"}
                        data-active={aspectRatio === "9:16"}
                        onClick={() => setAspectRatio("9:16")}
                        className="cir-tab"
                      >
                        <RectangleVertical className="h-3.5 w-3.5" />
                        <span>{isEn ? "9:16" : "竖版 9:16"}</span>
                      </button>
                    </div>

                    {/* Floating Zero-Layout-Shift Preferences Popover */}
                    <div ref={prefsRef} className="relative">
                      <button
                        type="button"
                        aria-expanded={showPrefs}
                        aria-haspopup="dialog"
                        onClick={() => setShowPrefs((v) => !v)}
                        className="cir-btn-ghost"
                        style={
                          showPrefs
                            ? {
                                borderColor: "var(--signal)",
                                color: "var(--signal)",
                                boxShadow: "0 0 0 3px var(--signal-ring)",
                              }
                            : undefined
                        }
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>{prefSummary}</span>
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
                                  {isEn ? "2–30 slides" : "支持自定义 2–30 页"}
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
                                      ? "Or type custom scenario (e.g. Thesis defense, Sales proposal…)"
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

                            {/* Density segmented control */}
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

                            {/* Output language: preset segmented tabs + custom language */}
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

                    {/* Self-explanatory File Attach Pill */}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="cir-btn-ghost"
                      title={t.dropFiles}
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      <span>{isEn ? "Attach Docs" : "附加材料"}</span>
                    </button>
                  </div>

                  {/* Signature Obsidian Cirrus Pill CTA */}
                  <button
                    type="button"
                    disabled={!canSubmit}
                    onClick={submitOutline}
                    className="cir-btn"
                  >
                    <span>{isGenerating ? t.generatingOutline : t.generateOutline}</span>
                    <CirArrowUpRight />
                  </button>
                </div>
              </div>

              {/* Clean Cirrus Option Bar: Tactile Web Research Toggle + Clear Secondary Paths */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                <button
                  type="button"
                  role="switch"
                  aria-checked={useWebSearch}
                  onClick={() => setUseWebSearch((v) => !v)}
                  className="flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition hover:border-[var(--border-strong)]"
                  style={{
                    background: "var(--surface-1)",
                    borderColor: useWebSearch ? "var(--signal)" : "var(--border-subtle)",
                  }}
                >
                  <span className="cir-switch" data-checked={useWebSearch} aria-hidden="true">
                    <span className="cir-switch__thumb" />
                  </span>
                  <span>
                    <span className="block text-[13px] font-medium leading-tight">
                      {isEn ? "Live Web Research" : "联网实时查证"}
                    </span>
                    <span
                      className="mt-0.5 block text-[11.5px]"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {isEn
                        ? "Searches live web facts and attaches source links"
                        : "自动检索最新公开数据并在页脚标注来源链接"}
                    </span>
                  </span>
                </button>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn ? "Try:" : "试试："}
                  </span>
                  {(isEn
                    ? [
                        { label: "Q3 Growth Review", prompt: "Q3 product growth review: key KPIs, retention drivers, and Q4 roadmap" },
                        { label: "Seed Pitch Deck", prompt: "Series A pitch deck for an AI energy scheduling startup with market size and traction" },
                        { label: "Product Launch", prompt: "Keynote presentation for launching PrismOS 3.0 creative productivity suite" },
                      ]
                    : [
                        { label: "季度经营复盘", prompt: "Q3 产品增长与业务复盘汇报：核心指标、增长归因、面临挑战与 Q4 重点规划" },
                        { label: "商业融资路演", prompt: "新能源 AI 调度平台 A 轮融资路演：行业痛点、技术壁垒、商业化增速与融资用途" },
                        { label: "新品发布演讲", prompt: "新一代智能协作套件 3.0 发布会主题演讲：设计理念、核心突破与客户案例" },
                      ]
                  ).map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => setTopic(chip.prompt)}
                      className="cir-btn-ghost"
                      style={{ height: 30, padding: "0 11px", fontSize: 12 }}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {parseWarning && (
                <div
                  className="rounded-2xl border px-4 py-2.5 text-[13px]"
                  style={{
                    borderColor: "var(--warn)",
                    color: "var(--warn)",
                    background: "var(--surface-1)",
                  }}
                >
                  {parseWarning}
                </div>
              )}

              {errorMessage && (
                <div
                  className="rounded-2xl border px-4 py-2.5 text-[13px]"
                  style={{
                    borderColor: "var(--danger)",
                    color: "var(--danger)",
                    background: "var(--surface-1)",
                  }}
                >
                  {errorMessage}
                </div>
              )}
            </div>

            {/* Auto-Playing Showcase Gallery */}
            <section>
              <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="m-0 text-[15.5px] font-semibold tracking-tight">
                    {isEn ? "Featured Showcases" : "精选示例"}
                  </h2>
                  <p className="mt-0.5 mb-0 text-[12.5px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Hover to pause preview, or click any deck to open and customize."
                      : "悬停可暂停播放，点击任意案例即可直接打开编辑与导出。"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onLoadDemo("executive-review")}
                  className="cir-btn-ghost"
                >
                  <span>{t.demoBtn}</span>
                  <CirArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {showcasePreviews.map(({ item, deck, theme }, cardIndex) => (
                  <ShowcaseCard
                    key={item.id}
                    item={item}
                    deck={deck}
                    theme={theme}
                    cardIndex={cardIndex}
                    isEn={isEn}
                    slidesUnit={t.slidesUnit}
                    onSelect={() => onLoadDemo(item.id)}
                  />
                ))}
              </div>
            </section>

            {/* Visual Theme Gallery */}
            <section className="pb-4">
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-[15.5px] font-semibold tracking-tight">
                    {isEn ? "Visual Style" : "选择演示风格"}
                  </h2>
                  <p className="mt-0.5 mb-0 text-[12.5px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Switch themes anytime after generation, or upload a logo to match your brand."
                      : "生成后也可随时一键切换整套配色，支持上传企业 Logo 自动匹配品牌色。"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="cir-tabs" role="tablist" aria-label="Theme Filter">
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
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="cir-btn-ghost"
                  >
                    <span>{isEn ? "+ Brand from Logo" : "+ 上传 Logo 取色"}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {filteredThemes.map((th) => {
                  const selected = th.id === themeId;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setThemeId(th.id)}
                      data-selected={selected}
                      className="cir-card pd-lift relative flex cursor-pointer flex-col overflow-hidden p-2 text-left"
                    >
                      <div
                        className="relative flex aspect-[16/10] w-full flex-col justify-between rounded-[10px] p-3.5"
                        style={{ background: th.bg, color: th.ink }}
                      >
                        <div
                          className="h-1 w-8 rounded-full"
                          style={{ background: th.accent }}
                        />
                        <div>
                          <div className="text-[13.5px] font-bold leading-tight">
                            {isEn ? th.name : th.nameZh}
                          </div>
                          <div className="mt-1.5 flex items-center gap-1">
                            {th.chartPalette.slice(0, 4).map((hex, i) => (
                              <span
                                key={i}
                                className="h-1.5 w-4 rounded-full"
                                style={{ background: hex }}
                              />
                            ))}
                          </div>
                        </div>
                        {selected && (
                          <span
                            className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full text-white shadow-sm"
                            style={{ background: "var(--signal)" }}
                          >
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex items-center justify-between px-1 pb-0.5 text-[12px]">
                        <span className="font-medium">{isEn ? th.name : th.nameZh}</span>
                        <span style={{ color: "var(--ink-muted)" }}>
                          {th.isDark ? (isEn ? "Dark" : "深色") : isEn ? "Light" : "浅色"}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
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
                    : "所有修改自动保存到 Anna 云端，随时继续编辑或导出。"}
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
                        className="cursor-pointer rounded-full p-1.5 hover:bg-black/5 hover:text-red-500"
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

        {/* Source Library View */}
        {navView === "assets" && (
          <div className="mx-auto max-w-5xl px-8 py-8">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h1 className="m-0 text-xl font-semibold tracking-tight">
                  {isEn ? "Uploaded Source Library" : "我的参考素材库"}
                </h1>
                <p className="mt-1 mb-0 text-[13px]" style={{ color: "var(--ink-muted)" }}>
                  {isEn
                    ? "Uploaded documents are indexed locally and cited automatically on slides."
                    : "导入的文档会自动整理为结构化素材，并在生成幻灯片时标注出处。"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="cir-btn cir-btn-sm"
              >
                <span>{isEn ? "Upload Files" : "导入参考文档"}</span>
                <CirArrowUpRight />
              </button>
            </div>
            {uploadedSources.length === 0 ? (
              <div
                className="cir-card p-12 text-center text-[13px]"
                style={{ color: "var(--ink-muted)" }}
              >
                {isEn
                  ? "Upload .pptx, .docx, .csv, .md, or .pdf files to extract reference content and brand colors."
                  : "上传 .pptx、.docx、.csv、.md 或 .pdf 文件，即可自动提取文档要点与品牌配色。"}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {uploadedSources.map((src) => (
                  <div key={src.id} className="cir-card p-4 text-[13px]">
                    <div className="font-semibold" style={{ color: "var(--signal)" }}>
                      [{src.id}] {src.title}
                    </div>
                    <p
                      className="mt-1 mb-0 leading-relaxed"
                      style={{ color: "var(--ink-secondary)" }}
                    >
                      {src.excerpt}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
