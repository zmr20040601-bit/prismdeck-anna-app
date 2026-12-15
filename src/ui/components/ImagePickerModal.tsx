import React, { useEffect, useState } from "react";
import { Globe, ImagePlus, Link2, Search, Trash2, Upload, Wand2, X } from "lucide-react";
import type { SlideAST, SlideImageRef } from "../../domain/schema/deck";
import type { HostPort, ImageCatalogModel, WebImageSearchResult } from "../../ports/hostPort";
import type { UiLocale } from "../i18n/strings";
import { CirArrowUpRight, DraftingStatusPill } from "./CirrusPrimitives";

interface ImagePickerModalProps {
  locale: UiLocale;
  host: HostPort;
  deckId: string;
  slide: SlideAST;
  imageModels: ImageCatalogModel[];
  onRecordCu: (action: string, model: string, cu: number) => void;
  onSelectImage: (image: SlideImageRef | undefined, previewUrl?: string) => void;
  onClose: () => void;
}

export const ImagePickerModal: React.FC<ImagePickerModalProps> = ({
  locale,
  host,
  deckId,
  slide,
  imageModels,
  onRecordCu,
  onSelectImage,
  onClose,
}) => {
  const isEn = locale === "en";
  const [tab, setTab] = useState<"local" | "url" | "web" | "ai">("local");
  const [urlInput, setUrlInput] = useState(slide.image?.url ?? "");
  const [webQuery, setWebQuery] = useState(slide.title);
  const [webResults, setWebResults] = useState<WebImageSearchResult[]>([]);
  const [aiPrompt, setAiPrompt] = useState(
    `Clean minimalist editorial illustration for slide: ${slide.title}, modern geometric flat vector style, no text`,
  );
  const [selectedModelName, setSelectedModelName] = useState(
    imageModels[0]?.modelName ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const selectedModel =
    imageModels.find((m) => m.modelName === selectedModelName) ?? imageModels[0];

  const handleLocalUpload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const ext = file.type.includes("jpeg")
        ? "jpg"
        : file.type.includes("webp")
          ? "webp"
          : "png";
      const apsPath = `assets/${deckId}/${slide.id}-${Date.now().toString(36)}.${ext}`;
      await host.uploadFileBytes(apsPath, bytes, file.type || "image/png");
      const previewUrl =
        (await host.resolveImagePreviewUrl({ source: "aps", apsPath })) ??
        URL.createObjectURL(file);
      onSelectImage({ source: "aps", apsPath, caption: file.name }, previewUrl);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleWebSearch = async () => {
    if (!webQuery.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await host.webImageSearch(webQuery.trim(), 8);
      setWebResults(res.results);
      onRecordCu("Web Image Search", "anna.web.image_search", res.quotaConsumed);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePickWebImage = async (item: WebImageSearchResult) => {
    setBusy(true);
    setError(null);
    try {
      const fetched = await host.webImageFetch(item.imageUrl);
      onRecordCu("Web Image Fetch", "anna.web.image_fetch", fetched.quotaConsumed);
      onSelectImage(fetched.image, fetched.previewUrl);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAi = async () => {
    if (!aiPrompt.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await host.generateSlideImage({
        deckId,
        slideId: slide.id,
        prompt: aiPrompt.trim(),
        model: selectedModel,
      });
      onRecordCu(
        "AI Slide Image",
        selectedModel?.modelName ?? "anna.image.generate",
        res.quotaConsumed,
      );
      onSelectImage(res.image, res.previewUrl);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-[22px] border"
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
          <div className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
            <ImagePlus className="h-4 w-4" style={{ color: "var(--signal)" }} />
            <span>{isEn ? "Slide Image" : "配置本页配图"}</span>
          </div>
          <div className="flex items-center gap-2">
            {slide.image && (
              <button
                type="button"
                onClick={() => {
                  onSelectImage(undefined);
                  onClose();
                }}
                className="cir-btn-ghost"
                style={{ height: 30, padding: "0 11px", color: "var(--danger)", borderColor: "var(--danger)" }}
              >
                <Trash2 className="h-3 w-3" />
                <span>{isEn ? "Remove" : "移除配图"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-full p-1.5 opacity-65 transition hover:bg-black/5 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Clean Cirrus Segmented Tabs */}
        <div
          className="flex justify-center border-b px-6 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="cir-tabs w-full" role="tablist" aria-label="Image Source">
            {[
              { id: "local", icon: Upload, label: isEn ? "Upload" : "本地上传" },
              { id: "url", icon: Link2, label: isEn ? "Image Link" : "图片链接" },
              { id: "web", icon: Globe, label: isEn ? "Web Search" : "在线搜图" },
              { id: "ai", icon: Wand2, label: isEn ? "Generate" : "定制生成" },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-active={active}
                  onClick={() => setTab(item.id as typeof tab)}
                  className="cir-tab flex-1"
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3.5 p-6 text-xs">
          {tab === "local" && (
            <label
              className="flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed p-10 text-center transition hover:border-[var(--signal)]"
              style={{ background: "var(--surface-0)", borderColor: "var(--border-strong)" }}
            >
              <Upload className="h-6 w-6" style={{ color: "var(--signal)" }} />
              <span className="text-[13px] font-semibold">
                {isEn
                  ? "Click to upload PNG, JPG, or WebP"
                  : "点击选择本地图片（支持 PNG / JPG / WebP）"}
              </span>
              <span className="text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                {isEn
                  ? "Saved to your workspace and embedded automatically on export."
                  : "图片将自动保存到云端工作区，导出与分享均可稳定显示。"}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  void handleLocalUpload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          )}

          {tab === "url" && (
            <div className="flex flex-col gap-3">
              <div className="cir-input-pill w-full">
                <Link2 className="h-4 w-4 shrink-0" style={{ color: "var(--ink-muted)" }} />
                <input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/photo.png"
                  className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-none"
                />
              </div>
              <p className="m-0 text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                {isEn
                  ? "Paste any public image URL to display it immediately on this slide."
                  : "粘贴任意公开图片链接即可立即在画布上预览。"}
              </p>
              <button
                type="button"
                disabled={!urlInput.trim()}
                onClick={() => {
                  onSelectImage({ source: "url", url: urlInput.trim() }, urlInput.trim());
                  onClose();
                }}
                className="cir-btn cir-btn-sm self-end"
              >
                <span>{isEn ? "Apply Image" : "应用图片"}</span>
                <CirArrowUpRight />
              </button>
            </div>
          )}

          {tab === "web" && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <div className="cir-input-pill flex-1">
                  <Search className="h-4 w-4 shrink-0" style={{ color: "var(--ink-muted)" }} />
                  <input
                    value={webQuery}
                    onChange={(e) => setWebQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleWebSearch();
                    }}
                    placeholder={isEn ? "Search photos, logos, scenes…" : "搜索产品图、场景图、示意图…"}
                    className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleWebSearch()}
                  className="cir-btn cir-btn-sm"
                >
                  <span>{busy ? (isEn ? "Searching…" : "搜索中…") : isEn ? "Search" : "搜索"}</span>
                </button>
              </div>
              {webResults.length > 0 && (
                <div className="grid max-h-60 grid-cols-4 gap-2 overflow-y-auto">
                  {webResults.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={busy}
                      onClick={() => void handlePickWebImage(item)}
                      className="cir-card group relative aspect-video cursor-pointer overflow-hidden p-0"
                      style={{ borderRadius: 10 }}
                    >
                      <img
                        src={item.thumbnailUrl || item.imageUrl}
                        alt={item.title || "Result"}
                        className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "ai" && (
            <div className="flex flex-col gap-3">
              {imageModels.length > 0 && (
                <label className="flex flex-col gap-1">
                  <span className="font-medium" style={{ color: "var(--ink-muted)" }}>
                    {isEn ? "Image Model" : "生成模型"}
                  </span>
                  <select
                    value={selectedModel?.modelName ?? ""}
                    onChange={(e) => setSelectedModelName(e.target.value)}
                    className="rounded-xl border px-3 py-2 text-xs font-medium outline-none"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
                  >
                    {imageModels.map((m) => (
                      <option key={m.modelName} value={m.modelName}>
                        {m.displayName} (~{m.estimatedCu} CU)
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <textarea
                rows={3}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                className="w-full resize-none rounded-2xl border p-3 text-xs leading-relaxed outline-none focus:border-[var(--signal)]"
                style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
              />
              <div className="flex items-center justify-between gap-3">
                {busy ? (
                  <DraftingStatusPill label={isEn ? "Generating image…" : "正在生成配图…"} />
                ) : (
                  <span className="text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                    {isEn
                      ? "Generated images are saved permanently to your deck."
                      : "生成的图片将自动保存，导出与分享均不会失效。"}
                  </span>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGenerateAi()}
                  className="cir-btn cir-btn-sm"
                >
                  <span>
                    {busy
                      ? isEn
                        ? "Generating…"
                        : "生成中…"
                      : isEn
                        ? `Generate (~${selectedModel?.estimatedCu ?? 1} CU)`
                        : `生成配图（约 ${selectedModel?.estimatedCu ?? 1} CU）`}
                  </span>
                  <CirArrowUpRight />
                </button>
              </div>
            </div>
          )}

          {error && (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-xs"
              style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
            >
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
