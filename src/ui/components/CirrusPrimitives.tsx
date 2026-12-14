import React from "react";

export const CirArrowUpRight: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className ? `cir-btn__arrow ${className}` : "cir-btn__arrow"}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M7 17 17 7" />
    <path d="M7 7h10v10" />
  </svg>
);

export const PrismMark: React.FC<{ size?: number; animated?: boolean }> = ({
  size = 30,
  animated = true,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={animated ? "pd-logo-animated shrink-0" : "shrink-0"}
    aria-hidden="true"
  >
    {/* Obsidian rounded squircle container — zero AI purple gradient */}
    <rect
      x="1"
      y="1"
      width="38"
      height="38"
      rx="11"
      fill="var(--brand)"
      stroke="var(--border-subtle)"
      strokeWidth="1"
    />
    {/* Crisp geometric prism body */}
    <path d="M20 8.5L31 28.5H9L20 8.5Z" fill="var(--brand-fg)" fillOpacity="0.96" />
    {/* Right shaded origami facet with gentle breathing refraction */}
    <path
      d="M20 8.5L31 28.5H20V8.5Z"
      fill="#2E7DEF"
      className={animated ? "pd-logo-facet" : undefined}
      fillOpacity="0.45"
    />
    {/* Subtle bottom refractive edge */}
    <path
      d="M14.5 28.5L20 18.5L25.5 28.5H14.5Z"
      fill="var(--brand)"
      fillOpacity="0.18"
    />
    {/* Minimal drifting light beam */}
    <line
      x1="24.5"
      y1="19"
      x2="33.5"
      y2="16.5"
      stroke="#2E7DEF"
      strokeWidth="1.75"
      strokeLinecap="round"
      className={animated ? "pd-logo-beam" : undefined}
    />
  </svg>
);

export const DraftingStatusPill: React.FC<{ label: string }> = ({ label }) => (
  <span className="cir-status-pill" role="status" aria-live="polite">
    <span className="cir-dots" aria-hidden="true">
      <span className="cir-dot" />
      <span className="cir-dot" />
      <span className="cir-dot" />
    </span>
    <span>{label}</span>
  </span>
);
