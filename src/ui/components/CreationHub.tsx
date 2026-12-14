import React, { useRef, useState } from "react";
import {
  FileText,
  Globe,
  Layers,
  Palette,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  CitationItem,
  DeckLanguage,
  DeckMeta,
  DensityMode,
  ScenarioType,
  ThemeConfig,
} from "../../domain/schema/deck";
import { BUILT_IN_THEMES } from "../../domain/theme/themes";
import { parseUploadedFile } from "../../adapters/fileParsers";
import {
  DENSITY_LABELS,
  SCENARIO_LABELS,
  getStrings,
  type UiLocale,
} from "../i18n/strings";

export interface CreationRequest {
  topic: string;
  slideCount: number;
  scenario: ScenarioType;
  density: DensityMode;
  language: DeckLanguage;
  themeId: string;
  customTheme?: ThemeConfig;
  useWebSearch: boolean;
  uploadedSources: CitationItem[];
}

interface CreationHubProps {
  locale: UiLocale;
  initialTopic?: string;
  prefillNonce?: number;
  recentDecks: DeckMeta[];
  remainingCu: number | null;
  totalSessionCu: number;
  isGenerating: boolean;
  errorMessage: string | null;
  onLoadDemo: () => void;
  onGenerateOutline: (req: CreationRequest) => void;
  onOpenDeck: (id: string) => void;
  onDeleteDeck: (id: string) => void;
}

