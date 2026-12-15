import {
  estimateSpeakingSeconds,
  type Deck,
  type LayoutType,
  type SlideAST,
} from "../schema/deck";

export type CoachPersona = "investor" | "executive" | "academic" | "technical";

export interface SlideRhythmPoint {
  slideId: string;
  slideIndex: number;
  title: string;
  layout: LayoutType;
  speakingSec: number;
  kind: "opening" | "data" | "visual" | "text";
  intensity: number; // 0.3..1.0 for clean rhythm bar visualization
}

export interface DeckStoryReport {
  score: number;
  visualRatio: number; // 0..100
  totalSeconds: number;
  maxConsecutiveText: number;
  rhythm: SlideRhythmPoint[];
  highlightsZh: string[];
  highlightsEn: string[];
}

export interface QaDefenseItem {
  id: string;
  slideIndex: number;
  question: string;
  intent: string;
  suggestedAnswer: string;
}

const DATA_LAYOUTS = new Set<LayoutType>(["chart", "metrics", "table"]);
const VISUAL_LAYOUTS = new Set<LayoutType>(["cover", "section", "timeline", "image-split", "two-column"]);

function classifySlide(slide: SlideAST, index: number): SlideRhythmPoint["kind"] {
  if (index === 0 || slide.layout === "cover" || slide.layout === "section") return "opening";
  if (DATA_LAYOUTS.has(slide.layout) || slide.elements?.some((el) => el.kind === "chart")) return "data";
  if (VISUAL_LAYOUTS.has(slide.layout) || slide.layout === "freeform") return "visual";
  return "text";
}

export function analyzeDeckStory(deck: Deck): DeckStoryReport {
  const timing = estimateSpeakingSeconds(deck.slides);
  const total = Math.max(1, deck.slides.length);

  let visualOrDataCount = 0;
  let consecutiveText = 0;
  let maxConsecutiveText = 0;
  const distinctLayouts = new Set<LayoutType>();

  const rhythm: SlideRhythmPoint[] = deck.slides.map((s, idx) => {
    distinctLayouts.add(s.layout);
    const kind = classifySlide(s, idx);
    if (kind === "data" || kind === "visual") {
      visualOrDataCount++;
      consecutiveText = 0;
    } else if (kind === "text") {
      consecutiveText++;
      maxConsecutiveText = Math.max(maxConsecutiveText, consecutiveText);
    } else {
      consecutiveText = 0;
    }

    const sec = timing.perSlide[idx] ?? 20;
    const baseIntensity =
      kind === "data" ? 0.92 : kind === "opening" ? 0.72 : kind === "visual" ? 0.78 : 0.52;
    const timeBoost = Math.min(0.15, Math.max(-0.12, (sec - 25) / 140));

    return {
      slideId: s.id,
      slideIndex: idx,
      title: s.title,
      layout: s.layout,
      speakingSec: sec,
      kind,
      intensity: Math.max(0.32, Math.min(1, baseIntensity + timeBoost)),
    };
  });

  const nonCoverCount = Math.max(1, deck.slides.length - 1);
  const visualRatio = Math.min(100, Math.round((visualOrDataCount / nonCoverCount) * 100));
  const varietyScore = Math.min(35, Math.round((distinctLayouts.size / Math.min(total, 6)) * 35));
  const visualScore = Math.min(35, Math.round((visualRatio / 75) * 35));
  const pacingPenalty = maxConsecutiveText >= 3 ? 12 : 0;
  const notesCovered = deck.slides.filter((s) => s.speakerNotes.trim().length >= 8).length;
  const notesScore = Math.round((notesCovered / total) * 20);
  const dataBonus = deck.slides.some((s) => DATA_LAYOUTS.has(s.layout)) ? 10 : 0;
  const score = Math.max(45, Math.min(100, varietyScore + visualScore + notesScore + dataBonus - pacingPenalty));

  const highlightsZh: string[] = [];
  const highlightsEn: string[] = [];

  if (distinctLayouts.size >= Math.min(4, total)) {
    highlightsZh.push(`版式丰富度高（共使用 ${distinctLayouts.size} 种不同结构）`);
    highlightsEn.push(`Strong layout variety (${distinctLayouts.size} distinct slide patterns)`);
  } else {
    highlightsZh.push("建议穿插指标卡或图表页，打破连续文字疲劳");
    highlightsEn.push("Mix in a KPI or chart slide to break up consecutive text");
  }

  if (maxConsecutiveText >= 3) {
    highlightsZh.push(`存在连续 ${maxConsecutiveText} 页纯要点页，听众注意力容易走神`);
    highlightsEn.push(`${maxConsecutiveText} consecutive bullet slides detected — consider visualizing one`);
  } else {
    highlightsZh.push("节奏张弛有度，未出现冗长纯文字墙");
    highlightsEn.push("Balanced visual pacing with zero long bullet walls");
  }

  return {
    score,
    visualRatio,
    totalSeconds: timing.total,
    maxConsecutiveText,
    rhythm,
    highlightsZh,
    highlightsEn,
  };
}

