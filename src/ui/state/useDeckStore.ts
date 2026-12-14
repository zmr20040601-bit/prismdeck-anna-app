import { useCallback, useEffect, useRef, useState } from "react";
import {
  createId,
  validateDeck,
  type CuLedgerEntry,
  type Deck,
  type DeckMeta,
  type SlideAST,
  type SlideImageRef,
} from "../../domain/schema/deck";
import type { HostPort, ImageCatalogModel } from "../../ports/hostPort";

const INDEX_KEY = "decks/index";
const deckKey = (id: string) => `decks/${id}`;

export function useDeckStore(host: HostPort | null) {
  const [recentDecks, setRecentDecks] = useState<DeckMeta[]>([]);
  const [deck, setDeckState] = useState<Deck | null>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [undoStack, setUndoStack] = useState<Deck[]>([]);
  const [redoStack, setRedoStack] = useState<Deck[]>([]);
  const [ledger, setLedger] = useState<CuLedgerEntry[]>([]);
  const [remainingCu, setRemainingCu] = useState<number | null>(null);
  const [imageModels, setImageModels] = useState<ImageCatalogModel[]>([]);
  const [imagePreviewUrls, setImagePreviewUrls] = useState<Record<string, string>>({});
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadCatalogAndDecks = useCallback(async () => {
    if (!host) return;
    try {
      const idx = await host.storageGet<DeckMeta[]>(INDEX_KEY);
      if (Array.isArray(idx)) setRecentDecks(idx);
    } catch {
      // ignore empty index
    }
    try {
      const cat = await host.getImageCatalog();
      setImageModels(cat.models);
      setRemainingCu(cat.remainingCu);
    } catch {
      // ignore catalog unavailability in offline dev
    }
  }, [host]);

  useEffect(() => {
    void loadCatalogAndDecks();
  }, [loadCatalogAndDecks]);

  const persistDeckNow = useCallback(
    async (target: Deck) => {
      if (!host) return;
      setSaveStatus("saving");
      try {
        await host.storageSet(deckKey(target.id), target);
        const meta: DeckMeta = {
          id: target.id,
          title: target.title,
          subtitle: target.subtitle,
          updatedAt: target.updatedAt,
          slideCount: target.slides.length,
          themeId: target.themeId,
          scenario: target.scenario,
        };
        setRecentDecks((prev) => {
          const next = [meta, ...prev.filter((d) => d.id !== target.id)].slice(0, 30);
          void host.storageSet(INDEX_KEY, next);
          return next;
        });
        setSaveStatus("saved");
      } catch {
        setSaveStatus("error");
      }
    },
    [host],
  );

  const scheduleSave = useCallback(
    (target: Deck) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        void persistDeckNow(target);
      }, 450);
    },
    [persistDeckNow],
  );

  const openDeck = useCallback(
    (next: Deck, opts?: { skipPersist?: boolean }) => {
      setDeckState(next);
      setActiveSlideIndex(0);
      setUndoStack([]);
      setRedoStack([]);
      if (host) {
        void host.setWindowTitle(`PrismDeck · ${next.title}`);
      }
      if (!opts?.skipPersist) {
        scheduleSave(next);
      }
    },
    [host, scheduleSave],
  );

  const openDeckById = useCallback(
    async (id: string) => {
      if (!host) return;
      const loaded = await host.storageGet<Deck>(deckKey(id));
      if (loaded) {
        openDeck(validateDeck(loaded), { skipPersist: true });
      }
    },
    [host, openDeck],
  );

  const deleteDeckById = useCallback(
    async (id: string) => {
      if (!host) return;
      await host.storageDelete(deckKey(id));
      setRecentDecks((prev) => {
        const next = prev.filter((d) => d.id !== id);
        void host.storageSet(INDEX_KEY, next);
        return next;
      });
      if (deck?.id === id) {
        setDeckState(null);
      }
    },
    [host, deck?.id],
  );

  const mutateDeck = useCallback(
    (updater: (prev: Deck) => Deck, opts?: { recordUndo?: boolean }) => {
      setDeckState((prev) => {
        if (!prev) return prev;
        if (opts?.recordUndo !== false) {
          setUndoStack((u) => [...u.slice(-29), prev]);
          setRedoStack([]);
        }
        const updated: Deck = {
          ...updater(prev),
          updatedAt: new Date().toISOString(),
        };
        scheduleSave(updated);
        return updated;
      });
    },
    [scheduleSave],
  );

  const updateSlide = useCallback(
    (slideId: string, updater: (slide: SlideAST) => SlideAST) => {
      mutateDeck((prev) => ({
        ...prev,
        slides: prev.slides.map((s) => (s.id === slideId ? updater(s) : s)),
      }));
    },
    [mutateDeck],
  );

  const undo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0 || !deck) return u;
      const prev = u[u.length - 1];
      setRedoStack((r) => [...r, deck]);
      setDeckState(prev);
      scheduleSave(prev);
      return u.slice(0, -1);
    });
  }, [deck, scheduleSave]);

  const redo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0 || !deck) return r;
      const next = r[r.length - 1];
      setUndoStack((u) => [...u, deck]);
      setDeckState(next);
      scheduleSave(next);
      return r.slice(0, -1);
    });
  }, [deck, scheduleSave]);

  const recordCu = useCallback(
    (entry: Omit<CuLedgerEntry, "id" | "timestamp">) => {
      const full: CuLedgerEntry = {
        ...entry,
        id: createId("cu"),
        timestamp: new Date().toISOString(),
      };
      setLedger((prev) => [full, ...prev]);
      if (entry.cu > 0) {
        setRemainingCu((rem) => (rem !== null ? Math.max(0, Number((rem - entry.cu).toFixed(2))) : null));
      }
    },
    [],
  );

  // Lazily resolve presigned image URLs for slides with images
  useEffect(() => {
    if (!host || !deck) return;
    let cancelled = false;
    const resolveAll = async () => {
      for (const slide of deck.slides) {
        if (!slide.image) continue;
        const cacheKey = `${slide.id}:${slide.image.apsPath ?? slide.image.r2Key ?? slide.image.url ?? ""}`;
        if (imagePreviewUrls[cacheKey]) continue;
        const url = await host.resolveImagePreviewUrl(slide.image);
        if (!cancelled && url) {
          setImagePreviewUrls((prev) => ({ ...prev, [cacheKey]: url, [slide.id]: url }));
        }
      }
    };
    void resolveAll();
    return () => {
      cancelled = true;
    };
  }, [host, deck, imagePreviewUrls]);

  const setSlidePreviewUrl = useCallback((slideId: string, img: SlideImageRef, url: string) => {
    const cacheKey = `${slideId}:${img.apsPath ?? img.r2Key ?? img.url ?? ""}`;
    setImagePreviewUrls((prev) => ({ ...prev, [cacheKey]: url, [slideId]: url }));
  }, []);

  const totalSessionCu = Number(
    ledger.reduce((sum, item) => sum + item.cu, 0).toFixed(2),
  );

  return {
    recentDecks,
    deck,
    setDeckState,
    activeSlideIndex,
    setActiveSlideIndex,
    openDeck,
    openDeckById,
    deleteDeckById,
    mutateDeck,
    updateSlide,
    undo,
    redo,
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    ledger,
    totalSessionCu,
    remainingCu,
    imageModels,
    recordCu,
    imagePreviewUrls,
    setSlidePreviewUrl,
    saveStatus,
  };
}