export const CreationHub: React.FC<CreationHubProps> = ({
  locale,
  initialTopic = "",
  prefillNonce = 0,
  recentDecks,
  remainingCu,
  totalSessionCu,
  isGenerating,
  errorMessage,
  onLoadDemo,
  onGenerateOutline,
  onOpenDeck,
  onDeleteDeck,
}) => {
  const t = getStrings(locale);
  const [topic, setTopic] = useState(initialTopic);
  const [slideCount, setSlideCount] = useState(8);
  const [scenario, setScenario] = useState<ScenarioType>("executive");
  const [density, setDensity] = useState<DensityMode>("presenting");
  const [language, setLanguage] = useState<DeckLanguage>("auto");
  const [themeId, setThemeId] = useState(BUILT_IN_THEMES[0].id);
  const [customTheme, setCustomTheme] = useState<ThemeConfig | undefined>(undefined);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [uploadedSources, setUploadedSources] = useState<CitationItem[]>([]);
  const [uploadedFileNames, setUploadedFileNames] = useState<string[]>([]);
  const [parseWarning, setParseWarning] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (initialTopic) setTopic(initialTopic);
  }, [initialTopic, prefillNonce]);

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
      if (res.warning) {
        warnings.push(`${file.name}: ${res.warning}`);
      }
    }

    if (added.length > 0) {
      setUploadedSources((prev) => [...prev, ...added]);
      setUploadedFileNames((prev) => [...prev, ...names]);
    }
    if (warnings.length > 0) {
      setParseWarning(warnings.join(" | "));
    }
  };

  const canSubmit = (topic.trim().length > 0 || uploadedSources.length > 0) && !isGenerating;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-7">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg font-bold text-white"
              style={{ background: "linear-gradient(135deg, #2563EB, #D94826)" }}
            >
              P
            </span>
            <h1 className="m-0 text-xl font-bold tracking-tight">{t.appName}</h1>
          </div>
          <p className="mt-1 text-xs" style={{ color: "var(--ink-muted)" }}>
            {t.tagline}
          </p>
        </div>

        <div
          className="flex items-center gap-3 rounded-full border px-3.5 py-1.5 text-xs"
          style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
        >
          <span>
            {t.cuSpent}: <strong>{totalSessionCu} CU</strong>
          </span>
          {remainingCu !== null && (
            <>
              <span style={{ color: "var(--border-strong)" }}>|</span>
              <span>
                {t.cuRemaining}: <strong>{remainingCu} CU</strong>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Zero-CU Interactive Demo Banner */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border px-5 py-4"
        style={{
          background: "var(--brand-soft)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4" style={{ color: "var(--brand)" }} />
            <span>{t.demoTitle}</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
            {t.demoDesc}
          </p>
        </div>
        <button
          type="button"
          onClick={onLoadDemo}
          className="cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-90"
          style={{ background: "var(--brand)" }}
        >
          {t.demoBtn}
        </button>
      </div>

      {/* Main Composer Card */}
      <section
        className="rounded-2xl border p-5 shadow-sm"
        style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
      >
        <h2 className="mb-3 text-sm font-semibold">{t.newDeck}</h2>

        <textarea
          rows={4}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder={t.promptPlaceholder}
          className="w-full resize-y rounded-xl border p-3.5 text-sm leading-relaxed outline-none transition focus:ring-2"
          style={{
            background: "var(--surface-0)",
            borderColor: "var(--border-strong)",
            color: "var(--ink-primary)",
          }}
        />

        {/* File Dropzone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 transition hover:opacity-90"
          style={{ background: "var(--surface-0)", borderColor: "var(--border-strong)" }}
        >
          <div className="flex items-center gap-3">
            <Upload className="h-4 w-4 shrink-0" style={{ color: "var(--brand)" }} />
            <div>
              <div className="text-xs font-medium">{t.dropFiles}</div>
              <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {t.dropFilesHint}
              </div>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".md,.txt,.csv,.docx,.pptx,.potx,.pdf"
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
          {uploadedFileNames.length > 0 && (
            <span
              className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
              style={{ background: "var(--brand-soft)", color: "var(--brand)" }}
            >
              {uploadedFileNames.length} files · {uploadedSources.length} refs
            </span>
          )}
        </div>

        {uploadedFileNames.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            {uploadedFileNames.map((name, i) => (
              <span
                key={name + i}
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]"
                style={{ background: "var(--surface-2)", borderColor: "var(--border-subtle)" }}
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
              className="text-[11px] underline"
              style={{ color: "var(--ink-muted)" }}
            >
              Clear
            </button>
          </div>
        )}

        {parseWarning && (
          <div
            className="mt-2 rounded-lg border px-3 py-2 text-xs"
            style={{
              background: "var(--surface-2)",
              borderColor: "var(--warn)",
              color: "var(--warn)",
            }}
          >
            {parseWarning}
          </div>
        )}

        {/* Controls Grid */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="flex flex-col gap-1 text-xs">
            <span style={{ color: "var(--ink-muted)" }}>{t.slideCount}</span>
            <select
              value={slideCount}
              onChange={(e) => setSlideCount(Number(e.target.value))}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
              style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
            >
              {[5, 6, 8, 10, 12].map((n) => (
                <option key={n} value={n}>
                  {n} {t.slidesUnit}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span style={{ color: "var(--ink-muted)" }}>{t.scenario}</span>
            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value as ScenarioType)}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
              style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
            >
              {Object.entries(SCENARIO_LABELS[locale]).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span style={{ color: "var(--ink-muted)" }}>{t.density}</span>
            <select
              value={density}
              onChange={(e) => setDensity(e.target.value as DensityMode)}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
              style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
            >
              {Object.entries(DENSITY_LABELS[locale]).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span style={{ color: "var(--ink-muted)" }}>{t.language}</span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as DeckLanguage)}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
              style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
            >
              <option value="auto">Auto</option>
              <option value="zh-CN">简体中文</option>
              <option value="en">English</option>
            </select>
          </label>
        </div>

        {/* Theme Swatches */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs" style={{ color: "var(--ink-muted)" }}>
            <Palette className="h-3.5 w-3.5" />
            <span>{t.themeLabel}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[...BUILT_IN_THEMES, ...(customTheme ? [customTheme] : [])].map((th) => {
              const selected = th.id === themeId;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setThemeId(th.id)}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition"
                  style={{
                    background: "var(--surface-0)",
                    borderColor: selected ? "var(--brand)" : "var(--border-subtle)",
                    boxShadow: selected ? "0 0 0 1px var(--brand)" : undefined,
                  }}
                >
                  <span
                    className="flex h-4 w-4 items-center justify-center rounded border"
                    style={{ background: th.bg, borderColor: th.border }}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ background: th.accent }} />
                  </span>
                  <span>{locale === "en" ? th.name : th.nameZh}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Web Search Toggle & CTA */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4" style={{ borderColor: "var(--border-subtle)" }}>
          <label className="flex cursor-pointer items-center gap-2.5 text-xs">
            <input
              type="checkbox"
              checked={useWebSearch}
              onChange={(e) => setUseWebSearch(e.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />
            <Globe className="h-4 w-4" style={{ color: "var(--brand)" }} />
            <div>
              <div className="font-medium">{t.webSearch}</div>
              <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {t.webSearchHint}
              </div>
            </div>
          </label>

          <button
            type="button"
            disabled={!canSubmit}
            onClick={() =>
              onGenerateOutline({
                topic: topic.trim() || uploadedFileNames.join(", "),
                slideCount,
                scenario,
                density,
                language,
                themeId,
                customTheme,
                useWebSearch,
                uploadedSources,
              })
            }
            className="cursor-pointer rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-45"
            style={{ background: "var(--brand)" }}
          >
            {isGenerating ? t.generatingOutline : t.generateOutline}
          </button>
        </div>

        {errorMessage && (
          <div
            className="mt-3 rounded-lg border px-3 py-2 text-xs"
            style={{
              background: "var(--surface-2)",
              borderColor: "var(--danger)",
              color: "var(--danger)",
            }}
          >
            {errorMessage}
          </div>
        )}
      </section>

      {/* Recent Saved Decks */}
      <section>
        <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold" style={{ color: "var(--ink-secondary)" }}>
          <Layers className="h-3.5 w-3.5" />
          <span>{t.recentDecks}</span>
        </div>
        {recentDecks.length === 0 ? (
          <div
            className="rounded-xl border px-4 py-6 text-center text-xs"
            style={{
              background: "var(--surface-1)",
              borderColor: "var(--border-subtle)",
              color: "var(--ink-muted)",
            }}
          >
            {t.noRecentDecks}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {recentDecks.map((item) => (
              <div
                key={item.id}
                onClick={() => onOpenDeck(item.id)}
                className="group flex cursor-pointer flex-col justify-between rounded-xl border p-3.5 transition hover:shadow-md"
                style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <div className="line-clamp-2 text-sm font-semibold">{item.title}</div>
                  {item.subtitle && (
                    <div className="mt-1 line-clamp-2 text-xs" style={{ color: "var(--ink-muted)" }}>
                      {item.subtitle}
                    </div>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  <span>
                    {item.slideCount} {t.slidesUnit}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteDeck(item.id);
                    }}
                    className="rounded p-1 opacity-60 transition hover:opacity-100"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
