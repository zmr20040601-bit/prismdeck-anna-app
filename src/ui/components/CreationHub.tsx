import React, { useMemo, useRef, useState } from "react";
import {
  Check,
  FileText,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Layers,
  Moon,
  Paperclip,
  PenTool,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  AspectRatio,
  CitationItem,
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

const PrismMark: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="pdPrismGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#4F46E5" />
        <stop offset="55%" stopColor="#7C3AED" />
        <stop offset="100%" stopColor="#EC4899" />
      </linearGradient>
    </defs>
    <rect width="36" height="36" rx="10" fill="url(#pdPrismGrad)" />
    <path d="M18 7.5L28 25.5H8L18 7.5Z" fill="#FFFFFF" fillOpacity="0.95" />
    <path d="M18 7.5L28 25.5H18V7.5Z" fill="#C7D2FE" fillOpacity="0.6" />
  </svg>
);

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
  const [scenario, setScenario] = useState<ScenarioType>("executive");
  const [density, setDensity] = useState<DensityMode>("presenting");
  const [language, setLanguage] = useState<DeckLanguage>("auto");
  const [themeId, setThemeId] = useState("aurora-studio");
  const [themeFilter, setThemeFilter] = useState<"all" | "light" | "dark">("all");
  const [customTheme, setCustomTheme] = useState<ThemeConfig | undefined>(undefined);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [uploadedSources, setUploadedSources] = useState<CitationItem[]>([]);
  const [uploadedFileNames, setUploadedFileNames] = useState<string[]>([]);
  const [parseWarning, setParseWarning] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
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

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left Navigation Sidebar */}
      <aside
        className="flex w-48 shrink-0 flex-col border-r xl:w-56"
        style={{ background: "var(--sidebar-bg)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2.5 px-4 py-4">
          <PrismMark size={28} />
          <span className="text-[15px] font-bold tracking-tight">PrismDeck</span>
        </div>

        <nav className="flex flex-col gap-1 px-2.5 text-[13px]">
          <button
            type="button"
            onClick={() => setNavView("create")}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 font-medium transition"
            style={{
              background: navView === "create" ? "var(--brand-soft)" : "transparent",
              color: navView === "create" ? "var(--brand)" : "var(--ink-secondary)",
            }}
          >
            <Plus className="h-4 w-4" />
            <span>{isEn ? "New Deck" : "新建演示"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNavView("create");
              fileInputRef.current?.click();
            }}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 font-medium transition hover:opacity-80"
            style={{ color: "var(--ink-secondary)" }}
          >
            <Upload className="h-4 w-4" />
            <span>{isEn ? "Import PPT / Doc" : "导入 PPT / 文档"}</span>
          </button>

          <button
            type="button"
            onClick={() => onCreateBlank(aspectRatio, themeId)}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 font-medium transition hover:opacity-80"
            style={{ color: "var(--ink-secondary)" }}
          >
            <PenTool className="h-4 w-4" />
            <span>{isEn ? "Blank Canvas" : "手动创建"}</span>
          </button>

          <button
            type="button"
            onClick={() => setNavView("decks")}
            className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 font-medium transition"
            style={{
              background: navView === "decks" ? "var(--brand-soft)" : "transparent",
              color: navView === "decks" ? "var(--brand)" : "var(--ink-secondary)",
            }}
          >
            <span className="flex items-center gap-2.5">
              <FolderOpen className="h-4 w-4" />
              <span>{isEn ? "My Decks" : "我的作品"}</span>
            </span>
            {recentDecks.length > 0 && (
              <span className="text-[11px] opacity-65">{recentDecks.length}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setNavView("assets")}
            className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 font-medium transition"
            style={{
              background: navView === "assets" ? "var(--brand-soft)" : "transparent",
              color: navView === "assets" ? "var(--brand)" : "var(--ink-secondary)",
            }}
          >
            <span className="flex items-center gap-2.5">
              <ImageIcon className="h-4 w-4" />
              <span>{isEn ? "Source Library" : "我的素材"}</span>
            </span>
            {uploadedSources.length > 0 && (
              <span className="text-[11px] opacity-65">{uploadedSources.length}</span>
            )}
          </button>
        </nav>

        {/* Recent Works quick list inside sidebar */}
        <div
          className="mt-4 flex-1 overflow-y-auto border-t px-3.5 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="mb-2 text-[12px] font-semibold" style={{ color: "var(--ink-muted)" }}>
            {isEn ? "Recent" : "最近作品"}
          </div>
          {recentDecks.length === 0 ? (
            <p className="m-0 text-[12px] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
              {isEn ? "No saved decks yet." : "还没有生成的演示文稿。"}
            </p>
          ) : (
            <div className="flex flex-col gap-1">
              {recentDecks.slice(0, 8).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenDeck(item.id)}
                  className="truncate rounded-md px-2 py-1.5 text-left text-[12px] transition hover:bg-black/5"
                  style={{ color: "var(--ink-secondary)" }}
                  title={item.title}
                >
                  {item.title}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Utility Bar: CU Balance + Language + Theme */}
        <div
          className="flex items-center justify-between border-t px-3 py-2.5 text-[12px]"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="flex items-center gap-1.5 font-semibold"
            title={`${t.cuSpent}: ${totalSessionCu} CU`}
          >
            <span
              className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold"
              style={{ background: "var(--surface-2)", color: "var(--ink-primary)" }}
            >
              ⚡
            </span>
            <span>{remainingCu !== null ? remainingCu.toLocaleString() : `${totalSessionCu} CU`}</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleLocale}
              className="cursor-pointer rounded-md px-2 py-1 text-[12px] font-medium transition hover:bg-black/5"
              style={{ color: "var(--ink-secondary)" }}
              title="Switch Language"
            >
              {isEn ? "EN" : "中"}
            </button>
            <button
              type="button"
              onClick={onToggleUiTheme}
              className="cursor-pointer rounded-md p-1.5 transition hover:bg-black/5"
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
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-7">
            {/* Centered Studio Heading */}
            <div className="flex flex-col items-center text-center">
              <div className="mb-3 flex items-center gap-2">
                <PrismMark size={38} />
              </div>
              <h1
                className="m-0 text-2xl font-bold tracking-tight sm:text-[28px]"
                style={{ letterSpacing: "-0.025em" }}
              >
                {isEn ? "Build Stage-Ready Decks With PrismDeck" : "与 PrismDeck 一起制作专业演示文稿"}
              </h1>
              <p className="mt-1.5 max-w-xl text-[13px]" style={{ color: "var(--ink-muted)" }}>
                {isEn
                  ? "Outline first, stream slides with native editable charts, batch-refine with Diff, and export 1:1 .pptx or live share links."
                  : "大纲先行省额度、1:1 原生可编辑图表与 .pptx、跨页批注一次 Diff 改稿、一键公开分享演示页。"}
              </p>
            </div>

            {/* Command Composer + Side Quick Actions */}
            <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-[1fr_220px]">
              {/* Primary Composer */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFiles(e.dataTransfer.files);
                }}
                className="flex flex-col justify-between rounded-2xl border p-4"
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
                  placeholder={t.promptPlaceholder}
                  className="w-full resize-none bg-transparent text-[14px] leading-relaxed outline-none"
                  style={{ color: "var(--ink-primary)" }}
                />

                {uploadedFileNames.length > 0 && (
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    {uploadedFileNames.map((name, i) => (
                      <span
                        key={name + i}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px]"
                        style={{ background: "var(--brand-soft)", color: "var(--brand)" }}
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
                      className="cursor-pointer text-[12px] underline"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {isEn ? "Clear" : "清空"}
                    </button>
                  </div>
                )}

                {/* Bottom In-Box Toolbar */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Connected Aspect Ratio Segmented Toggle */}
                    <div
                      className="inline-flex rounded-lg p-0.5 text-[12px]"
                      style={{ background: "var(--surface-2)" }}
                    >
                      <button
                        type="button"
                        onClick={() => setAspectRatio("16:9")}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-medium transition"
                        style={{
                          background: aspectRatio === "16:9" ? "var(--surface-1)" : "transparent",
                          color: aspectRatio === "16:9" ? "var(--brand)" : "var(--ink-muted)",
                        }}
                      >
                        <RectangleHorizontal className="h-3.5 w-3.5" />
                        {isEn ? "16:9" : "横版 16:9"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAspectRatio("9:16")}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-medium transition"
                        style={{
                          background: aspectRatio === "9:16" ? "var(--surface-1)" : "transparent",
                          color: aspectRatio === "9:16" ? "var(--brand)" : "var(--ink-muted)",
                        }}
                      >
                        <RectangleVertical className="h-3.5 w-3.5" />
                        {isEn ? "9:16" : "竖版 9:16"}
                      </button>
                    </div>

                    <select
                      value={slideCount}
                      onChange={(e) => setSlideCount(Number(e.target.value))}
                      className="cursor-pointer rounded-lg border px-2 py-1 text-[12px]"
                      style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                      aria-label={t.slideCount}
                    >
                      {[5, 6, 8, 10, 12].map((n) => (
                        <option key={n} value={n}>
                          {n} {t.slidesUnit}
                        </option>
                      ))}
                    </select>

                    <select
                      value={scenario}
                      onChange={(e) => setScenario(e.target.value as ScenarioType)}
                      className="cursor-pointer rounded-lg border px-2 py-1 text-[12px]"
                      style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                      aria-label={t.scenario}
                    >
                      {Object.entries(SCENARIO_LABELS[locale]).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>

                    <select
                      value={density}
                      onChange={(e) => setDensity(e.target.value as DensityMode)}
                      className="cursor-pointer rounded-lg border px-2 py-1 text-[12px]"
                      style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                      aria-label={t.density}
                    >
                      {Object.entries(DENSITY_LABELS[locale]).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>

                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as DeckLanguage)}
                      className="cursor-pointer rounded-lg border px-2 py-1 text-[12px]"
                      style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                      aria-label={t.language}
                    >
                      <option value="auto">Auto</option>
                      <option value="zh-CN">中文</option>
                      <option value="en">EN</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title={t.dropFiles}
                      className="cursor-pointer rounded-lg border p-2 transition hover:opacity-80"
                      style={{ borderColor: "var(--border-subtle)", color: "var(--ink-secondary)" }}
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setUseWebSearch((v) => !v)}
                      title={t.webSearchHint}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition"
                      style={{
                        background: useWebSearch ? "var(--brand-soft)" : "transparent",
                        borderColor: useWebSearch ? "var(--brand)" : "var(--border-subtle)",
                        color: useWebSearch ? "var(--brand)" : "var(--ink-secondary)",
                      }}
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>{isEn ? "Web" : "联网"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!canSubmit}
                      onClick={() =>
                        onGenerateOutline({
                          topic: topic.trim() || uploadedFileNames.join(", "),
                          slideCount,
                          scenario,
                          density,
                          aspectRatio,
                          language,
                          themeId,
                          customTheme,
                          useWebSearch,
                          uploadedSources,
                        })
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition hover:opacity-92 disabled:cursor-not-allowed disabled:opacity-45"
                      style={{ background: "var(--brand-gradient)" }}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{isGenerating ? t.generatingOutline : t.generateOutline}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Quick-Action Pair */}
              <div className="grid grid-cols-2 gap-3 xl:flex xl:flex-col">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="pd-lift flex flex-1 cursor-pointer items-center gap-3 rounded-2xl border p-4 text-left"
                  style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={{ background: "var(--brand-soft)", color: "var(--brand)" }}
                  >
                    <Upload className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-[13px] font-semibold">
                      {isEn ? "Import PPT / Docs" : "导入 PPT / 文档"}
                    </div>
                    <div className="mt-0.5 text-[12px]" style={{ color: "var(--ink-muted)" }}>
                      {isEn ? ".pptx, .docx, .csv, .md, .pdf" : "支持 .pptx 提取配色与改写"}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onCreateBlank(aspectRatio, themeId)}
                  className="pd-lift flex flex-1 cursor-pointer items-center gap-3 rounded-2xl border p-4 text-left"
                  style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={{ background: "var(--surface-2)", color: "var(--ink-primary)" }}
                  >
                    <PenTool className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-[13px] font-semibold">
                      {isEn ? "Create Manually" : "手动创建"}
                    </div>
                    <div className="mt-0.5 text-[12px]" style={{ color: "var(--ink-muted)" }}>
                      {isEn ? "Start from blank slides (0 CU)" : "从空白幻灯片自由编辑 (0 CU)"}
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {parseWarning && (
              <div
                className="rounded-xl border px-4 py-2.5 text-[13px]"
                style={{ borderColor: "var(--warn)", color: "var(--warn)", background: "var(--surface-1)" }}
              >
                {parseWarning}
              </div>
            )}

            {errorMessage && (
              <div
                className="rounded-xl border px-4 py-2.5 text-[13px]"
                style={{ borderColor: "var(--danger)", color: "var(--danger)", background: "var(--surface-1)" }}
              >
                {errorMessage}
              </div>
            )}

            {/* Live Interactive Showcase Gallery (5 real zero-CU decks) */}
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="m-0 text-[15px] font-bold">
                  {isEn ? "See What PrismDeck Can Build (0 CU Live Demos)" : "看看 PrismDeck 能做什么（点击 0 CU 秒开体验）"}
                </h2>
                <button
                  type="button"
                  onClick={() => onLoadDemo("executive-review")}
                  className="cursor-pointer text-[13px] font-semibold transition hover:underline"
                  style={{ color: "var(--brand)" }}
                >
                  {t.demoBtn}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
                {showcasePreviews.map(({ item, deck, theme }) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onLoadDemo(item.id)}
                    className="pd-lift group flex cursor-pointer flex-col text-left"
                  >
                    <div className="pointer-events-none w-full overflow-hidden rounded-xl">
                      <SlideCanvas
                        slide={deck.slides[0]}
                        theme={theme}
                        density={deck.density}
                        interactive={false}
                      />
                    </div>
                    <div className="mt-2 px-0.5 text-[13px] font-semibold">
                      {isEn ? item.labelEn : item.labelZh}
                    </div>
                    <div className="px-0.5 text-[12px]" style={{ color: "var(--ink-muted)" }}>
                      {deck.slides.length} {t.slidesUnit} · 0 CU
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Visual Theme Poster Gallery (8 curated themes + Brand Extraction) */}
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="m-0 text-[15px] font-bold">
                  {isEn ? "Choose Visual Style" : "选择视觉风格"}
                </h2>
                <div className="flex items-center gap-2">
                  <div
                    className="inline-flex rounded-lg p-0.5 text-[12px]"
                    style={{ background: "var(--surface-2)" }}
                  >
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
                        onClick={() => setThemeFilter(key)}
                        className="cursor-pointer rounded-md px-2.5 py-1 font-medium"
                        style={{
                          background: themeFilter === key ? "var(--surface-1)" : "transparent",
                          color: themeFilter === key ? "var(--ink-primary)" : "var(--ink-muted)",
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="cursor-pointer rounded-lg border px-3 py-1.5 text-[12px] font-medium transition hover:opacity-85"
                    style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                  >
                    {isEn ? "+ Brand from Logo" : "+ 上传 Logo 配色"}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                {filteredThemes.map((th) => {
                  const selected = th.id === themeId;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setThemeId(th.id)}
                      className="pd-lift relative flex cursor-pointer flex-col overflow-hidden rounded-xl border text-left"
                      style={{
                        background: "var(--surface-1)",
                        borderColor: selected ? "var(--brand)" : "var(--border-subtle)",
                        boxShadow: selected ? "0 0 0 2px var(--brand)" : undefined,
                      }}
                    >
                      {/* Miniature Poster Cover Preview */}
                      <div
                        className="relative flex aspect-[16/10] w-full flex-col justify-between p-3.5"
                        style={{ background: th.bg, color: th.ink }}
                      >
                        <div
                          className="h-1 w-8 rounded-full"
                          style={{ background: th.accent }}
                        />
                        <div>
                          <div className="text-[14px] font-bold leading-tight">
                            {isEn ? th.name : th.nameZh}
                          </div>
                          <div className="mt-1 flex items-center gap-1">
                            {th.chartPalette.slice(0, 4).map((hex, i) => (
                              <span
                                key={i}
                                className="h-2 w-5 rounded-sm"
                                style={{ background: hex }}
                              />
                            ))}
                          </div>
                        </div>
                        {selected && (
                          <span
                            className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full text-white"
                            style={{ background: "var(--brand)" }}
                          >
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between px-3 py-2 text-[12px]">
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
          <div className="mx-auto max-w-5xl px-7 py-8">
            <div className="mb-5 flex items-center justify-between">
              <h1 className="m-0 text-xl font-bold">{isEn ? "My Saved Decks" : "我的云端作品"}</h1>
              <button
                type="button"
                onClick={() => setNavView("create")}
                className="cursor-pointer rounded-xl px-4 py-2 text-[13px] font-semibold text-white"
                style={{ background: "var(--brand-gradient)" }}
              >
                + {isEn ? "New Deck" : "新建演示"}
              </button>
            </div>
            {recentDecks.length === 0 ? (
              <div
                className="rounded-2xl border p-12 text-center text-[13px]"
                style={{
                  background: "var(--surface-1)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--ink-muted)",
                }}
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
                    className="pd-lift flex cursor-pointer flex-col justify-between rounded-2xl border p-4"
                    style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                  >
                    <div>
                      <div className="line-clamp-2 text-[14px] font-bold">{item.title}</div>
                      {item.subtitle && (
                        <div className="mt-1 line-clamp-2 text-[12px]" style={{ color: "var(--ink-muted)" }}>
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                    <div className="mt-4 flex items-center justify-between text-[12px]" style={{ color: "var(--ink-muted)" }}>
                      <span>
                        {item.slideCount} {t.slidesUnit}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteDeck(item.id);
                        }}
                        className="cursor-pointer rounded p-1 hover:text-red-500"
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
          <div className="mx-auto max-w-5xl px-7 py-8">
            <div className="mb-5 flex items-center justify-between">
              <h1 className="m-0 text-xl font-bold">
                {isEn ? "Uploaded Source Library" : "我的素材与参考资料"}
              </h1>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer rounded-xl border px-4 py-2 text-[13px] font-semibold"
                style={{ background: "var(--surface-1)", borderColor: "var(--border-strong)" }}
              >
                + {isEn ? "Upload Files" : "导入参考文档"}
              </button>
            </div>
            {uploadedSources.length === 0 ? (
              <div
                className="rounded-2xl border p-12 text-center text-[13px]"
                style={{
                  background: "var(--surface-1)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--ink-muted)",
                }}
              >
                {isEn
                  ? "Upload .pptx, .docx, .csv, .md, or .pdf files to extract verified [S#] citations and brand themes at 0 CU."
                  : "上传 .pptx、.docx、.csv、.md 或 .pdf 文件即可零额度提取带 [S#] 编号的原文素材与品牌配色。"}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {uploadedSources.map((src) => (
                  <div
                    key={src.id}
                    className="rounded-xl border p-4 text-[13px]"
                    style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                  >
                    <div className="font-semibold" style={{ color: "var(--brand)" }}>
                      [{src.id}] {src.title}
                    </div>
                    <p className="mt-1 mb-0 leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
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
