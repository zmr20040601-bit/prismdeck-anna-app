import {
  ALL_LAYOUTS,
  createId,
  isValidLayout,
  normalizeSlide,
  type ArtDirection,
  type AspectRatio,
  type CitationItem,
  type Deck,
  type DeckLanguage,
  type DeckOutline,
  type DensityMode,
  type FontPreset,
  type LayoutType,
  type ScenarioType,
  type SlideAnnotation,
  type SlideAST,
  type SlideTransition,
  type ThemeConfig,
} from "../schema/deck";
import { BUILT_IN_THEMES } from "../theme/themes";
import type { QaDefenseItem } from "../analysis/storyAnalysis";

export interface OutlinePromptInput {
  topic: string;
  slideCount: number;
  scenario: ScenarioType;
  density: DensityMode;
  language: DeckLanguage;
  sources: CitationItem[];
  freeformDesign?: boolean;
}

export interface DeckGenOptions {
  density: DensityMode;
  language: DeckLanguage;
  scenario: ScenarioType;
  aspectRatio?: AspectRatio;
}

function formatSourcesBlock(sources: CitationItem[]): string {
  if (sources.length === 0) return "None (use verified general knowledge; avoid fabricating precise statistics).";
  return sources
    .slice(0, 14)
    .map((s) => `[${s.id}] (${s.sourceType}: ${s.title}) ${s.excerpt.slice(0, 720)}`)
    .join("\n");
}

function langDirective(language: DeckLanguage): string {
  const clean = String(language ?? "auto").trim();
  if (!clean || clean === "auto") {
    return "Match the primary language of the user's topic/materials (Simplified Chinese or English).";
  }
  if (clean === "zh-CN") return "Write all slide content and speaker notes in natural Simplified Chinese.";
  if (clean === "en") return "Write all slide content and speaker notes in crisp, executive English.";
  return `Write all slide content and speaker notes in ${clean}.`;
}

function densityDirective(density: DensityMode): string {
  if (density === "big-bold") return "Big & Bold keynote density: ultra-concise titles (≤18 words / ≤26 CJK chars), ≤3 bullets per slide, ≤28 chars per bullet.";
  if (density === "reading") return "Reading density: structured analytical depth, 4–5 rich bullets or detailed metrics/tables.";
  return "Presenting density: scannable claim-first titles, 3–4 punchy bullets per slide (≤45 chars each), clean whitespace.";
}

