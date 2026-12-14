import React, { useState } from "react";
import { Globe, ImagePlus, Link2, Sparkles, Trash2, Upload, X } from "lucide-react";
import type { SlideAST, SlideImageRef } from "../../domain/schema/deck";
import type { HostPort, ImageCatalogModel, WebImageSearchResult } from "../../ports/hostPort";
import type { UiLocale } from "../i18n/strings";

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ background: "var(--surface-1)", borderColor: "var(--border-strong)" }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <ImagePlus className="h-4 w-4" style={{ color: "var(--brand)" }} />
            <span>{locale === "en" ? "Slide Image Manager" : "配置本页配图（明码标价）"}</span>
          </div>
          <div className="flex items-center gap-2">
            {slide.image && (
              <button
                type="button"
                onClick={() => {
                  onSelectImage(undefined);
                  onClose();
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-xs"
                style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
              >
                <Trash2 className="h-3 w-3" />
                {locale === "en" ? "Remove" : "清除配图"}
              </button>
            )}
            <button type="button" onClick={onClose} className="cursor-pointer rounded p-1">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tier Tabs */}
        <div className="grid grid-cols-4 border-b text-xs" style={{ borderColor: "var(--border-subtle)" }}>
          {[
            { id: "local", icon: Upload, label: locale === "en" ? "Upload (0 CU)" : "本地上传 (0 CU)" },
            { id: "url", icon: Link2, label: locale === "en" ? "URL (0 CU)" : "图片链接 (0 CU)" },
            { id: "web", icon: Globe, label: locale === "en" ? "Web (~1 CU)" : "网页搜图 (~1 CU)" },
            {
              id: "ai",
              icon: Sparkles,
              label: `AI (${selectedModel ? `~${selectedModel.estimatedCu} CU` : "opt-in"})`,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className="flex cursor-pointer items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 font-medium transition"
                style={{
                  borderColor: active ? "var(--brand)" : "transparent",
                  color: active ? "var(--brand)" : "var(--ink-muted)",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 p-5 text-xs">
          {tab === "local" && (
            <label
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-8 text-center"
              style={{ background: "var(--surface-0)", borderColor: "var(--border-strong)" }}
            >
              <Upload className="h-6 w-6" style={{ color: "var(--brand)" }} />
              <span className="font-semibold">
                {locale === "en"
                  ? "Click to choose PNG / JPG / WebP (persisted to Anna APS at 0 CU)"
                  : "点击选择本地图片（PNG / JPG / WebP，持久化保存至 Anna APS，0 CU）"}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => void handleLocalUpload(e.target.files?.[0])}
              />
            </label>
          )}

          {tab === "url" && (
            <div className="flex flex-col gap-2.5">
              <input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/image.png"
                className="w-full rounded-lg border px-3 py-2 text-xs"
                style={{ background: "var(--surface-0)", borderColor: "var(--border-strong)" }}
              />
              <p className="m-0 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {locale === "en"
                  ? "Preview is 0 CU. If third-party CORS blocks bytes during .pptx export or share, PrismDeck will prompt before using ~1 CU web.image_fetch."
                  : "预览消耗 0 CU。若导出 .pptx 或公开分享时遇到第三方 CORS 拦截，导出前会明确询问是否花 ~1 CU 代拉或跳过。"}
              </p>
              <button
                type="button"
                disabled={!urlInput.trim()}
                onClick={() => {
                  onSelectImage({ source: "url", url: urlInput.trim() }, urlInput.trim());
                  onClose();
                }}
                className="self-end rounded-lg px-4 py-2 font-semibold text-white disabled:opacity-45"
                style={{ background: "var(--brand)" }}
              >
                {locale === "en" ? "Use Image URL" : "应用链接"}
              </button>
            </div>
          )}

          {tab === "web" && (
            <div className="flex flex-col gap-3">
              <div className="flex gap-2">
                <input
                  value={webQuery}
                  onChange={(e) => setWebQuery(e.target.value)}
                  className="flex-1 rounded-lg border px-3 py-2 text-xs"
                  style={{ background: "var(--surface-0)", borderColor: "var(--border-strong)" }}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleWebSearch()}
                  className="cursor-pointer rounded-lg px-4 py-2 font-semibold text-white disabled:opacity-50"
                  style={{ background: "var(--brand)" }}
                >
                  {busy ? "..." : locale === "en" ? "Search" : "搜图"}
                </button>
              </div>
              <div className="grid max-h-60 grid-cols-4 gap-2 overflow-y-auto">
                {webResults.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={busy}
                    onClick={() => void handlePickWebImage(item)}
                    className="group relative aspect-video cursor-pointer overflow-hidden rounded-lg border"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <img
                      src={item.thumbnailUrl || item.imageUrl}
                      alt={item.title || "Result"}
                      className="h-full w-full object-cover transition group-hover:scale-105"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === "ai" && (
            <div className="flex flex-col gap-3">
              {imageModels.length > 0 && (
                <label className="flex flex-col gap-1">
                  <span style={{ color: "var(--ink-muted)" }}>
                    {locale === "en" ? "Model (sorted lowest CU first)" : "选择模型（按低 CU 优先排序）"}
                  </span>
                  <select
                    value={selectedModel?.modelName ?? ""}
                    onChange={(e) => setSelectedModelName(e.target.value)}
                    className="rounded-lg border px-2.5 py-2 text-xs"
                    style={{ background: "var(--surface-0)", borderColor: "var(--border-strong)" }}
                  >
                    {imageModels.map((m) => (
                      <option key={m.modelName} value={m.modelName}>
                        {m.displayName} — ~{m.estimatedCu} CU / image
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <textarea
                rows={3}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                className="w-full rounded-lg border p-2.5 text-xs"
                style={{ background: "var(--surface-0)", borderColor: "var(--border-strong)" }}
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  {locale === "en"
                    ? "Saved permanently to APS files.* so decks never break after 7 days."
                    : "生成后自动转存至持久 APS 存储，避免 7 天临时链接过期断图。"}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGenerateAi()}
                  className="cursor-pointer rounded-lg px-4 py-2 font-semibold text-white disabled:opacity-50"
                  style={{ background: "var(--brand)" }}
                >
                  {busy
                    ? locale === "en"
                      ? "Generating…"
                      : "生成中…"
                    : locale === "en"
                      ? `Generate (~${selectedModel?.estimatedCu ?? "?"} CU)`
                      : `确认生图（约 ${selectedModel?.estimatedCu ?? "?"} CU）`}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div
              className="rounded-lg border px-3 py-2 text-xs"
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
