import type { Deck } from "../schema/deck";

export function createDemoDeck(locale: "zh-CN" | "en"): Deck {
  const now = new Date().toISOString();

  if (locale === "en") {
    return {
      id: "demo-prismdeck-en",
      title: "Q3 Product Growth & AI Workflow Review",
      subtitle: "Quarterly product growth review & Q4 execution roadmap across 1,420 active teams",
      scenario: "executive",
      language: "en",
      density: "presenting",
      themeId: "swiss-editorial",
      createdAt: now,
      updatedAt: now,
      sources: [
        {
          id: "S1",
          sourceType: "document",
          title: "Q3 Telemetry Summary.csv",
          excerpt: "Activation rose from 34% in Q1 to 58% in Q3 after guided onboarding; median workflow time fell 61% from 42m to 16m.",
        },
        {
          id: "S2",
          sourceType: "document",
          title: "Enterprise Pilot Notes.md",
          excerpt: "14 of 18 pilot teams cited native editable PowerPoint export and single-click web share links as top adoption drivers.",
        },
      ],
      annotations: [],
      slides: [
        {
          id: "demo-en-1",
          layout: "cover",
          eyebrow: "Q3 EXECUTIVE REVIEW · 2026",
          title: "Guided AI Workflows Lifted Activation to 58% While Cutting Delivery Time 61%",
          subtitle: "Quarterly operating readout across 1,420 active workspace teams and 18 enterprise pilots",
          speakerNotes: "Welcome everyone. Today we review Q3 product growth telemetry, workflow delivery efficiency, and the three Q4 launch decisions.",
          citationIds: ["S1"],
        },
        {
          id: "demo-en-2",
          layout: "metrics",
          title: "Three Core Indicators Confirm Sustainable Product-Led Momentum in Q3",
          subtitle: "Measured across 1,420 active workspace teams over 12 weeks",
          metrics: [
            { label: "Team Activation", value: "58%", delta: "+24pp vs Q1", detail: "Guided outline-first onboarding" },
            { label: "Deck Prep Time", value: "16 min", delta: "-61% median", detail: "Down from 42 minutes" },
            { label: "Export Completion", value: "91.4%", delta: "+18.6pp", detail: "Editable PPTX + Share URL" },
          ],
          takeaway: "Moving from blind one-shot generation to reviewable outlines drove the sharpest retention inflection.",
          speakerNotes: "Point to the 61% reduction in prep time from S1 telemetry. Notice that export completion hit 91.4% once native PowerPoint charts shipped.",
          citationIds: ["S1", "S2"],
        },
        {
          id: "demo-en-3",
          layout: "chart",
          title: "Workflow Adoption Doubled After Native Editable Charts and Share Links Launched",
          subtitle: "Weekly active decks exported or shared (thousands)",
          chart: {
            type: "bar",
            title: "Weekly Decks Delivered (k)",
            categories: ["Apr", "May", "Jun", "Jul", "Aug", "Sep"],
            series: [
              { name: "Editable .pptx", values: [14, 18, 23, 31, 39, 48] },
              { name: "Web Share Link", values: [4, 7, 11, 19, 27, 35] },
            ],
            unit: "k",
          },
          bullets: [
            "Native .pptx exports grew 3.4× from April to September",
            "Web share links account for 42% of executive read-outs",
            "Click any number in the right panel to update this chart live",
          ],
          speakerNotes: "This chart exports as a real PowerPoint native chart object—you can double-click it inside PowerPoint or Keynote to edit the underlying data table.",
          citationIds: ["S1", "S2"],
        },
        {
          id: "demo-en-4",
          layout: "two-column",
          title: "Batched Cross-Slide Refinement Cuts Revision Cost by 70% Compared to Chat Loops",
          subtitle: "Architectural shift in how teams iterate on generated drafts",
          leftTitle: "Legacy Page-by-Page Chat",
          leftPoints: [
            "Requires 5–8 separate LLM turns for multi-slide tweaks",
            "Unintended tone drift across independently rewritten slides",
            "Hard to audit what changed before overwriting user edits",
          ],
          rightTitle: "PrismDeck Batch Annotations",
          rightPoints: [
            "Pin comments across slides and submit in 1 single LLM call",
            "Global style context keeps narrative and tone consistent",
            "Side-by-side visual Diff lets authors accept slide by slide",
          ],
          speakerNotes: "Contrast the old chat loop with PrismDeck's cross-slide annotation queue. It cuts both latency and CU spend while keeping humans in full control.",
          citationIds: ["S2"],
        },
        {
          id: "demo-en-5",
          layout: "timeline",
          title: "Q4 Roadmap Focuses on Brand Governance, Data Connectors, and Team Templates",
          subtitle: "Three disciplined milestones gated by customer activation targets",
          steps: [
            { phase: "Oct", title: "Brand Kits", detail: "Auto-extract corporate palettes from uploaded logos and .pptx masters" },
            { phase: "Nov", title: "Live Metrics", detail: "Direct CSV & spreadsheet ingestion into verified native charts" },
            { phase: "Dec", title: "Org Sharing", detail: "Expiring public links, view analytics, and team style presets" },
          ],
          speakerNotes: "Walk through October to December priorities. Emphasize that Brand Kits and CSV ingestion are already live in this workspace.",
          citationIds: [],
        },
        {
          id: "demo-en-6",
          layout: "table",
          title: "PrismDeck Outperforms Generic Slide Generators on Fidelity, Trust, and Quota Control",
          subtitle: "Benchmark across 4 evaluation pillars",
          table: {
            headers: ["Capability", "Generic AI Slides", "PrismDeck"],
            rows: [
              ["Preview vs .pptx Parity", "Separate HTML & export", "Single 16:9 layout engine"],
              ["Charts in Export", "Static PNG or text boxes", "Native editable PPTX charts"],
              ["Fact Grounding", "Unverified model guesses", "Clickable [S#]/[W#] citations"],
              ["Quota Predictability", "Opaque multi-turn spend", "2-call core + live CU ledger"],
            ],
            highlightCol: 2,
          },
          speakerNotes: "Summarize our differentiation concisely: parity, native charts, traceable citations, and transparent CU discipline.",
          citationIds: ["S2"],
        },
        {
          id: "demo-en-7",
          layout: "bullets",
          title: "Three Decisions Needed Today to Lock Q4 Launch Scope",
          subtitle: "Clear owners and measurable acceptance gates",
          bullets: [
            "Approve Enterprise Pilot expansion from 18 to 50 teams starting Oct 15",
            "Standardize on 2-call outline-first workflow with default thinking=off to keep unit cost < 15 CU/deck",
            "Enable public share links as default deliverable alongside native .pptx downloads",
          ],
          callout: "Target alignment: finalize pilot cohort list by Oct 12 and publish Q4 operating KPIs to all leads.",
          speakerNotes: "Close on the three concrete decisions needed from leadership, then invite questions.",
          citationIds: ["S2"],
        },
      ],
    };
  }

  return {
    id: "demo-prismdeck-zh",
    title: "Q3 产品增长与 AI 工作流复盘汇报",
    subtitle: "覆盖 1,420 个活跃团队的季度增长复盘与 Q4 战略路线图",
    scenario: "executive",
    language: "zh-CN",
    density: "presenting",
    themeId: "swiss-editorial",
    createdAt: now,
    updatedAt: now,
    sources: [
      {
        id: "S1",
        sourceType: "document",
        title: "Q3 核心运营数据汇总.csv",
        excerpt: "上线大纲先行流程后，团队激活率由 Q1 的 34% 提升至 Q3 的 58%；单份演示文稿中位制作耗时从 42 分钟下降 61% 至 16 分钟。",
      },
      {
        id: "S2",
        sourceType: "document",
        title: "企业试点访谈纪要.md",
        excerpt: "18 个试点团队中有 14 个明确指出「导出原生可编辑 PPTX 图表」与「一键在线分享演示页」是留存最高的两大核心原因。",
      },
    ],
    annotations: [],
    slides: [
      {
        id: "demo-zh-1",
        layout: "cover",
        eyebrow: "Q3 季度经营复盘 · 2026",
        title: "大纲先行与同源排版推动团队激活率升至 58%，成稿耗时缩短 61%",
        subtitle: "基于 1,420 个活跃团队与 18 家企业试点项目的季度增长复盘报告",
        speakerNotes: "各位好！今天我们围绕 Q3 核心增长数据、交付效率提升以及 Q4 的三项推进决策进行汇报。",
        citationIds: ["S1"],
      },
      {
        id: "demo-zh-2",
        layout: "metrics",
        title: "三项核心业务指标同步验证了 Q3 产品增长的健康度",
        subtitle: "统计口径：1,420 个活跃团队连续 12 周真实使用数据",
        metrics: [
          { label: "团队激活率", value: "58%", delta: "较 Q1 +24pp", detail: "大纲先行降低首次挫败感" },
          { label: "中位成稿耗时", value: "16 分钟", delta: "同比 -61%", detail: "由原 42 分钟大幅压缩" },
          { label: "最终交付完成率", value: "91.4%", delta: "环比 +18.6pp", detail: "PPTX 导出 + 分享页双交付" },
        ],
        takeaway: "从“盲盒式一键生成”升级为“大纲确认 + 局部精准批注”是留存拐点的核心驱动力。",
        speakerNotes: "重点看 61% 的耗时下降与 91.4% 的交付完成率，数据均来自 S1 遥测与 S2 试点回访。",
        citationIds: ["S1", "S2"],
      },
      {
        id: "demo-zh-3",
        layout: "chart",
        title: "原生可编辑图表与在线分享上线后，周交付文稿量翻倍增长",
        subtitle: "4–9 月每周完成导出或公开分享的演示文稿数（千份）",
        chart: {
          type: "bar",
          title: "周交付文稿趋势（千份）",
          categories: ["4月", "5月", "6月", "7月", "8月", "9月"],
          series: [
            { name: "可编辑 .pptx", values: [14, 18, 23, 31, 39, 48] },
            { name: "公开分享链接", values: [4, 7, 11, 19, 27, 35] },
          ],
          unit: "千份",
        },
        bullets: [
          "原生 .pptx 周导出量半年内增长 3.4 倍",
          "在线分享链接已占管理层预读场景的 42%",
          "在右侧图表编辑器改任意数值，画布与导出同步更新",
        ],
        speakerNotes: "这页图表在导出 .pptx 时会写入真正的 PowerPoint 原生 Chart 对象，在 PowerPoint 或 WPS 中双击即可直接修改数据。",
        citationIds: ["S1", "S2"],
      },
      {
        id: "demo-zh-4",
        layout: "two-column",
        title: "跨页批注一次批量改稿，较传统逐页对话节省 70% 改稿额度",
        subtitle: "用工程化协同交互替代低效的多轮问答拉扯",
        leftTitle: "传统逐页对话痛点",
        leftPoints: [
          "改 5 页往往要发 5~8 轮请求，等待慢且持续烧额度",
          "各页独立重写，容易出现前后口径与语气割裂",
          "直接覆盖原稿，缺少修改前后对比与回退安全感",
        ],
        rightTitle: "PrismDeck 批注批改方案",
        rightPoints: [
          "在多页画布随手留批注，1 次 LLM 调用打包精准修改",
          "携带全局叙事骨架，保持整份文稿逻辑与风格一致",
          "并排 Visual Diff 逐页核对，支持单页采纳或一键撤销",
        ],
        speakerNotes: "对比左栏与右栏，说明为什么“跨页批注 + Diff 审阅”既提升了专业用户掌控感，又大幅压低了 CU 消耗。",
        citationIds: ["S2"],
      },
      {
        id: "demo-zh-5",
        layout: "timeline",
        title: "Q4 路线图聚焦品牌治理、数据直连与团队模板沉淀",
        subtitle: "三个阶段均设立明确的客户激活验收门槛",
        steps: [
          { phase: "10 月", title: "品牌视觉提取", detail: "支持上传企业 Logo 与历史 .pptx 自动提取配色体系" },
          { phase: "11 月", title: "结构化数据直连", detail: "CSV / 文档原文自动映射原生图表与出处角标" },
          { phase: "12 月", title: "团队协作与分享", detail: "支持分享页版本更新、定时失效与一键撤销" },
        ],
        speakerNotes: "按 10、11、12 月依次介绍推进节奏，并指出前两项核心能力已在当前工作台中开放体验。",
        citationIds: [],
      },
      {
        id: "demo-zh-6",
        layout: "table",
        title: "在还原度、可信度与额度透明度上，PrismDeck 全面领先传统工具",
        subtitle: "四大核心维度横向对比",
        table: {
          headers: ["核心维度", "传统 AI PPT 工具", "PrismDeck · 棱镜演示"],
          rows: [
            ["预览与导出一致", "网页与导出各自排版，易错位", "同源 16:9 坐标引擎 1:1 还原"],
            ["图表可编辑性", "静态截图或纯文本罗列", "PowerPoint 原生可编辑 Chart"],
            ["事实溯源能力", "纯模型自由发挥，难核对", "绑定 [S#]/[W#] 原文依据与备注"],
            ["额度成本控制", "黑盒消耗，默认生高价图", "2 次核心调用 + 实时 CU 账单"],
          ],
          highlightCol: 2,
        },
        speakerNotes: "用这张 4 行对比表快速收束我们的差异化壁垒。",
        citationIds: ["S2"],
      },
      {
        id: "demo-zh-7",
        layout: "bullets",
        title: "今日会议需拍板的三项 Q4 推进决策",
        subtitle: "明确责任人、时间节点与成本红线",
        bullets: [
          "批准企业试点从 18 个团队扩大至 50 个团队（10 月 15 日启动）",
          "统一采用“大纲确认 + 关闭隐藏思考 token”的 2 次调用模式，单份成本控制在 15 CU 以内",
          "将“公开在线分享页 + 原生 .pptx”作为标准双交付形态推向全员",
        ],
        callout: "下一步行动：10 月 12 日前锁定首批 50 个试点团队名单，并同步 Q4 里程碑考核指标。",
        speakerNotes: "最后落到今天需要管理层确认的三件事，感谢聆听，欢迎提问。",
        citationIds: ["S2"],
      },
    ],
  };
}

