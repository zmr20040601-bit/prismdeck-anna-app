import type { ThemeConfig } from "../schema/deck";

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
  },
  {
    id: "aurora-studio",
    name: "Aurora Indigo",
    nameZh: "极光靛蓝",
    bg: "#F8F9FE",
    surface: "#FFFFFF",
    border: "#E1E5F5",
    ink: "#111633",
    muted: "#515A7E",
    accent: "#4F46E5",
    accentInk: "#FFFFFF",
    chartPalette: ["#4F46E5", "#0EA5E9", "#10B981", "#F59E0B", "#EC4899"],
    isDark: false,
  },
  {
    id: "midnight-finance",
    name: "Midnight Finance",
    nameZh: "午夜金融",
    bg: "#0B1220",
    surface: "#131E33",
    border: "#253452",
    ink: "#F4F7FC",
    muted: "#9BAAC4",
    accent: "#EAB308",
    accentInk: "#0B1220",
    chartPalette: ["#EAB308", "#38BDF8", "#34D399", "#A78BFA", "#FB7185"],
    isDark: true,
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

  // Darken very pale brand colors slightly so accents remain crisp on light backgrounds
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
  };
}
