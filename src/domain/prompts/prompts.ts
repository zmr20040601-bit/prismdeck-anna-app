import {
  ALL_LAYOUTS,
  isValidLayout,
  normalizeSlide,
  type CitationItem,
  type Deck,
  type DeckLanguage,
  type DeckOutline,
  type DensityMode,
  type LayoutType,
  type ScenarioType,
  type SlideAnnotation,
  type SlideAST,
} from "../schema/deck";

export interface OutlinePromptInput {
  topic: string;
  slideCount: number;
  scenario: ScenarioType;
  density: DensityMode;
  language: DeckLanguage;
  sources: CitationItem[];
}

export interface DeckGenOptions {
  density: DensityMode;
  language: DeckLanguage;
  scenario: ScenarioType;
}

function formatSourcesBlock(sources: CitationItem[]): string {
  if (sources.length === 0) return "None (use verified general knowledge; avoid fabricating precise statistics).";
  return sources
    .slice(0, 14)
    .map((s) => `[${s.id}] (${s.sourceType}: ${s.title}) ${s.excerpt.slice(0, 420)}`)
    .join("\n");
}

function langDirective(language: DeckLanguage): string {
  if (language === "zh-CN") return "Write all slide content and speaker notes in natural Simplified Chinese.";
  if (language === "en") return "Write all slide content and speaker notes in crisp, executive English.";
  return "Match the primary language of the user's topic/materials (Simplified Chinese or English).";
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
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return cleaned.slice(start, end + 1);
  }
  return cleaned;
}

export function buildOutlinePrompt(input: OutlinePromptInput): {
  systemPrompt: string;
  userPrompt: string;
} {
  const systemPrompt = [
    "You are PrismDeck's senior presentation strategist.",
    "Return ONLY valid minified JSON with no markdown fences and no commentary.",
    "Rules:",
    "1. Every content slide title MUST be a claim-first action takeaway (a defensible judgment), NEVER a generic label like 'Background', 'Overview', '背景', or '总结'.",
    `2. Choose varied layouts from: ${ALL_LAYOUTS.join(", ")}. Slide 1 MUST be 'cover'. Never repeat the exact same layout more than twice consecutively.`,
    "3. Use 'chart' or 'metrics' whenever quantitative comparisons exist.",
    "4. When sources are provided, attach matching citationIds (e.g. ['S1','W2']) and never invent numbers that contradict sources.",
    langDirective(input.language),
  ].join("\n");

  const userPrompt = [
    "[PRISMDECK_OUTLINE]",
    `Topic / Brief: ${input.topic}`,
    `Target Slides: ${input.slideCount}`,
    `Scenario: ${input.scenario} | Density: ${input.density}`,
    "Reference Sources:",
    formatSourcesBlock(input.sources),
    "",
    'Return JSON matching: {"title":"...","subtitle":"...","narrativeArc":"1-sentence story spine","slides":[{"index":1,"layout":"cover","title":"...","summary":"...","includeChart":false,"citationIds":[]}]}',
  ].join("\n");

  return { systemPrompt, userPrompt };
}

export function parseOutlineResponse(rawText: string): DeckOutline {
  const jsonStr = extractFirstJsonObject(rawText);
  const parsed = JSON.parse(jsonStr) as Partial<DeckOutline>;
  if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) {
    throw new Error("Outline response contained no slides");
  }
  return {
    title: String(parsed.title ?? "Untitled Presentation").trim(),
    subtitle: String(parsed.subtitle ?? "").trim(),
    narrativeArc: String(parsed.narrativeArc ?? "").trim(),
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

export function buildContinuePrompt(
  outline: DeckOutline,
  completedIndices: number[],
  sources: CitationItem[],
): { systemPrompt: string; userPrompt: string } {
  const doneSet = new Set(completedIndices);
  const remaining = outline.slides.filter((s) => !doneSet.has(s.index));
  return {
    systemPrompt: [
      "You are continuing a truncated PrismDeck NDJSON slide stream.",
      SLIDE_SCHEMA_GUIDE,
    ].join("\n"),
    userPrompt: [
      "[PRISMDECK_CONTINUE_DECK]",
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

  const tryParseLine = (rawLine: string): SlideAST | null => {
    const line = rawLine.trim();
    if (!line || line.startsWith("```")) return null;
    const stripped = line.replace(/,\s*$/, "");
    if (!stripped.startsWith("{") || !stripped.endsWith("}")) return null;
    try {
      const obj = JSON.parse(stripped) as Partial<SlideAST>;
      if (!obj || typeof obj !== "object" || (!obj.title && !obj.layout)) {
        return null;
      }
      return normalizeSlide(obj, allSlides.length);
    } catch {
      return null;
    }
  };

  const push = (chunk: string): SlideAST[] => {
    buffer += chunk;
    const emitted: SlideAST[] = [];
    let nl = buffer.indexOf("\n");
    while (nl !== -1) {
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + 1);
      const slide = tryParseLine(line);
      if (slide) {
        allSlides.push(slide);
        emitted.push(slide);
      }
      nl = buffer.indexOf("\n");
    }
    return emitted;
  };

  const finish = (): { slides: SlideAST[]; incompleteTail: string } => {
    const tail = buffer.trim();
    if (tail) {
      const last = tryParseLine(tail);
      if (last) {
        allSlides.push(last);
        buffer = "";
        return { slides: [...allSlides], incompleteTail: "" };
      }
      // Fallback: if model returned a single JSON object {"slides":[...]} instead of NDJSON
      if (allSlides.length === 0) {
        try {
          const parsed = JSON.parse(extractFirstJsonObject(tail)) as {
            slides?: Partial<SlideAST>[];
          };
          if (Array.isArray(parsed.slides)) {
            parsed.slides.forEach((s, i) => allSlides.push(normalizeSlide(s, i)));
            buffer = "";
            return { slides: [...allSlides], incompleteTail: "" };
          }
        } catch {
          // keep tail as incomplete
        }
      }
    }
    return {
      slides: [...allSlides],
      incompleteTail: tail.startsWith("```") ? "" : tail,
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
      const normalized = normalizeSlide(item, idx);
      const orig = origMap.get(normalized.id);
      if (orig && !normalized.image && orig.image) {
        normalized.image = orig.image;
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