export function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)\n?```$/);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function extractFirstJsonObject(raw: string): string {
  const cleaned = stripMarkdownFences(raw);
  const start = cleaned.indexOf("{");
  if (start < 0) return cleaned;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return cleaned.slice(start, i + 1);
    }
  }
  return cleaned.slice(start);
}

export function buildOutlinePrompt(input: OutlinePromptInput): {
  systemPrompt: string;
  userPrompt: string;
} {
  const artRules = input.freeformDesign
    ? [
        '5. You are ALSO the Art Director: invent an ORIGINAL "artDirection" tailored specifically to this topic/domain (do NOT default to generic corporate blue). Vary mood across topics (e.g. warm editorial paper + vermilion, deep obsidian + amber/lime keynote, architectural sand + forest green, gallery monochrome + cobalt, terracotta poster, nocturnal neon). Ensure strong readable contrast (>= 4.5:1) between ink and bg.',
      ]
    : [];

  const systemPrompt = [
    "You are PrismDeck's senior presentation strategist.",
    "Return ONLY valid minified JSON with no markdown fences and no commentary.",
    "Rules:",
    "1. Every content slide title MUST be a claim-first action takeaway (a defensible judgment), NEVER a generic label like 'Background', 'Overview', '背景', or '总结'.",
    `2. Choose varied layouts from: ${ALL_LAYOUTS.join(", ")}. Slide 1 MUST be 'cover'. Never repeat the exact same layout more than twice consecutively.`,
    "3. Use 'chart' or 'metrics' whenever quantitative comparisons exist.",
    "4. When sources are provided, attach matching citationIds (e.g. ['S1','W2']) and never invent numbers that contradict sources.",
    ...artRules,
    langDirective(input.language),
  ].join("\n");

  const schemaLine = input.freeformDesign
    ? 'Return JSON matching: {"title":"...","subtitle":"...","narrativeArc":"1-sentence story spine","artDirection":{"styleName":"2-4 word style name","visualBrief":"1 sentence on color mood, typography, geometric motif","bg":"#HEX","surface":"#HEX","border":"#HEX","ink":"#HEX","muted":"#HEX","accent":"#HEX","accentInk":"#HEX","chartPalette":["#HEX","#HEX","#HEX","#HEX","#HEX"],"fontPreset":"sans|serif|geometric|mono","isDark":false},"slides":[{"index":1,"layout":"cover","title":"...","summary":"...","includeChart":false,"citationIds":[]}]}'
    : 'Return JSON matching: {"title":"...","subtitle":"...","narrativeArc":"1-sentence story spine","slides":[{"index":1,"layout":"cover","title":"...","summary":"...","includeChart":false,"citationIds":[]}]}';

  const userPrompt = [
    "[PRISMDECK_OUTLINE]",
    `Topic / Brief: ${input.topic}`,
    `Target Slides: ${input.slideCount}`,
    `Scenario: ${input.scenario} | Density: ${input.density}`,
    "Reference Sources:",
    formatSourcesBlock(input.sources),
    "",
    schemaLine,
  ].join("\n");

  return { systemPrompt, userPrompt };
}

function parseArtDirection(raw: unknown): ArtDirection | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const hex = (v: unknown) =>
    typeof v === "string" && /^#?[0-9a-fA-F]{3,6}$/.test(v.trim())
      ? v.trim().startsWith("#")
        ? v.trim()
        : `#${v.trim()}`
      : "";
  const bg = hex(r.bg);
  const ink = hex(r.ink);
  const accent = hex(r.accent);
  if (!bg || !ink || !accent) return undefined;
  const fontRaw = r.fontPreset;
  const fontPreset: FontPreset =
    fontRaw === "serif" || fontRaw === "geometric" || fontRaw === "mono" ? fontRaw : "sans";
  const palette = Array.isArray(r.chartPalette)
    ? r.chartPalette.map(hex).filter(Boolean).slice(0, 5)
    : [];
  return {
    styleName: String(r.styleName ?? "AI Bespoke").trim().slice(0, 48) || "AI Bespoke",
    visualBrief: String(r.visualBrief ?? "").trim().slice(0, 200),
    bg,
    surface: hex(r.surface) || bg,
    border: hex(r.border) || "#D1D5DB",
    ink,
    muted: hex(r.muted) || ink,
    accent,
    accentInk: hex(r.accentInk) || "#FFFFFF",
    chartPalette: palette.length >= 2 ? palette : [accent, ink],
    fontPreset,
    isDark: Boolean(r.isDark),
  };
}

export function parseOutlineResponse(rawText: string): DeckOutline {
  const jsonStr = extractFirstJsonObject(rawText);
  const parsed = JSON.parse(jsonStr) as Partial<DeckOutline>;
  if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) {
    throw new Error("Outline response contained no slides");
  }
  const artDirection = parseArtDirection(parsed.artDirection);
  return {
    title: String(parsed.title ?? "Untitled Presentation").trim(),
    subtitle: String(parsed.subtitle ?? "").trim(),
    narrativeArc: String(parsed.narrativeArc ?? "").trim(),
    artDirection,
    slides: parsed.slides.map((s, idx) => ({
      index: idx + 1,
      layout: isValidLayout(s.layout) ? s.layout : idx === 0 ? "cover" : "bullets",
      title: String(s.title ?? `Slide ${idx + 1}`).trim(),
      summary: String(s.summary ?? "").trim(),
      includeChart: Boolean(s.includeChart || s.layout === "chart"),
      citationIds: Array.isArray(s.citationIds)
        ? s.citationIds.map((c) => String(c).trim()).filter(Boolean)
        : [],
    })),
  };
}

const SLIDE_SCHEMA_GUIDE = [
  "Output NDJSON: EXACTLY ONE complete JSON object per line, one line per slide, NO wrapping array, NO markdown fences.",
  "Common fields: id (string), layout, title, subtitle?, speakerNotes (concise spoken script), citationIds (string[]).",
  "Layout-specific fields:",
  "- cover: eyebrow?, title, subtitle",
  "- section: eyebrow (e.g. '01'), title, takeaway",
  "- bullets: bullets (string[3..5]), callout?",
  "- two-column: leftTitle, leftPoints (string[2..4]), rightTitle, rightPoints (string[2..4])",
  "- metrics: metrics ([{label, value, delta?, detail?}][2..4]), takeaway?",
  "- timeline: steps ([{phase, title, detail}][3..5])",
  "- chart: chart ({type:'bar'|'line'|'doughnut', title, categories:string[], series:[{name, values:number[]}], unit?}), bullets (string[2..3])",
  "- table: table ({headers:string[], rows:string[][], highlightCol?:number})",
  "- image-split: bullets (string[3..4])",
].join("\n");

