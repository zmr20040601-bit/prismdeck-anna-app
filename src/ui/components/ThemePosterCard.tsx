import React from "react";
import { Check, Sparkles } from "lucide-react";
import { getFontSpec, type ThemeConfig } from "../../domain/schema/deck";

interface ThemePosterCardProps {
  theme: ThemeConfig;
  selected: boolean;
  isEn: boolean;
  onSelect: () => void;
  onPreview?: () => void;
}

interface AutoDesignPosterCardProps {
  selected: boolean;
  isEn: boolean;
  onSelect: () => void;
}

export const AutoDesignPosterCard: React.FC<AutoDesignPosterCardProps> = ({
  selected,
  isEn,
  onSelect,
}) => (
  <button
    type="button"
    onClick={onSelect}
    data-selected={selected}
    className="cir-card pd-lift group relative flex cursor-pointer flex-col overflow-hidden p-2 text-left"
  >
    <div
      className="relative flex aspect-[16/10] w-full flex-col justify-between overflow-hidden rounded-[10px] p-3.5"
      style={{
        background:
          "radial-gradient(120% 100% at 88% 12%, rgba(46, 125, 239, 0.34), rgba(14, 17, 22, 0.98) 58%), #0e1116",
        color: "#ffffff",
      }}
    >
      <svg
        viewBox="0 0 240 150"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-75"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="pd-auto-prism" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#E2E8F0" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.7" />
          </linearGradient>
        </defs>
        <circle cx="195" cy="36" r="56" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
        <circle cx="195" cy="36" r="34" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
        <polygon
          points="195,12 222,58 168,58"
          fill="none"
          stroke="url(#pd-auto-prism)"
          strokeWidth="1.6"
        />
        <line x1="195" y1="12" x2="195" y2="58" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
        <line x1="20" y1="112" x2="128" y2="112" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
      </svg>

      <div className="relative z-10 flex items-center gap-1.5">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/12">
          <Sparkles className="h-3 w-3 text-[#60A5FA]" />
        </span>
        <span className="text-[8.5px] font-semibold tracking-[0.14em] uppercase text-white/75">
          AI FREEFORM
        </span>
      </div>

      <div className="relative z-10">
        <div className="text-[15px] font-bold leading-tight tracking-tight text-white">
          {isEn ? "AI Freeform Design" : "AI 自由原创"}
        </div>
        <div className="mt-1 text-[9.5px] leading-snug text-white/65">
          {isEn ? "Zero fixed template — bespoke palette & layout" : "不套固定模板，每页自由构图"}
        </div>
      </div>

      {selected && (
        <span
          className="absolute right-2 top-2 z-20 flex h-5 w-5 items-center justify-center rounded-full text-white shadow-sm"
          style={{ background: "var(--signal)" }}
        >
          <Check className="h-3 w-3" />
        </span>
      )}
    </div>

    <div className="mt-2 px-1 pb-0.5">
      <div className="flex items-center justify-between gap-1 text-[12.5px]">
        <span className="truncate font-semibold">{isEn ? "AI Auto Design" : "AI 自动设计"}</span>
        <span className="shrink-0 text-[10.5px]" style={{ color: "var(--signal)" }}>
          {isEn ? "Smart" : "推荐"}
        </span>
      </div>
      <div className="mt-0.5 truncate text-[11px]" style={{ color: "var(--ink-muted)" }}>
        {isEn ? "Unconstrained AI art direction per slide" : "无模板束缚，从配色到版式由 AI 独立创作"}
      </div>
    </div>
  </button>
);

