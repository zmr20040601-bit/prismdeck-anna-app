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
import type { CoachPersona, QaDefenseItem } from "../analysis/storyAnalysis";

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
  opts?: DeckGenOptions,
): { systemPrompt: string; userPrompt: string } {
  const doneSet = new Set(completedIndices);
  const remaining = outline.slides.filter((s) => !doneSet.has(s.index));
  return {
    systemPrompt: [
      "You are continuing a truncated PrismDeck NDJSON slide stream.",
      SLIDE_SCHEMA_GUIDE,
      opts ? densityDirective(opts.density) : "",
      opts ? langDirective(opts.language) : "",
    ]
      .filter(Boolean)
      .join("\n"),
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

export function buildQaCoachPrompt(
  deck: Deck,
  persona: CoachPersona,
  locale: "zh-CN" | "en",
): { systemPrompt: string; userPrompt: string } {
  const personaDesc: Record<CoachPersona, string> = {
    investor: "a sharp Series A/B VC partner probing unit economics, moat, and downside risks",
    executive: "a skeptical C-level executive probing ROI, budget trade-offs, and cross-team ownership",
    academic: "a rigorous thesis/peer-review committee member probing methodology, baselines, and failure modes",
    technical: "a principal systems architect probing scalability, latency, failure modes, and security",
  };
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
    `You are ${personaDesc[persona]}.`,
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