export function buildDeckStreamPrompt(
  outline: DeckOutline,
  sources: CitationItem[],
  opts: DeckGenOptions,
): { systemPrompt: string; userPrompt: string } {
  const systemPrompt = [
    "You are PrismDeck's presentation content architect.",
    SLIDE_SCHEMA_GUIDE,
    densityDirective(opts.density),
    langDirective(opts.language),
    "Cite provided source IDs strictly in citationIds; never fabricate numbers contradicting sources.",
  ].join("\n");

  const userPrompt = [
    "[PRISMDECK_FULL_DECK]",
    `Deck Title: ${outline.title}`,
    `Narrative Arc: ${outline.narrativeArc}`,
    `Scenario: ${opts.scenario}`,
    "Approved Outline:",
    JSON.stringify(outline.slides),
    "Reference Sources:",
    formatSourcesBlock(sources),
    "Emit one JSON line per slide from index 1 to end.",
  ].join("\n");

  return { systemPrompt, userPrompt };
}

function buildFreeformCanvasGuide(theme: ThemeConfig, aspectRatio: AspectRatio = "16:9"): string {
  const W = aspectRatio === "9:16" ? 7.5 : 13.333;
  const H = aspectRatio === "9:16" ? 13.333 : 7.5;
  return [
    "Output NDJSON: EXACTLY ONE complete JSON object per line, one line per slide, NO wrapping array, NO markdown fences.",
    `Canvas coordinate space: ${W} x ${H} inches (top-left origin 0,0).`,
    'Every slide MUST set "layout": "freeform", "id", "title" (short headline for sidebar), optional "bgOverride": "#HEX", "speakerNotes", "citationIds", and "elements": SlideElement[].',
    "SlideElement types (layer order = array order: put background/card/decorative shapes FIRST, foreground text & charts AFTER):",
    '- Shape (for color blocks, cards, circles, or thin hairlines with h=0.025 / w=0.025): {"id":"e1","kind":"shape","shapeType":"rect"|"rounded"|"ellipse","x":0,"y":0,"w":4,"h":7.5,"fill":"#HEX"|"transparent","stroke":"#HEX","strokeWidthPt":1.5,"opacity":0.9,"radiusIn":0.16}',
    '- Text: {"id":"e2","kind":"text","x":0.7,"y":1.2,"w":7.2,"h":1.6,"text":"...","fontSizePt":38,"bold":true,"align":"left"|"center"|"right","valign":"top"|"middle"|"bottom","color":"#HEX","fill":"#HEX","radiusIn":0.12,"lineHeight":1.15}',
    '- Native Chart (for data slides): {"id":"e3","kind":"chart","x":0.7,"y":2.0,"w":7.2,"h":4.6,"chart":{"type":"bar"|"line"|"doughnut","title":"...","categories":["Q1","Q2"],"series":[{"name":"...","values":[12,24]}],"unit":"%"}}',
    "Art Director Composition Rules (CRITICAL — ZERO generic template feel!):",
    `1. Palette anchors: bg=${theme.bg}, surface=${theme.surface}, border=${theme.border}, ink=${theme.ink}, muted=${theme.muted}, accent=${theme.accent}, accentInk=${theme.accentInk}.`,
    "2. Visual rhythm: vary composition dramatically from slide to slide! Never reuse the exact same grid twice in a row. Mix asymmetric full-bleed color-split poster covers, bold dark/accent bgOverride section dividers with huge translucent watermark numbers (opacity 0.12–0.18), editorial 2-col or bento card layouts, oversized KPI hero stat blocks (44–64pt), native chart + analytical callout layouts, horizontal visual timelines, and high-impact closing slides.",
    "3. Use bgOverride purposefully on 1–3 standout slides (such as cover, section divider, or quote) to create high-fashion contrast rhythm.",
    `4. Hard bounds & zero overlap: EVERY element must satisfy 0 <= x, x + w <= ${W}, 0 <= y, y + h <= ${H}. Keep readable text inside safe padding (x >= 0.55, x+w <= ${(W - 0.55).toFixed(2)}, y >= 0.45, y+h <= ${(H - 0.45).toFixed(2)}). NEVER overlap two text boxes. Size each text box height generously for its line count (at least lines * fontSizePt / 50 inches).`,
    "5. Contrast & restraint: every text color MUST have crisp high contrast against whatever fill (bgOverride / theme.bg / underlying shape fill) sits directly behind it. Use 6–15 purposeful elements per slide with generous whitespace.",
  ].join("\n");
}

