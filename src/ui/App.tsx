import React, { useCallback, useEffect, useState } from "react";
import { createShowcaseDeck, type ShowcaseId } from "../domain/demo/demoDeck";
import {
  applyAcceptedDiffs,
  computeSlideDiffs,
  type SlideDiff,
} from "../domain/diff/diff";
import {
  buildBatchRevisionPrompt,
  buildContinuePrompt,
  buildDeckStreamPrompt,
  buildFreeformAgentPrompt,
  buildFreeformDeckStreamPrompt,
  buildOutlinePrompt,
  buildQaCoachPrompt,
  createSlideStreamParser,
  parseBatchRevisionResponse,
  parseFreeformAgentResponse,
  parseOutlineResponse,
  parseQaCoachResponse,
} from "../domain/prompts/prompts";
import type { QaDefenseItem } from "../domain/analysis/storyAnalysis";
import {
  createBlankDeck,
  createId,
  type AspectRatio,
  type CitationItem,
  type Deck,
  type DeckOutline,
  type SlideAST,
  type SlideImageRef,
} from "../domain/schema/deck";
import {
  buildBrandTheme,
  buildThemeFromArtDirection,
  getThemeById,
} from "../domain/theme/themes";
import { connectHost } from "../adapters/annaHostAdapter";
import {
  saveAndDownloadPptx,
  type CorsBlockedSlide,
  type ImageByteResolver,
} from "../adapters/pptxExporter";
import {
  exportDeckToPngZip,
  exportDeckToPrintPdf,
} from "../adapters/multiFormatExporter";
import { publishDeckShare } from "../adapters/sharePublisher";
import type {
  AiChatAttachment,
  EntryPayload,
  HostPort,
  LlmContentBlock,
} from "../ports/hostPort";
import { getStrings, type UiLocale } from "./i18n/strings";
import { useDeckStore } from "./state/useDeckStore";
import { CreationHub, type CreationRequest } from "./components/CreationHub";
import { OutlineEditor } from "./components/OutlineEditor";
import { StudioWorkbench } from "./components/StudioWorkbench";
import { BatchDiffModal } from "./components/BatchDiffModal";
import { ImagePickerModal } from "./components/ImagePickerModal";
import { PresenterView } from "./components/PresenterView";
import { ShareModal } from "./components/ShareModal";

interface AppProps {
  initialHost?: HostPort;
}

async function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("FileReader failed"));
    reader.readAsDataURL(blob);
  });
}

