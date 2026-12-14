import type { SlideImageRef } from "../domain/schema/deck";
import type { EntryPayload, HostPort } from "../ports/hostPort";

export function createStandaloneHost(opts?: {
  theme?: "light" | "dark";
  locale?: "zh-CN" | "en";
  initialEntryPayload?: EntryPayload | null;
}): HostPort & { emitEntryPayload: (p: EntryPayload) => void } {
  const kv = new Map<string, unknown>();
  const blobs = new Map<string, { bytes: Uint8Array; contentType: string; url: string }>();
  const entryListeners = new Set<(p: EntryPayload) => void>();

  return {
    isConnectedToAnna: false,
    theme: opts?.theme ?? "light",
    locale: opts?.locale ?? "zh-CN",
    initialEntryPayload: opts?.initialEntryPayload ?? null,

    emitEntryPayload(payload: EntryPayload) {
      entryListeners.forEach((fn) => fn(payload));
    },

    onThemeChange: () => () => {},
    onLocaleChange: () => () => {},
    onEntryPayload(cb) {
      entryListeners.add(cb);
      return () => entryListeners.delete(cb);
    },

    async setWindowTitle(title) {
      if (typeof document !== "undefined") document.title = title;
    },

    async llmComplete() {
      throw new Error("Standalone mode: run inside `anna-app dev` or Anna Staging to invoke LLM.");
    },

    async llmStream() {
      throw new Error("Standalone mode: run inside `anna-app dev` or Anna Staging to invoke LLM.");
    },

    async getImageCatalog() {
      return {
        models: [
          {
            modelName: "openai/gpt-image-2",
            displayName: "GPT Image 2 (Low · 1 CU)",
            estimatedCu: 1,
            sizeInput: "size",
            defaultParams: { size: "1024x768", quality: "low" },
          },
          {
            modelName: "fal-ai/nano-banana-2",
            displayName: "Nano Banana 2 (0.5K · 12 CU)",
            estimatedCu: 12,
            sizeInput: "aspect_ratio",
            defaultParams: { aspect_ratio: "16:9", resolution: "0.5K" },
          },
        ],
        remainingCu: 1000,
      };
    },

    async webSearch() {
      return { citations: [], quotaConsumed: 0 };
    },

    async webImageSearch() {
      return { results: [], quotaConsumed: 0 };
    },

    async webImageFetch(url) {
      const image: SlideImageRef = { source: "web", url, attribution: url };
      return { image, previewUrl: url, quotaConsumed: 1 };
    },

    async generateSlideImage() {
      throw new Error("Standalone mode: AI image generation requires Anna Host.");
    },

    async resolveImagePreviewUrl(image) {
      if (image.apsPath && blobs.has(image.apsPath)) {
        return blobs.get(image.apsPath)!.url;
      }
      return image.url ?? null;
    },

    async storageGet<T>(key: string) {
      return (kv.has(key) ? (kv.get(key) as T) : null);
    },

    async storageSet(key, value) {
      kv.set(key, structuredClone(value));
    },

    async storageDelete(key) {
      kv.delete(key);
    },

    async uploadFileBytes(path, bytes, contentType) {
      const url =
        typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
          ? URL.createObjectURL(new Blob([bytes as unknown as BlobPart], { type: contentType }))
          : "";
      blobs.set(path, { bytes, contentType, url });
      return { path, etag: `local-${Date.now()}`, sizeBytes: bytes.byteLength };
    },

    async downloadFile(path, filename, fallbackBytes) {
      const bytes = fallbackBytes ?? blobs.get(path)?.bytes;
      if (bytes && typeof document !== "undefined" && typeof URL.createObjectURL === "function") {
        const url = URL.createObjectURL(new Blob([bytes as unknown as BlobPart]));
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    },

    async sharePublish({ entry, title, pubId }) {
      const id = pubId ?? `local_${Date.now().toString(36)}`;
      return {
        pubId: id,
        url: `https://shares.anna.page/s/${id}/`,
        version: pubId ? 2 : 1,
        entry,
        title,
      };
    },

    async shareRevoke() {
      // noop in standalone
    },

    async transcribeAudio() {
      throw new Error("not_implemented");
    },

    async speakText() {
      throw new Error("not_implemented");
    },
  };
}