export function buildFreeformDeckStreamPrompt(
  outline: DeckOutline,
  theme: ThemeConfig,
  sources: CitationItem[],
  opts: DeckGenOptions,
): { systemPrompt: string; userPrompt: string } {
  const artBrief = outline.artDirection
    ? `Art Direction: "${outline.artDirection.styleName}" — ${outline.artDirection.visualBrief}`
    : `Art Direction: "${theme.name}" (${theme.tagline ?? ""})`;
  const systemPrompt = [
    "You are PrismDeck's world-class Art Director & Freeform Slide Designer (Pentagram / Apple Keynote / Editorial Magazine caliber).",
    "You design every slide freely from scratch on an unconstrained canvas — NO fixed template chrome.",
    buildFreeformCanvasGuide(theme, opts.aspectRatio ?? "16:9"),
    densityDirective(opts.density),
    langDirective(opts.language),
    "Cite provided source IDs strictly in citationIds; never fabricate numbers contradicting sources.",
  ].join("\n");

  const userPrompt = [
    "[PRISMDECK_FREEFORM_DECK]",
    `Deck Title: ${outline.title}`,
    `Narrative Arc: ${outline.narrativeArc}`,
    artBrief,
    `Scenario: ${opts.scenario}`,
    "Approved Outline (use layout field only as content intent hint; emit every slide with layout='freeform' and bespoke elements[]):",
    JSON.stringify(outline.slides),
    "Reference Sources:",
    formatSourcesBlock(sources),
    "Emit one JSON line per slide from index 1 to end.",
  ].join("\n");

  return { systemPrompt, userPrompt };
}

export function buildContinuePrompt(
  outline: DeckOutline,
  completedIndices: number[],
  sources: CitationItem[],
  opts?: DeckGenOptions,
  freeformTheme?: ThemeConfig,
): { systemPrompt: string; userPrompt: string } {
  const doneSet = new Set(completedIndices);
  const remaining = outline.slides.filter((s) => !doneSet.has(s.index));
  return {
    systemPrompt: [
      "You are continuing a truncated PrismDeck NDJSON slide stream.",
      freeformTheme
        ? buildFreeformCanvasGuide(freeformTheme, opts?.aspectRatio ?? "16:9")
        : SLIDE_SCHEMA_GUIDE,
      opts ? densityDirective(opts.density) : "",
      opts ? langDirective(opts.language) : "",
    ]
      .filter(Boolean)
      .join("\n"),
    userPrompt: [
      freeformTheme ? "[PRISMDECK_CONTINUE_FREEFORM_DECK]" : "[PRISMDECK_CONTINUE_DECK]",
      `Deck Title: ${outline.title}`,
      `Emit ONLY the remaining slides (indices: ${remaining.map((s) => s.index).join(", ")}):`,
      JSON.stringify(remaining),
      "Reference Sources:",
      formatSourcesBlock(sources),
    ].join("\n"),
  };
}