const renderBespokePoster = (theme: ThemeConfig, isEn: boolean): React.ReactNode => {
  const fontFamily = getFontSpec(theme.recommendedFont ?? "sans").cssFamily;

  switch (theme.id) {
    /* 1. SWISS EDITORIAL — Bold International Grid + Oversized Year + Crimson Pillar */
    case "swiss-editorial":
      return (
        <div className="relative flex h-full w-full overflow-hidden" style={{ background: "#FAFAF8", color: "#111318", fontFamily }}>
          <div className="h-full w-2.5 shrink-0" style={{ background: "#C83E1D" }} />
          <svg viewBox="0 0 220 140" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <line x1="138" y1="0" x2="138" y2="140" stroke="#E3E1DA" strokeWidth="0.9" />
            <line x1="12" y1="42" x2="220" y2="42" stroke="#E3E1DA" strokeWidth="0.9" />
            <rect x="148" y="52" width="60" height="76" rx="4" fill="#C83E1D" />
            <circle cx="195" cy="22" r="9" fill="none" stroke="#111318" strokeWidth="1.2" />
            <circle cx="195" cy="22" r="2.5" fill="#C83E1D" />
          </svg>
          <div className="relative z-10 flex flex-1 flex-col justify-between p-3">
            <div className="flex items-center justify-between text-[7.5px] font-bold tracking-[0.16em] uppercase text-[#575B66]">
              <span>VOL. 04 · GRID</span>
            </div>
            <div className="grid grid-cols-[1.35fr_0.65fr] items-end gap-2">
              <div>
                <div className="text-[20px] font-black leading-[0.95] tracking-tighter text-[#111318]">
                  2026
                </div>
                <div className="mt-1 text-[9.5px] font-bold leading-tight tracking-tight text-[#111318]">
                  {isEn ? "STRATEGIC REVIEW" : "季度战略复盘"}
                </div>
                <div className="mt-1 text-[7.5px] text-[#575B66]">PRECISION LAYOUT</div>
              </div>
              <div className="flex flex-col items-center justify-end pb-1.5 text-white">
                <span className="text-[6.5px] font-semibold opacity-80">GROWTH</span>
                <span className="text-[13px] font-black leading-none tracking-tight">+58%</span>
              </div>
            </div>
          </div>
        </div>
      );

    /* 2. EXECUTIVE SLATE — Asymmetric Diagonal Navy Architectural Wedge */
    case "executive-slate":
      return (
        <div className="relative flex h-full w-full overflow-hidden" style={{ background: "#FFFFFF", color: "#0F2744", fontFamily }}>
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id="pd-exec-bg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1D4ED8" />
                <stop offset="100%" stopColor="#0F2744" />
              </linearGradient>
            </defs>
            <polygon points="136,0 240,0 240,150 112,150" fill="url(#pd-exec-bg)" />
            <line x1="148" y1="0" x2="124" y2="150" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
            <circle cx="212" cy="118" r="36" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />
            <rect x="16" y="114" width="76" height="4" rx="2" fill="#DCE4F0" />
            <rect x="16" y="114" width="44" height="4" rx="2" fill="#1D4ED8" />
          </svg>
          <div className="relative z-10 flex w-full items-stretch justify-between p-3.5">
            <div className="flex w-[52%] flex-col justify-between">
              <span className="w-fit rounded-sm bg-[#EFF4FF] px-1.5 py-0.5 text-[7.5px] font-bold tracking-wider text-[#1D4ED8]">
                BOARD BRIEF
              </span>
              <div>
                <div className="whitespace-pre-line text-[12.5px] font-extrabold leading-[1.2] tracking-tight text-[#0F2744]">
                  {isEn ? "NEXT QUARTER\nSTRATEGY" : "管理层季度\n战略方案"}
                </div>
                <div className="mt-3.5 text-[7.5px] font-medium text-[#4E627C]">Q4 · 2026</div>
              </div>
            </div>
            <div className="flex flex-col items-end justify-between text-right text-white">
              <span className="text-[8px] font-semibold tracking-widest opacity-70">2026</span>
              <div className="text-[26px] font-black leading-none tracking-tighter opacity-95">Q4</div>
            </div>
          </div>
        </div>
      );

    /* 3. OBSIDIAN TECH — Glowing Cyan Spotlight + Isometric 3D Prism Wireframe */
    case "obsidian-tech":
      return (
        <div
          className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5"
          style={{
            background: "radial-gradient(circle at 78% 36%, rgba(56,189,248,0.28), #0D1117 62%)",
            color: "#F0F6FC",
            fontFamily,
          }}
        >
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id="pd-tech-cube" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#818CF8" stopOpacity="0.45" />
              </linearGradient>
            </defs>
            <circle cx="178" cy="72" r="52" fill="none" stroke="rgba(56,189,248,0.16)" strokeWidth="1" />
            <circle cx="178" cy="72" r="34" fill="none" stroke="rgba(56,189,248,0.26)" strokeWidth="1" strokeDasharray="3 3" />
            {/* Isometric Prism */}
            <polygon points="178,34 210,54 178,74 146,54" fill="rgba(56,189,248,0.18)" stroke="url(#pd-tech-cube)" strokeWidth="1.4" />
            <polygon points="146,54 178,74 178,108 146,88" fill="rgba(129,140,248,0.14)" stroke="rgba(56,189,248,0.55)" strokeWidth="1.2" />
            <polygon points="210,54 178,74 178,108 210,88" fill="rgba(56,189,248,0.08)" stroke="rgba(129,140,248,0.55)" strokeWidth="1.2" />
          </svg>
          <div className="relative z-10 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]" />
            <span className="text-[7.5px] font-bold tracking-[0.16em] text-[#38BDF8]">NEURAL OS 4.0</span>
          </div>
          <div className="relative z-10 max-w-[60%]">
            <div className="whitespace-pre-line text-[14px] font-bold leading-[1.16] tracking-tight text-white">
              {isEn ? "Adaptive\nAI Systems" : "下一代智能\n系统架构"}
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <span className="rounded border border-white/15 bg-white/8 px-1.5 py-0.5 text-[7px] text-[#9FB0C4]">12ms</span>
              <span className="rounded border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-1.5 py-0.5 text-[7px] text-[#38BDF8]">LIVE</span>
            </div>
          </div>
        </div>
      );

    /* 4. MIDNIGHT FINANCE — Luxury Navy & Gold Spline Area Curve + IRR Stat */
    case "midnight-finance":
      return (
        <div
          className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5"
          style={{
            background: "linear-gradient(155deg, #0E172A 0%, #070D19 100%)",
            color: "#F4F7FC",
            fontFamily,
          }}
        >
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id="pd-gold-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#EAB308" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#EAB308" stopOpacity="0" />
              </linearGradient>
            </defs>
            <line x1="16" y1="54" x2="224" y2="54" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
            <line x1="16" y1="90" x2="224" y2="90" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
            <path d="M 16 126 C 58 118, 86 92, 126 84 C 162 76, 188 46, 224 30 L 224 142 L 16 142 Z" fill="url(#pd-gold-area)" />
            <path d="M 16 126 C 58 118, 86 92, 126 84 C 162 76, 188 46, 224 30" fill="none" stroke="#EAB308" strokeWidth="2" />
            <circle cx="224" cy="30" r="3.5" fill="#EAB308" />
            <circle cx="224" cy="30" r="8" fill="#EAB308" fillOpacity="0.22" />
          </svg>
          <div className="relative z-10 flex items-center justify-between">
            <span className="text-[7.5px] font-semibold tracking-[0.18em] text-[#EAB308] uppercase">
              SERIES B · CAPITAL
            </span>
            <span className="h-[1px] w-8 bg-[#EAB308]/50" />
          </div>
          <div className="relative z-10 flex items-end justify-between">
            <div>
              <div className="text-[13px] font-bold leading-tight text-white">
                {isEn ? "Investor Deck" : "投研融资路演"}
              </div>
              <div className="mt-0.5 text-[7.5px] text-[#9BAAC4]">FY 2026 OUTLOOK</div>
            </div>
            <div className="text-right">
              <div className="text-[18px] font-black leading-none tracking-tight text-[#EAB308]">3.2×</div>
              <div className="mt-0.5 text-[7px] tracking-wider text-[#9BAAC4]">NET IRR</div>
            </div>
          </div>
        </div>
      );

    /* 5. MONOCHROME NOIR — Dramatic Cinema Beam Spotlight + Stark Leica Display */
    case "monochrome-noir":
      return (
        <div
          className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5"
          style={{
            background: "radial-gradient(95% 85% at 72% 15%, rgba(255,255,255,0.22), #09090B 66%)",
            color: "#FAFAFB",
            fontFamily,
          }}
        >
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <rect x="10" y="10" width="220" height="130" rx="4" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="0.8" />
            <line x1="158" y1="10" x2="158" y2="140" stroke="rgba(255,255,255,0.1)" strokeWidth="0.8" />
            <circle cx="192" cy="72" r="24" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
            <circle cx="192" cy="72" r="9" fill="#FFFFFF" />
          </svg>
          <div className="relative z-10 flex items-center justify-between text-[7.5px] tracking-[0.2em] text-white/60">
            <span>KEYNOTE</span>
            <span>01</span>
          </div>
          <div className="relative z-10 max-w-[65%]">
            <div className="whitespace-pre-line text-[16.5px] font-extrabold leading-[1.06] tracking-tight text-white">
              {isEn ? "PURE\nFORM." : "极致\n克制。"}
            </div>
            <div className="mt-1.5 text-[7.5px] tracking-[0.14em] text-white/55 uppercase">
              FLAGSHIP LAUNCH · 26
            </div>
          </div>
        </div>
      );

    /* 6. FOREST MONOGRAPH — Kinfolk Botanical Serif Editorial Spread */
    case "forest-monograph":
      return (
        <div className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5" style={{ background: "#F5F3EC", color: "#14362B", fontFamily }}>
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <circle cx="194" cy="86" r="44" fill="#1D5C46" fillOpacity="0.14" />
            <path d="M 184 142 C 180 96, 198 62, 224 38 C 216 74, 206 106, 194 142 Z" fill="#1D5C46" fillOpacity="0.82" />
            <path d="M 180 142 C 166 112, 152 92, 134 80 C 156 84, 174 102, 186 142 Z" fill="#5D7A52" fillOpacity="0.65" />
            <line x1="16" y1="30" x2="224" y2="30" stroke="#D7D4C8" strokeWidth="0.9" />
          </svg>
          <div className="relative z-10 flex items-center justify-between text-[7.5px] font-semibold tracking-[0.18em] text-[#4E635B] uppercase">
            <span>MONOGRAPH</span>
            <span>ESG · 2026</span>
          </div>
          <div className="relative z-10 max-w-[66%]">
            <div className="whitespace-pre-line text-[14.5px] font-bold leading-[1.18] tracking-tight text-[#14362B]">
              {isEn ? "Living\nSystems" : "自然与人文\n专题讲义"}
            </div>
            <div className="mt-1.5 h-[1.5px] w-10 bg-[#1D5C46]" />
            <div className="mt-1 text-[7.5px] italic text-[#4E635B]">Editorial · Nature</div>
          </div>
        </div>
      );

    /* 7. STUDIO WARMTH — Bauhaus Terracotta Arch + Tactile Craft Paper */
    case "studio-warmth":
      return (
        <div className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5" style={{ background: "#FAF3E8", color: "#231B15", fontFamily }}>
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <path d="M 148 150 L 148 64 A 38 38 0 0 1 224 64 L 224 150 Z" fill="#B54822" />
            <circle cx="152" cy="44" r="18" fill="#C68B2C" fillOpacity="0.88" />
            <circle cx="186" cy="108" r="16" fill="#FAF3E8" fillOpacity="0.92" />
            <line x1="16" y1="120" x2="124" y2="120" stroke="#E0D2BE" strokeWidth="1" />
          </svg>
          <div className="relative z-10 flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#B54822]" />
            <span className="text-[7.5px] font-bold tracking-[0.14em] text-[#64564C]">ATELIER · 07</span>
          </div>
          <div className="relative z-10 max-w-[58%]">
            <div className="whitespace-pre-line text-[14px] font-bold leading-[1.16] tracking-tight text-[#231B15]">
              {isEn ? "Craft &\nIdentity" : "品牌叙事\n设计提案"}
            </div>
            <div className="mt-2.5 text-[7.5px] font-medium text-[#64564C]">WARM BAUHAUS</div>
          </div>
        </div>
      );

    /* 8. ACADEMIC PAPER — Ivy-League Double Rule + Statistical Distribution Diagram */
    case "academic-paper":
      return (
        <div className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5" style={{ background: "#FDFDFE", color: "#1F2937", fontFamily }}>
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <rect x="0" y="0" width="240" height="4" fill="#8B1E3F" />
            <line x1="0" y1="7" x2="240" y2="7" stroke="#8B1E3F" strokeWidth="0.8" />
            {/* Gaussian curve & axes */}
            <line x1="138" y1="118" x2="224" y2="118" stroke="#9CA3AF" strokeWidth="1" />
            <line x1="146" y1="54" x2="146" y2="124" stroke="#9CA3AF" strokeWidth="1" />
            <path d="M 146 116 C 160 116, 168 62, 184 62 C 200 62, 208 116, 222 116" fill="#8B1E3F" fillOpacity="0.14" stroke="#8B1E3F" strokeWidth="1.6" />
            <line x1="184" y1="62" x2="184" y2="118" stroke="#8B1E3F" strokeWidth="1" strokeDasharray="2 2" />
          </svg>
          <div className="relative z-10 mt-1 flex items-center justify-between text-[7.5px] font-bold tracking-[0.14em] text-[#8B1E3F]">
            <span>PAPER · SYMPOSIUM</span>
            <span className="text-[#545F70]">[FIG. 1]</span>
          </div>
          <div className="relative z-10 max-w-[58%]">
            <div className="whitespace-pre-line text-[13.5px] font-bold leading-[1.2] tracking-tight text-[#1F2937]">
              {isEn ? "Sparse Attention\nBenchmarks" : "学术论文与\n答辩白皮书"}
            </div>
            <div className="mt-1.5 text-[7.5px] text-[#545F70]">p &lt; 0.001 · VERIFIED</div>
          </div>
        </div>
      );

    /* 9. AURORA STUDIO — Luminous Modern SaaS Mesh + Tilted Glass Card */
    case "aurora-studio":
      return (
        <div
          className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5"
          style={{
            background:
              "radial-gradient(90% 90% at 88% 18%, rgba(59,91,219,0.22), rgba(14,165,233,0.12) 45%, #F8F9FE 80%)",
            color: "#111633",
            fontFamily,
          }}
        >
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <g transform="translate(132, 34) rotate(4)">
              <rect width="92" height="74" rx="10" fill="rgba(255,255,255,0.86)" stroke="#D4DCFA" strokeWidth="1.2" />
              <circle cx="14" cy="14" r="3" fill="#3B5BDB" />
              <circle cx="24" cy="14" r="3" fill="#0EA5E9" />
              <rect x="12" y="26" width="44" height="5" rx="2.5" fill="#111633" fillOpacity="0.16" />
              <polyline points="12,58 30,48 48,52 68,36 80,40" fill="none" stroke="#3B5BDB" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </svg>
          <span className="relative z-10 w-fit rounded-full bg-[#3B5BDB] px-2 py-0.5 text-[7px] font-bold tracking-wider text-white">
            SAAS 2.0
          </span>
          <div className="relative z-10 max-w-[56%]">
            <div className="whitespace-pre-line text-[13.5px] font-extrabold leading-[1.16] tracking-tight text-[#111633]">
              {isEn ? "Ship 3×\nFaster." : "增长产品\n云端工作流"}
            </div>
            <div className="mt-1 text-[7.5px] font-medium text-[#515A7E]">MODERN PRODUCT</div>
          </div>
        </div>
      );

    /* 10. CARBON INDUSTRIAL — Precision EV Hardware Blueprint + Amber Telemetry */
    case "carbon-industrial":
      return (
        <div className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5" style={{ background: "#121316", color: "#F4F5F7", fontFamily }}>
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            {/* Blueprint subtle grid */}
            <path d="M 40 0 V 150 M 80 0 V 150 M 120 0 V 150 M 160 0 V 150 M 200 0 V 150 M 0 50 H 240 M 0 100 H 240" stroke="rgba(255,255,255,0.05)" strokeWidth="0.8" />
            <rect x="0" y="138" width="240" height="12" fill="#1B1D22" />
            <rect x="0" y="138" width="72" height="3" fill="#F59E0B" />
            {/* Precision dial arc */}
            <circle cx="186" cy="72" r="34" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="5" />
            <path d="M 186 38 A 34 34 0 1 1 156 88" fill="none" stroke="#F59E0B" strokeWidth="5" strokeLinecap="round" />
            <text x="186" y="76" textAnchor="middle" fill="#F59E0B" fontSize="11" fontWeight="800">800V</text>
          </svg>
          <div className="relative z-10 flex items-center justify-between text-[7.5px] font-bold tracking-[0.14em] text-[#F59E0B]">
            <span>SPEC // EV-09</span>
            <span className="text-[#9CA3AF]">REV 4</span>
          </div>
          <div className="relative z-10 max-w-[58%] pb-2">
            <div className="whitespace-pre-line text-[13px] font-bold leading-[1.18] tracking-tight text-white">
              {isEn ? "PRECISION\nHARDWARE" : "智能制造与\n新能源架构"}
            </div>
            <div className="mt-1 text-[7.5px] text-[#9CA3AF]">TORQUE · EFFICIENCY</div>
          </div>
        </div>
      );

    /* 11. INK & RICE PAPER — Eastern Ink-Wash Mountain Silhouette + Cinnabar Seal */
    case "ink-rice-paper":
      return (
        <div className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5" style={{ background: "#F5F1E8", color: "#1A1917", fontFamily }}>
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id="pd-ink-mtn" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1A1917" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#1A1917" stopOpacity="0.03" />
              </linearGradient>
            </defs>
            <path d="M 88 150 Q 134 86 174 114 T 240 80 L 240 150 Z" fill="url(#pd-ink-mtn)" />
            <path d="M 122 150 Q 168 104 206 122 T 240 106 L 240 150 Z" fill="#1A1917" fillOpacity="0.16" />
            <circle cx="196" cy="40" r="14" fill="#A82424" fillOpacity="0.88" />
            <line x1="36" y1="18" x2="36" y2="62" stroke="#1A1917" strokeOpacity="0.22" strokeWidth="0.9" />
          </svg>
          <div className="relative z-10 flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-[3px] bg-[#A82424] text-[9px] font-bold text-white">
              雅
            </span>
            <span className="text-[7.5px] tracking-[0.2em] text-[#5F5A52]">东方留白</span>
          </div>
          <div className="relative z-10 max-w-[65%]">
            <div className="whitespace-pre-line text-[14px] font-bold leading-[1.18] tracking-wide text-[#1A1917]">
              {isEn ? "Eastern\nAesthetics" : "东方叙事\n文化美学"}
            </div>
            <div className="mt-1 text-[7.5px] text-[#5F5A52]">INK &amp; XUAN PAPER</div>
          </div>
        </div>
      );

    /* 12. CYBER MINT — Dark Dot-Matrix + Glowing Emerald Node Topology */
    case "cyber-mint":
      return (
        <div className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5" style={{ background: "#081210", color: "#ECFDF5", fontFamily }}>
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            {/* Topology graph */}
            <line x1="150" y1="42" x2="206" y2="30" stroke="#10B981" strokeOpacity="0.4" strokeWidth="1.2" />
            <line x1="150" y1="42" x2="188" y2="84" stroke="#10B981" strokeOpacity="0.55" strokeWidth="1.2" />
            <line x1="206" y1="30" x2="218" y2="96" stroke="#38BDF8" strokeOpacity="0.35" strokeWidth="1" />
            <line x1="188" y1="84" x2="218" y2="96" stroke="#10B981" strokeOpacity="0.5" strokeWidth="1.2" />
            <line x1="188" y1="84" x2="146" y2="118" stroke="#10B981" strokeOpacity="0.35" strokeWidth="1" />
            <circle cx="150" cy="42" r="4.5" fill="#10B981" />
            <circle cx="206" cy="30" r="3.5" fill="#38BDF8" />
            <circle cx="188" cy="84" r="6" fill="#10B981" fillOpacity="0.25" stroke="#10B981" strokeWidth="1.5" />
            <circle cx="218" cy="96" r="3.5" fill="#10B981" />
            <circle cx="146" cy="118" r="3" fill="#34D399" />
          </svg>
          <div className="relative z-10 text-[7.5px] font-bold tracking-wider text-[#10B981]">
            &gt; INFRA_TOPOLOGY
          </div>
          <div className="relative z-10 max-w-[60%]">
            <div className="whitespace-pre-line text-[13.5px] font-bold leading-[1.18] text-white">
              {isEn ? "Zero-Trust\nCloud Mesh" : "云原生与\n安全架构"}
            </div>
            <div className="mt-1.5 inline-block rounded border border-[#10B981]/35 bg-[#10B981]/12 px-1.5 py-0.5 text-[7px] text-[#34D399]">
              99.99% SLA
            </div>
          </div>
        </div>
      );

    /* 13. RIVIERA AZURE — Vibrant Mediterranean Sun & Layered Ocean Waves */
    case "riviera-azure":
      return (
        <div
          className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5"
          style={{ background: "linear-gradient(135deg, #EEF7FE 0%, #DFF0FD 100%)", color: "#0E2439", fontFamily }}
        >
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <circle cx="190" cy="42" r="22" fill="#F97316" fillOpacity="0.9" />
            <path d="M 104 150 C 134 104, 178 96, 240 112 L 240 150 Z" fill="#0369A1" fillOpacity="0.88" />
            <path d="M 134 150 C 166 118, 202 118, 240 130 L 240 150 Z" fill="#0EA5E9" fillOpacity="0.6" />
          </svg>
          <span className="relative z-10 w-fit rounded-full bg-white/85 px-2 py-0.5 text-[7.5px] font-bold tracking-wider text-[#0369A1]">
            CAMPAIGN · 26
          </span>
          <div className="relative z-10 max-w-[60%]">
            <div className="whitespace-pre-line text-[14px] font-extrabold leading-[1.16] tracking-tight text-[#0E2439]">
              {isEn ? "Summer\nLaunch" : "新消费整合\n营销策划"}
            </div>
            <div className="mt-1 text-[7.5px] font-semibold text-[#0369A1]">BRIGHT ENERGY</div>
          </div>
        </div>
      );

    /* 14. SUNSET ATELIER — High-Fashion Rose & Coral Editorial Frame */
    case "sunset-atelier":
      return (
        <div
          className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5"
          style={{ background: "#FFF6F2", color: "#261614", fontFamily }}
        >
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id="pd-sunset-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FB7185" />
                <stop offset="55%" stopColor="#BE123C" />
                <stop offset="100%" stopColor="#9F1239" />
              </linearGradient>
            </defs>
            <rect x="136" y="14" width="88" height="122" rx="44" fill="url(#pd-sunset-grad)" />
            <rect x="128" y="24" width="88" height="102" rx="44" fill="none" stroke="#261614" strokeOpacity="0.22" strokeWidth="1" />
            <circle cx="180" cy="54" r="14" fill="#FFF6F2" fillOpacity="0.85" />
          </svg>
          <div className="relative z-10 text-[7.5px] font-bold tracking-[0.18em] text-[#BE123C]">
            LOOKBOOK · 08
          </div>
          <div className="relative z-10 max-w-[54%]">
            <div className="whitespace-pre-line text-[14px] font-bold leading-[1.16] tracking-tight text-[#261614]">
              {isEn ? "New Era\nBrand Story" : "时尚画廊\n品牌传播"}
            </div>
            <div className="mt-1.5 text-[7.5px] text-[#70534E]">EDITORIAL LAUNCH</div>
          </div>
        </div>
      );

    /* 15. CLINICAL TEAL — Clean Biotech Molecular Lattice + Clinical Precision */
    case "clinical-teal":
      return (
        <div className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5" style={{ background: "#F3FAFA", color: "#0F2929", fontFamily }}>
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            {/* Molecular hexagonal lattice */}
            <polygon points="184,26 206,39 206,65 184,78 162,65 162,39" fill="#0F766E" fillOpacity="0.1" stroke="#0F766E" strokeWidth="1.3" />
            <polygon points="206,65 228,78 228,104 206,117 184,104 184,78" fill="#0284C7" fillOpacity="0.09" stroke="#0F766E" strokeOpacity="0.55" strokeWidth="1.2" />
            <circle cx="184" cy="26" r="3" fill="#0F766E" />
            <circle cx="206" cy="65" r="3.5" fill="#0284C7" />
            <circle cx="162" cy="65" r="3" fill="#0F766E" />
            <circle cx="184" cy="104" r="3" fill="#0F766E" />
          </svg>
          <div className="relative z-10 flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-[#0F766E]" />
            <span className="text-[7.5px] font-bold tracking-[0.14em] text-[#0F766E]">BIOTECH · LAB</span>
          </div>
          <div className="relative z-10 max-w-[60%]">
            <div className="whitespace-pre-line text-[13.5px] font-bold leading-[1.18] text-[#0F2929]">
              {isEn ? "Clinical\nDiscovery" : "生命科学与\n临床数据"}
            </div>
            <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#0F766E] px-2 py-0.5 text-[7.5px] font-bold text-white">
              98.4%
            </div>
          </div>
        </div>
      );

    /* 16. CAPITAL BURGUNDY — Heritage Investment Banking Column + Stacked Bars */
    case "capital-burgundy":
      return (
        <div className="relative flex h-full w-full overflow-hidden" style={{ background: "#FAF7F2", color: "#1A1918", fontFamily }}>
          <div className="flex w-10 shrink-0 flex-col items-center justify-between py-3 text-white" style={{ background: "#7F1D1D" }}>
            <span className="text-[8px] font-bold tracking-widest">26</span>
            <span className="h-8 w-[1px] bg-white/35" />
            <span className="text-[7px] opacity-80">M&amp;A</span>
          </div>
          <svg viewBox="0 0 200 150" className="pointer-events-none absolute right-0 top-0 h-full w-[82%]" aria-hidden="true">
            <line x1="14" y1="32" x2="186" y2="32" stroke="#E5DFD5" strokeWidth="1" />
            <rect x="128" y="88" width="12" height="42" rx="1.5" fill="#E5DFD5" />
            <rect x="145" y="72" width="12" height="58" rx="1.5" fill="#B45309" fillOpacity="0.55" />
            <rect x="162" y="54" width="12" height="76" rx="1.5" fill="#7F1D1D" />
          </svg>
          <div className="relative z-10 flex flex-1 flex-col justify-between p-3">
            <div className="text-[7.5px] font-bold tracking-[0.16em] text-[#7F1D1D] uppercase">
              CAPITAL RESERVE
            </div>
            <div className="max-w-[66%]">
              <div className="whitespace-pre-line text-[13.5px] font-bold leading-[1.18] text-[#1A1918]">
                {isEn ? "Annual Market\nOutlook" : "经典投行\n宏观研报"}
              </div>
              <div className="mt-1.5 h-[1px] w-8 bg-[#B45309]" />
            </div>
          </div>
        </div>
      );

    /* Fallback for User's Custom Logo / Imported .pptx Brand Theme */
    default:
      return (
        <div className="relative flex h-full w-full flex-col justify-between overflow-hidden p-3.5" style={{ background: theme.bg, color: theme.ink, fontFamily }}>
          <svg viewBox="0 0 240 150" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <polygon points="154,0 240,0 240,150 128,150" fill={theme.accent} fillOpacity="0.14" />
            <circle cx="192" cy="56" r="28" fill={theme.accent} fillOpacity="0.88" />
            <circle cx="176" cy="96" r="14" fill={theme.chartPalette[1] ?? theme.ink} fillOpacity="0.55" />
          </svg>
          <span
            className="relative z-10 w-fit rounded-full px-2 py-0.5 text-[7.5px] font-bold tracking-wider"
            style={{ background: theme.accent, color: theme.accentInk }}
          >
            BRAND CUSTOM
          </span>
          <div className="relative z-10 max-w-[64%]">
            <div className="text-[14px] font-bold leading-tight">{isEn ? theme.name : theme.nameZh}</div>
            <div className="mt-1.5 flex gap-1">
              {theme.chartPalette.slice(0, 4).map((c, i) => (
                <span key={i} className="h-2 w-4 rounded-full" style={{ background: c }} />
              ))}
            </div>
          </div>
        </div>
      );
  }
};

