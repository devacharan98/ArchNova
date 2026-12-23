import React from "react";

export interface ArchNovaLogoProps {
  theme?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: {
    icon: 24,
    text: "text-base",
    gap: "gap-2",
    sub: "text-[9px]",
  },
  md: {
    icon: 30,
    text: "text-lg",
    gap: "gap-2.5",
    sub: "text-[10px]",
  },
  lg: {
    icon: 38,
    text: "text-2xl",
    gap: "gap-3",
    sub: "text-[11px]",
  },
} as const;

/**
 * Original geometric axonometric structural mark for ArchNova.
 * Represents a 2D floor plan footprint extruding into a 3D architectural volume.
 */
export function ArchNovaLogo({
  theme = "light",
  size = "md",
  showWordmark = true,
  className = "",
}: ArchNovaLogoProps) {
  const tokens = SIZE_MAP[size];
  const primaryStroke = theme === "dark" ? "#F1F0EC" : "#171717";
  const secondaryStroke = theme === "dark" ? "rgba(184, 184, 180, 0.45)" : "#B8B8B4";
  const textColor = theme === "dark" ? "text-[#F1F0EC]" : "text-[#171717]";

  return (
    <span className={`inline-flex items-center ${tokens.gap} select-none ${className}`}>
      <svg
        width={tokens.icon}
        height={tokens.icon}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* 2D Datum Footprint Grid */}
        <path
          d="M5 24.5L18 32L31 24.5L18 17L5 24.5Z"
          stroke={secondaryStroke}
          strokeWidth="1.25"
          strokeLinejoin="miter"
        />
        {/* Extruded 3D Axonometric Structural Frame */}
        <path
          d="M7 22.5V10.5L18 4L29 10.5V22.5"
          stroke={primaryStroke}
          strokeWidth="1.75"
          strokeLinejoin="miter"
        />
        {/* Interior Volumetric Wall & Ridge */}
        <path
          d="M18 4V17M7 10.5L18 17L29 10.5"
          stroke={primaryStroke}
          strokeWidth="1.5"
          strokeLinejoin="miter"
        />
        {/* Signal Orange Cantilever / Transformation Axis */}
        <path
          d="M18 17L25 21V26.5"
          stroke="#F04B1D"
          strokeWidth="2"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        <rect x="16.75" y="15.75" width="2.5" height="2.5" fill="#F04B1D" />
      </svg>

      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span
            className={`font-display font-bold tracking-[-0.03em] ${tokens.text} ${textColor}`}
          >
            ArchNova
          </span>
        </span>
      )}
    </span>
  );
}
