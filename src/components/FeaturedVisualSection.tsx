import React from "react";
import Image from "next/image";

const AUDIENCE_SPECS = [
  {
    code: "ARCH",
    discipline: "Architects",
    detail: "Validate spatial massing, daylighting sightlines, and structural proportions early.",
  },
  {
    code: "CIVL",
    discipline: "Civil Engineers",
    detail: "Inspect load-bearing alignments, floor-to-floor elevations, and enclosure geometry.",
  },
  {
    code: "PLAN",
    discipline: "Urban Planners",
    detail: "Evaluate building footprints and volumetric envelope context at scale.",
  },
  {
    code: "HOME",
    discipline: "Homeowners",
    detail: "Walk through room layouts and test remodel options before breaking ground.",
  },
];

export function FeaturedVisualSection() {
  return (
    <section
      id="about"
      aria-labelledby="featured-visual-heading"
      className="bg-[#F1F0EC] text-[#171717] border-b border-[#B8B8B4]"
    >
      <div className="max-w-[1440px] mx-auto border-x border-[#B8B8B4]">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Editorial Column */}
          <div className="lg:col-span-5 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-10 border-b lg:border-b-0 lg:border-r border-[#B8B8B4] bg-[#FFFFFF]">
            <div>
              <div className="flex items-center gap-3 mb-6">
                <span className="inline-block w-2 h-2 bg-[#F04B1D]" aria-hidden="true" />
                <span className="font-mono text-xs uppercase tracking-[0.18em] text-[#171717]/80">
                  ARCHITECTURAL SHOWCASE / 04
                </span>
              </div>

              <h2
                id="featured-visual-heading"
                className="font-display text-4xl sm:text-5xl lg:text-[3.25rem] font-bold uppercase tracking-[-0.03em] leading-[0.95] text-[#171717] mb-8"
              >
                YOUR IDEAS.
                <br />
                IN THREE
                <br />
                DIMENSIONS.
              </h2>

              <div className="space-y-4 font-sans text-base leading-relaxed text-[#171717]/80">
                <p>
                  Flat 2D drawings carry intent, but three-dimensional geometry
                  makes space legible. ArchNova bridges technical plan sheets and
                  tangible architectural form so every stakeholder reads the same
                  building.
                </p>
                <p>
                  Designed for architects, civil engineers, planners, and
                  homeowners who need to move seamlessly from orthographic linework
                  to spatial clarity without fighting complex modeling tools.
                </p>
              </div>
            </div>

            {/* Discipline Specification List */}
            <div className="pt-6 border-t border-[#B8B8B4]">
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#171717]/60 mb-4">
                BUILT FOR EVERY SPATIAL DISCIPLINE
              </div>
              <div className="border-t border-[#B8B8B4]">
                {AUDIENCE_SPECS.map((item) => (
                  <div
                    key={item.code}
                    className="grid grid-cols-12 gap-3 py-3 border-b border-[#B8B8B4] items-baseline"
                  >
                    <span className="col-span-3 sm:col-span-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#F04B1D]">
                      {item.code}
                    </span>
                    <span className="col-span-9 sm:col-span-4 font-display text-sm font-bold uppercase tracking-[0.02em] text-[#171717]">
                      {item.discipline}
                    </span>
                    <p className="col-span-12 sm:col-span-6 font-sans text-xs sm:text-sm leading-snug text-[#171717]/75">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Featured Elevation Visual Column */}
          <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-6 bg-[#F1F0EC]">
            {/* Top CAD Coordinate Ruler & Metadata */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#B8B8B4] font-mono text-[11px] uppercase tracking-[0.16em] text-[#171717]">
              <div className="flex items-center gap-4">
                <span>SCALE 1:100</span>
                <span className="text-[#B8B8B4]">|</span>
                <span className="text-[#F04B1D] font-medium">ELEVATION +12.40M</span>
              </div>
              <div className="text-[#171717]/65">AXIS A–D / 01–04</div>
            </div>

            {/* Framed Architectural Visualization */}
            <div className="relative bg-[#FFFFFF] border border-[#171717] p-3 sm:p-4">
              {/* Top CAD Ticks */}
              <div
                aria-hidden="true"
                className="flex items-center justify-between px-2 pb-2 font-mono text-[10px] text-[#171717]/55 tracking-[0.2em]"
              >
                <span>+00.00</span>
                <span>+04.20</span>
                <span className="text-[#F04B1D]">+08.40</span>
                <span>+12.40</span>
              </div>

              <div className="relative aspect-[4/3] w-full overflow-hidden border border-[#B8B8B4] bg-[#171717]/5">
                <Image
                  src="/images/featured-elevation.png"
                  alt="Detailed 3D architectural building elevation rendered in clean concrete and glass geometry"
                  fill
                  sizes="(min-width: 1024px) 58vw, 100vw"
                  className="object-cover grayscale contrast-110"
                />

                {/* CAD Crosshair & Datum Overlay */}
                <div className="pointer-events-none absolute inset-0">
                  {/* Horizontal datum line */}
                  <div className="absolute left-0 right-0 bottom-[22%] border-t border-dashed border-[#F04B1D]/80" />
                  <span className="absolute right-3 bottom-[22%] -translate-y-1/2 bg-[#171717] text-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] tracking-[0.14em]">
                    DATUM +0.00M
                  </span>

                  {/* Corner CAD registration ticks */}
                  <span className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-[#F04B1D]" />
                  <span className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-[#FFFFFF]/80" />
                  <span className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-[#FFFFFF]/80" />
                  <span className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-[#F04B1D]" />
                </div>
              </div>

              {/* Architectural Drawing Title Block */}
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 border border-[#B8B8B4] font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.14em]">
                <div className="p-2.5 border-b sm:border-b-0 border-r border-[#B8B8B4]">
                  <span className="block text-[#171717]/55">SHEET</span>
                  <span className="text-[#171717] font-medium">AN-ELV-04</span>
                </div>
                <div className="p-2.5 border-b sm:border-b-0 sm:border-r border-[#B8B8B4]">
                  <span className="block text-[#171717]/55">PROJECTION</span>
                  <span className="text-[#171717] font-medium">3D ELEVATION</span>
                </div>
                <div className="p-2.5 border-r border-[#B8B8B4]">
                  <span className="block text-[#171717]/55">SCALE</span>
                  <span className="text-[#171717] font-medium">1 : 100 METRIC</span>
                </div>
                <div className="p-2.5">
                  <span className="block text-[#171717]/55">HEIGHT</span>
                  <span className="text-[#F04B1D] font-medium">+12.40M</span>
                </div>
              </div>
            </div>

            {/* Bottom Coordinate Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] uppercase tracking-[0.15em] text-[#171717]/65">
              <span>ORTHOGRAPHIC PLAN → VOLUMETRIC ELEVATION</span>
              <span>UNIT SYSTEM: MILLIMETERS / METERS</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default FeaturedVisualSection;