export const ThemePosterCard: React.FC<ThemePosterCardProps> = ({
  theme,
  selected,
  isEn,
  onSelect,
  onPreview,
}) => {
  const title = isEn ? theme.name : theme.nameZh;
  const sub = isEn ? theme.tagline : theme.taglineZh;

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={onPreview}
      data-selected={selected}
      className="cir-card pd-lift group relative flex cursor-pointer flex-col overflow-hidden p-2 text-left"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[10px] border border-black/[0.06]">
        {renderBespokePoster(theme, isEn)}
        {selected && (
          <span
            className="absolute right-2 top-2 z-20 flex h-5 w-5 items-center justify-center rounded-full text-white shadow-sm"
            style={{ background: "var(--signal)" }}
          >
            <Check className="h-3 w-3" />
          </span>
        )}
      </div>

      <div className="mt-2 px-1 pb-0.5">
        <div className="flex items-center justify-between gap-1 text-[12.5px]">
          <span className="truncate font-semibold">{title}</span>
          <span className="shrink-0 text-[10.5px]" style={{ color: "var(--ink-muted)" }}>
            {theme.isDark ? (isEn ? "Dark" : "深色") : isEn ? "Light" : "浅色"}
          </span>
        </div>
        {sub && (
          <div className="mt-0.5 truncate text-[11px]" style={{ color: "var(--ink-muted)" }}>
            {sub}
          </div>
        )}
      </div>
    </button>
  );
};
