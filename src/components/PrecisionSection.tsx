import Image from "next/image";

export interface PrecisionSectionProps {
  id?: string;
  className?: string;
}

interface CapabilityHighlight {
  index: string;
  title: string;
  detail: string;
  specTag: string;
}

const CAPABILITY_HIGHLIGHTS: CapabilityHighlight[] = [
  {
    index: "01",
    title: "2D PLAN INPUT",
    detail: "Scanned drawings & CAD sheets",
    specTag: "ORTHOGRAPHIC PARSING",
  },
  {
    index: "02",
    title: "3D MODEL OUTPUT",
    detail: "Volumetric structural geometry",
    specTag: "SPATIAL EXTRUSION",
  },
  {
    index: "03",
    title: "INTERACTIVE EDITING",
    detail: "Walls, openings & room proportions",
    specTag: "PARAMETRIC ADJUSTMENT",
  },
  {
    index: "04",
    title: "DESIGN EXPORT",
    detail: "Portable architectural deliverables",
    specTag: "PROJECT HANDOFF",
  },
];

const ELEVATION_TICKS = [
  "+9.00M",
  "+6.00M",
  "+3.00M",
  "±0.00M",
];

export function PrecisionSection({
  id = "precision",
  className = "",
}: PrecisionSectionProps) {
  return (
    <section
      id={id}
      className={`relative overflow-hidden bg-[#171717] text-[#F1F0EC] border-b border-[#2E2E2B] ${className}`}
    >
      {/* Subtle dark architectural grid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(184, 184, 180, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(184, 184, 180, 0.08) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />

      <div className="relative mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        {/* Section index header bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E2E2B] py-4 font-mono text-[11px] uppercase tracking-[0.18em] text-[#B8B8B4]">
          <div className="flex items-center gap-2.5">
            <span className="inline-block h-2 w-2 bg-[#F04B1D]" />
            <span className="h-px w-6 bg-[#F04B1D]" />
            <span className="text-[#F1F0EC]">STRUCTURAL TOLERANCE / 02</span>
          </div>
          <div className="flex items-center gap-4 text-[10px] text-[#B8B8B4]/80">
            <span>DATUM ±0.00M</span>
            <span className="hidden sm:inline">•</span>
            <span className="hidden sm:inline">SECTION B-B</span>
          </div>
        </div>

        {/* Main editorial split: Typography + Framed Architectural Concrete Viewport */}
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-[#2E2E2B]">
          {/* Left column: Headline, copy, and datum readout */}
          <div className="flex flex-col justify-between py-12 sm:py-16 lg:col-span-5 lg:py-20 lg:pr-12">
            <div>
              <div className="mb-6 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.16em] text-[#B8B8B4]">
                <span className="inline-block border border-[#B8B8B4]/25 px-2.5 py-1 text-[#F1F0EC]">
                  CAD DATUM VERIFIED
                </span>
                <span className="text-[#F04B1D]">AXIS B-04</span>
              </div>

              <h2 className="font-display text-4xl font-bold uppercase leading-[0.94] tracking-[-0.03em] text-[#F1F0EC] sm:text-5xl xl:text-6xl">
                <span className="block">PRECISION</span>
                <span className="mt-1 block text-[#F1F0EC]">
                  IN EVERY DETAIL<span className="text-[#F04B1D]">.</span>
                </span>
              </h2>

              <p className="mt-7 max-w-md font-sans text-base leading-relaxed text-[#B8B8B4] sm:text-lg">
                Every line represents an idea. Every dimension shapes a space.
                ArchNova helps turn architectural drawings into visual
                experiences.
              </p>
            </div>

            {/* Technical elevation legend */}
            <div className="mt-12 border-t border-[#2E2E2B] pt-6">
              <div className="grid grid-cols-2 gap-6 font-mono text-[11px] uppercase tracking-[0.12em]">
                <div>
                  <span className="block text-[10px] text-[#B8B8B4]/65">
                    DRAWING FIDELITY
                  </span>
                  <span className="mt-1.5 block text-[#F1F0EC]">
                    LINEWORK TO MASSING
                  </span>
                </div>
                <div className="border-l border-[#2E2E2B] pl-5">
                  <span className="block text-[10px] text-[#B8B8B4]/65">
                    COORDINATE SYSTEM
                  </span>
                  <span className="mt-1.5 block text-[#F04B1D]">
                    METRIC ORTHOGRAPHIC
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right column: Concrete architectural detail viewport with CAD datum markers */}
          <div className="pb-12 pt-2 lg:col-span-7 lg:py-14 lg:pl-12">
            <div className="border border-[#B8B8B4]/25 bg-[#121211]">
              {/* Viewport top datum ruler */}
              <div className="flex items-center justify-between border-b border-[#2E2E2B] px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#B8B8B4]">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 bg-[#F04B1D]" />
                  <span>DETAIL VIEWPORT — 02</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="hidden sm:inline">ELEV +3.60M</span>
                  <span className="text-[#F1F0EC]">DATUM +0.00</span>
                </div>
              </div>

              {/* Framed architectural detail image + elevation ticks + corner brackets */}
              <div className="relative flex">
                {/* Left vertical elevation scale ticks */}
                <div
                  aria-hidden="true"
                  className="hidden w-16 shrink-0 flex-col justify-between border-r border-[#2E2E2B] bg-[#171717] py-4 pr-2 text-right font-mono text-[9px] tracking-[0.08em] text-[#B8B8B4]/75 sm:flex"
                >
                  {ELEVATION_TICKS.map((tick) => (
                    <div
                      key={tick}
                      className="flex items-center justify-end gap-1.5"
                    >
                      <span>{tick}</span>
                      <span className="inline-block h-px w-2.5 bg-[#F04B1D]" />
                    </div>
                  ))}
                </div>

                {/* Image container with Signal Orange corner brackets & CAD datum markers */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1D1D1B]">
                  <Image
                    src="/images/precision-detail.png"
                    alt="Precision architectural concrete structure detail with sharp geometric shadow lines"
                    fill
                    sizes="(min-width: 1024px) 55vw, 100vw"
                    className="object-cover grayscale contrast-125"
                  />

                  {/* Subtle dark vignette for CAD overlay contrast */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#171717]/65 via-transparent to-[#171717]/25"
                  />

                  {/* CAD crosshair datum overlay */}
                  <svg
                    viewBox="0 0 800 500"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    {/* Center crosshair lines */}
                    <line
                      x1="400"
                      y1="24"
                      x2="400"
                      y2="476"
                      stroke="#F1F0EC"
                      strokeOpacity="0.16"
                      strokeWidth="1"
                      strokeDasharray="4 6"
                    />
                    <line
                      x1="24"
                      y1="250"
                      x2="776"
                      y2="250"
                      stroke="#F1F0EC"
                      strokeOpacity="0.16"
                      strokeWidth="1"
                      strokeDasharray="4 6"
                    />
                    {/* Datum target circle */}
                    <circle
                      cx="400"
                      cy="250"
                      r="26"
                      fill="none"
                      stroke="#F04B1D"
                      strokeOpacity="0.7"
                      strokeWidth="1.2"
                    />
                    <line
                      x1="364"
                      y1="250"
                      x2="436"
                      y2="250"
                      stroke="#F04B1D"
                      strokeWidth="1.2"
                    />
                    <line
                      x1="400"
                      y1="214"
                      x2="400"
                      y2="286"
                      stroke="#F04B1D"
                      strokeWidth="1.2"
                    />

                    {/* Horizontal elevation tick strip along bottom */}
                    {Array.from({ length: 15 }).map((_, idx) => {
                      const x = 60 + idx * 48;
                      const tall = idx % 2 === 0;
                      return (
                        <line
                          key={idx}
                          x1={x}
                          y1={tall ? 464 : 472}
                          x2={x}
                          y2={482}
                          stroke="#F1F0EC"
                          strokeOpacity={tall ? 0.55 : 0.3}
                          strokeWidth="1"
                        />
                      );
                    })}
                  </svg>

                  {/* Signal Orange corner brackets */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-3.5"
                  >
                    <span className="absolute left-0 top-0 h-4 w-4 border-l-2 border-t-2 border-[#F04B1D]" />
                    <span className="absolute right-0 top-0 h-4 w-4 border-r-2 border-t-2 border-[#F04B1D]" />
                    <span className="absolute bottom-0 left-0 h-4 w-4 border-b-2 border-l-2 border-[#F04B1D]" />
                    <span className="absolute bottom-0 right-0 h-4 w-4 border-b-2 border-r-2 border-[#F04B1D]" />
                  </div>

                  {/* Floating CAD datum badge */}
                  <div className="absolute bottom-4 left-4 border border-[#B8B8B4]/30 bg-[#171717]/90 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#F1F0EC] backdrop-blur-xs">
                    <span className="mr-2 text-[#F04B1D]">+</span>
                    <span>STRUCTURAL ENVELOPE / DETAIL 04</span>
                  </div>
                </div>
              </div>

              {/* Viewport bottom tick bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2E2E2B] px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#B8B8B4]">
                <span>AXIS A-01 → D-04</span>
                <span className="text-[#F1F0EC]">SCALE 1:50 SECTION</span>
              </div>
            </div>
          </div>
        </div>

        {/* Four statistics-style capability highlights (NO invented metrics) */}
        <div className="grid grid-cols-1 border-t border-[#2E2E2B] sm:grid-cols-2 lg:grid-cols-4 sm:divide-x sm:divide-[#2E2E2B]">
          {CAPABILITY_HIGHLIGHTS.map((item, idx) => (
            <div
              key={item.index}
              className={`group flex flex-col justify-between py-8 sm:px-6 lg:py-10 ${
                idx >= 2 ? "border-t border-[#2E2E2B] lg:border-t-0" : ""
              } ${idx === 1 ? "border-t border-[#2E2E2B] sm:border-t-0" : ""} ${
                idx === 0 ? "lg:pl-0" : ""
              } ${idx === 3 ? "lg:pr-0" : ""}`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-3xl font-medium tracking-[-0.04em] text-[#F1F0EC] sm:text-4xl">
                    {item.index}
                  </span>
                  <span className="h-px w-8 bg-[#F04B1D] transition-all duration-200 group-hover:w-12" />
                </div>

                <h3 className="mt-5 font-display text-lg font-bold uppercase tracking-[0.02em] text-[#F1F0EC]">
                  {item.title}
                </h3>

                <p className="mt-2 font-sans text-sm leading-relaxed text-[#B8B8B4]">
                  {item.detail}
                </p>
              </div>

              <div className="mt-6 border-t border-[#2E2E2B] pt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#B8B8B4]/75">
                {item.specTag}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
