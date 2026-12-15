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

export function imageRefKey(slideId: string, img?: SlideImageRef): string {
  if (!img) return "";
  return `${slideId}:${img.apsPath ?? img.r2Key ?? img.url ?? ""}`;
}

export function useDeckStore(host: HostPort | null) {
  const [recentDecks, setRecentDecks] = useState<DeckMeta[]>([]);
  const [deck, setDeckState] = useState<Deck | null>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [undoStack, setUndoStack] = useState<Deck[]>([]);
  const [redoStack, setRedoStack] = useState<Deck[]>([]);
  const [ledger, setLedger] = useState<CuLedgerEntry[]>([]);
  const [remainingCu, setRemainingCu] = useState<number | null>(null);
  const [imageModels, setImageModels] = useState<ImageCatalogModel[]>([]);
  const [imagePreviewCache, setImagePreviewCache] = useState<Record<string, string>>({});
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deckRef = useRef<Deck | null>(null);
  deckRef.current = deck;
  const recentDecksRef = useRef<DeckMeta[]>([]);
  recentDecksRef.current = recentDecks;
  const resolvingKeysRef = useRef<Set<string>>(new Set());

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
        const nextIndex = [
          meta,
          ...recentDecksRef.current.filter((d) => d.id !== target.id),
        ].slice(0, 30);
        setRecentDecks(nextIndex);
        await host.storageSet(INDEX_KEY, nextIndex);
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
      const nextIndex = recentDecksRef.current.filter((d) => d.id !== id);
      setRecentDecks(nextIndex);
      await host.storageSet(INDEX_KEY, nextIndex);
      if (deck?.id === id) {
        setDeckState(null);
      }
    },
    [host, deck?.id],
  );

  const mutateDeck = useCallback(
    (updater: (prev: Deck) => Deck, opts?: { recordUndo?: boolean }) => {
      const current = deckRef.current;
      if (!current) return;
      if (opts?.recordUndo !== false) {
        setUndoStack((u) => [...u.slice(-29), current]);
        setRedoStack([]);
      }
      const updated: Deck = {
        ...updater(current),
        updatedAt: new Date().toISOString(),
      };
      deckRef.current = updated;
      setDeckState(updated);
      setActiveSlideIndex((idx) => Math.min(idx, Math.max(0, updated.slides.length - 1)));
      scheduleSave(updated);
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
    if (undoStack.length === 0 || !deck) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, deck]);
    setDeckState(prev);
    setActiveSlideIndex((idx) => Math.min(idx, Math.max(0, prev.slides.length - 1)));
    scheduleSave(prev);
  }, [undoStack, deck, scheduleSave]);

  const redo = useCallback(() => {
    if (redoStack.length === 0 || !deck) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, deck]);
    setDeckState(next);
    setActiveSlideIndex((idx) => Math.min(idx, Math.max(0, next.slides.length - 1)));
    scheduleSave(next);
  }, [redoStack, deck, scheduleSave]);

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

  // Lazily resolve presigned image URLs for both slide.image and inserted element.image refs
  useEffect(() => {
    if (!host || !deck) return;
    let cancelled = false;
    const resolveRef = async (ownerId: string, img?: SlideImageRef) => {
      if (!img) return;
      const key = imageRefKey(ownerId, img);
      if (!key || imagePreviewCache[key] || resolvingKeysRef.current.has(key)) return;
      resolvingKeysRef.current.add(key);
      try {
        const url = await host.resolveImagePreviewUrl(img);
        if (!cancelled && url) {
          setImagePreviewCache((prev) => ({ ...prev, [key]: url }));
        }
      } finally {
        resolvingKeysRef.current.delete(key);
      }
    };
    const resolveAll = async () => {
      for (const slide of deck.slides) {
        await resolveRef(slide.id, slide.image);
        for (const el of slide.elements ?? []) {
          if (el.kind === "image" && el.image) {
            await resolveRef(el.id, el.image);
          }
        }
      }
    };
    void resolveAll();
    return () => {
      cancelled = true;
    };
  }, [host, deck, imagePreviewCache]);

  const setSlidePreviewUrl = useCallback((ownerId: string, img: SlideImageRef, url: string) => {
    const key = imageRefKey(ownerId, img);
    if (key) {
      setImagePreviewCache((prev) => ({ ...prev, [key]: url }));
    }
  }, []);

  // Derive active per-slide & per-element maps strictly from current image refs
  const imagePreviewUrls: Record<string, string> = {};
  const elementImageUrls: Record<string, string> = {};
  if (deck) {
    for (const slide of deck.slides) {
      if (slide.image) {
        const key = imageRefKey(slide.id, slide.image);
        if (imagePreviewCache[key]) imagePreviewUrls[slide.id] = imagePreviewCache[key];
      }
      for (const el of slide.elements ?? []) {
        if (el.kind === "image" && el.image) {
          const key = imageRefKey(el.id, el.image);
          if (imagePreviewCache[key]) elementImageUrls[el.id] = imagePreviewCache[key];
        }
      }
    }
  }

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
    elementImageUrls,
    setSlidePreviewUrl,
    saveStatus,
  };
}
