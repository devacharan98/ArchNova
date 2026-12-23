import React from "react";
import Image from "next/image";

interface SolutionItem {
  index: string;
  code: string;
  title: string;
  description: string;
  diagram: React.ReactNode;
}

const SOLUTIONS: SolutionItem[] = [
  {
    index: "01",
    code: "REC-2D",
    title: "Smart Plan Recognition",
    description:
      "Upload a floor-plan image and identify its architectural layout.",
    diagram: (
      <svg
        viewBox="0 0 220 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
        aria-hidden="true"
      >
        {/* Architectural grid lines */}
        <line x1="20" y1="16" x2="20" y2="104" stroke="#B8B8B4" strokeWidth="0.75" strokeDasharray="3 3" />
        <line x1="110" y1="16" x2="110" y2="104" stroke="#B8B8B4" strokeWidth="0.75" strokeDasharray="3 3" />
        <line x1="200" y1="16" x2="200" y2="104" stroke="#B8B8B4" strokeWidth="0.75" strokeDasharray="3 3" />
        <line x1="12" y1="24" x2="208" y2="24" stroke="#B8B8B4" strokeWidth="0.75" strokeDasharray="3 3" />
        <line x1="12" y1="96" x2="208" y2="96" stroke="#B8B8B4" strokeWidth="0.75" strokeDasharray="3 3" />

        {/* Outer structural walls */}
        <rect x="34" y="28" width="152" height="64" stroke="#171717" strokeWidth="2.2" />
        {/* Interior partitions */}
        <line x1="98" y1="28" x2="98" y2="72" stroke="#171717" strokeWidth="1.6" />
        <line x1="98" y1="58" x2="186" y2="58" stroke="#171717" strokeWidth="1.6" />

        {/* Door swing arc */}
        <path d="M98 72 L98 92" stroke="#171717" strokeWidth="1" strokeDasharray="2 2" />
        <path d="M98 92 A20 20 0 0 1 78 72" stroke="#F04B1D" strokeWidth="1.2" />
        <line x1="98" y1="72" x2="78" y2="72" stroke="#F04B1D" strokeWidth="1.2" />

        {/* Window opening */}
        <line x1="126" y1="28" x2="162" y2="28" stroke="#FFFFFF" strokeWidth="3.5" />
        <line x1="126" y1="27" x2="162" y2="27" stroke="#171717" strokeWidth="1" />
        <line x1="126" y1="29" x2="162" y2="29" stroke="#171717" strokeWidth="1" />

        {/* Detected wall vertex nodes */}
        <rect x="31" y="25" width="6" height="6" fill="#F04B1D" />
        <rect x="183" y="25" width="6" height="6" fill="#F04B1D" />
        <rect x="31" y="89" width="6" height="6" fill="#F04B1D" />
        <rect x="183" y="89" width="6" height="6" fill="#F04B1D" />
        <rect x="95" y="55" width="6" height="6" fill="#171717" />
      </svg>
    ),
  },
  {
    index: "02",
    code: "MOD-3D",
    title: "3D Visualization",
    description:
      "Transform a verified 2D layout into a navigable 3D building model.",
    diagram: (
      <svg
        viewBox="0 0 220 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
        aria-hidden="true"
      >
        {/* Ground isometric footprint */}
        <polygon
          points="110,98 46,72 110,46 174,72"
          stroke="#B8B8B4"
          strokeWidth="1"
          strokeDasharray="3 2"
        />

        {/* Extruded structural volume */}
        {/* Left facade */}
        <polygon
          points="56,70 110,92 110,50 56,28"
          fill="#F1F0EC"
          stroke="#171717"
          strokeWidth="1.6"
        />
        {/* Right facade */}
        <polygon
          points="110,92 164,70 164,28 110,50"
          fill="#FFFFFF"
          stroke="#171717"
          strokeWidth="1.6"
        />
        {/* Roof slab */}
        <polygon
          points="110,50 56,28 110,12 164,28"
          fill="#FFFFFF"
          stroke="#171717"
          strokeWidth="1.6"
        />

        {/* Facade architectural glazing divisions */}
        <line x1="74" y1="35" x2="74" y2="77" stroke="#B8B8B4" strokeWidth="1" />
        <line x1="92" y1="43" x2="92" y2="85" stroke="#B8B8B4" strokeWidth="1" />
        <line x1="128" y1="43" x2="128" y2="85" stroke="#B8B8B4" strokeWidth="1" />
        <line x1="146" y1="35" x2="146" y2="77" stroke="#B8B8B4" strokeWidth="1" />

        {/* Vertical extrusion datum arrow */}
        <line x1="184" y1="74" x2="184" y2="26" stroke="#F04B1D" strokeWidth="1.5" />
        <polyline points="180,32 184,26 188,32" stroke="#F04B1D" strokeWidth="1.5" />
        <line x1="178" y1="74" x2="190" y2="74" stroke="#F04B1D" strokeWidth="1" />
      </svg>
    ),
  },
  {
    index: "03",
    code: "MOD-EDIT",
    title: "Intelligent Remodeling",
    description:
      "Modify room dimensions, walls, doors, windows and building layouts.",
    diagram: (
      <svg
        viewBox="0 0 220 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
        aria-hidden="true"
      >
        {/* Outer plan boundary */}
        <rect x="34" y="24" width="152" height="68" stroke="#171717" strokeWidth="1.8" />

        {/* Original wall position (ghosted) */}
        <line x1="96" y1="24" x2="96" y2="92" stroke="#B8B8B4" strokeWidth="1.2" strokeDasharray="3 3" />

        {/* Remodeled wall position */}
        <line x1="124" y1="24" x2="124" y2="92" stroke="#F04B1D" strokeWidth="2" />

        {/* Shift vector indicator */}
        <line x1="96" y1="58" x2="120" y2="58" stroke="#F04B1D" strokeWidth="1.5" />
        <polyline points="115,54 120,58 115,62" stroke="#F04B1D" strokeWidth="1.5" />

        {/* Parametric dimension bar at bottom */}
        <line x1="34" y1="103" x2="186" y2="103" stroke="#171717" strokeWidth="1" />
        <line x1="34" y1="98" x2="34" y2="108" stroke="#171717" strokeWidth="1" />
        <line x1="124" y1="98" x2="124" y2="108" stroke="#F04B1D" strokeWidth="1.2" />
        <line x1="186" y1="98" x2="186" y2="108" stroke="#171717" strokeWidth="1" />

        {/* Relocated window bay */}
        <rect x="142" y="21" width="28" height="6" fill="#FFFFFF" stroke="#F04B1D" strokeWidth="1.4" />
      </svg>
    ),
  },
  {
    index: "04",
    code: "EXP-OUT",
    title: "Architectural Export",
    description:
      "Save and export your generated designs and 3D models.",
    diagram: (
      <svg
        viewBox="0 0 220 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
        aria-hidden="true"
      >
        {/* Base sheet 2D */}
        <polygon
          points="110,98 48,78 110,58 172,78"
          fill="#F1F0EC"
          stroke="#B8B8B4"
          strokeWidth="1.2"
        />
        {/* Middle structural sheet */}
        <polygon
          points="110,78 48,58 110,38 172,58"
          fill="#FFFFFF"
          stroke="#171717"
          strokeWidth="1.4"
        />
        {/* Top volume sheet */}
        <polygon
          points="110,56 64,41 110,26 156,41"
          fill="#FFFFFF"
          stroke="#171717"
          strokeWidth="1.6"
        />
        {/* Signal Orange export vector */}
        <line x1="110" y1="41" x2="110" y2="12" stroke="#F04B1D" strokeWidth="1.8" />
        <polyline points="104,18 110,12 116,18" stroke="#F04B1D" strokeWidth="1.8" />

        {/* Corner registration ticks */}
        <path d="M24 26 L24 18 L32 18" stroke="#171717" strokeWidth="1.2" />
        <path d="M196 26 L196 18 L188 18" stroke="#171717" strokeWidth="1.2" />
        <path d="M24 94 L24 102 L32 102" stroke="#171717" strokeWidth="1.2" />
        <path d="M196 94 L196 102 L188 102" stroke="#171717" strokeWidth="1.2" />
      </svg>
    ),
  },
];

