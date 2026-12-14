import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Maximize2, X } from "lucide-react";
import type { Deck, ThemeConfig } from "../../domain/schema/deck";
import { SlideCanvas } from "./SlideCanvas";

interface PresenterViewProps {
  deck: Deck;
  theme: ThemeConfig;
  initialIndex: number;
  imagePreviewUrls: Record<string, string>;
  onClose: () => void;
}

export const PresenterView: React.FC<PresenterViewProps> = ({
  deck,
  theme,
  initialIndex,
  imagePreviewUrls,
  onClose,
}) => {
  const [index, setIndex] = useState(initialIndex);
  const [showNotes, setShowNotes] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (el && typeof el.requestFullscreen === "function") {
      el.requestFullscreen().catch(() => {
        // Graceful fallback to in-window theater mode if fullscreen blocked
      });
    }
    let wakeSentinel: { release?: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
    };
    nav.wakeLock
      ?.request("screen")
      .then((s) => {
        wakeSentinel = s;
      })
      .catch(() => {});

    return () => {
      wakeSentinel?.release?.().catch(() => {});
      if (document.fullscreenElement && typeof document.exitFullscreen === "function") {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        setIndex((i) => Math.min(deck.slides.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deck.slides.length, onClose]);

  const slide = deck.slides[index] ?? deck.slides[0];
  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const secs = String(elapsedSec % 60).padStart(2, "0");

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col bg-[#0A0D12] text-white"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-2.5 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-semibold">{deck.title}</span>
          <span className="rounded bg-white/10 px-2 py-0.5 font-mono">
            {index + 1} / {deck.slides.length}
          </span>
          <span className="font-mono text-white/60">
            {mins}:{secs}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-white/10 px-2.5 py-1 hover:bg-white/20"
          >
            <FileText className="h-3.5 w-3.5" />
            Notes
          </button>
          <button
            type="button"
            onClick={() => containerRef.current?.requestFullscreen?.().catch(() => {})}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-white/10 px-2.5 py-1 hover:bg-white/20"
            title="Fullscreen"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-white/10 px-2.5 py-1 hover:bg-white/20"
          >
            <X className="h-3.5 w-3.5" />
            ESC
          </button>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center gap-4 overflow-hidden p-6">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          className="cursor-pointer rounded-full bg-white/10 p-2.5 hover:bg-white/20 disabled:opacity-20"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <div className="w-full max-w-5xl">
          <SlideCanvas
            slide={slide}
            theme={theme}
            density={deck.density}
            aspectRatio={deck.aspectRatio}
            slideNumber={index + 1}
            sources={deck.sources}
            imageUrl={imagePreviewUrls[slide.id]}
            interactive={false}
          />
        </div>

        <button
          type="button"
          disabled={index === deck.slides.length - 1}
          onClick={() => setIndex((i) => Math.min(deck.slides.length - 1, i + 1))}
          className="cursor-pointer rounded-full bg-white/10 p-2.5 hover:bg-white/20 disabled:opacity-20"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {showNotes && (
        <div className="border-t border-white/10 bg-black/50 px-6 py-3 text-xs leading-relaxed text-white/80">
          {slide.speakerNotes || "(No speaker notes for this slide)"}
        </div>
      )}
    </div>
  );
};
