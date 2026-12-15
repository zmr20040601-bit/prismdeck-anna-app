import { buildShareHtml } from "../domain/export/shareHtml";
import type { Deck, ThemeConfig } from "../domain/schema/deck";
import type { HostPort } from "../ports/hostPort";
import type { CorsBlockedSlide, ImageByteResolver } from "./pptxExporter";

function base64DataUriToBytes(dataUri: string): { bytes: Uint8Array; mime: string } | null {
  const m = dataUri.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return null;
  const mime = m[1];
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return { bytes, mime };
}

function renderCoverThumbnailPng(deck: Deck, theme: ThemeConfig): Uint8Array | null {
  if (typeof document === "undefined" || (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent))) {
    return null;
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, 1200, 630);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, 0, 32, 630);
    ctx.fillStyle = theme.ink;
    ctx.font = "bold 46px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(deck.title.slice(0, 34), 84, 240);
    ctx.fillStyle = theme.muted;
    ctx.font = "26px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText((deck.subtitle ?? "PrismDeck Presentation").slice(0, 56), 84, 310);
    ctx.fillStyle = theme.accent;
    ctx.font = "bold 22px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(`PrismDeck · ${deck.slides.length} slides`, 84, 540);

    const dataUrl = canvas.toDataURL("image/png");
    return base64DataUriToBytes(dataUrl)?.bytes ?? null;
  } catch {
    return null;
  }
}

export async function publishDeckShare(
  host: HostPort,
  deck: Deck,
  theme: ThemeConfig,
  opts?: { pubId?: string; imageResolver?: ImageByteResolver },
): Promise<{
  pubId: string;
  url: string;
  version: number;
  corsBlockedSlides: CorsBlockedSlide[];
}> {
  const corsBlockedSlides: CorsBlockedSlide[] = [];
  const resolvedImages: Record<string, string> = {};
  const extraPaths: string[] = [];
  const prefix = `shares/${deck.id}`;

  const uploadResolvedImage = async (
    ownerId: string,
    img: NonNullable<Deck["slides"][number]["image"]>,
    slideIdx: number,
    suffix: string,
  ) => {
    if (!opts?.imageResolver) return;
    try {
      const res = await opts.imageResolver(img, slideIdx);
      if (res) {
        const decoded = base64DataUriToBytes(res.dataUri);
        if (decoded) {
          const ext = decoded.mime.includes("jpeg")
            ? "jpg"
            : decoded.mime.includes("webp")
              ? "webp"
              : "png";
          const relName = `img-${suffix}.${ext}`;
          const apsPath = `${prefix}/${relName}`;
          await host.uploadFileBytes(apsPath, decoded.bytes, decoded.mime);
          extraPaths.push(apsPath);
          resolvedImages[ownerId] = `./${relName}`;
        }
      }
    } catch {
      if (img.url) {
        corsBlockedSlides.push({ slideIndex: slideIdx, url: img.url });
      }
    }
  };

  for (let idx = 0; idx < deck.slides.length; idx++) {
    const slide = deck.slides[idx];
    if (slide.image) {
      await uploadResolvedImage(slide.id, slide.image, idx, `${idx + 1}`);
    }
    const elements = slide.elements ?? [];
    for (let ei = 0; ei < elements.length; ei++) {
      const el = elements[ei];
      if (el.kind === "image" && el.image) {
        await uploadResolvedImage(el.id, el.image, idx, `${idx + 1}-el-${ei + 1}`);
      }
    }
  }

  const html = buildShareHtml(deck, theme, resolvedImages);
  const entryPath = `${prefix}/index.html`;
  await host.uploadFileBytes(entryPath, new TextEncoder().encode(html), "text/html");

  const paths = [entryPath, ...extraPaths];
  let thumbnailPath: string | undefined;
  const thumbBytes = renderCoverThumbnailPng(deck, theme);
  if (thumbBytes) {
    thumbnailPath = `${prefix}/og.png`;
    await host.uploadFileBytes(thumbnailPath, thumbBytes, "image/png");
    paths.push(thumbnailPath);
  }

  const safeTitle = (deck.title.trim() || "PrismDeck Presentation").slice(0, 200);
  const safeDesc = (
    deck.subtitle?.trim() || `${deck.slides.length}-slide presentation built with PrismDeck`
  ).slice(0, 500);

  const pub = await host.sharePublish({
    paths,
    entry: entryPath,
    title: safeTitle,
    description: safeDesc,
    thumbnailPath,
    pubId: opts?.pubId,
  });

  return {
    pubId: pub.pubId,
    url: pub.url,
    version: pub.version,
    corsBlockedSlides,
  };
}
