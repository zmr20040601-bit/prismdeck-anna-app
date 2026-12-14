import type { SlideAST } from "../schema/deck";

export interface FieldDiff {
  field: string;
  before: string;
  after: string;
}

export interface SlideDiff {
  slideId: string;
  slideIndex: number;
  before: SlideAST;
  after: SlideAST;
  changes: FieldDiff[];
}

function summarizeField(val: unknown): string {
  if (val === undefined || val === null) return "";
  if (typeof val === "string") return val;
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === "string" ? `• ${item}` : JSON.stringify(item)))
      .join("\n");
  }
  return JSON.stringify(val);
}

const COMPARED_FIELDS: Array<keyof SlideAST> = [
  "layout",
  "title",
  "subtitle",
  "bullets",
  "callout",
  "leftTitle",
  "leftPoints",
  "rightTitle",
  "rightPoints",
  "metrics",
  "steps",
  "chart",
  "table",
  "takeaway",
  "speakerNotes",
];

export function computeSlideDiffs(
  originalSlides: SlideAST[],
  revisedSlides: SlideAST[],
): SlideDiff[] {
  const indexMap = new Map(originalSlides.map((s, idx) => [s.id, { slide: s, idx }]));
  const diffs: SlideDiff[] = [];

  for (const revised of revisedSlides) {
    const match = indexMap.get(revised.id);
    if (!match) continue;
    const changes: FieldDiff[] = [];
    for (const field of COMPARED_FIELDS) {
      const beforeStr = summarizeField(match.slide[field]);
      const afterStr = summarizeField(revised[field]);
      if (beforeStr !== afterStr) {
        changes.push({ field, before: beforeStr, after: afterStr });
      }
    }
    if (changes.length > 0) {
      diffs.push({
        slideId: revised.id,
        slideIndex: match.idx,
        before: match.slide,
        after: revised,
        changes,
      });
    }
  }

  return diffs;
}

export function applyAcceptedDiffs(
  originalSlides: SlideAST[],
  diffs: SlideDiff[],
  acceptedIds: Set<string>,
): SlideAST[] {
  const acceptedMap = new Map<string, SlideAST>();
  for (const d of diffs) {
    if (acceptedIds.has(d.slideId)) {
      acceptedMap.set(d.slideId, d.after);
    }
  }
  return originalSlides.map((slide) => acceptedMap.get(slide.id) ?? slide);
}
