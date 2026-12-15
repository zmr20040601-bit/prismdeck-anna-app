import type { ArtDirection, ThemeConfig } from "../schema/deck";

export const BUILT_IN_THEMES: ThemeConfig[] = [
  {
    id: "swiss-editorial",
    name: "Swiss Editorial",
    nameZh: "瑞士编辑部",
    bg: "#FAFAF8",
    surface: "#FFFFFF",
    border: "#E3E1DA",
    ink: "#111318",
    muted: "#575B66",
    accent: "#C83E1D",
    accentInk: "#FFFFFF",
    chartPalette: ["#C83E1D", "#1E3A5F", "#2F7D6D", "#D49B2A", "#6D5B97"],
    isDark: false,
    category: "strategy",
    mood: "minimal",
    designSystem: "swiss",
    recommendedFont: "sans",
    tagline: "Grid clarity & editorial punch",
    taglineZh: "高对比网格 · 咨询与季度复盘",
    tags: ["极简", "咨询", "复盘", "网格", "swiss", "minimal"],
    posterStyle: "swiss",
  },
  {
    id: "executive-slate",
    name: "Executive Slate",
    nameZh: "商务石板蓝",
    bg: "#FFFFFF",
    surface: "#F4F7FB",
    border: "#DCE4F0",
    ink: "#0F2744",
    muted: "#4E627C",
    accent: "#1D4ED8",
    accentInk: "#FFFFFF",
    chartPalette: ["#1D4ED8", "#0EA5E9", "#0F766E", "#6366F1", "#D97706"],
    isDark: false,
    category: "strategy",
    mood: "minimal",
    designSystem: "editorial-split",
    recommendedFont: "sans",
    tagline: "Crisp boardroom precision",
    taglineZh: "克制稳重 · 管理层汇报与政企方案",
    tags: ["商务", "汇报", "蓝色", "企业", "corporate", "b2b"],
    posterStyle: "split",
  },
  {
    id: "obsidian-tech",
    name: "Obsidian Tech",
    nameZh: "深邃科技暗黑",
    bg: "#0D1117",
    surface: "#161D29",
    border: "#2A3648",
    ink: "#F0F6FC",
    muted: "#9FB0C4",
    accent: "#38BDF8",
    accentInk: "#07131D",
    chartPalette: ["#38BDF8", "#818CF8", "#34D399", "#FBBF24", "#FB7185"],
    isDark: true,
    category: "product",
    mood: "dark",
    designSystem: "keynote-spotlight",
    recommendedFont: "geometric",
    tagline: "High-contrast product keynote",
    taglineZh: "极客深空 · 产品发布与技术架构",
    tags: ["暗黑", "科技", "AI", "发布", "tech", "keynote"],
    posterStyle: "keynote",
  },
  {
    id: "midnight-finance",
    name: "Midnight Finance",
    nameZh: "午夜鎏金",
    bg: "#0B1220",
    surface: "#131E33",
    border: "#253452",
    ink: "#F4F7FC",
    muted: "#9BAAC4",
    accent: "#EAB308",
    accentInk: "#0B1220",
    chartPalette: ["#EAB308", "#38BDF8", "#34D399", "#A78BFA", "#FB7185"],
    isDark: true,
    category: "pitch",
    mood: "dark",
    designSystem: "telemetry-hud",
    recommendedFont: "sans",
    tagline: "Investor-grade navy & gold",
    taglineZh: "深蓝鎏金 · 投研路演与财报洞察",
    tags: ["金融", "融资", "路演", "暗黑", "finance", "pitch"],
    posterStyle: "data",
  },
  {
    id: "monochrome-noir",
    name: "Monochrome Noir",
    nameZh: "极简纯黑",
    bg: "#0A0A0C",
    surface: "#151519",
    border: "#2A2A32",
    ink: "#FAFAFB",
    muted: "#A1A1AA",
    accent: "#FFFFFF",
    accentInk: "#0A0A0C",
    chartPalette: ["#FFFFFF", "#A1A1AA", "#38BDF8", "#34D399", "#F59E0B"],
    isDark: true,
    category: "product",
    mood: "dark",
    designSystem: "keynote-spotlight",
    recommendedFont: "sans",
    tagline: "Pure architectural monochrome",
    taglineZh: "黑白电影感 · 旗舰发布会演讲",
    tags: ["黑白", "极简", "发布会", "演讲", "noir", "apple"],
    posterStyle: "minimal",
  },
  {
    id: "forest-monograph",
    name: "Forest Monograph",
    nameZh: "森林刊物",
    bg: "#F7F6F2",
    surface: "#FFFFFF",
    border: "#DFDDD4",
    ink: "#14362B",
    muted: "#4E635B",
    accent: "#1D5C46",
    accentInk: "#FFFFFF",
    chartPalette: ["#1D5C46", "#9E782B", "#2B5E75", "#7B4B3A", "#5D7A52"],
    isDark: false,
    category: "education",
    mood: "warm",
    designSystem: "zen-gallery",
    recommendedFont: "serif",
    tagline: "Calm botanical editorial",
    taglineZh: "松绿纸感 · ESG、教育与人文专题",
    tags: ["绿色", "教育", "环保", "刊物", "forest", "esg"],
    posterStyle: "editorial",
  },
  {
    id: "studio-warmth",
    name: "Studio Warmth",
    nameZh: "暖砂工作室",
    bg: "#FAF5EE",
    surface: "#FFFFFF",
    border: "#E6DACB",
    ink: "#231B15",
    muted: "#64564C",
    accent: "#B54822",
    accentInk: "#FFFFFF",
    chartPalette: ["#B54822", "#355C7D", "#3B7A57", "#C68B2C", "#7A4988"],
    isDark: false,
    category: "brand",
    mood: "warm",
    designSystem: "bauhaus-bold",
    recommendedFont: "geometric",
    tagline: "Warm terracotta & craft paper",
    taglineZh: "暖砂陶土 · 品牌故事与设计提案",
    tags: ["温暖", "创意", "品牌", "设计", "warm", "brand"],
    posterStyle: "editorial",
  },
  {
    id: "academic-paper",
    name: "Academic Paper",
    nameZh: "学术白皮书",
    bg: "#FCFCFD",
    surface: "#F3F4F6",
    border: "#D8DCE3",
    ink: "#1F2937",
    muted: "#545F70",
    accent: "#8B1E3F",
    accentInk: "#FFFFFF",
    chartPalette: ["#8B1E3F", "#1E4E79", "#2E6F5E", "#A66A20", "#5B4B8A"],
    isDark: false,
    category: "academic",
    mood: "minimal",
    designSystem: "swiss",
    recommendedFont: "serif",
    tagline: "Scholarly clarity & citation focus",
    taglineZh: "严谨酒红 · 论文答辩与科研白皮书",
    tags: ["学术", "论文", "答辩", "高校", "academic", "research"],
    posterStyle: "swiss",
  },
  {
    id: "aurora-studio",
    name: "Aurora Indigo",
    nameZh: "晴空靛蓝",
    bg: "#F8F9FE",
    surface: "#FFFFFF",
    border: "#E1E5F5",
    ink: "#111633",
    muted: "#515A7E",
    accent: "#3B5BDB",
    accentInk: "#FFFFFF",
    chartPalette: ["#3B5BDB", "#0EA5E9", "#10B981", "#F59E0B", "#EC4899"],
    isDark: false,
    category: "product",
    mood: "minimal",
    designSystem: "bauhaus-bold",
    recommendedFont: "geometric",
    tagline: "Clean SaaS & modern product",
    taglineZh: "现代清爽 · SaaS 产品与增长分析",
    tags: ["SaaS", "产品", "互联网", "清爽", "saas", "modern"],
    posterStyle: "split",
  },
  {
    id: "carbon-industrial",
    name: "Carbon Industrial",
    nameZh: "碳黑工业",
    bg: "#121316",
    surface: "#1B1D22",
    border: "#2E323B",
    ink: "#F4F5F7",
    muted: "#9CA3AF",
    accent: "#F59E0B",
    accentInk: "#121316",
    chartPalette: ["#F59E0B", "#38BDF8", "#10B981", "#F97316", "#A78BFA"],
    isDark: true,
    category: "engineering",
    mood: "dark",
    designSystem: "telemetry-hud",
    recommendedFont: "mono",
    tagline: "Precision hardware & energy",
    taglineZh: "硬核工业 · 制造、新能源与硬件",
    tags: ["工业", "制造", "新能源", "硬件", "industrial", "amber"],
    posterStyle: "data",
  },
  {
    id: "ink-rice-paper",
    name: "Ink & Rice Paper",
    nameZh: "京墨宣纸",
    bg: "#F6F3EC",
    surface: "#FDFBF7",
    border: "#DFD8C8",
    ink: "#1A1917",
    muted: "#5F5A52",
    accent: "#A82424",
    accentInk: "#FFFFFF",
    chartPalette: ["#A82424", "#2B4C59", "#5C6F4E", "#B68436", "#6A5472"],
    isDark: false,
    category: "brand",
    mood: "warm",
    designSystem: "zen-gallery",
    recommendedFont: "serif",
    tagline: "Eastern minimalism & cinnabar seal",
    taglineZh: "新中式留白 · 文化项目与东方美学",
    tags: ["国风", "东方", "文化", "留白", "chinese", "culture"],
    posterStyle: "minimal",
  },
  {
    id: "cyber-mint",
    name: "Terminal Mint",
    nameZh: "极客青绿",
    bg: "#091110",
    surface: "#101E1C",
    border: "#1F3633",
    ink: "#ECFDF5",
    muted: "#8EB8AE",
    accent: "#10B981",
    accentInk: "#052017",
    chartPalette: ["#10B981", "#38BDF8", "#FBBF24", "#A78BFA", "#FB7185"],
    isDark: true,
    category: "engineering",
    mood: "dark",
    designSystem: "keynote-spotlight",
    recommendedFont: "mono",
    tagline: "Developer systems & infra",
    taglineZh: "终端青绿 · 开源、研发与安全报告",
    tags: ["开发", "安全", "工程", "暗黑", "dev", "mint"],
    posterStyle: "keynote",
  },
  {
    id: "riviera-azure",
    name: "Riviera Azure",
    nameZh: "蔚蓝海岸",
    bg: "#F3F8FC",
    surface: "#FFFFFF",
    border: "#D6E6F4",
    ink: "#0E2439",
    muted: "#4A6680",
    accent: "#0369A1",
    accentInk: "#FFFFFF",
    chartPalette: ["#0369A1", "#EA580C", "#0D9488", "#4F46E5", "#CA8A04"],
    isDark: false,
    category: "brand",
    mood: "minimal",
    designSystem: "editorial-split",
    recommendedFont: "geometric",
    tagline: "Bright consumer & campaign energy",
    taglineZh: "明快蔚蓝 · 营销策划、消费与文旅",
    tags: ["营销", "消费", "活动", "明快", "marketing", "azure"],
    posterStyle: "split",
  },
  {
    id: "sunset-atelier",
    name: "Sunset Atelier",
    nameZh: "落日画廊",
    bg: "#FFF7F4",
    surface: "#FFFFFF",
    border: "#F3DDD4",
    ink: "#261614",
    muted: "#70534E",
    accent: "#BE123C",
    accentInk: "#FFFFFF",
    chartPalette: ["#BE123C", "#C2410C", "#0369A1", "#0F766E", "#6D28D9"],
    isDark: false,
    category: "brand",
    mood: "warm",
    designSystem: "bauhaus-bold",
    recommendedFont: "serif",
    tagline: "Editorial magazine & brand launch",
    taglineZh: "画廊质感 · 社媒传播与品牌策划",
    tags: ["创意", "杂志", "品牌", "社媒", "rose", "magazine"],
    posterStyle: "editorial",
  },
  {
    id: "clinical-teal",
    name: "Clinical Teal",
    nameZh: "翡翠医疗",
    bg: "#F4FAFA",
    surface: "#FFFFFF",
    border: "#D3E7E7",
    ink: "#0F2929",
    muted: "#486868",
    accent: "#0F766E",
    accentInk: "#FFFFFF",
    chartPalette: ["#0F766E", "#0284C7", "#D97706", "#4F46E5", "#DC2626"],
    isDark: false,
    category: "data",
    mood: "minimal",
    designSystem: "telemetry-hud",
    recommendedFont: "sans",
    tagline: "Trustworthy healthcare & biotech",
    taglineZh: "洁净青瓷 · 医疗健康与生物医药",
    tags: ["医疗", "健康", "生物", "科研", "health", "teal"],
    posterStyle: "data",
  },
  {
    id: "capital-burgundy",
    name: "Capital Reserve",
    nameZh: "经典投行",
    bg: "#FBF9F6",
    surface: "#FFFFFF",
    border: "#E5DFD5",
    ink: "#1A1918",
    muted: "#5B5650",
    accent: "#7F1D1D",
    accentInk: "#FFFFFF",
    chartPalette: ["#7F1D1D", "#1E3A5F", "#B45309", "#2F6F5E", "#52525B"],
    isDark: false,
    category: "pitch",
    mood: "warm",
    designSystem: "editorial-split",
    recommendedFont: "serif",
    tagline: "Classic capital markets & M&A",
    taglineZh: "沉稳酒红 · 并购路演与宏观研报",
    tags: ["投行", "财报", "金融", "经典", "banking", "finance"],
    posterStyle: "swiss",
  },
];

