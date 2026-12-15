import type { CitationItem, SlideImageRef } from "../domain/schema/deck";
import type {
  EntryPayload,
  HostPort,
  ImageCatalogModel,
  LlmMessage,
  LlmResult,
  SharePublication,
  WebImageSearchResult,
} from "../ports/hostPort";
import { createStandaloneHost } from "./standaloneAdapter";

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyRuntime = Record<string, any>;

export class HostApiError extends Error {
  code: string;
  details?: Record<string, unknown>;

  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "HostApiError";
    this.code = code;
    this.details = details;
  }
}

function normalizeError(err: unknown): HostApiError {
  if (err instanceof HostApiError) return err;
  if (err && typeof err === "object") {
    const e = err as Record<string, any>;
    const code = String(e.code ?? e.name ?? "host_error");
    const details = (e.details ?? e.data) as Record<string, unknown> | undefined;
    let msg = String(e.message ?? code);
    if (code === "APP_QUOTA_EXCEEDED" && details) {
      msg = `Insufficient CU quota (required: ${details.requiredCu ?? "?"}, remaining: ${details.remainingCu ?? "?"})`;
    }
    return new HostApiError(code, msg, details);
  }
  return new HostApiError("host_error", String(err));
}

function unwrapRpc<T>(resp: any): T {
  if (resp && typeof resp === "object" && "ok" in resp) {
    if (!resp.ok) {
      throw normalizeError(resp.error ?? { code: "rpc_failed", message: "RPC failed" });
    }
    return resp.result as T;
  }
  return resp as T;
}

function normalizeLocale(raw: unknown): "zh-CN" | "en" {
  const s = String(raw ?? "").toLowerCase();
  return s.startsWith("en") ? "en" : "zh-CN";
}

function parseLowestCostImageModel(rawModel: any): ImageCatalogModel {
  const modelName = String(rawModel.modelName ?? rawModel.model_name ?? "");
  const displayName = String(rawModel.displayName ?? rawModel.display_name ?? modelName);
  const sizeInput =
    rawModel.capabilities?.sizeInput === "size" ||
    rawModel.capabilities?.sizeInput === "both"
      ? rawModel.capabilities.sizeInput
      : "aspect_ratio";
  const pricing = rawModel.pricing ?? {};

  // Prefer economical defaults when options exist (e.g. gpt-image-2 low=1 CU, nano-banana-2 0.5K=12 CU)
  if (modelName.includes("gpt-image-2")) {
    return {
      modelName,
      displayName,
      estimatedCu: Number(pricing.cuBySizeQuality?.["1024x768"]?.low ?? 1),
      sizeInput: "size",
      defaultParams: { size: "1024x768", quality: "low" },
    };
  }
  if (modelName.includes("nano-banana")) {
    return {
      modelName,
      displayName,
      estimatedCu: Number(pricing.cuByResolution?.["0.5K"] ?? 12),
      sizeInput: "aspect_ratio",
      defaultParams: { size: "1024x768", resolution: "0.5K", output_format: "png" },
    };
  }
  return {
    modelName,
    displayName,
    estimatedCu: Number(pricing.cuPerImage ?? 14),
    sizeInput,
    defaultParams: { size: "1024x768" },
  };
}