export function SolutionsSection() {
  return (
    <section
      id="features"
      aria-labelledby="solutions-heading"
      className="bg-[#F1F0EC] text-[#171717] border-b border-[#B8B8B4]"
    >
      <div className="max-w-[1440px] mx-auto border-x border-[#B8B8B4]">
        {/* Section Header Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#B8B8B4]">
          <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 lg:border-r border-[#B8B8B4]">
            <div className="flex items-center gap-3 mb-6">
              <span className="inline-block w-2 h-2 bg-[#F04B1D]" aria-hidden="true" />
              <span className="font-mono text-xs uppercase tracking-[0.18em] text-[#171717]/80">
                OUR SOLUTIONS / 02
              </span>
            </div>
            <h2
              id="solutions-heading"
              className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold uppercase tracking-[-0.03em] leading-[0.95] text-[#171717]"
            >
              DESIGNING SPACES
              <br />
              BEYOND LIMITS.
            </h2>
          </div>

          <div className="lg:col-span-5 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-6 border-t lg:border-t-0 border-[#B8B8B4] bg-[#FFFFFF]/60">
            <p className="font-sans text-base sm:text-lg leading-relaxed text-[#171717]/80 max-w-md">
              Built as a cohesive spatial pipeline—from recognizing raw floor
              plans to constructing navigable 3D geometry and exporting
              architectural deliverables.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#B8B8B4] font-mono text-[11px] uppercase tracking-[0.15em] text-[#171717]/70">
              <span>PIPELINE: 2D → 3D → EXPORT</span>
              <span className="text-[#F04B1D] font-medium">04 CORE CAPABILITIES</span>
            </div>
          </div>
        </div>

        {/* Architectural Banner Visual Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#B8B8B4] bg-[#FFFFFF]">
          <div className="lg:col-span-8 relative overflow-hidden border-b lg:border-b-0 lg:border-r border-[#B8B8B4] bg-[#171717]/5">
            <div className="relative aspect-[16/7] w-full overflow-hidden">
              <Image
                src="/images/solutions-pavilion.png"
                alt="Architectural concrete pavilion model demonstrating clean structural planes and daylighting"
                fill
                sizes="(min-width: 1024px) 66vw, 100vw"
                className="object-cover grayscale contrast-110 transition-transform duration-700 hover:scale-[1.02]"
              />
              {/* Precision CAD overlay border ticks */}
              <div className="pointer-events-none absolute inset-4 border border-[#FFFFFF]/35">
                <span className="absolute -top-0.5 -left-0.5 w-3 h-3 border-t-2 border-l-2 border-[#F04B1D]" />
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 border-b-2 border-r-2 border-[#F04B1D]" />
              </div>
              <div className="absolute bottom-4 left-4 bg-[#171717]/90 text-[#F1F0EC] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em]">
                FIG 02.A — SPATIAL PAVILION STUDY
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6 bg-[#F1F0EC]">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#171717]/60 mb-3">
                ARCHITECTURAL WORKFLOW
              </div>
              <p className="font-display text-xl sm:text-2xl font-bold uppercase tracking-[-0.02em] leading-tight text-[#171717]">
                STRUCTURAL CLARITY AT EVERY STAGE.
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-4 pt-4 border-t border-[#B8B8B4] font-mono text-xs">
              <div>
                <dt className="text-[#171717]/55 uppercase tracking-[0.12em]">INPUT</dt>
                <dd className="mt-1 text-[#171717] font-medium">2D FLOOR PLANS</dd>
              </div>
              <div>
                <dt className="text-[#171717]/55 uppercase tracking-[0.12em]">OUTPUT</dt>
                <dd className="mt-1 text-[#171717] font-medium">3D GEOMETRY</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Four Feature Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4">
          {SOLUTIONS.map((item, idx) => (
            <article
              key={item.index}
              className={[
                "group relative flex flex-col justify-between bg-[#FFFFFF] p-6 sm:p-8 transition-all duration-200 hover:bg-[#F1F0EC]/70 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-16px_rgba(23,23,23,0.18)]",
                idx < 3 ? "border-b xl:border-b-0 xl:border-r border-[#B8B8B4]" : "",
                idx === 0 || idx === 2 ? "md:border-r border-[#B8B8B4]" : "",
                idx < 2 ? "md:border-b xl:border-b-0 border-[#B8B8B4]" : "",
                "outline-none",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {/* Top Signal Orange Accent Bar on Hover */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] bg-transparent transition-colors duration-200 group-hover:bg-[#F04B1D]"
              />

              <div>
                {/* Card Header Metadata */}
                <div className="flex items-center justify-between pb-4 mb-6 border-b border-[#B8B8B4]">
                  <span className="font-mono text-xs font-medium tracking-[0.15em] text-[#171717]">
                    {item.index} <span className="text-[#B8B8B4]">/</span>{" "}
                    <span className="text-[#171717]/60">{item.code}</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="font-mono text-sm text-[#171717]/50 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-[#F04B1D]"
                  >
                    →
                  </span>
                </div>

                {/* Bespoke Geometric SVG Diagram */}
                <div className="mb-6 aspect-[11/6] w-full border border-[#B8B8B4] bg-[#F1F0EC]/50 p-3 transition-colors duration-200 group-hover:border-[#171717] group-hover:bg-[#FFFFFF]">
                  {item.diagram}
                </div>

                {/* Title & Description */}
                <h3 className="font-display text-xl font-bold uppercase tracking-[-0.02em] text-[#171717] mb-3">
                  {item.index} — {item.title}
                </h3>
                <p className="font-sans text-sm sm:text-base leading-relaxed text-[#171717]/75">
                  {item.description}
                </p>
              </div>

              {/* Card Bottom Coordinate Rule */}
              <div className="mt-8 pt-4 border-t border-[#B8B8B4]/70 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#171717]/55">
                <span>MODULE {item.index}</span>
                <span className="transition-colors duration-200 group-hover:text-[#171717]">
                  ARCHNOVA SPEC
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export default SolutionsSection;
