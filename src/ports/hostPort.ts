import type { CitationItem, SlideImageRef } from "../domain/schema/deck";

export type LlmContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string };

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string | LlmContentBlock[];
}

export interface AiChatAttachment {
  id: string;
  kind: "image" | "document";
  name: string;
  mimeType: string;
  /** Raw base64 (no data: prefix) for image vision blocks */
  dataBase64?: string;
  /** Data URL for local thumbnail rendering */
  previewUrl?: string;
  /** Extracted text excerpt for document files */
  docExcerpt?: string;
}

export interface LlmResult {
  text: string;
  model: string;
  stopReason: string;
  inputTokens: number;
  outputTokens: number;
  quotaConsumed: number;
}

export interface ImageCatalogModel {
  modelName: string;
  displayName: string;
  estimatedCu: number;
  sizeInput: "size" | "aspect_ratio" | "both";
  defaultParams: Record<string, unknown>;
}

export interface WebImageSearchResult {
  imageUrl: string;
  thumbnailUrl?: string;
  sourceUrl: string;
  title?: string;
}

export interface SharePublication {
  pubId: string;
  url: string;
  version: number;
  entry: string;
  title?: string;
}

export interface EntryPayload {
  topic?: string;
  notes?: string;
  audience?: string;
  [key: string]: unknown;
}

export interface VoiceDictationHandle {
  stop: () => Promise<void>;
}

export interface HostPort {
  isConnectedToAnna: boolean;
  theme: "light" | "dark";
  locale: "zh-CN" | "en";
  initialEntryPayload: EntryPayload | null;

  onThemeChange(cb: (theme: "light" | "dark") => void): () => void;
  onLocaleChange(cb: (locale: "zh-CN" | "en") => void): () => void;
  onEntryPayload(cb: (payload: EntryPayload) => void): () => void;

  setWindowTitle(title: string): Promise<void>;

  llmComplete(args: {
    systemPrompt?: string;
    messages: LlmMessage[];
    maxTokens?: number;
    temperature?: number;
  }): Promise<LlmResult>;

  llmStream(
    args: {
      systemPrompt?: string;
      messages: LlmMessage[];
      maxTokens?: number;
      temperature?: number;
    },
    onToken: (text: string) => void,
  ): Promise<LlmResult>;

  getImageCatalog(): Promise<{ models: ImageCatalogModel[]; remainingCu: number | null }>;

  webSearch(query: string, maxResults?: number): Promise<{ citations: CitationItem[]; quotaConsumed: number }>;

  webImageSearch(query: string, maxResults?: number): Promise<{ results: WebImageSearchResult[]; quotaConsumed: number }>;

  webImageFetch(url: string): Promise<{ image: SlideImageRef; previewUrl: string; quotaConsumed: number }>;

  generateSlideImage(args: {
    deckId: string;
    slideId: string;
    prompt: string;
    model?: ImageCatalogModel;
  }): Promise<{ image: SlideImageRef; previewUrl: string; quotaConsumed: number }>;

  resolveImagePreviewUrl(image: SlideImageRef): Promise<string | null>;

  storageGet<T>(key: string): Promise<T | null>;
  storageSet(key: string, value: unknown): Promise<void>;
  storageDelete(key: string): Promise<void>;

  uploadFileBytes(
    path: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<{ path: string; etag: string; sizeBytes: number }>;

  downloadFile(path: string, filename: string, fallbackBytes?: Uint8Array): Promise<void>;

  sharePublish(args: {
    paths: string[];
    entry: string;
    title: string;
    description?: string;
    thumbnailPath?: string;
    pubId?: string;
  }): Promise<SharePublication>;

  shareRevoke(pubId: string): Promise<void>;

  transcribeAudio(args: {
    audioBase64: string;
    format: "webm" | "m4a" | "ogg" | "wav" | "mp3";
    language?: string;
  }): Promise<{ text: string; quotaConsumed: number }>;

  startVoiceDictation?(args: {
    language?: string;
    onPartial: (text: string) => void;
    onFinal: (text: string) => void;
    onLevel?: (rms: number) => void;
    onError: (message: string) => void;
    onEnded?: (quotaConsumed: number) => void;
  }): Promise<VoiceDictationHandle>;

  speakText(args: {
    text: string;
    language?: string;
  }): Promise<{ audioUrl: string; quotaConsumed: number }>;
}
