import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  FileText,
  LayoutGrid,
  Maximize2,
  Square,
  Volume2,
  X,
} from "lucide-react";
import {
  estimateSpeakingSeconds,
  type Deck,
  type ThemeConfig,
} from "../../domain/schema/deck";
import type { UiLocale } from "../i18n/strings";
import { SlideCanvas } from "./SlideCanvas";

interface PresenterViewProps {
  locale?: UiLocale;
  deck: Deck;
  theme: ThemeConfig;
  initialIndex: number;
  imagePreviewUrls: Record<string, string>;
  elementImageUrls?: Record<string, string>;
  onSpeakNotes?: (text: string) => Promise<string>;
  onClose: () => void;
}

export const PresenterView: React.FC<PresenterViewProps> = ({
  locale = "zh-CN",
  deck,
  theme,
  initialIndex,
  imagePreviewUrls,
  elementImageUrls = {},
  onSpeakNotes,
  onClose,
}) => {
  const isEn = locale === "en";
  const [index, setIndex] = useState(initialIndex);
  const [showNotes, setShowNotes] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [laserOn, setLaserOn] = useState(false);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [speakingState, setSpeakingState] = useState<"idle" | "loading" | "playing">("idle");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const timing = useMemo(() => estimateSpeakingSeconds(deck.slides), [deck.slides]);

  useEffect(() => {
    const el = containerRef.current;
    if (el && typeof el.requestFullscreen === "function") {
      el.requestFullscreen().catch(() => {});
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
      audioRef.current?.pause();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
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

  // Stop previous slide's narration when navigating to another slide
  useEffect(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingState("idle");
  }, [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        setShowGrid(false);
        setIndex((i) => Math.min(deck.slides.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setShowGrid(false);
        setIndex((i) => Math.max(0, i - 1));
      } else if (e.key.toLowerCase() === "l") {
        setLaserOn((v) => !v);
      } else if (e.key.toLowerCase() === "g") {
        setShowGrid((v) => !v);
      } else if (e.key === "Escape") {
        if (showGrid) setShowGrid(false);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deck.slides.length, onClose, showGrid]);

  const slide = deck.slides[index] ?? deck.slides[0];
  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const secs = String(elapsedSec % 60).padStart(2, "0");
  const progressPct = ((index + 1) / Math.max(1, deck.slides.length)) * 100;

  const toggleSpeak = async () => {
    if (speakingState !== "idle") {
      audioRef.current?.pause();
      audioRef.current = null;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      setSpeakingState("idle");
      return;
    }
    const text = (slide.speakerNotes || slide.title || "").trim();
    if (!text) return;
    if (onSpeakNotes) {
      setSpeakingState("loading");
      try {
        const url = await onSpeakNotes(text);
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => setSpeakingState("idle");
        audio.onerror = () => setSpeakingState("idle");
        setSpeakingState("playing");
        await audio.play();
        return;
      } catch {
        // fall back to local browser speech
      }
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = isEn ? "en-US" : "zh-CN";
      utter.onend = () => setSpeakingState("idle");
      utter.onerror = () => setSpeakingState("idle");
      setSpeakingState("playing");
      window.speechSynthesis.speak(utter);
    } else {
      setSpeakingState("idle");
    }
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col bg-[#090C11] text-white select-none"
    >
      {/* Top Progress Hairline */}
      <div className="h-[2.5px] w-full bg-white/10">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${progressPct}%`, background: "#2e7def" }}
        />
      </div>

      {/* Stage Control Bar */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-2.5 text-xs">
        <div className="flex items-center gap-3">
          <span className="max-w-[260px] truncate font-semibold">{deck.title}</span>
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[11px]">
            {index + 1} / {deck.slides.length}
          </span>
          <span className="font-mono text-white/65">
            {mins}:{secs}
            <span className="ml-1.5 text-white/35">
              / ~{Math.max(1, Math.round(timing.total / 60))}m
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLaserOn((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 transition"
            style={{
              background: laserOn ? "#ef4444" : "rgba(255,255,255,0.1)",
              color: "#ffffff",
            }}
            title={isEn ? "Laser Pointer (L)" : "激光笔 (快捷键 L)"}
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>{isEn ? "Laser (L)" : "激光笔"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 transition"
            style={{
              background: showGrid ? "#2e7def" : "rgba(255,255,255,0.1)",
              color: "#ffffff",
            }}
            title={isEn ? "Overview Grid (G)" : "总览跳转 (快捷键 G)"}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>{isEn ? "Grid (G)" : "总览"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 hover:bg-white/20"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{isEn ? "Notes" : "备注"}</span>
          </button>

          <button
            type="button"
            onClick={() => containerRef.current?.requestFullscreen?.().catch(() => {})}
            className="inline-flex cursor-pointer items-center rounded-full bg-white/10 p-1.5 hover:bg-white/20"
            title="Fullscreen"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/10 px-3 py-1 hover:bg-white/20"
          >
            <X className="h-3.5 w-3.5" />
            <span>ESC</span>
          </button>
        </div>
      </div>

      {/* Main Stage (with Laser Pointer Overlay & Optional Jump Grid) */}
      <div className="relative flex flex-1 items-center justify-center gap-4 overflow-hidden p-6">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          className="cursor-pointer rounded-full bg-white/10 p-2.5 transition hover:bg-white/20 disabled:opacity-20"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <div
          ref={stageRef}
          onMouseMove={(e) => {
            if (!laserOn || !stageRef.current) return;
            const rect = stageRef.current.getBoundingClientRect();
            setLaserPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
          }}
          onMouseLeave={() => setLaserPos(null)}
          className="relative w-full max-w-5xl"
          style={{ cursor: laserOn ? "none" : "default" }}
        >
          <div
            key={`${slide.id}-${index}-${slide.transition ?? "none"}`}
            className={
              slide.transition === "fade"
                ? "pd-trans-fade"
                : slide.transition === "slide"
                  ? "pd-trans-slide"
                  : slide.transition === "zoom"
                    ? "pd-trans-zoom"
                    : slide.transition === "lift"
                      ? "pd-trans-lift"
                      : "pd-trans-none"
            }
          >
            <SlideCanvas
              slide={slide}
              theme={theme}
              density={deck.density}
              aspectRatio={deck.aspectRatio}
              fontPreset={deck.fontPreset}
              slideNumber={index + 1}
              sources={deck.sources}
              imageUrl={imagePreviewUrls[slide.id]}
              elementImageUrls={elementImageUrls}
              interactive={false}
            />
          </div>

          {/* Glowing Laser Pointer */}
          {laserOn && laserPos && (
            <span
              className="pointer-events-none absolute z-30 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                left: laserPos.x,
                top: laserPos.y,
                background: "#ef4444",
                boxShadow: "0 0 10px 4px rgba(239, 68, 68, 0.72), 0 0 24px 8px rgba(239, 68, 68, 0.35)",
              }}
            />
          )}
        </div>

        <button
          type="button"
          disabled={index === deck.slides.length - 1}
          onClick={() => setIndex((i) => Math.min(deck.slides.length - 1, i + 1))}
          className="cursor-pointer rounded-full bg-white/10 p-2.5 transition hover:bg-white/20 disabled:opacity-20"
        >
          <ChevronRight className="h-5 w-5" />
        </button>

        {/* Instant Q&A Jump Overview Grid (G key) */}
        {showGrid && (
          <div className="absolute inset-0 z-40 overflow-y-auto bg-[#090C11]/95 p-8 backdrop-blur-md">
            <div className="mx-auto max-w-6xl">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm font-semibold">
                  {isEn ? "Jump to Any Slide (Press G to close)" : "快速跳转任意页面（按 G 关闭）"}
                </span>
                <button
                  type="button"
                  onClick={() => setShowGrid(false)}
                  className="cursor-pointer rounded-full bg-white/10 px-3 py-1 text-xs hover:bg-white/20"
                >
                  {isEn ? "Close" : "关闭"}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {deck.slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setIndex(idx);
                      setShowGrid(false);
                    }}
                    className="group flex cursor-pointer flex-col gap-1.5 rounded-2xl border p-2 text-left transition"
                    style={{
                      background: "rgba(255,255,255,0.04)",
                      borderColor: idx === index ? "#2e7def" : "rgba(255,255,255,0.12)",
                    }}
                  >
                    <div className="pointer-events-none overflow-hidden rounded-lg">
                      <SlideCanvas
                        slide={s}
                        theme={theme}
                        density={deck.density}
                        aspectRatio={deck.aspectRatio}
                        fontPreset={deck.fontPreset}
                        slideNumber={idx + 1}
                        imageUrl={imagePreviewUrls[s.id]}
                        elementImageUrls={elementImageUrls}
                        interactive={false}
                      />
                    </div>
                    <span className="truncate px-1 text-[11.5px] text-white/80">
                      {String(idx + 1).padStart(2, "0")} · {s.title}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Speaker Notes + Voice Rehearsal Bar */}
      {showNotes && (
        <div className="flex items-start justify-between gap-4 border-t border-white/10 bg-black/55 px-6 py-3 text-xs leading-relaxed text-white/85">
          <div className="max-h-24 flex-1 overflow-y-auto whitespace-pre-wrap">
            {slide.speakerNotes || (isEn ? "(No speaker notes for this slide)" : "（本页暂无演讲备注）")}
          </div>
          <button
            type="button"
            onClick={() => void toggleSpeak()}
            disabled={speakingState === "loading"}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11.5px] hover:bg-white/20"
          >
            {speakingState === "playing" ? (
              <Square className="h-3 w-3 fill-current" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
            <span>
              {speakingState === "playing"
                ? isEn
                  ? "Stop"
                  : "停止"
                : isEn
                  ? "Read Notes"
                  : "试听本页"}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
