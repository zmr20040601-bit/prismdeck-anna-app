import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Globe, RefreshCw, Trash2, X } from "lucide-react";
import type { ShareRecord } from "../../domain/schema/deck";
import type { CorsBlockedSlide } from "../../adapters/pptxExporter";
import type { UiLocale } from "../i18n/strings";
import { CirArrowUpRight } from "./CirrusPrimitives";

interface ShareModalProps {
  locale: UiLocale;
  share?: ShareRecord;
  busy: boolean;
  error: string | null;
  corsBlocked: CorsBlockedSlide[];
  onPublish: (republish: boolean) => void;
  onRevoke: () => void;
  onImportCorsImages: (slides: CorsBlockedSlide[]) => void;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  locale,
  share,
  busy,
  error,
  corsBlocked,
  onPublish,
  onRevoke,
  onImportCorsImages,
  onClose,
}) => {
  const isEn = locale === "en";
  const [copyState, setCopyState] = useState<"idle" | "copied" | "select">("idle");
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copyUrl = async () => {
    if (!share?.url) return;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(share.url);
        ok = true;
      }
    } catch {
      // Fallback to DOM selection copy for sandboxed iframes
    }
    if (!ok) {
      try {
        const input = urlInputRef.current;
        if (input) {
          input.focus();
          input.select();
          input.setSelectionRange(0, share.url.length);
          ok = document.execCommand("copy");
        } else {
          const ta = document.createElement("textarea");
          ta.value = share.url;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          ok = document.execCommand("copy");
          document.body.removeChild(ta);
        }
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopyState("copied");
      window.setTimeout(() => setCopyState("idle"), 1800);
    } else {
      urlInputRef.current?.focus();
      urlInputRef.current?.select();
      setCopyState("select");
      window.setTimeout(() => setCopyState("idle"), 3000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-[22px] border"
        style={{
          background: "var(--surface-1)",
          borderColor: "var(--border-subtle)",
          boxShadow: "var(--shadow-composer)",
        }}
      >
        <div
          className="flex items-center justify-between border-b px-6 py-4"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
            <Globe className="h-4 w-4" style={{ color: "var(--signal)" }} />
            <span>{isEn ? "Share Presentation Link" : "公开分享演示链接"}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full p-1.5 opacity-65 transition hover:bg-black/5 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-6 text-xs">
          <p className="m-0 text-[13px] leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
            {isEn
              ? "Publish a clean web link anyone can view in fullscreen or mobile reading mode — no account required. Update or revoke anytime."
              : "生成一个可直接访问的在线演示链接，无需登录即可在电脑全屏翻页或手机流畅浏览，支持随时更新或撤销。"}
          </p>

          {share ? (
            <div
              className="flex flex-col gap-3 rounded-2xl border p-4"
              style={{ background: "var(--surface-0)", borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: "var(--ok)" }}>
                  <span className="h-2 w-2 rounded-full" style={{ background: "var(--ok)" }} />
                  {isEn ? `Live · v${share.version}` : `已发布 · 第 ${share.version} 版`}
                </span>
                <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  {new Date(share.publishedAt).toLocaleString()}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={urlInputRef}
                  readOnly
                  value={share.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 rounded-full border px-3.5 py-2 font-mono text-[11.5px] outline-none focus:border-[var(--signal)]"
                  style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                />
                <button
                  type="button"
                  onClick={() => void copyUrl()}
                  className="cir-btn-ghost"
                  style={{
                    height: 34,
                    padding: "0 12px",
                    ...(copyState === "copied"
                      ? { borderColor: "var(--ok)", color: "var(--ok)" }
                      : {}),
                  }}
                >
                  {copyState === "copied" ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {copyState === "copied"
                      ? isEn
                        ? "Copied"
                        : "已复制"
                      : copyState === "select"
                        ? isEn
                          ? "Press ⌘C"
                          : "请按 ⌘C"
                        : isEn
                          ? "Copy"
                          : "复制"}
                  </span>
                </button>
                <a
                  href={share.url}
                  target="_blank"
                  rel="noreferrer"
                  className="cir-btn-ghost"
                  style={{ height: 34, width: 34, padding: 0 }}
                  title={isEn ? "Open link" : "新窗口打开"}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onPublish(true)}
                  className="cir-btn cir-btn-sm"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{isEn ? "Update Link Content" : "更新内容（原链接不变）"}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRevoke}
                  className="cir-btn-ghost"
                  style={{ height: 34, color: "var(--danger)", borderColor: "var(--danger)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isEn ? "Revoke" : "撤销分享"}</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => onPublish(false)}
              className="cir-btn w-full"
            >
              <span>
                {busy
                  ? isEn
                    ? "Publishing…"
                    : "正在发布…"
                  : isEn
                    ? "Create Public Share Link"
                    : "立即生成公开分享链接"}
              </span>
              <CirArrowUpRight />
            </button>
          )}

          {corsBlocked.length > 0 && (
            <div
              className="rounded-2xl border p-3.5 text-xs"
              style={{ borderColor: "var(--warn)", background: "var(--surface-0)" }}
            >
              <div className="font-semibold" style={{ color: "var(--warn)" }}>
                {isEn
                  ? `${corsBlocked.length} external image(s) restricted by source host`
                  : `有 ${corsBlocked.length} 张外链图片受原网站防盗链限制未能离线打包`}
              </div>
              <button
                type="button"
                onClick={() => onImportCorsImages(corsBlocked)}
                className="cir-btn cir-btn-sm mt-2.5"
              >
                <span>{isEn ? "Save & Embed Images" : "一键转存图片"}</span>
              </button>
            </div>
          )}

          {error && (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-xs"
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