export function evaluatePacingFit(totalSeconds: number, targetMinutes: number): {
  status: "on-pace" | "tight" | "short";
  deltaSeconds: number;
} {
  const targetSec = targetMinutes * 60;
  const delta = totalSeconds - targetSec;
  if (delta > targetSec * 0.18) return { status: "tight", deltaSeconds: delta };
  if (delta < -targetSec * 0.35) return { status: "short", deltaSeconds: delta };
  return { status: "on-pace", deltaSeconds: delta };
}

/**
 * Zero-CU deterministic starter questions grounded in the deck's actual slides,
 * so presenters can immediately rehearse Q&A before deciding whether to run a deep AI Coach pass.
 */
export function buildInstantCoachQuestions(
  deck: Deck,
  persona: CoachPersona,
  locale: "zh-CN" | "en",
): QaDefenseItem[] {
  const isEn = locale === "en";
  const dataSlide = deck.slides.findIndex((s) => DATA_LAYOUTS.has(s.layout));
  const timelineSlide = deck.slides.findIndex((s) => s.layout === "timeline");
  const lastSlide = Math.max(0, deck.slides.length - 1);

  const dataIdx = dataSlide >= 0 ? dataSlide : Math.min(1, lastSlide);
  const planIdx = timelineSlide >= 0 ? timelineSlide : lastSlide;

  const dataTitle = deck.slides[dataIdx]?.title ?? deck.title;
  const planTitle = deck.slides[planIdx]?.title ?? deck.title;

  if (persona === "investor") {
    return [
      {
        id: "qa-inst-1",
        slideIndex: dataIdx,
        question: isEn
          ? `On Slide ${dataIdx + 1} ("${dataTitle.slice(0, 46)}…"), what is the biggest single assumption behind these numbers if growth slows 30%?`
          : `针对第 ${dataIdx + 1} 页的数据结论，如果核心获客或增长增速低于预期 30%，你的底线测算是什么？`,
        intent: isEn ? "Tests downside resilience & unit economics honesty." : "考察商业模型抗风险能力与敏感性分析意识。",
        suggestedAnswer: isEn
          ? "Acknowledge the sensitivity directly, cite the conservative baseline from our pilot data, and highlight the fixed-cost lever that preserves runway."
          : "先直接给出保守口径下的盈亏平衡点，再指出目前试点数据中已经验证的留存底盘，说明我们可通过节奏调节守住现金流。",
      },
      {
        id: "qa-inst-2",
        slideIndex: planIdx,
        question: isEn
          ? `Why can't an incumbent replicate "${planTitle.slice(0, 42)}…" within two quarters?`
          : `第 ${planIdx + 1} 页的推进路线如果被大厂快速跟进，你们最难被抄走的护城河在哪里？`,
        intent: isEn ? "Probes defensibility beyond feature speed." : "追问差异化壁垒而非单点功能领先。",
        suggestedAnswer: isEn
          ? "Emphasize workflow switching costs, proprietary operational feedback loops, and speed of deployment inside existing customer environments."
          : "强调壁垒不在单个功能，而在工作流数据闭环、客户真实场景沉淀以及开箱即用的交付体验。",
      },
    ];
  }

  if (persona === "academic") {
    return [
      {
        id: "qa-inst-1",
        slideIndex: dataIdx,
        question: isEn
          ? `On Slide ${dataIdx + 1}, how do you control for confounding variables or baseline tuning fairness?`
          : `第 ${dataIdx + 1} 页的实验对比中，基线方法是否在同一算力与超参预算下完成了充分调优？`,
        intent: isEn ? "Checks methodological rigor & fair evaluation." : "检验实验设计的严谨性与对照公平性。",
        suggestedAnswer: isEn
          ? "Confirm identical compute budget and evaluation protocol across baselines, and reference the ablation breakdown isolating each component's contribution."
          : "明确说明所有基线均在相同硬件与数据切分下复现，并补充消融实验结果，证明核心增益来自方法本身而非工程调参。",
      },
      {
        id: "qa-inst-2",
        slideIndex: lastSlide,
        question: isEn
          ? "Under what boundary conditions or edge cases does your proposed approach fail?"
          : "这套方案在哪些边界条件或极端分布下会失效？下一步如何解决？",
        intent: isEn ? "Evaluates scholarly honesty and research depth." : "考察研究者对方法局限性的清醒认知。",
        suggestedAnswer: isEn
          ? "State one clear failure mode candidly, explain why it happens theoretically, and frame it as the exact target of the next milestone."
          : "坦诚点出 1 个最典型的失效边界，从机理上解释原因，并顺势衔接下一阶段的改进方向。",
      },
    ];
  }

  if (persona === "technical") {
    return [
      {
        id: "qa-inst-1",
        slideIndex: dataIdx,
        question: isEn
          ? `How does Slide ${dataIdx + 1}'s architecture hold up at 10× concurrency or partial upstream outage?`
          : `第 ${dataIdx + 1} 页的方案在 10 倍并发峰值或上游服务短暂异常时，如何避免级联雪崩？`,
        intent: isEn ? "Stress-tests production reliability & degradation paths." : "考察系统高可用、降级容错与真实生产稳定性。",
        suggestedAnswer: isEn
          ? "Walk through the stateless boundary, timeout/circuit-breaker policy, and graceful fallback path that preserves core user workflows."
          : "从无状态架构、超时隔离与兜底降级链路三个层面说明：即使局部依赖抖动，核心主链路仍可平稳运行且不丢失数据。",
      },
      {
        id: "qa-inst-2",
        slideIndex: planIdx,
        question: isEn
          ? "What is the single highest-risk dependency in your delivery timeline and how is it de-risked?"
          : `第 ${planIdx + 1} 页的里程碑里，技术不确定性最高的一环是什么？你们提前做了什么验证？`,
        intent: isEn ? "Checks engineering pragmatism over slideware." : "考察工程落地务实度与风险前置验证。",
        suggestedAnswer: isEn
          ? "Name the hardest integration boundary explicitly and cite the prototype or benchmark already completed to validate feasibility."
          : "直接点出最难的外部接口/兼容性边界，展示目前已经跑通的原型与自动化回归测试作为证据。",
      },
    ];
  }

  // executive
  return [
    {
      id: "qa-inst-1",
      slideIndex: dataIdx,
      question: isEn
        ? `Looking at Slide ${dataIdx + 1}, what is the single highest-ROI lever we should fund if budget is cut by 25%?`
        : `看第 ${dataIdx + 1} 页的数据，如果下季度预算压缩 25%，你最先保哪一项、砍哪一项？`,
      intent: isEn ? "Forces crisp prioritization & executive trade-offs." : "逼出真实优先级取舍，判断汇报人是否有全局算账能力。",
      suggestedAnswer: isEn
        ? "Name the #1 high-leverage initiative that drives >70% of the outcome, and explicitly defer nice-to-have scope to the following quarter."
        : "明确锁定贡献 70% 核心结果的 1 号动作作为必保项，其余锦上添花的需求透明后移，保证核心指标不打折。",
    },
    {
      id: "qa-inst-2",
      slideIndex: planIdx,
      question: isEn
        ? `For Slide ${planIdx + 1}, which cross-functional blocker could slip our launch date, and what decision do you need from leadership today?`
        : `针对第 ${planIdx + 1} 页的排期，最容易拖慢进度的跨部门卡点是什么？今天需要管理层拍什么板？`,
      intent: isEn ? "Turns presentation into concrete executive action." : "推动会议从“汇报信息”真正落到“拍板资源”。",
      suggestedAnswer: isEn
        ? "State the exact owner, deadline, and binary yes/no decision needed right now so the meeting ends with clear accountability."
        : "直接给出需要今天拍板的 1-2 个明确事项、牵头人及截止节点，把汇报转化为可执行决议。",
    },
  ];
}