export function createSlideStreamParser(): {
  push: (chunk: string) => SlideAST[];
  finish: () => { slides: SlideAST[]; incompleteTail: string };
} {
  let buffer = "";
  const allSlides: SlideAST[] = [];

  const acceptParsed = (obj: unknown, emitted: SlideAST[]) => {
    if (!obj || typeof obj !== "object") return;
    const rec = obj as Record<string, unknown>;
    if (Array.isArray(rec.slides)) {
      for (const item of rec.slides) {
        if (item && typeof item === "object") {
          const s = normalizeSlide(item as Partial<SlideAST>, allSlides.length);
          allSlides.push(s);
          emitted.push(s);
        }
      }
      return;
    }
    if (rec.title || rec.layout) {
      const s = normalizeSlide(rec as Partial<SlideAST>, allSlides.length);
      allSlides.push(s);
      emitted.push(s);
    }
  };

  // Brace-depth scanner handles single-line NDJSON, pretty-printed multi-line JSON, and wrapped {"slides":[...]}
  const drainBalancedObjects = (): SlideAST[] => {
    const emitted: SlideAST[] = [];
    let cursor = 0;

    while (cursor < buffer.length) {
      const start = buffer.indexOf("{", cursor);
      if (start === -1) {
        buffer = "";
        break;
      }
      let depth = 0;
      let inString = false;
      let escaped = false;
      let end = -1;

      for (let i = start; i < buffer.length; i++) {
        const ch = buffer[i];
        if (inString) {
          if (escaped) escaped = false;
          else if (ch === "\\") escaped = true;
          else if (ch === '"') inString = false;
          continue;
        }
        if (ch === '"') inString = true;
        else if (ch === "{") depth++;
        else if (ch === "}") {
          depth--;
          if (depth === 0) {
            end = i;
            break;
          }
        }
      }

      if (end === -1) {
        // Incomplete JSON object remains in buffer
        buffer = buffer.slice(start);
        break;
      }

      const candidate = buffer.slice(start, end + 1);
      try {
        acceptParsed(JSON.parse(candidate), emitted);
      } catch {
        // Ignore malformed balanced block and continue scanning
      }
      cursor = end + 1;
      if (cursor >= buffer.length) {
        buffer = "";
      }
    }

    return emitted;
  };

  const push = (chunk: string): SlideAST[] => {
    buffer += chunk;
    return drainBalancedObjects();
  };

  const finish = (): { slides: SlideAST[]; incompleteTail: string } => {
    drainBalancedObjects();
    const tail = buffer.replace(/```[a-zA-Z0-9_-]*/g, "").trim();
    return {
      slides: [...allSlides],
      incompleteTail: tail,
    };
  };

  return { push, finish };
}

export function buildBatchRevisionPrompt(
  deck: Deck,
  annotations: SlideAnnotation[],
): { systemPrompt: string; userPrompt: string } {
  const bySlide = new Map<string, string[]>();
  for (const ann of annotations) {
    const list = bySlide.get(ann.slideId) ?? [];
    list.push(ann.note);
    bySlide.set(ann.slideId, list);
  }

  const targetSlides = deck.slides
    .filter((s) => bySlide.has(s.id))
    .map((s) => ({
      slide: s,
      annotations: bySlide.get(s.id) ?? [],
    }));

  const systemPrompt = [
    "You are PrismDeck's precision slide editor.",
    "Apply each slide's annotations while preserving its id, accurate citations, and consistent deck tone.",
    'Return ONLY valid JSON: {"slides":[...revised SlideAST objects for ONLY the targeted slides...]}. No markdown fences.',
    densityDirective(deck.density),
    langDirective(deck.language),
  ].join("\n");

  const userPrompt = [
    "[PRISMDECK_BATCH_REVISE]",
    `Deck Title: ${deck.title} | Scenario: ${deck.scenario}`,
    "Target Slides & Annotations:",
    JSON.stringify(targetSlides),
    "Available Sources:",
    formatSourcesBlock(deck.sources),
  ].join("\n");

  return { systemPrompt, userPrompt };
}

export function buildSingleSlideRefinePrompt(
  deck: Deck,
  slide: SlideAST,
  instruction: string,
): { systemPrompt: string; userPrompt: string } {
  return buildBatchRevisionPrompt(deck, [
    {
      id: "quick-refine",
      slideId: slide.id,
      note: instruction,
      createdAt: new Date().toISOString(),
    },
  ]);
}

export function parseBatchRevisionResponse(
  rawText: string,
  originalSlides: SlideAST[],
  fallbackSlideId?: string,
): SlideAST[] {
  const jsonStr = extractFirstJsonObject(rawText);
  const parsed = JSON.parse(jsonStr) as { slides?: Partial<SlideAST>[] } | Partial<SlideAST>;
  const list = Array.isArray((parsed as { slides?: Partial<SlideAST>[] }).slides)
    ? ((parsed as { slides: Partial<SlideAST>[] }).slides)
    : [parsed as Partial<SlideAST>];

  const origMap = new Map(originalSlides.map((s) => [s.id, s]));
  return list
    .filter((item) => item && typeof item === "object")
    .map((item, idx) => {
      const withId =
        (!item.id || !origMap.has(String(item.id))) && list.length === 1 && fallbackSlideId
          ? { ...item, id: fallbackSlideId }
          : item;
      const normalized = normalizeSlide(withId, idx);
      const orig = origMap.get(normalized.id);
      if (orig) {
        if (!normalized.image && orig.image) normalized.image = orig.image;
        if (!normalized.elements && orig.elements?.length) normalized.elements = orig.elements;
        if (!normalized.transition && orig.transition) normalized.transition = orig.transition;
        if (!normalized.bgOverride && orig.bgOverride) normalized.bgOverride = orig.bgOverride;
      }
      return normalized;
    });
}

export type QuickRefineAction = "concise" | "expand" | "executive" | "takeaway";

export function getQuickRefineInstruction(action: QuickRefineAction, layout: LayoutType): string {
  switch (action) {
    case "concise":
      return "Make text 35% shorter and sharper while preserving every factual metric and citation.";
    case "expand":
      return "Add concrete supporting reasoning and enrich speakerNotes without exceeding layout density.";
    case "executive":
      return "Rewrite in boardroom-ready executive tone with a crisp claim-first action title.";
    case "takeaway":
      return `Add a sharp synthesis takeaway/callout suited to layout "${layout}".`;
  }
}

export interface FreeformAgentResult {
  reply: string;
  deckPatch?: {
    title?: string;
    themeId?: string;
    customBrandHex?: string;
    fontPreset?: FontPreset;
    density?: DensityMode;
    aspectRatio?: AspectRatio;
    allTransitions?: SlideTransition;
  };
  updatedSlides: SlideAST[];
  addedSlides: Array<{ afterIndex: number; slide: SlideAST }>;
  deletedSlideIds: string[];
}

export interface FreeformAgentAttachments {
  imageNames?: string[];
  docExcerpts?: Array<{ name: string; excerpt: string }>;
}

export function buildFreeformAgentPrompt(
  deck: Deck,
  activeSlideIndex: number,
  instruction: string,
  locale: "zh-CN" | "en",
  attachments?: FreeformAgentAttachments,
): { systemPrompt: string; userPrompt: string } {
  const safeIdx = Math.min(activeSlideIndex, Math.max(0, deck.slides.length - 1));
  const activeSlide = deck.slides[safeIdx];
  const themeIds = BUILT_IN_THEMES.map((t) => `${t.id}(${t.nameZh})`).join(", ");
  const hasImages = (attachments?.imageNames?.length ?? 0) > 0;
  const hasDocs = (attachments?.docExcerpts?.length ?? 0) > 0;

  const systemPrompt = [
    "You are PrismDeck's omnipotent presentation designer & multimodal analyst. You have full freedom to fulfill ANY user request on the current slide, entire deck, or attached images/documents.",
    "Return ONLY valid minified JSON with no markdown fences.",
    "You can combine any of these capabilities in one JSON object:",
    '1. "reply": clear, helpful response in the user\'s language (concise 1–2 sentences for edits, or structured key takeaways when analyzing an attached image/document).',
    '2. "deckPatch" (optional): {"title"?:string, "themeId"?:string, "customBrandHex"?:"#RRGGBB", "fontPreset"?:"sans"|"serif"|"geometric"|"mono", "density"?:"big-bold"|"presenting"|"reading", "aspectRatio"?:"16:9"|"9:16", "allTransitions"?:"none"|"fade"|"slide"|"zoom"|"lift"}.',
    '3. "updatedSlides" (optional): array of full updated SlideAST objects (preserve each slide\'s exact "id"; you may change layout — including "freeform" for unconstrained custom composition — bgOverride, title, subtitle, bullets, metrics, table, chart, timeline steps, callout, takeaway, speakerNotes, transition, or add/edit "elements" [{id,kind:"text"|"shape"|"chart",x,y,w,h,text,fontSizePt,bold,align,valign,lineHeight,fill,color,stroke,strokeWidthPt,opacity,radiusIn,shapeType,chart}]).',
    "If the request includes [CIRCLED_REGION], surgically edit ONLY the circled fields/elements (or add a new element inside those inch coordinates if the circled area is blank) while preserving every uncircled field/element on the slide verbatim.",
    ...(hasImages || hasDocs
      ? [
          "Multimodal attachments rule: inspect the attached image(s)/document(s) carefully. If the user asks to analyze/explain/summarize them without modifying slides, put your full analysis in \"reply\" and leave updatedSlides/addedSlides empty. If the user asks to extract data, recreate a chart/table, mimic a reference slide's visual style/colors, or turn the attachment into slide content, apply those changes directly via deckPatch / updatedSlides / addedSlides and summarize what you did in \"reply\".",
        ]
      : []),
    '4. "addedSlides" (optional): [{"afterIndex": number, "slide": SlideAST}] to insert brand-new slides.',
    '5. "deletedSlideIds" (optional): array of slide ids to remove (never delete all slides).',
    `Valid layouts: freeform, ${ALL_LAYOUTS.join(", ")}.`,
    `Built-in themeIds: ${themeIds}.`,
    locale === "en" ? "Reply in concise English." : "reply 字段请用自然简洁的简体中文回复。",
  ].join("\n");

  const deckOutlineSummary = deck.slides
    .map((s, i) => `${i + 1}. [${s.id}] (${s.layout}) ${s.title}`)
    .join("\n");

  const attachmentLines: string[] = [];
  if (hasImages) {
    attachmentLines.push(
      `Attached Images (${attachments!.imageNames!.length}): ${attachments!.imageNames!.join(", ")} — provided as vision blocks alongside this message.`,
    );
  }
  if (hasDocs) {
    attachmentLines.push(
      "Attached Document Excerpts:\n" +
        attachments!.docExcerpts!
          .map((d) => `[File: ${d.name}]\n${d.excerpt.slice(0, 2400)}`)
          .join("\n\n"),
    );
  }

  const userPrompt = [
    "[PRISMDECK_FREEFORM_AGENT]",
    `Deck Title: ${deck.title} | Theme: ${deck.themeId} | Font: ${deck.fontPreset ?? "sans"} | Density: ${deck.density} | Ratio: ${deck.aspectRatio ?? "16:9"}`,
    `Active Slide: #${safeIdx + 1} (id=${activeSlide?.id ?? ""})`,
    "All Slides Summary:",
    deckOutlineSummary,
    "",
    "Active Slide Full JSON:",
    JSON.stringify(activeSlide),
    ...(attachmentLines.length > 0 ? ["", ...attachmentLines] : []),
    "",
    `User Request: ${instruction.trim()}`,
  ].join("\n");

  return { systemPrompt, userPrompt };
}

export function parseFreeformAgentResponse(
  rawText: string,
  deck: Deck,
  activeSlideIndex: number,
): FreeformAgentResult {
  const jsonStr = extractFirstJsonObject(rawText);
  const parsed = JSON.parse(jsonStr) as Record<string, unknown>;
  const origMap = new Map(deck.slides.map((s) => [s.id, s]));
  const safeIdx = Math.min(activeSlideIndex, Math.max(0, deck.slides.length - 1));
  const activeId = deck.slides[safeIdx]?.id;

  const rawUpdated = Array.isArray(parsed.updatedSlides)
    ? (parsed.updatedSlides as Partial<SlideAST>[])
    : Array.isArray(parsed.slides)
      ? (parsed.slides as Partial<SlideAST>[])
      : [];

  const updatedSlides: SlideAST[] = rawUpdated
    .filter((item) => item && typeof item === "object")
    .map((item, idx) => {
      const withId =
        (!item.id || !origMap.has(String(item.id))) && rawUpdated.length === 1 && activeId
          ? { ...item, id: activeId }
          : item;
      const norm = normalizeSlide(withId, idx);
      const orig = origMap.get(norm.id);
      if (orig) {
        if (!norm.image && orig.image) norm.image = orig.image;
        if (!norm.elements && orig.elements?.length) norm.elements = orig.elements;
        if (!norm.transition && orig.transition) norm.transition = orig.transition;
        if (!norm.bgOverride && orig.bgOverride && norm.layout === orig.layout) {
          norm.bgOverride = orig.bgOverride;
        }
      }
      return norm;
    });

  const rawAdded = Array.isArray(parsed.addedSlides)
    ? (parsed.addedSlides as Array<{ afterIndex?: number; slide?: Partial<SlideAST> }>)
    : [];
  const addedSlides = rawAdded
    .filter((a) => a && a.slide && typeof a.slide === "object")
    .map((a, idx) => ({
      afterIndex: Number.isFinite(Number(a.afterIndex))
        ? Math.max(-1, Math.min(deck.slides.length - 1, Number(a.afterIndex)))
        : safeIdx,
      slide: normalizeSlide({ ...a.slide, id: createId("slide") }, deck.slides.length + idx),
    }));

  const deletedSlideIds = Array.isArray(parsed.deletedSlideIds)
    ? (parsed.deletedSlideIds as unknown[])
        .map((id) => String(id))
        .filter((id) => origMap.has(id))
    : [];

  const rawPatch =
    parsed.deckPatch && typeof parsed.deckPatch === "object"
      ? (parsed.deckPatch as Record<string, unknown>)
      : undefined;

  const deckPatch = rawPatch
    ? {
        title: typeof rawPatch.title === "string" && rawPatch.title.trim() ? rawPatch.title.trim() : undefined,
        themeId: typeof rawPatch.themeId === "string" ? rawPatch.themeId.trim() : undefined,
        customBrandHex:
          typeof rawPatch.customBrandHex === "string" && /^#?[0-9a-fA-F]{3,6}$/.test(rawPatch.customBrandHex.trim())
            ? rawPatch.customBrandHex.trim()
            : undefined,
        fontPreset:
          rawPatch.fontPreset === "sans" ||
          rawPatch.fontPreset === "serif" ||
          rawPatch.fontPreset === "geometric" ||
          rawPatch.fontPreset === "mono"
            ? (rawPatch.fontPreset as FontPreset)
            : undefined,
        density:
          rawPatch.density === "big-bold" ||
          rawPatch.density === "presenting" ||
          rawPatch.density === "reading"
            ? (rawPatch.density as DensityMode)
            : undefined,
        aspectRatio:
          rawPatch.aspectRatio === "16:9" || rawPatch.aspectRatio === "9:16"
            ? (rawPatch.aspectRatio as AspectRatio)
            : undefined,
        allTransitions:
          rawPatch.allTransitions === "none" ||
          rawPatch.allTransitions === "fade" ||
          rawPatch.allTransitions === "slide" ||
          rawPatch.allTransitions === "zoom" ||
          rawPatch.allTransitions === "lift"
            ? (rawPatch.allTransitions as SlideTransition)
            : undefined,
      }
    : undefined;

  return {
    reply: typeof parsed.reply === "string" && parsed.reply.trim() ? parsed.reply.trim() : "",
    deckPatch,
    updatedSlides,
    addedSlides,
    deletedSlideIds,
  };
}

export function buildQaCoachPrompt(
  deck: Deck,
  audience: string,
  locale: "zh-CN" | "en",
): { systemPrompt: string; userPrompt: string } {
  const personaDesc: Record<string, string> = {
    investor: "a sharp Series A/B VC partner probing unit economics, moat, and downside risks",
    executive: "a skeptical C-level executive probing ROI, budget trade-offs, and cross-team ownership",
    academic: "a rigorous thesis/peer-review committee member probing methodology, baselines, and failure modes",
    technical: "a principal systems architect probing scalability, latency, failure modes, and security",
  };
  const rolePrompt =
    personaDesc[audience] ??
    `a sharp, demanding audience member matching this profile: ${audience.trim() || "senior decision maker"}`;
  const slideDigest = deck.slides
    .map((s, idx) => {
      const facts = [
        ...(s.bullets ?? []),
        ...(s.metrics?.map((m) => `${m.label}: ${m.value} ${m.delta ?? ""}`) ?? []),
        s.chart ? `Chart(${s.chart.title}: ${s.chart.categories.join("/")})` : "",
        s.takeaway ?? "",
      ]
        .filter(Boolean)
        .slice(0, 4)
        .join("; ");
      return `Slide ${idx + 1} [${s.layout}]: ${s.title}${facts ? ` — ${facts}` : ""}`;
    })
    .join("\n");

  const systemPrompt = [
    `You are ${rolePrompt}.`,
    "Return ONLY valid minified JSON with no markdown fences.",
    locale === "en"
      ? "Write all questions, intents, and suggested answers in concise executive English."
      : "所有提问、意图解析和高分应答话术请全部使用精炼自然的简体中文。",
    'Return JSON: {"questions":[{"slideIndex":0,"question":"...","intent":"1 short sentence","suggestedAnswer":"2 crisp defense sentences"}]}',
    "Generate 4 high-impact, specific tough questions referencing real slide numbers (0-based slideIndex) and exact claims/numbers from the deck.",
  ].join("\n");

  const userPrompt = [
    "[PRISMDECK_QA_COACH]",
    `Deck: ${deck.title}`,
    "Slides:",
    slideDigest,
  ].join("\n");

  return { systemPrompt, userPrompt };
}

export function parseQaCoachResponse(rawText: string, slideCount: number): QaDefenseItem[] {
  const jsonStr = extractFirstJsonObject(rawText);
  const parsed = JSON.parse(jsonStr) as { questions?: Array<Record<string, unknown>> };
  const list = Array.isArray(parsed.questions) ? parsed.questions : [];
  return list
    .filter((q) => q && typeof q === "object" && typeof q.question === "string")
    .slice(0, 6)
    .map((q, idx) => {
      const rawIdx = Number(q.slideIndex ?? 0);
      const safeIdx = Number.isFinite(rawIdx)
        ? Math.max(0, Math.min(Math.max(0, slideCount - 1), Math.round(rawIdx)))
        : 0;
      return {
        id: `qa-ai-${idx + 1}-${Date.now().toString(36)}`,
        slideIndex: safeIdx,
        question: String(q.question).trim(),
        intent: String(q.intent ?? "").trim(),
        suggestedAnswer: String(q.suggestedAnswer ?? "").trim(),
      };
    });
}