export type ShowcaseId =
  | "executive-review"
  | "startup-pitch"
  | "product-launch"
  | "tech-paper"
  | "data-insights"
  | "course-lecture"
  | "consulting-proposal"
  | "brand-campaign";

export interface ShowcaseMeta {
  id: ShowcaseId;
  labelZh: string;
  labelEn: string;
  category:
    | "strategy"
    | "pitch"
    | "product"
    | "data"
    | "academic"
    | "education"
    | "brand"
    | "engineering";
  themeId: string;
  promptSeedZh: string;
  promptSeedEn: string;
}

export const SHOWCASE_ITEMS: ShowcaseMeta[] = [
  {
    id: "startup-pitch",
    labelZh: "创业融资路演",
    labelEn: "Startup Pitch",
    category: "pitch",
    themeId: "obsidian-tech",
    promptSeedZh: "新能源 AI 调度平台 A 轮融资路演：行业痛点、核心技术壁垒、商业化增速与融资规划",
    promptSeedEn: "Series A pitch deck for an AI energy optimization platform covering traction, moat, and use of funds",
  },
  {
    id: "executive-review",
    labelZh: "季度业务复盘",
    labelEn: "Q3 Business Review",
    category: "strategy",
    themeId: "swiss-editorial",
    promptSeedZh: "Q3 产品增长与经营复盘汇报：核心 KPI 达成、增长归因、关键挑战与 Q4 决策事项",
    promptSeedEn: "Q3 product growth and operating review: core KPIs, retention drivers, and Q4 strategic decisions",
  },
  {
    id: "product-launch",
    labelZh: "新品发布演讲",
    labelEn: "Product Keynote",
    category: "product",
    themeId: "monochrome-noir",
    promptSeedZh: "新一代智能协作套件 3.0 发布会主题演讲：设计理念、性能突破与典型应用场景",
    promptSeedEn: "Flagship keynote launching version 3.0 creative workspace: core breakthroughs and live workflow demos",
  },
  {
    id: "tech-paper",
    labelZh: "技术论文分享",
    labelEn: "Research & Paper",
    category: "academic",
    themeId: "academic-paper",
    promptSeedZh: "自适应稀疏注意力论文组会分享：问题背景、方法创新、基准对比与消融实验结论",
    promptSeedEn: "Research paper talk on adaptive sparse attention: motivation, architecture, benchmarks, and ablations",
  },
  {
    id: "data-insights",
    labelZh: "行业数据洞察",
    labelEn: "Data & Insights",
    category: "data",
    themeId: "midnight-finance",
    promptSeedZh: "2026 亚太企业 AI 预算与回报洞察报告：市场规模、预算结构拆解与头部企业 ROI 对比",
    promptSeedEn: "2026 APAC enterprise AI budget insights: spending mix, payback period, and top-quartile ROI",
  },
  {
    id: "course-lecture",
    labelZh: "高校专题教学",
    labelEn: "Course Lecture",
    category: "education",
    themeId: "forest-monograph",
    promptSeedZh: "深度学习核心专题课程讲义：从第一性原理讲透自注意力机制的几何直觉与计算步骤",
    promptSeedEn: "Graduate seminar lecture explaining self-attention mechanisms from first principles with step-by-step intuition",
  },
  {
    id: "consulting-proposal",
    labelZh: "咨询战略提案",
    labelEn: "Strategy Proposal",
    category: "strategy",
    themeId: "executive-slate",
    promptSeedZh: "全球供应链韧性升级与降本增效战略提案：痛点诊断、三大抓手收益测算与 12 个月路线图",
    promptSeedEn: "Management consulting proposal for global supply chain resilience: levers, ROI table, and 12-month roadmap",
  },
  {
    id: "brand-campaign",
    labelZh: "品牌营销策划",
    labelEn: "Brand Playbook",
    category: "brand",
    themeId: "sunset-atelier",
    promptSeedZh: "2026 秋季新消费品牌全渠道整合营销策划案：品牌主张升级、达人矩阵与 6 周投放转化目标",
    promptSeedEn: "Autumn 2026 omnichannel brand launch playbook: creative positioning, creator seeding, and ROAS targets",
  },
];