export const App: React.FC<AppProps> = ({ initialHost }) => {
  const [host, setHost] = useState<HostPort | null>(initialHost ?? null);
  const [locale, setLocale] = useState<UiLocale>(initialHost?.locale ?? "zh-CN");
  const [uiTheme, setUiTheme] = useState<"light" | "dark">(initialHost?.theme ?? "light");
  const [pendingOutline, setPendingOutline] = useState<{
    outline: DeckOutline;
    req: CreationRequest;
    sources: CitationItem[];
    step1Cu: number;
  } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<{ text: string; nonce: number }>({ text: "", nonce: 0 });
  const [handoffBanner, setHandoffBanner] = useState<EntryPayload | null>(null);
  const [truncatedOutline, setTruncatedOutline] = useState<{
    outline: DeckOutline;
    sources: CitationItem[];
    freeformDesign?: boolean;
  } | null>(null);
  const [pendingDiffs, setPendingDiffs] = useState<SlideDiff[] | null>(null);
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [imagePickerMode, setImagePickerMode] = useState<"layout" | "element">("layout");
  const [showPresenter, setShowPresenter] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareCorsBlocked, setShareCorsBlocked] = useState<CorsBlockedSlide[]>([]);
  const [exportCorsBlocked, setExportCorsBlocked] = useState<CorsBlockedSlide[]>([]);

  const store = useDeckStore(host);
  const t = getStrings(locale);

  useEffect(() => {
    const extractPayloadText = (p?: EntryPayload | null): string => {
      if (!p) return "";
      const raw = p.topic ?? p.prompt ?? p.notes;
      return typeof raw === "string" ? raw.trim() : "";
    };

    const wire = (connected: HostPort) => {
      document.documentElement.dataset.theme = connected.theme;
      setUiTheme(connected.theme);
      setLocale(connected.locale);
      const initText = extractPayloadText(connected.initialEntryPayload);
      if (initText) {
        setPrefill((prev) => ({ text: initText, nonce: prev.nonce + 1 }));
      }
      return [
        connected.onThemeChange((th) => {
          document.documentElement.dataset.theme = th;
          setUiTheme(th);
        }),
        connected.onLocaleChange((loc) => setLocale(loc)),
        connected.onEntryPayload((payload) => {
          if (extractPayloadText(payload)) setHandoffBanner(payload);
        }),
      ];
    };

    if (initialHost) {
      const unsubs = wire(initialHost);
      return () => unsubs.forEach((fn) => fn());
    }

    let unsubs: Array<() => void> = [];
    void connectHost().then((connected) => {
      setHost(connected);
      unsubs = wire(connected);
    });
    return () => unsubs.forEach((fn) => fn());
  }, [initialHost]);

  const buildImageByteResolver = useCallback((): ImageByteResolver => {
    return async (image: SlideImageRef) => {
      if (!host) return null;
      const url = await host.resolveImagePreviewUrl(image);
      if (!url) return null;
      if (url.startsWith("data:")) {
        const mime = url.match(/^data:([^;]+);/)?.[1] ?? "image/png";
        return { dataUri: url, mimeType: mime };
      }
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const dataUri = await blobToDataUri(blob);
      return { dataUri, mimeType: blob.type || "image/png" };
    };
  }, [host]);

  const handleLoadDemo = (showcaseId: ShowcaseId = "executive-review", overrideThemeId?: string) => {
    setErrorMessage(null);
    setPendingOutline(null);
    setTruncatedOutline(null);
    setExportCorsBlocked([]);
    const demo = createShowcaseDeck(showcaseId, locale);
    store.openDeck(
      overrideThemeId
        ? {
            ...demo,
            themeId: overrideThemeId,
            fontPreset: getThemeById(overrideThemeId).recommendedFont ?? demo.fontPreset,
          }
        : demo,
    );
  };

  const handleTranscribeAudio = useCallback(
    async (args: {
      audioBase64: string;
      format: "webm" | "m4a" | "ogg" | "wav" | "mp3";
      language?: string;
    }) => {
      if (!host) throw new Error("not_implemented");
      const res = await host.transcribeAudio(args);
      if (res.quotaConsumed > 0) {
        store.recordCu({
          action: "Voice Input",
          model: "anna.audio.transcribe",
          cu: res.quotaConsumed,
        });
      }
      return res.text;
    },
    [host, store],
  );

  const handleStartVoiceSession = useCallback(
    async (args: {
      language?: string;
      onPartial: (text: string) => void;
      onFinal: (text: string) => void;
      onLevel?: (rms: number) => void;
      onError: (message: string) => void;
      onEnded?: () => void;
    }) => {
      if (!host?.startVoiceDictation) throw new Error("not_implemented");
      return host.startVoiceDictation({
        language: args.language,
        onPartial: args.onPartial,
        onFinal: args.onFinal,
        onLevel: args.onLevel,
        onError: args.onError,
        onEnded: (cu) => {
          if (cu > 0) {
            store.recordCu({
              action: "Realtime Voice ASR",
              model: "anna.audio.session",
              cu,
            });
          }
          args.onEnded?.();
        },
      });
    },
    [host, store],
  );

  const handleSpeakNotes = useCallback(
    async (text: string) => {
      if (!host) throw new Error("not_implemented");
      const res = await host.speakText({
        text,
        language: locale === "en" ? "en" : "zh",
      });
      if (res.quotaConsumed > 0) {
        store.recordCu({
          action: "Voice Rehearsal",
          model: "anna.audio.speak",
          cu: res.quotaConsumed,
        });
      }
      return res.audioUrl;
    },
    [host, locale, store],
  );

  const handleGenerateQaCoach = useCallback(
    async (audience: string): Promise<QaDefenseItem[]> => {
      if (!host || !store.deck) return [];
      setIsGenerating(true);
      setErrorMessage(null);
      try {
        const { systemPrompt, userPrompt } = buildQaCoachPrompt(store.deck, audience, locale);
        const res = await host.llmComplete({
          systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
          maxTokens: 1600,
          temperature: 0.45,
        });
        store.recordCu({
          action: "Q&A Coach",
          model: res.model,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          cu: res.quotaConsumed,
        });
        return parseQaCoachResponse(res.text, store.deck.slides.length);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : String(err));
        return [];
      } finally {
        setIsGenerating(false);
      }
    },
    [host, locale, store],
  );

  const handleCreateBlank = (aspectRatio: AspectRatio, themeId: string) => {
    setErrorMessage(null);
    setPendingOutline(null);
    setTruncatedOutline(null);
    setExportCorsBlocked([]);
    store.openDeck(createBlankDeck(locale, aspectRatio, themeId));
  };

  const handleGenerateOutline = async (req: CreationRequest) => {
    if (!host) return;
    setIsGenerating(true);
    setErrorMessage(null);
    try {
      let sources = [...req.uploadedSources];
      if (req.useWebSearch) {
        const webRes = await host.webSearch(req.topic, 6);
        sources = [...sources, ...webRes.citations];
        store.recordCu({
          action: "Web Research",
          model: "anna.web.search",
          cu: webRes.quotaConsumed,
        });
      }
      const { systemPrompt, userPrompt } = buildOutlinePrompt({
        topic: req.topic,
        slideCount: req.slideCount,
        scenario: req.scenario,
        density: req.density,
        language: req.language,
        sources,
        freeformDesign: req.freeformDesign,
      });
      const res = await host.llmComplete({
        systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
        maxTokens: 3072,
        temperature: 0.4,
      });
      store.recordCu({
        action: "Step 1: Outline",
        model: res.model,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        cu: res.quotaConsumed,
      });
      const outline = parseOutlineResponse(res.text);
      setPendingOutline({ outline, req, sources, step1Cu: res.quotaConsumed });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleConfirmOutline = async () => {
    if (!host || !pendingOutline) return;
    const { outline, req, sources } = pendingOutline;
    setIsGenerating(true);
    setErrorMessage(null);
    setTruncatedOutline(null);

    const now = new Date().toISOString();
    const deckId = createId("deck");
    const parser = createSlideStreamParser();
    const streamedSlides: SlideAST[] = [];
    let deckOpened = false;

    const aiCustomTheme =
      req.freeformDesign && outline.artDirection
        ? buildThemeFromArtDirection(outline.artDirection)
        : req.customTheme;
    const effectiveThemeId = aiCustomTheme ? aiCustomTheme.id : req.themeId;
    const resolvedTheme = getThemeById(effectiveThemeId, aiCustomTheme);

    const makeDeck = (slides: SlideAST[]): Deck => ({
      id: deckId,
      title: outline.title,
      subtitle: outline.subtitle,
      scenario: req.scenario,
      language: req.language,
      density: req.density,
      aspectRatio: req.aspectRatio,
      fontPreset: resolvedTheme.recommendedFont ?? "sans",
      themeId: effectiveThemeId,
      customTheme: aiCustomTheme,
      slides,
      sources,
      annotations: [],
      createdAt: now,
      updatedAt: now,
    });

    try {
      const { systemPrompt, userPrompt } = req.freeformDesign
        ? buildFreeformDeckStreamPrompt(outline, resolvedTheme, sources, {
            density: req.density,
            language: req.language,
            scenario: req.scenario,
            aspectRatio: req.aspectRatio,
          })
        : buildDeckStreamPrompt(outline, sources, {
            density: req.density,
            language: req.language,
            scenario: req.scenario,
            aspectRatio: req.aspectRatio,
          });

      const targetMaxTokens = req.freeformDesign
        ? Math.min(14000, Math.max(5500, outline.slides.length * 1200))
        : Math.min(10000, Math.max(3500, outline.slides.length * 750));
      const res = await host.llmStream(
        {
          systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
          maxTokens: targetMaxTokens,
          temperature: req.freeformDesign ? 0.55 : 0.4,
        },
        (token) => {
          const fresh = parser.push(token);
          if (fresh.length > 0) {
            streamedSlides.push(...fresh);
            if (!deckOpened) {
              deckOpened = true;
              setPendingOutline(null);
              store.openDeck(makeDeck([...streamedSlides]), { skipPersist: true });
            } else {
              store.setDeckState((prev) =>
                prev
                  ? { ...prev, slides: [...streamedSlides], updatedAt: new Date().toISOString() }
                  : prev,
              );
            }
          }
        },
      );

      const { slides: finalSlides } = parser.finish();
      store.recordCu({
        action: "Step 2: Full Deck",
        model: res.model,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        cu: res.quotaConsumed,
      });
      if (finalSlides.length === 0) {
        setErrorMessage(
          locale === "en"
            ? "The model returned no valid slides. Your outline was preserved — click Confirm to retry."
            : "模型未返回有效幻灯片内容，已保留您的大纲，可直接重试或微调大纲。",
        );
        return;
      }
      setPendingOutline(null);
      store.openDeck(makeDeck(finalSlides));
      if (res.stopReason === "maxTokens" && finalSlides.length < outline.slides.length) {
        setTruncatedOutline({ outline, sources, freeformDesign: req.freeformDesign });
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleContinueRemaining = async () => {
    if (!host || !truncatedOutline || !store.deck) return;
    setIsGenerating(true);
    setErrorMessage(null);
    const baseDeck = store.deck;
    const completedIndices = baseDeck.slides.map((_, i) => i + 1);
    const parser = createSlideStreamParser();
    const existing = [...baseDeck.slides];
    try {
      const freeformTheme = truncatedOutline.freeformDesign
        ? getThemeById(baseDeck.themeId, baseDeck.customTheme)
        : undefined;
      const { systemPrompt, userPrompt } = buildContinuePrompt(
        truncatedOutline.outline,
        completedIndices,
        truncatedOutline.sources,
        {
          density: baseDeck.density,
          language: baseDeck.language,
          scenario: baseDeck.scenario,
          aspectRatio: baseDeck.aspectRatio,
        },
        freeformTheme,
      );
      const res = await host.llmStream(
        {
          systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
          maxTokens: 8000,
        },
        (tok) => {
          const fresh = parser.push(tok);
          if (fresh.length > 0) {
            existing.push(...fresh);
            store.setDeckState((prev) =>
              prev ? { ...prev, slides: [...existing], updatedAt: new Date().toISOString() } : prev,
            );
          }
        },
      );
      const { slides: extra } = parser.finish();
      const merged = [...baseDeck.slides, ...extra];
      store.mutateDeck((prev) => ({ ...prev, slides: merged }), { recordUndo: false });
      store.recordCu({
        action: "Continue Slides",
        model: res.model,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        cu: res.quotaConsumed,
      });
      if (res.stopReason !== "maxTokens" || merged.length >= truncatedOutline.outline.slides.length) {
        setTruncatedOutline(null);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRunBatchAnnotations = async () => {
    if (!host || !store.deck || store.deck.annotations.length === 0) return;
    setIsGenerating(true);
    setErrorMessage(null);
    try {
      const { systemPrompt, userPrompt } = buildBatchRevisionPrompt(
        store.deck,
        store.deck.annotations,
      );
      const res = await host.llmComplete({
        systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
        maxTokens: 6000,
        temperature: 0.35,
      });
      store.recordCu({
        action: `Batch Revise (${store.deck.annotations.length})`,
        model: res.model,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        cu: res.quotaConsumed,
      });
      const revised = parseBatchRevisionResponse(res.text, store.deck.slides);
      const diffs = computeSlideDiffs(store.deck.slides, revised);
      if (diffs.length > 0) {
        setPendingDiffs(diffs);
      } else {
        setErrorMessage(locale === "en" ? "No slide changes returned." : "模型未返回可应用改动。");
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleFreeformAiCommand = async (
    instruction: string,
    attachments: AiChatAttachment[] = [],
  ): Promise<string> => {
    const cleanInstruction = instruction.trim();
    if (!host || !store.deck || (!cleanInstruction && attachments.length === 0)) return "";
    const deckSnap = store.deck;
    const clampedIdx = Math.min(store.activeSlideIndex, Math.max(0, deckSnap.slides.length - 1));
    setIsGenerating(true);
    setErrorMessage(null);
    try {
      const imageAtts = attachments.filter((a) => a.kind === "image" && a.dataBase64);
      const docAtts = attachments.filter((a) => a.kind === "document" && a.docExcerpt);
      const effectiveInstruction =
        cleanInstruction ||
        (locale === "en"
          ? "Analyze the attached image(s)/file(s) and explain the key takeaways or how to integrate them into this slide."
          : "请详细分析我上传的图片/文件内容，提炼关键信息，并说明如何融入当前演示文稿。");

      const { systemPrompt, userPrompt } = buildFreeformAgentPrompt(
        deckSnap,
        clampedIdx,
        effectiveInstruction,
        locale,
        attachments.length > 0
          ? {
              imageNames: imageAtts.map((a) => a.name),
              docExcerpts: docAtts.map((a) => ({ name: a.name, excerpt: a.docExcerpt! })),
            }
          : undefined,
      );

      const messageContent: string | LlmContentBlock[] =
        imageAtts.length > 0
          ? [
              { type: "text", text: userPrompt },
              ...imageAtts.map(
                (a): LlmContentBlock => ({
                  type: "image",
                  data: a.dataBase64!,
                  mimeType: a.mimeType || "image/png",
                }),
              ),
            ]
          : userPrompt;

      const res = await host.llmComplete({
        systemPrompt,
        messages: [{ role: "user", content: messageContent }],
        maxTokens: 4096,
        temperature: 0.35,
      });
      store.recordCu({
        action:
          imageAtts.length > 0
            ? `AI Vision (${imageAtts.length} img · Slide ${clampedIdx + 1})`
            : `AI Agent (Slide ${clampedIdx + 1})`,
        model: res.model,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        cu: res.quotaConsumed,
      });

      let ops: ReturnType<typeof parseFreeformAgentResponse>;
      try {
        ops = parseFreeformAgentResponse(res.text, deckSnap, clampedIdx);
      } catch {
        // Vision/analysis replies may occasionally arrive as plain prose instead of JSON; surface cleanly
        const prose = res.text.trim();
        if (prose) return prose;
        throw new Error(locale === "en" ? "Empty AI response." : "AI 未返回有效内容，请重试。");
      }

      const applySingleSlideInline = ops.updatedSlides.length === 1;
      const hasImmediateMutation = Boolean(
        ops.deckPatch ||
          ops.addedSlides.length > 0 ||
          ops.deletedSlideIds.length > 0 ||
          applySingleSlideInline,
      );

      if (hasImmediateMutation) {
        store.mutateDeck((prev) => {
          let nextSlides = [...prev.slides];
          if (applySingleSlideInline) {
            const updated = ops.updatedSlides[0];
            nextSlides = nextSlides.map((s) => (s.id === updated.id ? updated : s));
          }
          if (ops.deletedSlideIds.length > 0 && nextSlides.length - ops.deletedSlideIds.length >= 1) {
            const delSet = new Set(ops.deletedSlideIds);
            nextSlides = nextSlides.filter((s) => !delSet.has(s.id));
          }
          if (ops.addedSlides.length > 0) {
            for (const add of [...ops.addedSlides].sort((a, b) => b.afterIndex - a.afterIndex)) {
              const pos = Math.max(0, Math.min(nextSlides.length, add.afterIndex + 1));
              nextSlides.splice(pos, 0, add.slide);
            }
          }
          if (ops.deckPatch?.allTransitions) {
            nextSlides = nextSlides.map((s) => ({
              ...s,
              transition: ops.deckPatch!.allTransitions,
            }));
          }
          let nextThemeId = ops.deckPatch?.themeId || prev.themeId;
          let nextCustomTheme = prev.customTheme;
          if (ops.deckPatch?.customBrandHex) {
            nextCustomTheme = buildBrandTheme(ops.deckPatch.customBrandHex, "AI Custom");
            nextThemeId = nextCustomTheme.id;
          }
          return {
            ...prev,
            title: ops.deckPatch?.title ?? prev.title,
            themeId: nextThemeId,
            customTheme: nextCustomTheme,
            fontPreset: ops.deckPatch?.fontPreset ?? prev.fontPreset,
            density: ops.deckPatch?.density ?? prev.density,
            aspectRatio: ops.deckPatch?.aspectRatio ?? prev.aspectRatio,
            slides: nextSlides,
          };
        });
      }

      if (ops.updatedSlides.length > 1) {
        const diffs = computeSlideDiffs(deckSnap.slides, ops.updatedSlides);
        if (diffs.length > 0) {
          setPendingDiffs(diffs);
        }
      }

      return (
        ops.reply ||
        (locale === "en" ? "Applied your changes to the deck." : "已按你的要求完成修改（支持 ⌘Z 撤销）。")
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
      return msg;
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExportPptx = async () => {
    if (!host || !store.deck) return;
    const theme = getThemeById(store.deck.themeId, store.deck.customTheme);
    setIsExporting(true);
    setErrorMessage(null);
    setExportCorsBlocked([]);
    try {
      const res = await saveAndDownloadPptx(host, store.deck, theme, buildImageByteResolver());
      if (res.corsBlockedSlides.length > 0) {
        setExportCorsBlocked(res.corsBlockedSlides);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPngZip = async () => {
    if (!host || !store.deck) return;
    const theme = getThemeById(store.deck.themeId, store.deck.customTheme);
    setIsExporting(true);
    setErrorMessage(null);
    try {
      await exportDeckToPngZip(host, store.deck, theme, buildImageByteResolver());
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPdf = async () => {
    if (!host || !store.deck) return;
    const theme = getThemeById(store.deck.themeId, store.deck.customTheme);
    setIsExporting(true);
    setErrorMessage(null);
    try {
      await exportDeckToPrintPdf(host, store.deck, theme, buildImageByteResolver());
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsExporting(false);
    }
  };

  const handlePublishShare = async (republish: boolean) => {
    if (!host || !store.deck) return;
    const theme = getThemeById(store.deck.themeId, store.deck.customTheme);
    setIsSharing(true);
    setShareError(null);
    setShareCorsBlocked([]);
    try {
      const res = await publishDeckShare(host, store.deck, theme, {
        pubId: republish ? store.deck.share?.pubId : undefined,
        imageResolver: buildImageByteResolver(),
      });
      if (res.corsBlockedSlides.length > 0) setShareCorsBlocked(res.corsBlockedSlides);
      store.mutateDeck(
        (prev) => ({
          ...prev,
          share: {
            pubId: res.pubId,
            url: res.url,
            version: res.version,
            publishedAt: new Date().toISOString(),
          },
        }),
        { recordUndo: false },
      );
    } catch (err) {
      setShareError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSharing(false);
    }
  };

  const handleRevokeShare = async () => {
    if (!host || !store.deck?.share) return;
    setIsSharing(true);
    setShareError(null);
    try {
      await host.shareRevoke(store.deck.share.pubId);
      store.mutateDeck((prev) => ({ ...prev, share: undefined }), { recordUndo: false });
    } catch (err) {
      setShareError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSharing(false);
    }
  };

  const handleImportCorsImages = async (blocked: CorsBlockedSlide[]) => {
    if (!host || !store.deck) return;
    setErrorMessage(null);
    setShareError(null);
    const failed: CorsBlockedSlide[] = [];
    for (const item of blocked) {
      const slide = store.deck.slides[item.slideIndex];
      if (!slide) continue;
      try {
        const fetched = await host.webImageFetch(item.url);
        store.recordCu({
          action: "Host Image Import",
          model: "anna.web.image_fetch",
          cu: fetched.quotaConsumed,
        });
        store.setSlidePreviewUrl(slide.id, fetched.image, fetched.previewUrl);
        store.updateSlide(slide.id, (prev) => ({ ...prev, image: fetched.image }));
      } catch (err) {
        failed.push(item);
        const msg = err instanceof Error ? err.message : String(err);
        if (showShareModal) setShareError(msg);
        else setErrorMessage(msg);
      }
    }
    setExportCorsBlocked(failed);
    setShareCorsBlocked(failed);
  };

  const activeDeck = store.deck;
  const activeTheme = activeDeck
    ? getThemeById(activeDeck.themeId, activeDeck.customTheme)
    : getThemeById("swiss-editorial");
  const clampedActiveIdx = activeDeck
    ? Math.min(store.activeSlideIndex, Math.max(0, activeDeck.slides.length - 1))
    : 0;
  const activeSlide = activeDeck?.slides[clampedActiveIdx];
  const handoffText =
    typeof (handoffBanner?.topic ?? handoffBanner?.prompt ?? handoffBanner?.notes) === "string"
      ? String(handoffBanner?.topic ?? handoffBanner?.prompt ?? handoffBanner?.notes).trim()
      : "";

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Non-destructive host handoff floating notification card */}
      {handoffText && (
        <div
          className="flex items-center justify-between gap-3 border-b px-5 py-2.5 text-xs"
          style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
        >
          <span className="truncate">
            <span style={{ color: "var(--ink-muted)" }}>{t.handoffBanner}</span>{" "}
            <strong>{handoffText}</strong>
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPrefill((prev) => ({ text: handoffText, nonce: prev.nonce + 1 }));
                setHandoffBanner(null);
                setPendingOutline(null);
                store.setDeckState(null);
              }}
              className="cir-btn cir-btn-sm"
              style={{ height: 30, padding: "0 13px", fontSize: 12 }}
            >
              {t.handoffStartNew}
            </button>
            <button
              type="button"
              onClick={() => setHandoffBanner(null)}
              className="cir-btn-ghost"
              style={{ height: 30, padding: "0 12px", fontSize: 12 }}
            >
              {t.dismiss}
            </button>
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        {!activeDeck && !pendingOutline && (
          <CreationHub
            locale={locale}
            uiTheme={uiTheme}
            initialTopic={prefill.text}
            prefillNonce={prefill.nonce}
            recentDecks={store.recentDecks}
            remainingCu={store.remainingCu}
            totalSessionCu={store.totalSessionCu}
            isGenerating={isGenerating}
            errorMessage={errorMessage}
            onToggleLocale={() => setLocale((l) => (l === "en" ? "zh-CN" : "en"))}
            onToggleUiTheme={() => {
              const next = uiTheme === "dark" ? "light" : "dark";
              document.documentElement.dataset.theme = next;
              setUiTheme(next);
            }}
            onLoadDemo={handleLoadDemo}
            onCreateBlank={handleCreateBlank}
            onGenerateOutline={handleGenerateOutline}
            onTranscribeAudio={handleTranscribeAudio}
            onStartVoiceSession={host?.startVoiceDictation ? handleStartVoiceSession : undefined}
            onOpenDeck={(id) => void store.openDeckById(id)}
            onDeleteDeck={(id) => void store.deleteDeckById(id)}
          />
        )}

        {!activeDeck && pendingOutline && (
          <OutlineEditor
            locale={locale}
            outline={pendingOutline.outline}
            step1Cu={pendingOutline.step1Cu}
            isGenerating={isGenerating}
            errorMessage={errorMessage}
            onChange={(next) => setPendingOutline({ ...pendingOutline, outline: next })}
            onBack={() => {
              setPendingOutline(null);
              setErrorMessage(null);
            }}
            onConfirm={handleConfirmOutline}
          />
        )}

        {activeDeck && (
          <StudioWorkbench
            locale={locale}
            deck={activeDeck}
            theme={activeTheme}
            activeSlideIndex={store.activeSlideIndex}
            imagePreviewUrls={store.imagePreviewUrls}
            elementImageUrls={store.elementImageUrls}
            ledger={store.ledger}
            totalSessionCu={store.totalSessionCu}
            remainingCu={store.remainingCu}
            saveStatus={store.saveStatus}
            canUndo={store.canUndo}
            canRedo={store.canRedo}
            isBusyAi={isGenerating}
            isExporting={isExporting}
            hasTruncatedStream={Boolean(truncatedOutline)}
            errorMessage={errorMessage}
            exportCorsBlocked={exportCorsBlocked}
            onBackHome={() => {
              store.setDeckState(null);
              setTruncatedOutline(null);
              setErrorMessage(null);
            }}
            onSelectSlide={store.setActiveSlideIndex}
            onMutateDeck={store.mutateDeck}
            onUpdateSlide={store.updateSlide}
            onUndo={store.undo}
            onRedo={store.redo}
            onPresent={() => setShowPresenter(true)}
            onOpenShare={() => {
              setShareError(null);
              setShowShareModal(true);
            }}
            onExportPptx={() => void handleExportPptx()}
            onExportPngZip={() => void handleExportPngZip()}
            onExportPdf={() => void handleExportPdf()}
            onImportCorsImages={(blocked) => void handleImportCorsImages(blocked)}
            onOpenImagePicker={(mode = "layout") => {
              setImagePickerMode(mode);
              setShowImagePicker(true);
            }}
            onRunBatchAnnotations={() => void handleRunBatchAnnotations()}
            onFreeformAiCommand={handleFreeformAiCommand}
            onContinueStream={() => void handleContinueRemaining()}
            onSpeakNotes={handleSpeakNotes}
            onGenerateQaCoach={handleGenerateQaCoach}
          />
        )}
      </div>

      {/* Modals & Presenter */}
      {pendingDiffs && activeDeck && (
        <BatchDiffModal
          locale={locale}
          diffs={pendingDiffs}
          theme={activeTheme}
          density={activeDeck.density}
          onApply={(acceptedIds) => {
            store.mutateDeck((prev) => ({
              ...prev,
              slides: applyAcceptedDiffs(prev.slides, pendingDiffs, acceptedIds),
              annotations: prev.annotations.filter((a) => !acceptedIds.has(a.slideId)),
            }));
            setPendingDiffs(null);
          }}
          onClose={() => setPendingDiffs(null)}
        />
      )}

      {showImagePicker && host && activeDeck && activeSlide && (
        <ImagePickerModal
          locale={locale}
          host={host}
          deckId={activeDeck.id}
          slide={activeSlide}
          imageModels={store.imageModels}
          onRecordCu={(action, model, cu) => store.recordCu({ action, model, cu })}
          onSelectImage={(img, previewUrl) => {
            if (imagePickerMode === "element" && img) {
              const elId = createId("el");
              const portrait = activeDeck.aspectRatio === "9:16";
              if (previewUrl) {
                store.setSlidePreviewUrl(elId, img, previewUrl);
              }
              store.updateSlide(activeSlide.id, (prev) => ({
                ...prev,
                elements: [
                  ...(prev.elements ?? []),
                  {
                    id: elId,
                    kind: "image",
                    x: portrait ? 1.2 : 7.4,
                    y: portrait ? 5.2 : 2.1,
                    w: portrait ? 5.0 : 4.6,
                    h: portrait ? 3.2 : 3.2,
                    image: img,
                  },
                ],
              }));
              return;
            }
            if (img && previewUrl) store.setSlidePreviewUrl(activeSlide.id, img, previewUrl);
            store.updateSlide(activeSlide.id, (prev) => ({ ...prev, image: img }));
          }}
          onClose={() => setShowImagePicker(false)}
        />
      )}

      {showPresenter && activeDeck && (
        <PresenterView
          locale={locale}
          deck={activeDeck}
          theme={activeTheme}
          initialIndex={store.activeSlideIndex}
          imagePreviewUrls={store.imagePreviewUrls}
          elementImageUrls={store.elementImageUrls}
          onSpeakNotes={handleSpeakNotes}
          onClose={() => setShowPresenter(false)}
        />
      )}

      {showShareModal && activeDeck && (
        <ShareModal
          locale={locale}
          share={activeDeck.share}
          busy={isSharing}
          error={shareError}
          corsBlocked={shareCorsBlocked}
          onPublish={(republish) => void handlePublishShare(republish)}
          onRevoke={() => void handleRevokeShare()}
          onImportCorsImages={(blocked) => void handleImportCorsImages(blocked)}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
};