function normalizeHex(hex: string): string {
  const cleaned = hex.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return (
      "#" +
      cleaned
        .split("")
        .map((c) => c + c)
        .join("")
        .toUpperCase()
    );
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return "#" + cleaned.toUpperCase();
  }
  return "#1D4ED8";
}

function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHex(hex).slice(1);
  return [
    parseInt(norm.slice(0, 2), 16),
    parseInt(norm.slice(2, 4), 16),
    parseInt(norm.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function mixHex(hexA: string, hexB: string, ratio: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return rgbToHex(
    r1 * (1 - ratio) + r2 * ratio,
    g1 * (1 - ratio) + g2 * ratio,
    b1 * (1 - ratio) + b2 * ratio,
  );
}

export function getThemeById(id: string, customTheme?: ThemeConfig): ThemeConfig {
  if (customTheme && customTheme.id === id) return customTheme;
  return BUILT_IN_THEMES.find((t) => t.id === id) ?? BUILT_IN_THEMES[0];
}

export function buildBrandTheme(
  primaryHex: string,
  name = "Brand Custom",
  secondaryHex?: string,
): ThemeConfig {
  let accent = normalizeHex(primaryHex);
  const bg = "#FAFBFC";
  const ink = "#111827";

  if (contrastRatio(accent, bg) < 2.2) {
    accent = mixHex(accent, "#111827", 0.45);
  }

  const accentInk =
    contrastRatio("#FFFFFF", accent) >= contrastRatio("#111827", accent)
      ? "#FFFFFF"
      : "#111827";

  const secondary = secondaryHex
    ? normalizeHex(secondaryHex)
    : mixHex(accent, "#0F766E", 0.5);

  return {
    id: "custom-brand",
    name,
    nameZh: name === "Brand Custom" ? "品牌定制主题" : name,
    bg,
    surface: "#FFFFFF",
    border: mixHex(accent, "#E5E7EB", 0.85),
    ink,
    muted: "#4B5563",
    accent,
    accentInk,
    chartPalette: [accent, secondary, "#2F7D6D", "#D97706", "#6366F1"],
    isDark: false,
    isCustom: true,
    category: "brand",
    tagline: "Extracted from your brand asset",
    taglineZh: "自动提取自您的品牌 Logo / 母版",
    posterStyle: "split",
  };
}

/** Converts AI's bespoke ArtDirection into a WCAG-safe ThemeConfig while preserving AI's artistic palette */
export function buildThemeFromArtDirection(ad: ArtDirection): ThemeConfig {
  const bg = normalizeHex(ad.bg || "#FAFAF8");
  const isDark = ad.isDark ?? relativeLuminance(bg) < 0.28;
  let ink = normalizeHex(ad.ink || (isDark ? "#F5F7FA" : "#111318"));
  if (contrastRatio(ink, bg) < 4.5) {
    ink = isDark ? "#F8FAFC" : "#0F172A";
  }
  const surface = ad.surface
    ? normalizeHex(ad.surface)
    : isDark
      ? mixHex(bg, "#FFFFFF", 0.08)
      : mixHex(bg, "#FFFFFF", 0.65);
  const border = ad.border
    ? normalizeHex(ad.border)
    : isDark
      ? mixHex(bg, "#FFFFFF", 0.18)
      : mixHex(bg, "#000000", 0.14);
  let muted = ad.muted
    ? normalizeHex(ad.muted)
    : mixHex(ink, bg, 0.35);
  if (contrastRatio(muted, bg) < 3.6) {
    muted = isDark ? "#CBD5E1" : "#475569";
  }
  const accent = normalizeHex(ad.accent || "#2E7DEF");
  const accentInk =
    contrastRatio("#FFFFFF", accent) >= contrastRatio("#0E1116", accent)
      ? "#FFFFFF"
      : "#0E1116";
  const palette = Array.isArray(ad.chartPalette) && ad.chartPalette.length >= 2
    ? ad.chartPalette.map(normalizeHex)
    : [accent, mixHex(accent, ink, 0.35), "#2F7D6D", "#D97706", "#6366F1"];

  return {
    id: `ai-custom-${Date.now().toString(36)}`,
    name: ad.styleName || "AI Original Design",
    nameZh: ad.styleName || "AI 原创设计",
    bg,
    surface,
    border,
    ink,
    muted,
    accent,
    accentInk,
    chartPalette: palette,
    isDark,
    isCustom: true,
    category: "brand",
    recommendedFont: ad.fontPreset || "sans",
    tagline: ad.visualBrief || "Bespoke AI art direction",
    taglineZh: ad.visualBrief || "AI 原创定制视觉",
  };
}