export function createShowcaseDeck(id: ShowcaseId, locale: "zh-CN" | "en"): Deck {
  const now = new Date().toISOString();
  const isEn = locale === "en";

  if (id === "executive-review") {
    return createDemoDeck(locale);
  }

  if (id === "startup-pitch") {
    return {
      id: `showcase-pitch-${locale}`,
      title: isEn ? "NovaGrid AI — Series A Pitch Deck" : "NovaGrid AI · A 轮融资商业路演",
      subtitle: isEn ? "Autonomous energy dispatch cutting grid curtailment by 41%" : "分布式能源调度引擎：将新能源弃风弃光率降低 41%",
      scenario: "pitch",
      language: locale,
      density: "presenting",
      aspectRatio: "16:9",
      themeId: "obsidian-tech",
      createdAt: now,
      updatedAt: now,
      sources: [
        {
          id: "S1",
          sourceType: "document",
          title: "2026 Pilot Grid Telemetry.csv",
          excerpt: isEn
            ? "Across 14 regional microgrids, ARR grew 3.8x YoY to $6.4M with 138% net dollar retention."
            : "在 14 个省级微电网试点中，ARR 同比增长 3.8 倍至 4,600 万元，净金额留存率达 138%。",
        },
      ],
      annotations: [],
      slides: [
        {
          id: "pitch-1",
          layout: "cover",
          eyebrow: isEn ? "SERIES A · $12M TARGET" : "A 轮融资 · 目标 1,200 万美元",
          title: isEn
            ? "NovaGrid Turns Volatile Solar & Wind Into Predictable Grid Revenue"
            : "NovaGrid 用实时调度算法把波动的绿电变成确定性收益",
          subtitle: isEn
            ? "Autonomous dispatch software deployed across 14 regional utilities"
            : "已部署于 14 家区域电网与储能运营商的自主调度引擎",
          speakerNotes: isEn ? "Open strong with our core value proposition." : "开场 30 秒直接点明我们如何解决新能源弃电痛点。",
          citationIds: ["S1"],
        },
        {
          id: "pitch-2",
          layout: "metrics",
          title: isEn
            ? "Traction Inflected in 2026: $6.4M ARR With 138% Net Retention"
            : "2026 商业化拐点已至：ARR 达 4,600 万，净留存 138%",
          subtitle: isEn ? "Audited Q1–Q3 enterprise utility deployments" : "基于 Q1–Q3 已签约电力客户审计口径",
          metrics: [
            { label: isEn ? "Annual Recurring Revenue" : "年度经常性收入", value: isEn ? "$6.4M" : "¥4,600万", delta: "+280% YoY" },
            { label: isEn ? "Net Dollar Retention" : "客户净留存率", value: "138%", delta: "0% Logo Churn" },
            { label: isEn ? "Curtailment Reduced" : "弃电率下降", value: "-41%", delta: isEn ? "Payback < 5 mo" : "5 个月回本" },
          ],
          takeaway: isEn
            ? "Every utility that completed a 90-day sandbox expanded to multi-site annual contracts."
            : "所有完成 90 天沙箱试点的客户均在次季度升级为多站点年度合约。",
          speakerNotes: "重点强调 138% 净留存与 5 个月回本周期。",
          citationIds: ["S1"],
        },
        {
          id: "pitch-3",
          layout: "chart",
          title: isEn
            ? "ARR Trajectory Doubles Every 2 Quarters With 79% Software Gross Margin"
            : "ARR 每两季度翻倍，纯软件毛利率稳定在 79%",
          subtitle: isEn ? "Quarterly ARR ($M)" : "季度 ARR 增长曲线（百万元）",
          chart: {
            type: "line",
            title: isEn ? "Quarterly ARR ($M)" : "季度 ARR（百万元）",
            categories: ["25Q2", "25Q3", "25Q4", "26Q1", "26Q2", "26Q3"],
            series: [{ name: "ARR", values: [1.1, 1.7, 2.5, 3.6, 4.9, 6.4] }],
            unit: "M",
          },
          bullets: isEn
            ? ["Zero hardware capex: deploys over existing SCADA APIs", "Average expansion adds 2.4x MW capacity within 6 months"]
            : ["零硬件重资产：直接对接现有 SCADA 协议上线", "老客户 6 个月内平均扩容 2.4 倍装机容量"],
          speakerNotes: "说明为什么我们是高毛利软件模式而非传统集成商。",
          citationIds: ["S1"],
        },
        {
          id: "pitch-4",
          layout: "timeline",
          title: isEn
            ? "$12M Series A Funds 18-Month Expansion Across APAC & EU Grids"
            : "本轮 1,200 万美元资金将用于 18 个月内拓展亚太与欧洲市场",
          steps: [
            { phase: "Q1–Q2", title: isEn ? "Grid Connectors" : "协议适配认证", detail: isEn ? "Certify IEC 61850 & EU balancing market adapters" : "完成 IEC 61850 与欧洲调频市场合规认证" },
            { phase: "Q3–Q4", title: isEn ? "Partner Channel" : "生态渠道放量", detail: isEn ? "Co-sell with 3 Tier-1 battery storage OEMs" : "联合 3 家头部储能厂商打包交付" },
            { phase: "Year 2", title: isEn ? "$20M ARR Gate" : "冲击 2,000 万美元 ARR", detail: isEn ? "Reach cash-flow breakeven across 60+ utilities" : "覆盖 60+ 区域电网并实现现金流打平" },
          ],
          speakerNotes: "清晰交代资金用途与下一轮里程碑。",
          citationIds: [],
        },
      ],
    };
  }

  if (id === "product-launch") {
    return {
      id: `showcase-launch-${locale}`,
      title: isEn ? "PrismOS 3.0 — Keynote Launch" : "PrismOS 3.0 · 年度新品发布演讲",
      subtitle: isEn ? "Zero-latency local intelligence meets cloud continuity" : "毫秒级端侧智能与云端多设备无缝连续性的融合",
      scenario: "pitch",
      language: locale,
      density: "big-bold",
      aspectRatio: "16:9",
      themeId: "aurora-studio",
      createdAt: now,
      updatedAt: now,
      sources: [],
      annotations: [],
      slides: [
        {
          id: "launch-1",
          layout: "cover",
          eyebrow: isEn ? "KEYNOTE · AUTUMN 2026" : "2026 秋季产品发布会",
          title: isEn ? "Meet PrismOS 3.0: Designed for Flow, Built for Speed" : "认识 PrismOS 3.0：为心流而生，以速度重塑创作",
          subtitle: isEn ? "One workspace across research, synthesis, and stage-ready delivery" : "把资料研读、结构构思与上台演示融为一体",
          speakerNotes: "大字粗体演讲风格：每页只讲一个震撼记忆点。",
          citationIds: [],
        },
        {
          id: "launch-2",
          layout: "metrics",
          title: isEn ? "Three Breakthroughs Powering Instant Everyday Creation" : "三项底层突破，让每次创作都快得像呼吸",
          metrics: [
            { label: isEn ? "First Frame" : "首帧渲染", value: "120ms", delta: "4.5x Faster" },
            { label: isEn ? "Layout Fidelity" : "导出还原度", value: "100%", delta: "1:1 Grid" },
            { label: isEn ? "Quota Saved" : "额度节省", value: "-70%", delta: "Batch Diff" },
          ],
          takeaway: isEn ? "Speed turns AI from a novelty demo into a daily habit." : "只有足够快、足够可控，AI 才会真正进入每天的工作流。",
          speakerNotes: "逐一停顿 3 秒让观众记住三个数字。",
          citationIds: [],
        },
        {
          id: "launch-3",
          layout: "two-column",
          title: isEn ? "From Rigid Templates to Living Adaptive Layouts" : "告别死板模板，进入自适应同源排版时代",
          leftTitle: isEn ? "Yesterday" : "过去的痛点",
          leftPoints: isEn ? ["Manual box nudging for hours", "Broken fonts when exported"] : ["通宵对齐几十个文本框", "导出后字体错位、列表粘连"],
          rightTitle: isEn ? "PrismOS 3.0" : "PrismOS 3.0",
          rightPoints: isEn ? ["Real-time overflow auto-fit", "16:9 & 9:16 native parity"] : ["实时溢出检测与一键自适配", "16:9 横屏与 9:16 竖屏同源交付"],
          speakerNotes: "对比昨日与今日，引出实机演示。",
          citationIds: [],
        },
      ],
    };
  }

  if (id === "tech-paper") {
    return {
      id: `showcase-paper-${locale}`,
      title: isEn ? "Sparse Routing for Long-Context Agents (ICML 2026)" : "长上下文 Agent 的稀疏路由架构（组会论文精讲）",
      subtitle: isEn ? "Cutting KV-cache memory 58% with zero accuracy regression on 128K benchmarks" : "在 128K 基准零掉点前提下将 KV-Cache 显存降低 58%",
      scenario: "academic",
      language: locale,
      density: "reading",
      aspectRatio: "16:9",
      themeId: "academic-paper",
      createdAt: now,
      updatedAt: now,
      sources: [
        {
          id: "S1",
          sourceType: "document",
          title: "Section 4.2 Ablation Study (p. 7)",
          excerpt: isEn
            ? "Top-k block router reduces peak HBM usage from 61.4 GB to 25.8 GB (-58.0%) while matching dense attention (84.7 vs 84.5 EM)."
            : "Top-k 块级路由将峰值显存由 61.4 GB 降至 25.8 GB（-58.0%），精确匹配率 84.7 略高于稠密注意力 84.5。",
        },
      ],
      annotations: [],
      slides: [
        {
          id: "paper-1",
          layout: "cover",
          eyebrow: isEn ? "PAPER SEMINAR · VERIFIED CITATIONS" : "学术论文组会 · 逐句原文溯源",
          title: isEn
            ? "Sparse Block Routing Cuts 128K Agent Memory by 58% Without Quality Loss"
            : "块级稀疏路由将 128K Agent 推理显存压低 58% 且无精度损失",
          subtitle: isEn ? "Every metric below links directly to Table 2 & Section 4.2" : "本演示稿所有指标均严格核验并关联论文原表",
          speakerNotes: "学术分享开场直接给出核心结论和量化收益。",
          citationIds: ["S1"],
        },
        {
          id: "paper-2",
          layout: "table",
          title: isEn
            ? "Sparse Block Router Matches Dense Baselines at Less Than Half the HBM Footprint"
            : "消融实验：稀疏路由在不到一半显存下追平稠密基线",
          table: {
            headers: isEn ? ["Method", "128K EM (%)", "Peak HBM", "TTFT Latency"] : ["方法", "128K 准确率", "峰值显存", "首字延迟"],
            rows: [
              ["Dense FlashAttn-3", "84.5%", "61.4 GB", "1,420 ms"],
              ["Sliding Window (16K)", "71.2%", "14.8 GB", "410 ms"],
              ["Sparse Block Router (Ours)", "84.7%", "25.8 GB", "590 ms"],
            ],
            highlightCol: 0,
          },
          speakerNotes: "点击底部 [S1] 可直接核对论文第 7 页原句。",
          citationIds: ["S1"],
        },
        {
          id: "paper-3",
          layout: "chart",
          title: isEn
            ? "Throughput Scales Linearly Past 64K Tokens Where Dense Attention OOMs"
            : "超过 64K 上下文后，稀疏路由吞吐保持线性且不再 OOM",
          chart: {
            type: "bar",
            title: isEn ? "Decode Throughput (tok/s)" : "解码吞吐对比（tok/s）",
            categories: ["16K", "32K", "64K", "128K"],
            series: [
              { name: "Dense", values: [92, 68, 39, 14] },
              { name: "Ours", values: [94, 88, 76, 61] },
            ],
            unit: "tok/s",
          },
          bullets: isEn
            ? ["4.3x higher throughput at 128K sequence length", "Zero retraining required: lightweight 12M-param router head"]
            : ["128K 长度下解码吞吐提升 4.3 倍", "仅需 12M 参数轻量路由头，无需重训基座模型"],
          speakerNotes: "用柱状图直观呈现长上下文加速比。",
          citationIds: ["S1"],
        },
      ],
    };
  }

  if (id === "course-lecture") {
    return {
      id: `showcase-course-${locale}`,
      title: isEn ? "Visualizing Attention Mechanisms From First Principles" : "从第一性原理看懂注意力机制与 Transformer",
      subtitle: isEn ? "Graduate seminar deck · intuition, geometry, and practice" : "高校核心专题讲义 · 几何直觉、公式拆解与工程案例",
      scenario: "academic",
      language: locale,
      density: "presenting",
      aspectRatio: "16:9",
      themeId: "forest-monograph",
      createdAt: now,
      updatedAt: now,
      sources: [],
      annotations: [],
      slides: [
        {
          id: "course-1",
          layout: "cover",
          eyebrow: isEn ? "WEEK 06 · DEEP LEARNING SEMINAR" : "第 06 讲 · 深度学习专题课程",
          title: isEn
            ? "Self-Attention Replaces Fixed Recurrence With Dynamic Content-Based Routing"
            : "自注意力机制用动态内容路由取代了串行循环记忆",
          subtitle: isEn ? "Why Q/K/V dot products unlock parallel training and long-range reasoning" : "从 Q/K/V 相似度几何直觉到长上下文并行训练全解",
          speakerNotes: "先抛出一句核心结论，再进入概念对比与步骤推演。",
          citationIds: [],
        },
        {
          id: "course-2",
          layout: "two-column",
          title: isEn
            ? "RNNs Compress History Into One Bottleneck While Attention Connects Every Token Directly"
            : "RNN 将历史压缩为单一瓶颈，而自注意力在任意词元间建立直连通道",
          leftTitle: isEn ? "Recurrent Networks (RNN / LSTM)" : "循环神经网络（RNN / LSTM）",
          leftPoints: isEn
            ? ["O(n) sequential steps block GPU parallelism", "Information decays over long token distances", "Fixed hidden state size caps memory bandwidth"]
            : ["必须按时间步串行计算，难以充分利用 GPU 并行", "远距离依赖存在梯度衰减与记忆稀释", "固定维度隐状态限制信息容量"],
          rightTitle: isEn ? "Scaled Dot-Product Attention" : "缩放点积自注意力",
          rightPoints: isEn
            ? ["O(1) path length between any two positions", "All tokens compute projections in parallel", "Multi-head subspaces capture syntax and semantics jointly"]
            : ["任意两个位置之间信息路径长度恒为 O(1)", "整句序列一次性矩阵并行计算", "多头子空间同时捕捉句法与语义关联"],
          speakerNotes: "对比左右两栏，帮学生一眼建立结构差异直觉。",
          citationIds: [],
        },
        {
          id: "course-3",
          layout: "timeline",
          title: isEn
            ? "Three Clear Steps Turn Raw Embeddings Into Context-Aware Representations"
            : "三步完成从词向量到上下文感知表示的计算",
          steps: [
            { phase: "Step 1", title: isEn ? "Linear Projections" : "线性投影 Q / K / V", detail: isEn ? "Map each token into Query, Key, and Value vectors" : "将每个词向量分别映射为查询、键与值空间" },
            { phase: "Step 2", title: isEn ? "Scaled Similarity" : "缩放相似度打分", detail: isEn ? "Divide Q·Kᵀ by √dₖ to keep gradients stable" : "除以 √dₖ 防止维度过大导致 Softmax 饱和" },
            { phase: "Step 3", title: isEn ? "Weighted Mix" : "加权汇聚输出", detail: isEn ? "Combine Values using normalized attention weights" : "按归一化权重融合上下文最相关的值向量" },
          ],
          speakerNotes: "一步步拆解公式背后的工程原因。",
          citationIds: [],
        },
      ],
    };
  }

  if (id === "consulting-proposal") {
    return {
      id: `showcase-consulting-${locale}`,
      title: isEn ? "Global Supply Chain Resilience Transformation Blueprint" : "全球供应链韧性升级与降本增效战略提案",
      subtitle: isEn ? "90-day diagnostic & 12-month execution roadmap" : "90 天诊断落地与 12 个月结构性降本路线图",
      scenario: "executive",
      language: locale,
      density: "presenting",
      aspectRatio: "16:9",
      themeId: "executive-slate",
      createdAt: now,
      updatedAt: now,
      sources: [],
      annotations: [],
      slides: [
        {
          id: "consult-1",
          layout: "cover",
          eyebrow: isEn ? "STRATEGIC ADVISORY · PROPOSAL" : "管理咨询提案 · 供应链转型",
          title: isEn
            ? "Regional Dual-Sourcing & Predictive Buffers Cut Stockout Risk 54% Within 12 Months"
            : "区域双源采购与预测式缓冲策略将在 12 个月内降低 54% 断供风险",
          subtitle: isEn ? "Executable transformation plan targeting $18.4M annual landed-cost savings" : "兼顾交付韧性与年度 ¥1.3 亿综合履约成本优化",
          speakerNotes: "咨询提案开篇直接给量化目标与周期。",
          citationIds: [],
        },
        {
          id: "consult-2",
          layout: "table",
          title: isEn
            ? "Three Transformation Levers Deliver $18.4M Annual Impact With 6-Month Payback"
            : "三大抓手合计贡献 ¥1.3 亿年化收益，投资回收期仅 6 个月",
          table: {
            headers: isEn ? ["Initiative", "Annual Impact", "Timeline", "Owner"] : ["核心抓手", "年化收益", "落地周期", "牵头部门"],
            rows: isEn
              ? [
                  ["Dual-Source Tier-1 SKUs", "$7.8M", "Q1–Q2", "Procurement"],
                  ["AI Demand Sensing", "$6.4M", "Q2–Q3", "Supply Planning"],
                  ["Regional Hub Rebalance", "$4.2M", "Q3–Q4", "Logistics Ops"],
                ]
              : [
                  ["核心料号双源认证", "¥5,600 万", "Q1–Q2", "战略采购部"],
                  ["动态需求预测补货", "¥4,500 万", "Q2–Q3", "计划与数据部"],
                  ["区域分仓网络重平衡", "¥2,900 万", "Q3–Q4", "物流履约中心"],
                ],
            highlightCol: 1,
          },
          speakerNotes: "清晰列出每个抓手的收益、时间与责任归属。",
          citationIds: [],
        },
        {
          id: "consult-3",
          layout: "metrics",
          title: isEn
            ? "Pilot Regions Already Validate Inventory Turns and On-Time Fulfillment Gains"
            : "华东与东南亚试点仓已率先验证周转与准时率双提升",
          metrics: [
            { label: isEn ? "OTIF Delivery" : "准时足量交付", value: "97.8%", delta: "+6.4pp" },
            { label: isEn ? "Inventory Days" : "库存周转天数", value: "31 d", delta: "-14 days" },
            { label: isEn ? "Expedite Freight" : "加急空运支出", value: "-48%", delta: "YoY reduction" },
          ],
          speakerNotes: "用试点成果增强决策层信心。",
          citationIds: [],
        },
      ],
    };
  }

  if (id === "brand-campaign") {
    return {
      id: `showcase-brand-${locale}`,
      title: isEn ? "Autumn 2026 Lifestyle Brand Launch & Omnichannel Campaign" : "2026 秋季新消费品牌全渠道整合营销策划案",
      subtitle: isEn ? "Brand positioning, creator matrix, and conversion funnel" : "品牌主张升级、达人内容矩阵与全域转化打法",
      scenario: "pitch",
      language: locale,
      density: "big-bold",
      aspectRatio: "16:9",
      themeId: "sunset-atelier",
      createdAt: now,
      updatedAt: now,
      sources: [],
      annotations: [],
      slides: [
        {
          id: "brand-1",
          layout: "cover",
          eyebrow: isEn ? "BRAND PLAYBOOK · AUTUMN 2026" : "整合营销方案 · 2026 秋季战役",
          title: isEn
            ? "Turning Everyday Rituals Into Shareable Stories Drives 3.6x Organic Reach"
            : "以“城市轻户外日常”重塑内容主张，撬动 3.6 倍自然传播杠杆",
          subtitle: isEn ? "6-week integrated launch spanning short video, pop-up spaces, and member drops" : "6 周全域节奏：种草矩阵 × 城市快闪 × 会员首发闭环",
          speakerNotes: "温暖画廊视觉风格，突出情绪共鸣与转化目标。",
          citationIds: [],
        },
        {
          id: "brand-2",
          layout: "chart",
          title: isEn
            ? "Creator Seeding Peaks in Week 3 to Fuel Pop-Up Footfall and Direct Conversion"
            : "第 3 周达人种草声量达峰，精准承接快闪店与线上首发转化",
          chart: {
            type: "line",
            title: isEn ? "Projected Weekly GMV (¥10k)" : "预计周度成交走势（万元）",
            categories: ["W1", "W2", "W3", "W4", "W5", "W6"],
            series: [
              { name: isEn ? "DTC + Live" : "线上直营与直播", values: [120, 260, 540, 680, 510, 460] },
              { name: isEn ? "Pop-Up Retail" : "线下快闪体验店", values: [40, 110, 220, 290, 240, 190] },
            ],
            unit: isEn ? "w" : "万",
          },
          bullets: isEn
            ? ["45 mid-tier lifestyle creators launch simultaneously in W2–W3", "Flagship pop-ups convert 28% of visitors into brand members"]
            : ["45 位垂直生活方式博主于第 2–3 周集中释放真实评测", "三城快闪空间预计沉淀 28% 到店客流为私域会员"],
          speakerNotes: "折线图直观呈现 6 周节奏与波峰承接。",
          citationIds: [],
        },
        {
          id: "brand-3",
          layout: "metrics",
          title: isEn
            ? "Campaign Targets 42M Impressions and 3.4x Blended ROAS Across Channels"
            : "本次战役目标触达 4,200 万曝光，综合投放 ROAS 锁定 3.4x",
          metrics: [
            { label: isEn ? "Total Impressions" : "全域总曝光", value: "4,200万", delta: "62% 自然流量" },
            { label: isEn ? "Blended ROAS" : "综合投产比", value: "3.4x", delta: "+0.8x vs Q2" },
            { label: isEn ? "New Members" : "新增会员沉淀", value: "68,000", delta: "复购率 34%" },
          ],
          speakerNotes: "用 3 个硬核营销 KPI 收尾。",
          citationIds: [],
        },
      ],
    };
  }

  // data-insights
  return {
    id: `showcase-data-${locale}`,
    title: isEn ? "2026 APAC Enterprise AI Spend Insights" : "2026 亚太企业 AI 预算与回报洞察报告",
    subtitle: isEn ? "Survey of 480 CIOs across finance, manufacturing, and retail" : "基于金融、制造与零售行业 480 位 CIO 深度调研",
    scenario: "executive",
    language: locale,
    density: "presenting",
    aspectRatio: "16:9",
    themeId: "midnight-finance",
    createdAt: now,
    updatedAt: now,
    sources: [],
    annotations: [],
    slides: [
      {
        id: "data-1",
        layout: "cover",
        eyebrow: isEn ? "MARKET INTELLIGENCE · 2026" : "行业研报 · 2026 年度洞察",
        title: isEn
          ? "Enterprise AI Budgets Shifted From Pilots to Workflow Automation in 2026"
          : "2026 企业 AI 预算从“尝鲜试点”全面转向“生产级工作流”",
        subtitle: isEn ? "Budget allocation breakdown and realized ROI across 480 organizations" : "480 家中大型企业真实预算结构与投资回报拆解",
        speakerNotes: "金融研报暗金风格，适合高管与投资委员会阅读。",
        citationIds: [],
      },
      {
        id: "data-2",
        layout: "chart",
        title: isEn
          ? "Workflow Agents & Data Pipelines Now Capture 68% of New AI Spend"
          : "流程型 Agent 与数据管道已占据新增 AI 预算的 68%",
        chart: {
          type: "doughnut",
          title: isEn ? "2026 Budget Share (%)" : "2026 新增预算占比（%）",
          categories: isEn
            ? ["Workflow Agents", "Data & RAG", "Copilot Seats", "Model Training"]
            : ["流程型 Agent", "数据与检索", "通用对话席位", "自训模型"],
          series: [{ name: "Share", values: [42, 26, 21, 11] }],
          unit: "%",
        },
        bullets: isEn
          ? ["Workflow agents overtook generic chat seats by 2:1", "In-house foundation model training fell to 11%"]
          : ["流程型 Agent 投入已达通用聊天席位的 2 倍", "企业自训基础大模型占比萎缩至 11%"],
        speakerNotes: "环形图清楚展示预算向业务闭环集中。",
        citationIds: [],
      },
      {
        id: "data-3",
        layout: "metrics",
        title: isEn
          ? "Top-Quartile Adopters Realize 3.2x Higher ROI Through Governance First"
          : "坚持“治理先行”的头部企业 ROI 达到行业均值的 3.2 倍",
        metrics: [
          { label: isEn ? "Median Payback" : "中位回收周期", value: isEn ? "7.4 mo" : "7.4 个月", delta: "-3.1 mo YoY" },
          { label: isEn ? "Top-Quartile ROI" : "头部企业 ROI", value: "3.2x", delta: "vs 1.1x laggards" },
          { label: isEn ? "Shadow AI Incidents" : "影子 AI 风险", value: "-84%", delta: "Unified gateway" },
        ],
        takeaway: isEn
          ? "Centralized quota visibility and auditability accelerate—rather than slow—adoption."
          : "统一的权限与额度透明治理反而加速了业务部门的规模采用。",
        speakerNotes: "收束核心洞见，引出行动建议。",
        citationIds: [],
      },
    ],
  };
}

