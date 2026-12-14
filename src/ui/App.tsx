import React, { useEffect, useState } from "react";
import { createDemoDeck } from "../domain/demo/demoDeck";
import {
  buildContinuePrompt,
  buildDeckStreamPrompt,
  buildOutlinePrompt,
  createSlideStreamParser,
  parseOutlineResponse,
} from "../domain/prompts/prompts";
import {
  createId,
  type CitationItem,
  type Deck,
  type DeckOutline,
  type SlideAST,
} from "../domain/schema/deck";
import { getThemeById } from "../domain/theme/themes";
import { connectHost } from "../adapters/annaHostAdapter";
import type { EntryPayload, HostPort } from "../ports/hostPort";
import { getStrings, type UiLocale } from "./i18n/strings";
import { useDeckStore } from "./state/useDeckStore";
import { CreationHub, type CreationRequest } from "./components/CreationHub";
import { OutlineEditor } from "./components/OutlineEditor";
import { SlideCanvas } from "./components/SlideCanvas";

interface AppProps {
  initialHost?: HostPort;
}

export const App: React.FC<AppProps> = ({ initialHost }) => {
  const [host, setHost] = useState<HostPort | null>(initialHost ?? null);
  const [locale, setLocale] = useState<UiLocale>(initialHost?.locale ?? "zh-CN");
  const [pendingOutline, setPendingOutline] = useState<{
    outline: DeckOutline;
    req: CreationRequest;
    sources: CitationItem[];
    step1Cu: number;
  } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [prefillTopic, setPrefillTopic] = useState("");
  const [handoffBanner, setHandoffBanner] = useState<EntryPayload | null>(null);
  const [truncatedOutline, setTruncatedOutline] = useState<{
    outline: DeckOutline;
    sources: CitationItem[];
  } | null>(null);

  const store = useDeckStore(host);
  const t = getStrings(locale);

  useEffect(() => {
    if (initialHost) {
      document.documentElement.dataset.theme = initialHost.theme;
      setLocale(initialHost.locale);
      if (initialHost.initialEntryPayload?.topic) {
        setPrefillTopic(String(initialHost.initialEntryPayload.topic));
      }
      const u1 = initialHost.onThemeChange((th) => {
        document.documentElement.dataset.theme = th;
      });
      const u2 = initialHost.onLocaleChange((loc) => setLocale(loc));
      const u3 = initialHost.onEntryPayload((payload) => {
        if (!payload.topic) return;
        setHandoffBanner(payload);
      });
      return () => {
        u1();
        u2();
        u3();
      };
    }

    let unsubs: Array<() => void> = [];
    void connectHost().then((connected) => {
      setHost(connected);
      document.documentElement.dataset.theme = connected.theme;
      setLocale(connected.locale);
      if (connected.initialEntryPayload?.topic) {
        setPrefillTopic(String(connected.initialEntryPayload.topic));
      }
      unsubs = [
        connected.onThemeChange((th) => {
          document.documentElement.dataset.theme = th;
        }),
        connected.onLocaleChange((loc) => setLocale(loc)),
        connected.onEntryPayload((payload) => {
          if (payload.topic) setHandoffBanner(payload);
        }),
      ];
    });
    return () => unsubs.forEach((fn) => fn());
  }, [initialHost]);

  const handleLoadDemo = () => {
    setErrorMessage(null);
    setPendingOutline(null);
    setTruncatedOutline(null);
    store.openDeck(createDemoDeck(locale));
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
      });
      const res = await host.llmComplete({
        systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
        maxTokens: 2048,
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

    const initialDeck: Deck = {
      id: deckId,
      title: outline.title,
      subtitle: outline.subtitle,
      scenario: req.scenario,
      language: req.language,
      density: req.density,
      themeId: req.themeId,
      customTheme: req.customTheme,
      slides: [
        {
          id: "slide-1",
          layout: "cover",
          title: outline.title,
          subtitle: outline.subtitle,
          speakerNotes: "",
          citationIds: [],
        },
      ],
      sources,
      annotations: [],
      createdAt: now,
      updatedAt: now,
    };

    setPendingOutline(null);
    store.openDeck(initialDeck, { skipPersist: true });

    try {
      const { systemPrompt, userPrompt } = buildDeckStreamPrompt(outline, sources, {
        density: req.density,
        language: req.language,
        scenario: req.scenario,
      });

      const res = await host.llmStream(
        {
          systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
          maxTokens: 12000,
          temperature: 0.4,
        },
        (token) => {
          const fresh = parser.push(token);
          if (fresh.length > 0) {
            streamedSlides.push(...fresh);
            store.mutateDeck((prev) => ({ ...prev, slides: [...streamedSlides] }), {
              recordUndo: false,
            });
          }
        },
      );

      const { slides: finalSlides } = parser.finish();
      if (finalSlides.length > 0) {
        store.mutateDeck((prev) => ({ ...prev, slides: finalSlides }), {
          recordUndo: false,
        });
      }
      store.recordCu({
        action: "Step 2: Full Deck",
        model: res.model,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        cu: res.quotaConsumed,
      });
      if (res.stopReason === "maxTokens" && finalSlides.length < outline.slides.length) {
        setTruncatedOutline({ outline, sources });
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
    const completedIndices = store.deck.slides.map((_, i) => i + 1);
    const parser = createSlideStreamParser();
    const existing = [...store.deck.slides];
    try {
      const { systemPrompt, userPrompt } = buildContinuePrompt(
        truncatedOutline.outline,
        completedIndices,
        truncatedOutline.sources,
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
            store.mutateDeck((prev) => ({ ...prev, slides: [...existing] }), {
              recordUndo: false,
            });
          }
        },
      );
      const { slides: extra } = parser.finish();
      store.mutateDeck(
        (prev) => ({ ...prev, slides: [...prev.slides.slice(0, completedIndices.length), ...extra] }),
        { recordUndo: false },
      );
      store.recordCu({
        action: "Continue Slides",
        model: res.model,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        cu: res.quotaConsumed,
      });
      setTruncatedOutline(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGenerating(false);
    }
  };

  const activeDeck = store.deck;
  const activeTheme = activeDeck
    ? getThemeById(activeDeck.themeId, activeDeck.customTheme)
    : getThemeById("swiss-editorial");
  const activeSlide = activeDeck?.slides[store.activeSlideIndex] ?? activeDeck?.slides[0];

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Non-destructive host handoff banner */}
      {handoffBanner?.topic && (
        <div
          className="flex items-center justify-between gap-3 border-b px-4 py-2 text-xs"
          style={{
            background: "var(--brand-soft)",
            borderColor: "var(--border-strong)",
          }}
        >
          <span>
            {t.handoffBanner} <strong>{String(handoffBanner.topic)}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPrefillTopic(String(handoffBanner.topic ?? ""));
                setHandoffBanner(null);
                setPendingOutline(null);
                store.setDeckState(null);
              }}
              className="cursor-pointer rounded px-2.5 py-1 font-semibold text-white"
              style={{ background: "var(--brand)" }}
            >
              {t.handoffStartNew}
            </button>
            <button
              type="button"
              onClick={() => setHandoffBanner(null)}
              className="cursor-pointer rounded border px-2.5 py-1"
              style={{ borderColor: "var(--border-strong)" }}
            >
              {t.dismiss}
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-auto">
        {!activeDeck && !pendingOutline && (
          <CreationHub
            locale={locale}
            initialTopic={prefillTopic}
            recentDecks={store.recentDecks}
            remainingCu={store.remainingCu}
            totalSessionCu={store.totalSessionCu}
            isGenerating={isGenerating}
            errorMessage={errorMessage}
            onLoadDemo={handleLoadDemo}
            onGenerateOutline={handleGenerateOutline}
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
            onChange={(next) => setPendingOutline({ ...pendingOutline, outline: next })}
            onBack={() => setPendingOutline(null)}
            onConfirm={handleConfirmOutline}
          />
        )}

        {activeDeck && activeSlide && (
          <div className="mx-auto max-w-4xl p-6">
            {truncatedOutline && (
              <div className="mb-3 flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
                <span>Stream stopped early at maxTokens.</span>
                <button
                  type="button"
                  onClick={handleContinueRemaining}
                  className="rounded px-3 py-1 font-semibold text-white"
                  style={{ background: "var(--brand)" }}
                >
                  {t.continueRemaining}
                </button>
              </div>
            )}
            <SlideCanvas
              slide={activeSlide}
              theme={activeTheme}
              density={activeDeck.density}
              slideNumber={store.activeSlideIndex + 1}
              sources={activeDeck.sources}
              imageUrl={store.imagePreviewUrls[activeSlide.id]}
              onSlideChange={(updater) => store.updateSlide(activeSlide.id, updater)}
            />
          </div>
        )}
      </div>
    </div>
  );
};
