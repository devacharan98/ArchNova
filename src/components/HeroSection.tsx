"use client";

import Image from "next/image";
import { useState } from "react";

export interface HeroSectionProps {
  onStartDesigning: () => void;
}

type ViewMode = "2d" | "transform" | "3d";

const VIEW_MODES: { id: ViewMode; label: string; tag: string }[] = [
  { id: "2d", label: "2D PLAN", tag: "ORTHOGRAPHIC SHEET" },
  { id: "transform", label: "2D → 3D", tag: "STRUCTURAL EXTRUSION" },
  { id: "3d", label: "3D MODEL", tag: "VOLUMETRIC MASSING" },
];

export function HeroSection({ onStartDesigning }: HeroSectionProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("transform");

  const activeMode =
    VIEW_MODES.find((mode) => mode.id === viewMode) ?? VIEW_MODES[1];
  const showPlanOverlay = viewMode === "2d" || viewMode === "transform";

  return (
    <section
      id="home"
      className="relative overflow-hidden bg-[#F1F0EC] text-[#171717] border-b border-[#B8B8B4]"
    >
      {/* Subtle architectural structural grid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(184, 184, 180, 0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(184, 184, 180, 0.35) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />

      {/* Vertical editorial structural guide lines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-px -translate-x-1/2 bg-[#B8B8B4]/50 lg:block"
      />

      <div className="relative mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        {/* Top architectural index strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#B8B8B4] py-4 text-[11px] font-mono uppercase tracking-[0.18em] text-[#171717]/75">
          <div className="flex items-center gap-2.5">
            <span className="inline-block h-2 w-2 bg-[#F04B1D]" />
            <span className="h-px w-6 bg-[#F04B1D]" />
            <span className="font-medium text-[#171717]">
              ARCHITECTURAL INTELLIGENCE / 01
            </span>
          </div>
          <div className="flex items-center gap-4 text-[10px] text-[#171717]/65">
            <span>SHEET A-101</span>
            <span className="hidden sm:inline">•</span>
            <span className="hidden sm:inline">GRID 12,400 × 8,600 MM</span>
          </div>
        </div>

        {/* Asymmetrical 12-column editorial grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-[#B8B8B4]">
          {/* Left editorial typography & action column */}
          <div className="flex flex-col justify-between py-12 sm:py-16 lg:col-span-6 lg:py-20 lg:pr-12">
            <div>
              <div className="mb-6 inline-flex items-center gap-2 border border-[#B8B8B4] bg-[#FFFFFF]/70 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#171717]">
                <span className="h-1.5 w-1.5 bg-[#F04B1D]" />
                <span>2D PLAN → 3D MODEL</span>
              </div>

              <h1 className="font-display text-5xl font-bold uppercase leading-[0.92] tracking-[-0.03em] text-[#171717] sm:text-6xl md:text-7xl xl:text-[5.25rem]">
                <span className="block">FROM PAPER</span>
                <span className="mt-1 block text-[#171717]">
                  TO REALITY<span className="text-[#F04B1D]">.</span>
                </span>
              </h1>

              <p className="mt-7 max-w-xl font-sans text-base leading-relaxed text-[#171717]/80 sm:text-lg">
                Transform architectural floor plans into interactive 3D
                buildings. Visualize, explore and reshape your designs with
                ArchNova.
              </p>

              {/* Action buttons */}
              <div className="mt-9 flex flex-col gap-3.5 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={onStartDesigning}
                  className="group inline-flex cursor-pointer items-center justify-center gap-3 bg-[#F04B1D] px-7 py-4 font-mono text-xs font-medium uppercase tracking-[0.16em] text-[#FFFFFF] transition-colors duration-200 hover:bg-[#171717] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171717]"
                >
                  <span>START DESIGNING</span>
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-200 group-hover:translate-x-1"
                  >
                    →
                  </span>
                </button>

                <a
                  href="#how-it-works"
                  className="inline-flex items-center justify-center border border-[#171717] bg-transparent px-7 py-4 font-mono text-xs font-medium uppercase tracking-[0.16em] text-[#171717] transition-colors duration-200 hover:bg-[#171717] hover:text-[#F1F0EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171717]"
                >
                  EXPLORE OUR PLATFORM
                </a>
              </div>
            </div>

            {/* Bottom drafting specification bar */}
            <div className="mt-12 grid grid-cols-3 border-t border-[#B8B8B4] pt-6 font-mono text-[11px] uppercase tracking-[0.12em]">
              <div className="pr-3">
                <span className="block text-[10px] text-[#171717]/55">
                  INPUT FORMAT
                </span>
                <span className="mt-1 block font-medium text-[#171717]">
                  2D FLOOR PLAN
                </span>
              </div>
              <div className="border-l border-[#B8B8B4] px-3">
                <span className="block text-[10px] text-[#171717]/55">
                  OUTPUT MODEL
                </span>
                <span className="mt-1 block font-medium text-[#171717]">
                  3D ARCHITECTURE
                </span>
              </div>
              <div className="border-l border-[#B8B8B4] pl-3">
                <span className="block text-[10px] text-[#171717]/55">
                  METRIC SCALE
                </span>
                <span className="mt-1 block font-medium text-[#F04B1D]">
                  1:100 CAD
                </span>
              </div>
            </div>
          </div>

          {/* Right asymmetrical interactive architectural visualization column */}
          <div className="flex flex-col justify-between pb-12 pt-2 lg:col-span-6 lg:py-12 lg:pl-10">
            <div className="border border-[#B8B8B4] bg-[#FFFFFF] shadow-[0_18px_42px_-24px_rgba(23,23,23,0.22)]">
              {/* Viewport header with explicit badge & interactive switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#B8B8B4] bg-[#F1F0EC] px-4 py-3">
                <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#171717]">
                  <span className="inline-block h-2 w-2 bg-[#F04B1D]" />
                  <span className="font-medium">2D PLAN → 3D MODEL</span>
                </div>

                <div
                  role="tablist"
                  aria-label="Architectural view mode"
                  className="inline-flex border border-[#171717] bg-[#FFFFFF] p-0.5"
                >
                  {VIEW_MODES.map((mode) => {
                    const isActive = viewMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setViewMode(mode.id)}
                        className={`cursor-pointer px-2.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] transition-colors duration-150 sm:px-3 ${
                          isActive
                            ? "bg-[#171717] text-[#F1F0EC]"
                            : "text-[#171717]/70 hover:bg-[#F1F0EC] hover:text-[#171717]"
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Interactive visual frame */}
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#E7E5DF]">
                {/* Base 3D concrete architectural photography */}
                <Image
                  src="/images/hero-architecture.png"
                  alt="Architectural concrete 3D building visualization transformed from 2D floor plan"
                  fill
                  priority
                  sizes="(min-width: 1024px) 50vw, 100vw"
                  className={`object-cover grayscale contrast-115 transition-all duration-500 ${
                    viewMode === "2d"
                      ? "scale-[1.02] opacity-12"
                      : viewMode === "transform"
                        ? "scale-100 opacity-95"
                        : "scale-100 opacity-100"
                  }`}
                />

                {/* Tonal architectural wash in 2D/transform modes for crisp CAD line legibility */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
                    viewMode === "2d"
                      ? "bg-[#F1F0EC]/92 opacity-100"
                      : viewMode === "transform"
                        ? "bg-[#F1F0EC]/28 opacity-100"
                        : "bg-gradient-to-t from-[#171717]/20 via-transparent to-transparent opacity-100"
                  }`}
                />

                {/* Precision 2D Architectural Floor Plan SVG Overlay */}
                <svg
                  viewBox="0 0 800 600"
                  role="img"
                  aria-label="Precision 2D architectural floor plan with grid axes, walls, door swings, and metric dimensions"
                  className={`pointer-events-none absolute inset-0 h-full w-full transition-all duration-500 ${
                    showPlanOverlay
                      ? "opacity-100 translate-y-0"
                      : "opacity-0 translate-y-2"
                  }`}
                >
                  <defs>
                    <pattern
                      id="hero-cad-minor"
                      width="20"
                      height="20"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 20 0 L 0 0 0 20"
                        fill="none"
                        stroke={
                          viewMode === "2d"
                            ? "rgba(23,23,23,0.08)"
                            : "rgba(23,23,23,0.12)"
                        }
                        strokeWidth="0.75"
                      />
                    </pattern>
                    <pattern
                      id="hero-wall-hatch"
                      width="8"
                      height="8"
                      patternTransform="rotate(45 0 0)"
                      patternUnits="userSpaceOnUse"
                    >
                      <line
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="8"
                        stroke="#171717"
                        strokeWidth="1.2"
                      />
                    </pattern>
                  </defs>

                  {/* Fine drafting grid */}
                  <rect
                    x="0"
                    y="0"
                    width="800"
                    height="600"
                    fill="url(#hero-cad-minor)"
                  />

                  {/* Grid Axes Top: A - D */}
                  {[
                    { label: "A", x: 140 },
                    { label: "B", x: 310 },
                    { label: "C", x: 485 },
                    { label: "D", x: 660 },
                  ].map((axis) => (
                    <g key={axis.label}>
                      <line
                        x1={axis.x}
                        y1="56"
                        x2={axis.x}
                        y2="532"
                        stroke="#171717"
                        strokeOpacity="0.28"
                        strokeWidth="1"
                        strokeDasharray="6 4"
                      />
                      <circle
                        cx={axis.x}
                        cy="40"
                        r="13"
                        fill="#F1F0EC"
                        stroke="#171717"
                        strokeWidth="1.25"
                      />
                      <text
                        x={axis.x}
                        y="44"
                        textAnchor="middle"
                        fill="#171717"
                        fontSize="11"
                        fontFamily="monospace"
                        fontWeight="600"
                      >
                        {axis.label}
                      </text>
                    </g>
                  ))}

                  {/* Grid Axes Left: 1 - 4 */}
                  {[
                    { label: "1", y: 120 },
                    { label: "2", y: 245 },
                    { label: "3", y: 375 },
                    { label: "4", y: 495 },
                  ].map((axis) => (
                    <g key={axis.label}>
                      <line
                        x1="66"
                        y1={axis.y}
                        x2="726"
                        y2={axis.y}
                        stroke="#171717"
                        strokeOpacity="0.28"
                        strokeWidth="1"
                        strokeDasharray="6 4"
                      />
                      <circle
                        cx="44"
                        cy={axis.y}
                        r="13"
                        fill="#F1F0EC"
                        stroke="#171717"
                        strokeWidth="1.25"
                      />
                      <text
                        x="44"
                        y={axis.y + 4}
                        textAnchor="middle"
                        fill="#171717"
                        fontSize="11"
                        fontFamily="monospace"
                        fontWeight="600"
                      >
                        {axis.label}
                      </text>
                    </g>
                  ))}

                  {/* Metric Dimension Line Top: 12,400 MM */}
                  <g>
                    <line
                      x1="140"
                      y1="78"
                      x2="660"
                      y2="78"
                      stroke="#F04B1D"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="140"
                      y1="70"
                      x2="140"
                      y2="86"
                      stroke="#F04B1D"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="660"
                      y1="70"
                      x2="660"
                      y2="86"
                      stroke="#F04B1D"
                      strokeWidth="1.5"
                    />
                    <rect
                      x="346"
                      y="67"
                      width="108"
                      height="21"
                      fill="#171717"
                    />
                    <text
                      x="400"
                      y="81"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="11"
                      fontFamily="monospace"
                      fontWeight="600"
                      letterSpacing="1"
                    >
                      12,400 MM
                    </text>
                  </g>

                  {/* Sub-dimension right side: 8,600 MM */}
                  <g>
                    <line
                      x1="710"
                      y1="120"
                      x2="710"
                      y2="495"
                      stroke="#171717"
                      strokeWidth="1.2"
                    />
                    <line
                      x1="702"
                      y1="120"
                      x2="718"
                      y2="120"
                      stroke="#171717"
                      strokeWidth="1.2"
                    />
                    <line
                      x1="702"
                      y1="495"
                      x2="718"
                      y2="495"
                      stroke="#171717"
                      strokeWidth="1.2"
                    />
                    <rect
                      x="674"
                      y="296"
                      width="72"
                      height="20"
                      fill="#F1F0EC"
                      stroke="#171717"
                      strokeWidth="1"
                    />
                    <text
                      x="710"
                      y="310"
                      textAnchor="middle"
                      fill="#171717"
                      fontSize="10"
                      fontFamily="monospace"
                      fontWeight="600"
                    >
                      8,600 MM
                    </text>
                  </g>

                  {/* Architectural Floor Plan Perimeter & Interior Walls */}
                  <g>
                    {/* Semi-opaque floor plate in 2D mode, subtle frame in transform */}
                    <rect
                      x="140"
                      y="120"
                      width="520"
                      height="375"
                      fill={
                        viewMode === "2d"
                          ? "rgba(255, 255, 255, 0.72)"
                          : "rgba(241, 240, 236, 0.16)"
                      }
                    />

                    {/* Main exterior structural walls with openings */}
                    {/* Top wall (with window glazing span between B & C) */}
                    <rect
                      x="136"
                      y="116"
                      width="194"
                      height="12"
                      fill="#171717"
                    />
                    <rect
                      x="330"
                      y="119"
                      width="135"
                      height="6"
                      fill="#F1F0EC"
                      stroke="#171717"
                      strokeWidth="1.2"
                    />
                    <line
                      x1="330"
                      y1="122"
                      x2="465"
                      y2="122"
                      stroke="#F04B1D"
                      strokeWidth="1.2"
                    />
                    <rect
                      x="465"
                      y="116"
                      width="199"
                      height="12"
                      fill="#171717"
                    />

                    {/* Left exterior wall */}
                    <rect
                      x="136"
                      y="116"
                      width="12"
                      height="154"
                      fill="#171717"
                    />
                    {/* Glazed bay */}
                    <rect
                      x="139"
                      y="270"
                      width="6"
                      height="85"
                      fill="#F1F0EC"
                      stroke="#171717"
                      strokeWidth="1.2"
                    />
                    <rect
                      x="136"
                      y="355"
                      width="12"
                      height="144"
                      fill="#171717"
                    />

                    {/* Right exterior wall */}
                    <rect
                      x="652"
                      y="116"
                      width="12"
                      height="383"
                      fill="#171717"
                    />

                    {/* Bottom exterior wall with main entry gap */}
                    <rect
                      x="136"
                      y="487"
                      width="144"
                      height="12"
                      fill="#171717"
                    />
                    <rect
                      x="344"
                      y="487"
                      width="320"
                      height="12"
                      fill="#171717"
                    />

                    {/* Interior structural partitions */}
                    <rect
                      x="306"
                      y="128"
                      width="8"
                      height="160"
                      fill="#171717"
                    />
                    <rect
                      x="306"
                      y="340"
                      width="8"
                      height="147"
                      fill="#171717"
                    />
                    <rect
                      x="148"
                      y="241"
                      width="112"
                      height="8"
                      fill="#171717"
                    />
                    <rect
                      x="481"
                      y="128"
                      width="8"
                      height="125"
                      fill="#171717"
                    />
                    <rect
                      x="314"
                      y="371"
                      width="206"
                      height="8"
                      fill="#171717"
                    />
                    <rect
                      x="570"
                      y="371"
                      width="82"
                      height="8"
                      fill="#171717"
                    />

                    {/* Structural columns at grid intersections */}
                    {[
                      [140, 120],
                      [310, 120],
                      [485, 120],
                      [660, 120],
                      [140, 245],
                      [310, 245],
                      [140, 375],
                      [310, 375],
                      [485, 375],
                      [660, 375],
                      [140, 495],
                      [310, 495],
                      [660, 495],
                    ].map(([cx, cy], idx) => (
                      <rect
                        key={idx}
                        x={cx - 6}
                        y={cy - 6}
                        width="12"
                        height="12"
                        fill="#171717"
                        stroke="#F04B1D"
                        strokeWidth="1.2"
                      />
                    ))}
                  </g>

                  {/* Door Swings (Precision CAD Arcs) */}
                  <g fill="none" stroke="#F04B1D" strokeWidth="1.5">
                    {/* Entry door at bottom */}
                    <line x1="280" y1="493" x2="280" y2="435" />
                    <path
                      d="M 280 435 A 58 58 0 0 1 338 493"
                      strokeDasharray="4 3"
                    />

                    {/* Studio partition door */}
                    <line x1="260" y1="245" x2="260" y2="292" />
                    <path
                      d="M 260 292 A 47 47 0 0 0 307 245"
                      strokeDasharray="4 3"
                    />

                    {/* Central gallery passage door */}
                    <line x1="310" y1="288" x2="362" y2="288" />
                    <path
                      d="M 362 288 A 52 52 0 0 1 310 340"
                      strokeDasharray="4 3"
                    />

                    {/* Terrace / Pavilion door */}
                    <line x1="520" y1="375" x2="520" y2="325" />
                    <path
                      d="M 520 325 A 50 50 0 0 1 570 375"
                      strokeDasharray="4 3"
                    />
                  </g>

                  {/* Room labels */}
                  <g
                    fontFamily="monospace"
                    fontSize="10"
                    fontWeight="600"
                    fill="#171717"
                  >
                    <rect
                      x="170"
                      y="165"
                      width="104"
                      height="24"
                      fill="#F1F0EC"
                      fillOpacity="0.88"
                      stroke="#B8B8B4"
                    />
                    <text x="222" y="181" textAnchor="middle">
                      01 STUDIO
                    </text>

                    <rect
                      x="352"
                      y="222"
                      width="110"
                      height="24"
                      fill="#F1F0EC"
                      fillOpacity="0.88"
                      stroke="#B8B8B4"
                    />
                    <text x="407" y="238" textAnchor="middle">
                      02 ATRIUM
                    </text>

                    <rect
                      x="398"
                      y="420"
                      width="120"
                      height="24"
                      fill="#F1F0EC"
                      fillOpacity="0.88"
                      stroke="#B8B8B4"
                    />
                    <text x="458" y="436" textAnchor="middle">
                      03 PAVILION
                    </text>
                  </g>

                  {/* Extrusion projection lines in 2D -> 3D transform mode */}
                  {viewMode === "transform" && (
                    <g stroke="#F04B1D" strokeWidth="1.25">
                      <line
                        x1="485"
                        y1="120"
                        x2="525"
                        y2="92"
                        strokeDasharray="3 3"
                      />
                      <line
                        x1="660"
                        y1="120"
                        x2="700"
                        y2="92"
                        strokeDasharray="3 3"
                      />
                      <line
                        x1="660"
                        y1="495"
                        x2="700"
                        y2="467"
                        strokeDasharray="3 3"
                      />
                      <circle cx="525" cy="92" r="3" fill="#F04B1D" />
                      <circle cx="700" cy="92" r="3" fill="#F04B1D" />
                      <circle cx="700" cy="467" r="3" fill="#F04B1D" />
                    </g>
                  )}

                  {/* Section cut line A-A */}
                  <g>
                    <line
                      x1="104"
                      y1="312"
                      x2="692"
                      y2="312"
                      stroke="#F04B1D"
                      strokeWidth="1.5"
                      strokeDasharray="12 4 3 4"
                    />
                    <rect
                      x="86"
                      y="300"
                      width="24"
                      height="24"
                      fill="#F04B1D"
                    />
                    <text
                      x="98"
                      y="316"
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="11"
                      fontFamily="monospace"
                      fontWeight="700"
                    >
                      A
                    </text>
                  </g>

                  {/* North Arrow */}
                  <g transform="translate(730, 520)">
                    <circle
                      cx="0"
                      cy="0"
                      r="22"
                      fill="#F1F0EC"
                      fillOpacity="0.92"
                      stroke="#171717"
                      strokeWidth="1.25"
                    />
                    <polygon points="0,-16 6,4 0,0 -6,4" fill="#F04B1D" />
                    <polygon points="0,16 6,4 0,0 -6,4" fill="#171717" />
                    <text
                      x="0"
                      y="-27"
                      textAnchor="middle"
                      fill="#171717"
                      fontSize="11"
                      fontFamily="monospace"
                      fontWeight="700"
                    >
                      N
                    </text>
                  </g>
                </svg>

                {/* Minimal corner datum markers for 3D-only mode */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-3"
                >
                  <span className="absolute left-0 top-0 h-3 w-3 border-l-2 border-t-2 border-[#F04B1D]" />
                  <span className="absolute right-0 top-0 h-3 w-3 border-r-2 border-t-2 border-[#F04B1D]" />
                  <span className="absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-[#F04B1D]" />
                  <span className="absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-[#F04B1D]" />
                </div>
              </div>

              {/* Viewport footer readout */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#B8B8B4] bg-[#F1F0EC] px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#171717]/80">
                <span>
                  ACTIVE LAYER:{" "}
                  <strong className="font-semibold text-[#171717]">
                    {activeMode.tag}
                  </strong>
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 bg-[#F04B1D]" />
                  <span>GRID A–D / 1–4 • ELEV +0.00M</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
