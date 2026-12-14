import React, { useState } from "react";
import { Check, Copy, ExternalLink, Globe, RefreshCw, Trash2, X } from "lucide-react";
import type { ShareRecord } from "../../domain/schema/deck";
import type { CorsBlockedSlide } from "../../adapters/pptxExporter";
import type { UiLocale } from "../i18n/strings";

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
  const [copied, setCopied] = useState(false);

  const copyUrl = async () => {
    if (!share?.url) return;
    try {
      await navigator.clipboard.writeText(share.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl"
        style={{ background: "var(--surface-1)", borderColor: "var(--border-strong)" }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <Globe className="h-4 w-4" style={{ color: "var(--brand)" }} />
            <span>
              {locale === "en"
                ? "Public Interactive Web Deck (anna.share.publish)"
                : "公开在线演示链接（anna.share.publish）"}
            </span>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded p-1">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-5 text-xs">
          <p className="m-0 leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
            {locale === "en"
              ? "Publishes a self-contained HTML presentation snapshot hosted on Anna (0 CU). Anyone with the URL can view slides in desktop fullscreen or mobile reading mode with no login."
              : "一键将当前文稿发布为 Anna 托管的独立交互式在线演示页（0 CU）。任何人拿到链接即可免登录在电脑翻页或手机竖排阅读，随时可更新版本或撤销。"}
          </p>

          {share ? (
            <div
              className="flex flex-col gap-2.5 rounded-xl border p-3.5"
              style={{ background: "var(--surface-0)", borderColor: "var(--border-strong)" }}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold" style={{ color: "var(--ok)" }}>
                  ● Live · v{share.version}
                </span>
                <span className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  {new Date(share.publishedAt).toLocaleString()}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={share.url}
                  className="flex-1 rounded-lg border px-2.5 py-1.5 font-mono text-[11px]"
                  style={{ background: "var(--surface-1)", borderColor: "var(--border-subtle)" }}
                />
                <button
                  type="button"
                  onClick={() => void copyUrl()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium"
                  style={{ borderColor: "var(--border-strong)" }}
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <a
                  href={share.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center rounded-lg border p-1.5"
                  style={{ borderColor: "var(--border-strong)" }}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onPublish(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                  style={{ background: "var(--brand)" }}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {locale === "en" ? "Update Snapshot (Same URL)" : "更新内容（保持原链接）"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRevoke}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-3 py-1.5 font-medium"
                  style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {locale === "en" ? "Revoke Link" : "撤销分享"}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => onPublish(false)}
              className="cursor-pointer rounded-xl px-4 py-2.5 font-semibold text-white disabled:opacity-50"
              style={{ background: "var(--brand)" }}
            >
              {busy
                ? locale === "en"
                  ? "Publishing snapshot…"
                  : "正在打包并发布…"
                : locale === "en"
                  ? "Publish Public Share Link (0 CU)"
                  : "立即生成公开分享链接（0 CU）"}
            </button>
          )}

          {corsBlocked.length > 0 && (
            <div
              className="rounded-lg border p-3 text-xs"
              style={{ borderColor: "var(--warn)", background: "var(--surface-0)" }}
            >
              <div className="font-semibold" style={{ color: "var(--warn)" }}>
                {locale === "en"
                  ? `${corsBlocked.length} external image URL(s) blocked by third-party CORS`
                  : `有 ${corsBlocked.length} 张外部图片链接因第三方 CORS 限制未能打入离线包`}
              </div>
              <button
                type="button"
                onClick={() => onImportCorsImages(corsBlocked)}
                className="mt-2 cursor-pointer rounded-md px-3 py-1.5 font-semibold text-white"
                style={{ background: "var(--brand)" }}
              >
                {locale === "en"
                  ? `Host via anna.web.image_fetch (~${corsBlocked.length} CU)`
                  : `一键托管到 Anna 存储（约 ${corsBlocked.length} CU）`}
              </button>
            </div>
          )}

          {error && (
            <div
              className="rounded-lg border px-3 py-2 text-xs"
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