export function createAnnaHostAdapter(runtime: AnyRuntime): HostPort {
  const initialTheme: "light" | "dark" = runtime.theme === "dark" ? "dark" : "light";
  const initialLocale = normalizeLocale(runtime.locale ?? (typeof navigator !== "undefined" ? navigator.language : "zh-CN"));

  let activeFallbackPrefs: { hints: Array<{ name: string }> } | undefined;
  let activeVoiceSession: AnyRuntime | null = null;
  let pendingVoiceEnd: Promise<void> | null = null;

  const FALLBACK_PREFS_LIST: Array<{ hints: Array<{ name: string }> }> = [
    { hints: [{ name: "gemini" }, { name: "claude" }, { name: "gpt" }] },
    { hints: [{ name: "qwen" }, { name: "deepseek" }, { name: "gpt-4o-mini" }] },
  ];

  const VISION_FALLBACK_PREFS_LIST: Array<{ hints: Array<{ name: string }> }> = [
    { hints: [{ name: "gemini-2.5-flash" }, { name: "gemini" }, { name: "gpt-4o" }, { name: "claude" }] },
    { hints: [{ name: "gpt-4o-mini" }, { name: "claude-sonnet" }, { name: "qwen-vl" }] },
  ];

  const isUpstreamModelUnavailable = (err: unknown): boolean => {
    const msg = err instanceof Error ? err.message : String(err ?? "");
    return /OpenAIModelNotFoundError|no longer available|no provider serves this model|model_not_found|Error code:\s*404/i.test(
      msg,
    );
  };

  const isVisionUnsupported = (err: unknown): boolean => {
    const code = err instanceof HostApiError ? err.code : "";
    const msg = err instanceof Error ? err.message : String(err ?? "");
    return (
      code === "APP_MODEL_NOT_VISION_CAPABLE" ||
      /APP_MODEL_NOT_VISION_CAPABLE|not vision|vision_not_supported|does not support image|multimodal/i.test(
        msg,
      )
    );
  };

  const hasImageBlock = (msgs: LlmMessage[]): boolean =>
    msgs.some(
      (m) => Array.isArray(m.content) && m.content.some((b) => b.type === "image"),
    );

  const formatModelUnavailableError = (err: HostApiError): HostApiError =>
    new HostApiError(
      err.code || "model_unavailable",
      `当前 Anna 账号默认模型已下线（${err.message}）。请在 Anna 设置中切换默认大模型（如 Gemini / Claude / GPT）后重试。`,
      err.details,
    );

  const uploadFileBytes = async (
    path: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<{ path: string; etag: string; sizeBytes: number }> => {
    try {
      const initRes = unwrapRpc<any>(
        await runtime.files.upload_init({
          path,
          content_type: contentType,
          size: bytes.byteLength,
        }),
      );
      const putUrl: string = initRes.put_url;
      const headers = new Headers(initRes.headers ?? {});
      if (!headers.has("content-type")) {
        headers.set("content-type", contentType);
      }
      const putResp = await fetch(putUrl, {
        method: "PUT",
        headers,
        body: bytes as unknown as BodyInit,
      });
      if (!putResp.ok) {
        throw new HostApiError("upload_put_failed", `R2 PUT failed (${putResp.status})`);
      }
      const etag = putResp.headers.get("etag") ?? undefined;
      const fin = unwrapRpc<any>(
        await runtime.files.upload_finalize({
          path,
          etag,
          size_bytes: bytes.byteLength,
        }),
      );
      return {
        path: fin.path ?? path,
        etag: fin.etag ?? etag ?? "",
        sizeBytes: fin.size_bytes ?? bytes.byteLength,
      };
    } catch (err) {
      throw normalizeError(err);
    }
  };

  return {
    isConnectedToAnna: true,
    theme: initialTheme,
    locale: initialLocale,
    initialEntryPayload:
      runtime.entryPayload && typeof runtime.entryPayload === "object"
        ? (runtime.entryPayload as EntryPayload)
        : null,

    onThemeChange(cb) {
      if (typeof runtime.onThemeChange === "function") {
        return runtime.onThemeChange((ev: { theme?: string }) => {
          cb(ev?.theme === "dark" ? "dark" : "light");
        });
      }
      return () => {};
    },

    onLocaleChange(cb) {
      if (typeof runtime.onLocaleChange === "function") {
        return runtime.onLocaleChange((ev: { lang?: string }) => {
          cb(normalizeLocale(ev?.lang));
        });
      }
      return () => {};
    },

    onEntryPayload(cb) {
      if (typeof runtime.on === "function") {
        return runtime.on("entry_payload", (payload: unknown) => {
          if (payload && typeof payload === "object") {
            cb(payload as EntryPayload);
          }
        });
      }
      return () => {};
    },

    async setWindowTitle(title) {
      try {
        await runtime.window?.set_title?.({ title: title.slice(0, 120) });
      } catch {
        // non-fatal chrome update
      }
    },

    async llmComplete({ systemPrompt, messages, maxTokens = 2048, temperature = 0.4 }) {
      const invokeOnce = async (modelPreferences?: { hints: Array<{ name: string }> }) => {
        const res = unwrapRpc<any>(
          await runtime.llm.complete({
            systemPrompt,
            messages: messages.map((m: LlmMessage) => ({
              role: m.role,
              content: m.content,
            })),
            maxTokens,
            temperature,
            thinking: false,
            ...(modelPreferences ? { modelPreferences } : {}),
          }),
        );
        const text = String(res.content?.text ?? "");
        const outputTokens = Number(res.usage?.outputTokens ?? 0);
        const reasoningTokens = Number(res.usage?.reasoningTokens ?? 0);
        const visibleTokens = outputTokens - reasoningTokens;
        if (
          res.stopReason === "maxTokens" &&
          res._meta?.thinking?.effective?.reason === "mandatory" &&
          visibleTokens <= 0 &&
          !text.trim()
        ) {
          throw new HostApiError(
            "thinking_budget_exhausted",
            "Mandatory reasoning model spent all output tokens on hidden thinking; retry with a larger maxTokens or switch default LLM model in Anna settings.",
          );
        }
        return {
          text,
          model: String(res.model ?? "anna-llm"),
          stopReason: String(res.stopReason ?? "endTurn"),
          inputTokens: Number(res.usage?.inputTokens ?? 0),
          outputTokens,
          quotaConsumed: Number(res._meta?.quotaConsumed ?? 0),
        };
      };

      try {
        return await invokeOnce(activeFallbackPrefs);
      } catch (err) {
        const norm = normalizeError(err);
        const needVision = hasImageBlock(messages) && isVisionUnsupported(norm);
        const needModelFallback = isUpstreamModelUnavailable(norm);
        if (!needVision && !needModelFallback) throw norm;
        const candidates = needVision ? VISION_FALLBACK_PREFS_LIST : FALLBACK_PREFS_LIST;
        for (const prefs of candidates) {
          if (!needVision && prefs === activeFallbackPrefs) continue;
          try {
            const recovered = await invokeOnce(prefs);
            if (!needVision) activeFallbackPrefs = prefs;
            return recovered;
          } catch (fbErr) {
            const fbNorm = normalizeError(fbErr);
            if (!isUpstreamModelUnavailable(fbNorm) && !(needVision && isVisionUnsupported(fbNorm))) {
              throw fbNorm;
            }
          }
        }
        if (needVision) {
          throw new HostApiError(
            "APP_MODEL_NOT_VISION_CAPABLE",
            "当前默认模型不支持图片识别，请先在 Anna 设置中切换支持视觉的模型（如 Gemini / GPT-4o / Claude）后重试。",
            norm.details,
          );
        }
        throw formatModelUnavailableError(norm);
      }
    },

    async llmStream({ systemPrompt, messages, maxTokens = 10000, temperature = 0.4 }, onToken) {
      if (typeof runtime.llm?.stream !== "function") {
        const fallback = await this.llmComplete({
          systemPrompt,
          messages,
          maxTokens: Math.min(8192, maxTokens),
          temperature,
        });
        onToken(fallback.text);
        return fallback;
      }

      const streamOnce = async (modelPreferences?: { hints: Array<{ name: string }> }) => {
        const stream = await runtime.llm.stream({
          systemPrompt,
          messages,
          maxTokens,
          temperature,
          thinking: false,
          ...(modelPreferences ? { modelPreferences } : {}),
        });
        let accumulated = "";
        let sawComplete = false;
        let finalMeta: LlmResult = {
          text: "",
          model: "anna-llm",
          stopReason: "endTurn",
          inputTokens: 0,
          outputTokens: 0,
          quotaConsumed: 0,
        };
        for await (const rawFrame of stream) {
          const frame = rawFrame?.payload ?? rawFrame;
          if (frame?.event === "error" || frame?.error) {
            throw normalizeError(frame.error ?? frame);
          }
          if (frame?.event === "model_token" && typeof frame.text === "string") {
            accumulated += frame.text;
            onToken(frame.text);
          } else if (frame?.event === "complete") {
            sawComplete = true;
            const omittedLen = frame._meta?.textOmitted
              ? Number(frame._meta?.textLength ?? 0)
              : 0;
            if (omittedLen > 0 && accumulated.length === 0) {
              throw new HostApiError(
                "stream_incomplete",
                `Stream omitted ${omittedLen} chars with empty accumulated buffer`,
              );
            }
            const finalText =
              typeof frame.content?.text === "string" && frame.content.text.length > 0
                ? frame.content.text
                : accumulated;
            finalMeta = {
              text: finalText,
              model: String(frame.model ?? "anna-llm"),
              stopReason: String(frame.stopReason ?? "endTurn"),
              inputTokens: Number(frame.usage?.inputTokens ?? 0),
              outputTokens: Number(frame.usage?.outputTokens ?? 0),
              quotaConsumed: Number(frame._meta?.quotaConsumed ?? 0),
            };
          }
        }
        if (!sawComplete) {
          throw new HostApiError(
            "stream_incomplete",
            "LLM stream terminated before emitting a complete frame",
          );
        }
        if (!finalMeta.text) finalMeta.text = accumulated;
        return finalMeta;
      };

      try {
        return await streamOnce(activeFallbackPrefs);
      } catch (err) {
        const norm = normalizeError(err);
        // Feature-detect older hosts without llm.stream (-32601 / not_implemented)
        if (norm.code === "-32601" || norm.code === "not_implemented") {
          const fallback = await this.llmComplete({
            systemPrompt,
            messages,
            maxTokens: Math.min(8192, maxTokens),
            temperature,
          });
          onToken(fallback.text);
          return fallback;
        }
        if (isUpstreamModelUnavailable(norm)) {
          for (const prefs of FALLBACK_PREFS_LIST) {
            if (prefs === activeFallbackPrefs) continue;
            try {
              const recovered = await streamOnce(prefs);
              activeFallbackPrefs = prefs;
              return recovered;
            } catch (fbErr) {
              const fbNorm = normalizeError(fbErr);
              if (!isUpstreamModelUnavailable(fbNorm)) throw fbNorm;
            }
          }
          throw formatModelUnavailableError(norm);
        }
        throw norm;
      }
    },

    async getImageCatalog() {
      try {
        const res = unwrapRpc<any>(
          await runtime.llm.catalog({ serviceType: "image_gen" }),
        );
        const models: ImageCatalogModel[] = Array.isArray(res?.models)
          ? res.models
              .map(parseLowestCostImageModel)
              .sort((a: ImageCatalogModel, b: ImageCatalogModel) => a.estimatedCu - b.estimatedCu)
          : [];
        const remainingCu =
          typeof res?.quota?.remainingCU === "number" ? res.quota.remainingCU : null;
        return { models, remainingCu };
      } catch {
        return { models: [], remainingCu: null };
      }
    },

    async webSearch(query, maxResults = 6) {
      try {
        const res = unwrapRpc<any>(
          await runtime.web.search({
            query,
            max_results: maxResults,
            search_depth: "basic",
          }),
        );
        const results: any[] = Array.isArray(res?.results) ? res.results : [];
        const citations: CitationItem[] = results.map((r, i) => ({
          id: `W${i + 1}`,
          sourceType: "web",
          title: String(r.title ?? r.site ?? "Web Source"),
          excerpt: String(r.snippet ?? ""),
          url: r.url ? String(r.url) : undefined,
        }));
        return {
          citations,
          quotaConsumed: Number(res?.quota_consumed ?? 0),
        };
      } catch (err) {
        throw normalizeError(err);
      }
    },

    async webImageSearch(query, maxResults = 8) {
      try {
        const fn = runtime.web.imageSearch ?? runtime.web.image_search;
        const res = unwrapRpc<any>(
          await fn.call(runtime.web, {
            query,
            max_results: maxResults,
            aspect: "wide",
          }),
        );
        const results: WebImageSearchResult[] = (res?.results ?? []).map((r: any) => ({
          imageUrl: String(r.image_url ?? ""),
          thumbnailUrl: r.thumbnail_url ? String(r.thumbnail_url) : undefined,
          sourceUrl: String(r.source_url ?? ""),
          title: r.title ? String(r.title) : undefined,
        }));
        return { results, quotaConsumed: Number(res?.quota_consumed ?? 0) };
      } catch (err) {
        throw normalizeError(err);
      }
    },

    async webImageFetch(url) {
      try {
        const fn = runtime.web.imageFetch ?? runtime.web.image_fetch;
        const res = unwrapRpc<any>(
          await fn.call(runtime.web, { url, purpose: "slide_visual" }),
        );
        const image: SlideImageRef = {
          source: "web",
          apsPath: String(res.path),
          attribution: res.source_url ? String(res.source_url) : url,
        };
        return {
          image,
          previewUrl: String(res.get_url),
          quotaConsumed: Number(res.quota_consumed ?? 1),
        };
      } catch (err) {
        throw normalizeError(err);
      }
    },

    async generateSlideImage({ deckId, slideId, prompt, model }) {
      const invokeImageGen = async (sizeOverride?: string) => {
        const reqArgs: Record<string, unknown> = {
          prompt,
          n: 1,
          size: sizeOverride ?? String(model?.defaultParams?.size ?? "1024x768"),
          ...(model?.modelName ? { modelPreferences: { hints: [{ name: model.modelName }] } } : {}),
          ...(model?.defaultParams?.quality ? { quality: model.defaultParams.quality } : {}),
          ...(model?.defaultParams?.resolution ? { resolution: model.defaultParams.resolution } : {}),
          ...(model?.defaultParams?.output_format
            ? { output_format: model.defaultParams.output_format }
            : {}),
        };
        return unwrapRpc<any>(await runtime.image.generate(reqArgs));
      };

      try {
        let res: any;
        try {
          res = await invokeImageGen();
        } catch (firstErr) {
          const norm = normalizeError(firstErr);
          if (
            norm.code === "IMAGE_SIZE_UNSUPPORTED" ||
            /size|aspect|1024x768/i.test(norm.message)
          ) {
            res = await invokeImageGen("1024x1024");
          } else {
            throw norm;
          }
        }
        const first = res?.images?.[0];
        if (!first?.url) {
          throw new HostApiError("image_empty", "Image generator returned no image");
        }
        const transientUrl = String(first.url);
        const r2Key = first.r2_key ? String(first.r2_key) : undefined;
        const quotaConsumed = Number(
          res.quota_used ??
            res.quota_consumed ??
            res.billedCostCU ??
            res.usage?.quotaConsumed ??
            model?.estimatedCu ??
            0,
        );

        // Persist immediately to durable APS files.* so decks never break after 7-day transient TTL
        try {
          const resp = await fetch(transientUrl);
          if (resp.ok) {
            const mime = resp.headers.get("content-type") || "image/png";
            const ext = mime.includes("jpeg") ? "jpg" : mime.includes("webp") ? "webp" : "png";
            const bytes = new Uint8Array(await resp.arrayBuffer());
            const apsPath = `assets/${deckId}/${slideId}-${Date.now().toString(36)}.${ext}`;
            await uploadFileBytes(apsPath, bytes, mime);
            const signed = unwrapRpc<any>(await runtime.files.download_url({ path: apsPath }));
            return {
              image: { source: "ai", apsPath, r2Key, caption: prompt.slice(0, 60) },
              previewUrl: String(signed?.get_url ?? transientUrl),
              quotaConsumed,
            };
          }
        } catch {
          // Graceful fallback to r2Key + free image.resign
        }

        return {
          image: { source: "ai", r2Key, url: transientUrl, caption: prompt.slice(0, 60) },
          previewUrl: transientUrl,
          quotaConsumed,
        };
      } catch (err) {
        throw normalizeError(err);
      }
    },

    async resolveImagePreviewUrl(image) {
      if (image.apsPath) {
        try {
          const res = unwrapRpc<any>(
            await runtime.files.download_url({ path: image.apsPath }),
          );
          if (res?.get_url) return String(res.get_url);
        } catch {
          // fallback below
        }
      }
      if (image.r2Key && typeof runtime.image?.resign === "function") {
        try {
          const res = unwrapRpc<any>(await runtime.image.resign({ r2Keys: [image.r2Key] }));
          const url = res?.urls?.[0]?.url;
          if (url) return String(url);
        } catch {
          // fallback below
        }
      }
      return image.url ?? null;
    },

    async storageGet<T>(key: string) {
      try {
        const res = unwrapRpc<any>(await runtime.storage.get({ key }));
        if (res && res.exists === false) return null;
        return (res?.value ?? null) as T | null;
      } catch (err) {
        const norm = normalizeError(err);
        if (norm.code === "not_found") return null;
        throw norm;
      }
    },

    async storageSet(key, value) {
      try {
        unwrapRpc(await runtime.storage.set({ key, value }));
      } catch (err) {
        throw normalizeError(err);
      }
    },

    async storageDelete(key) {
      try {
        unwrapRpc(await runtime.storage.delete({ key }));
      } catch (err) {
        const norm = normalizeError(err);
        if (norm.code === "not_found") return;
        throw norm;
      }
    },

    uploadFileBytes,

    async downloadFile(path, filename, fallbackBytes) {
      if (path && typeof runtime.files?.download === "function") {
        try {
          unwrapRpc(await runtime.files.download({ path, filename }));
          return;
        } catch (err) {
          const norm = normalizeError(err);
          if (norm.code !== "not_implemented" && norm.code !== "unknown_method" && norm.code !== "-32601") {
            throw norm;
          }
        }
      }
      if (fallbackBytes && typeof document !== "undefined") {
        const blob = new Blob([fallbackBytes as unknown as BlobPart]);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    },

    async sharePublish({ paths, entry, title, description, thumbnailPath, pubId }) {
      try {
        const res = unwrapRpc<any>(
          await runtime.share.publish({
            paths,
            entry,
            title,
            description,
            thumbnail_path: thumbnailPath,
            pub_id: pubId,
          }),
        );
        return {
          pubId: String(res.pub_id),
          url: String(res.url),
          version: Number(res.version ?? 1),
          entry: String(res.entry ?? entry),
          title: res.title ? String(res.title) : title,
        } satisfies SharePublication;
      } catch (err) {
        throw normalizeError(err);
      }
    },

    async shareRevoke(pubId) {
      try {
        unwrapRpc(await runtime.share.revoke({ pub_id: pubId }));
      } catch (err) {
        throw normalizeError(err);
      }
    },

    async transcribeAudio({ audioBase64, format, language }) {
      if (!runtime.audio?.transcribe) {
        throw new HostApiError("not_implemented", "audio.transcribe is unavailable in this host.");
      }

      const callTranscribe = async (payload: Record<string, unknown>) => {
        const res = unwrapRpc<any>(await runtime.audio.transcribe(payload));
        return {
          text: String(res.text ?? "").trim(),
          quotaConsumed: Number(res.billedCostCU ?? res.quota_consumed ?? 0),
        };
      };

      const mimeMap: Record<string, string> = {
        wav: "audio/wav",
        mp3: "audio/mpeg",
        m4a: "audio/mp4",
        ogg: "audio/ogg",
        webm: "audio/webm",
      };

      try {
        return await callTranscribe({
          audioBase64,
          format,
          ...(language ? { language } : {}),
        });
      } catch (firstErr) {
        const norm = normalizeError(firstErr);
        const isProviderFormatOrUrlErr =
          /url error|stt provider error|AUDIO_PROVIDER_ERROR|invalid_request|400/i.test(norm.message) ||
          norm.code === "-32144";
        if (!isProviderFormatOrUrlErr) throw norm;

        // Retry 1: Alibaba DashScope Qwen-ASR requires a real HTTPS audioUrl instead of inline base64.
        // Prefer our durable APS files.* presigned R2 get_url (avoids upload.inline purpose whitelist 403).
        let tempSttPath = "";
        try {
          const mime = mimeMap[format] ?? "audio/wav";
          let audioUrl = "";
          if (typeof runtime.files?.upload_init === "function" && typeof runtime.files?.download_url === "function") {
            const bin = atob(audioBase64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            tempSttPath = `tmp/stt-${Date.now().toString(36)}.${format}`;
            await uploadFileBytes(tempSttPath, bytes, mime);
            const dl = unwrapRpc<any>(await runtime.files.download_url({ path: tempSttPath }));
            audioUrl = String(dl?.get_url ?? "");
          } else if (typeof runtime.upload?.inline === "function") {
            const up = unwrapRpc<any>(
              await runtime.upload.inline({
                content_b64: audioBase64,
                mime_type: mime,
                purpose: "attachment",
                filename: `voice.${format}`,
              }),
            );
            audioUrl = String(up?.url ?? "");
          }
          if (audioUrl) {
            return await callTranscribe({
              audioUrl,
              ...(language ? { language } : {}),
            });
          }
        } catch {
          // Fall through to alternate STT model retry
        } finally {
          if (tempSttPath && typeof runtime.files?.delete === "function") {
            void runtime.files.delete({ path: tempSttPath }).catch(() => {});
          }
        }

        // Retry 2: Discover alternate STT model from live catalog — prioritize non-DashScope (e.g. Gemini Flash) that natively accept inline base64
        if (typeof runtime.llm?.catalog === "function") {
          try {
            const cat = unwrapRpc<any>(await runtime.llm.catalog({ serviceType: "stt" }));
            const models: Array<{ modelName?: string; isUserPreferred?: boolean }> =
              Array.isArray(cat?.models) ? cat.models : [];
            const allNames = models
              .filter((m) => m.modelName && !m.isUserPreferred)
              .map((m) => String(m.modelName));
            const sortedCandidates = [
              ...allNames.filter((n) => /gemini.*flash/i.test(n)),
              ...allNames.filter((n) => !/qwen-audio/i.test(n) && !/gemini.*flash/i.test(n)),
              ...allNames.filter((n) => /qwen-audio/i.test(n)),
            ];
            for (const altModel of sortedCandidates.slice(0, 3)) {
              try {
                return await callTranscribe({
                  audioBase64,
                  format,
                  model: altModel,
                  ...(language ? { language } : {}),
                });
              } catch {
                // try next candidate
              }
            }
          } catch {
            // ignore catalog failure
          }
        }

        throw norm;
      }
    },

    async startVoiceDictation({ language, onPartial, onFinal, onLevel, onError, onEnded }) {
      if (typeof runtime.audio?.session !== "function" || typeof runtime.audio?.mic !== "function") {
        throw new HostApiError("not_implemented", "audio.session is unavailable in this host.");
      }

      // Ensure any prior voice session on this window has fully ended before opening a new one
      if (pendingVoiceEnd) {
        await pendingVoiceEnd.catch(() => {});
      }
      if (activeVoiceSession) {
        const prev = activeVoiceSession;
        activeVoiceSession = null;
        try {
          await (prev.end?.() ?? prev.close?.());
        } catch {
          // ignore
        }
      }

      let vs: AnyRuntime | null = null;
      let stopped = false;

      // Per Anna official guide: start microphone first so a denied prompt never leaks an open session
      const mic = runtime.audio.mic({
        sampleRate: 16000,
        frameSize: 4096,
        onChunk: (pcm16: Int16Array) => {
          if (!stopped && vs) {
            try {
              vs.sendAudio(pcm16);
            } catch {
              // ignore chunk after close
            }
          }
        },
        onLevel: (rms: number) => {
          if (!stopped) onLevel?.(rms);
        },
        onError: (err: unknown) => {
          if (!stopped) onError(err instanceof Error ? err.message : String(err));
        },
      });

      await mic.start();
      mic.setMuted?.(true);

      try {
        vs = await runtime.audio.session({
          llm: "none",
          ...(language ? { language } : {}),
          maxDurationSec: 180,
        });
      } catch (err) {
        try {
          mic.stop();
        } catch {
          // ignore
        }
        throw normalizeError(err);
      }

      const session = vs;
      if (!session) {
        try {
          mic.stop();
        } catch {
          // ignore
        }
        throw new HostApiError("audio_session_failed", "Voice session failed to initialize.");
      }
      activeVoiceSession = session;

      let finalWaitResolve: (() => void) | null = null;
      const onPartialEvent = (ev: any) => {
        const text = String(ev?.text ?? "").trim();
        if (text) onPartial(text);
      };
      const onFinalEvent = (ev: any) => {
        const text = String(ev?.text ?? "").trim();
        if (text) onFinal(text);
        if (finalWaitResolve) {
          finalWaitResolve();
          finalWaitResolve = null;
        }
      };
      const onErrorEvent = (ev: any) => {
        const msg = String(ev?.message ?? ev?.code ?? "voice session error");
        onError(msg);
      };
      const onEndedEvent = (usage: any) => {
        if (activeVoiceSession === session) activeVoiceSession = null;
        const cu = Number(usage?.billedCostCU ?? usage?.quotaConsumed ?? 0);
        if (!stopped) {
          stopped = true;
          try {
            mic.stop();
          } catch {
            // ignore
          }
        }
        onEnded?.(cu);
      };

      session.on("asr_partial", onPartialEvent);
      session.on("asr_final", onFinalEvent);
      session.on("error", onErrorEvent);
      session.on("ended", onEndedEvent);

      mic.setMuted?.(false);

      return {
        async stop() {
          if (stopped) return;
          stopped = true;
          const finishClose = async () => {
            try {
              mic.setMuted?.(true);
              mic.stop();
            } catch {
              // ignore
            }
            if (vs) {
              const cur = vs;
              vs = null;
              try {
                cur.flushAudio?.();
                await new Promise<void>((resolve) => {
                  finalWaitResolve = resolve;
                  window.setTimeout(resolve, 650);
                });
              } catch {
                // ignore
              }
              try {
                // Anna VoiceSession terminates via end() (NOT close())
                await (cur.end?.() ?? cur.close?.());
              } catch {
                // ignore
              } finally {
                if (activeVoiceSession === cur) activeVoiceSession = null;
              }
            }
          };
          pendingVoiceEnd = finishClose().finally(() => {
            pendingVoiceEnd = null;
          });
          await pendingVoiceEnd;
        },
      };
    },

    async speakText({ text, language }) {
      if (!runtime.audio?.speak) {
        throw new HostApiError("not_implemented", "audio.speak is unavailable in this host.");
      }
      const invokeSpeak = async (delivery: "inline" | "url") => {
        const res = unwrapRpc<any>(
          await runtime.audio.speak({
            text: text.slice(0, 900),
            ...(language ? { language } : {}),
            format: "mp3",
            delivery,
          }),
        );
        const b64 = res.audioBase64 ?? res.audio_base64;
        const url = res.url ?? res.audioUrl ?? res.audio_url;
        const audioUrl = b64
          ? `data:${res.mimeType || res.mime_type || "audio/mpeg"};base64,${b64}`
          : String(url ?? "");
        if (!audioUrl) throw new HostApiError("audio_empty", "No audio returned by host.");
        return {
          audioUrl,
          quotaConsumed: Number(res.billedCostCU ?? res.quota_consumed ?? 0),
        };
      };
      try {
        return await invokeSpeak("inline");
      } catch (err) {
        const norm = normalizeError(err);
        // Inline delivery is capped at 1MB; retry with presigned URL delivery on empty/size/provider errors
        if (norm.code === "audio_empty" || /inline|too large|1\s*MB|url/i.test(norm.message)) {
          try {
            return await invokeSpeak("url");
          } catch {
            // fall through to original error
          }
        }
        throw norm;
      }
    },
  };
}

export async function connectHost(): Promise<HostPort> {
  try {
    const sdkPath = "/static/anna-apps/_sdk/latest/index.js";
    const mod = (await import(/* @vite-ignore */ sdkPath)) as {
      AnnaAppRuntime?: { connect: () => Promise<AnyRuntime> };
    };
    if (mod?.AnnaAppRuntime?.connect) {
      const runtime = await mod.AnnaAppRuntime.connect();
      return createAnnaHostAdapter(runtime);
    }
  } catch {
    // Running standalone via raw Vite dev or Vitest
  }
  return createStandaloneHost();
}
