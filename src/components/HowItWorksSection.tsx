"use client";

import React, { useState } from "react";

interface WorkflowStep {
  id: 1 | 2 | 3;
  index: string;
  label: string;
  stageCode: string;
  stageTitle: string;
  stageMeta: string;
  description: string;
  specs: string[];
}

const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    id: 1,
    index: "01",
    label: "UPLOAD",
    stageCode: "STAGE 01 / 2D LINEWORK",
    stageTitle: "Orthographic Floor-Plan Input",
    stageMeta: "PLAN AXIS A–D · WALL SEGMENTS & OPENINGS",
    description:
      "Upload a hand-drawn floor plan, scanned image or supported document.",
    specs: ["Hand-drawn sketches", "Scanned architectural sheets", "Supported plan documents"],
  },
  {
    id: 2,
    index: "02",
    label: "GENERATE",
    stageCode: "STAGE 02 / EXTRUDED STRUCTURAL VOLUME",
    stageTitle: "3D Building Massing Generation",
    stageMeta: "ELEVATION +6.40M · STRUCTURAL SHELL",
    description:
      "Review the interpreted layout and generate a 3D building model.",
    specs: ["Verified wall geometry", "Extruded room volumes", "Navigable 3D building"],
  },
  {
    id: 3,
    index: "03",
    label: "REMODEL",
    stageCode: "STAGE 03 / REMODELED SPATIAL CONFIGURATION",
    stageTitle: "Interactive Spatial Remodeling",
    stageMeta: "MODIFIED PARTITION · EXPANDED GLAZING",
    description:
      "Explore the building and make design modifications.",
    specs: ["Room dimensions", "Walls, doors & windows", "Updated layout state"],
  },
];

function StageSchematic({ activeId }: { activeId: 1 | 2 | 3 }) {
  return (
    <div className="relative w-full aspect-[4/3] sm:aspect-[16/11] bg-[#FFFFFF] border border-[#B8B8B4] overflow-hidden">
      {/* Subtle Drafting Grid Background */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            "linear-gradient(to right, #B8B8B4 1px, transparent 1px), linear-gradient(to bottom, #B8B8B4 1px, transparent 1px)",
          backgroundSize: "32px 32px",
        }}
      />

      {/* Corner Registration Brackets */}
      <span aria-hidden="true" className="absolute top-3 left-3 w-3 h-3 border-t-2 border-l-2 border-[#171717]" />
      <span aria-hidden="true" className="absolute top-3 right-3 w-3 h-3 border-t-2 border-r-2 border-[#171717]" />
      <span aria-hidden="true" className="absolute bottom-3 left-3 w-3 h-3 border-b-2 border-l-2 border-[#171717]" />
      <span aria-hidden="true" className="absolute bottom-3 right-3 w-3 h-3 border-b-2 border-r-2 border-[#171717]" />

      {/* SVG Schematic Viewport */}
      <div className="relative z-10 w-full h-full p-6 sm:p-10 flex items-center justify-center">
        {activeId === 1 && (
          <svg
            viewBox="0 0 420 270"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full max-w-[460px]"
            role="img"
            aria-label="Stage 01: 2D Linework architectural floor plan schematic"
          >
            {/* Axis markers */}
            <text x="58" y="24" fill="#171717" fontSize="9" fontFamily="monospace">A</text>
            <text x="195" y="24" fill="#171717" fontSize="9" fontFamily="monospace">B</text>
            <text x="355" y="24" fill="#171717" fontSize="9" fontFamily="monospace">C</text>
            <line x1="61" y1="30" x2="61" y2="238" stroke="#B8B8B4" strokeWidth="0.8" strokeDasharray="4 4" />
            <line x1="198" y1="30" x2="198" y2="238" stroke="#B8B8B4" strokeWidth="0.8" strokeDasharray="4 4" />
            <line x1="358" y1="30" x2="358" y2="238" stroke="#B8B8B4" strokeWidth="0.8" strokeDasharray="4 4" />

            {/* Outer double-line walls */}
            <rect x="61" y="48" width="297" height="162" fill="#F1F0EC" fillOpacity="0.45" stroke="#171717" strokeWidth="3" />
            <rect x="67" y="54" width="285" height="150" stroke="#171717" strokeWidth="1" />

            {/* Interior partition walls */}
            <line x1="198" y1="48" x2="198" y2="152" stroke="#171717" strokeWidth="2.4" />
            <line x1="198" y1="126" x2="358" y2="126" stroke="#171717" strokeWidth="2.4" />

            {/* Door swing arc */}
            <line x1="198" y1="152" x2="198" y2="192" stroke="#B8B8B4" strokeWidth="1" strokeDasharray="2 2" />
            <path d="M198 192 A40 40 0 0 1 158 152" stroke="#F04B1D" strokeWidth="1.5" />
            <line x1="198" y1="152" x2="158" y2="152" stroke="#F04B1D" strokeWidth="1.5" />

            {/* Glazed window openings */}
            <line x1="104" y1="48" x2="162" y2="48" stroke="#FFFFFF" strokeWidth="4.5" />
            <line x1="104" y1="47" x2="162" y2="47" stroke="#F04B1D" strokeWidth="1.4" />
            <line x1="104" y1="49" x2="162" y2="49" stroke="#F04B1D" strokeWidth="1.4" />

            <line x1="252" y1="210" x2="322" y2="210" stroke="#FFFFFF" strokeWidth="4.5" />
            <line x1="252" y1="209" x2="322" y2="209" stroke="#F04B1D" strokeWidth="1.4" />
            <line x1="252" y1="211" x2="322" y2="211" stroke="#F04B1D" strokeWidth="1.4" />

            {/* Dimension readout */}
            <line x1="61" y1="230" x2="358" y2="230" stroke="#171717" strokeWidth="1" />
            <line x1="61" y1="225" x2="61" y2="235" stroke="#171717" strokeWidth="1" />
            <line x1="358" y1="225" x2="358" y2="235" stroke="#171717" strokeWidth="1" />
            <rect x="178" y="222" width="64" height="15" fill="#FFFFFF" />
            <text x="184" y="233" fill="#171717" fontSize="9" fontFamily="monospace">12,400 MM</text>

            {/* Room labels */}
            <text x="86" y="108" fill="#171717" fontSize="10" fontFamily="monospace">ZONE 01</text>
            <text x="242" y="92" fill="#171717" fontSize="10" fontFamily="monospace">ZONE 02</text>
            <text x="242" y="172" fill="#171717" fontSize="10" fontFamily="monospace">ZONE 03</text>
          </svg>
        )}

        {activeId === 2 && (
          <svg
            viewBox="0 0 420 270"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full max-w-[460px]"
            role="img"
            aria-label="Stage 02: Extruded 3D structural volume schematic"
          >
            {/* Isometric floor datum footprint */}
            <polygon
              points="210,228 74,174 210,120 346,174"
              fill="#F1F0EC"
              stroke="#B8B8B4"
              strokeWidth="1.2"
              strokeDasharray="4 3"
            />

            {/* Extruded left structural facade */}
            <polygon
              points="88,168 210,216 210,128 88,80"
              fill="#F1F0EC"
              stroke="#171717"
              strokeWidth="2"
            />
            {/* Extruded right structural facade */}
            <polygon
              points="210,216 332,168 332,80 210,128"
              fill="#FFFFFF"
              stroke="#171717"
              strokeWidth="2"
            />
            {/* Upper concrete roof slab */}
            <polygon
              points="210,128 88,80 210,36 332,80"
              fill="#FFFFFF"
              stroke="#171717"
              strokeWidth="2"
            />

            {/* Interior partition extrusion guide */}
            <line x1="210" y1="216" x2="210" y2="128" stroke="#171717" strokeWidth="2" />
            <line x1="149" y1="104" x2="149" y2="192" stroke="#B8B8B4" strokeWidth="1" />
            <line x1="271" y1="104" x2="271" y2="192" stroke="#B8B8B4" strokeWidth="1" />

            {/* Glazing window bays */}
            <polygon
              points="108,112 142,126 142,162 108,148"
              fill="#FFFFFF"
              stroke="#171717"
              strokeWidth="1.2"
            />
            <polygon
              points="244,142 308,117 308,155 244,180"
              fill="#F1F0EC"
              stroke="#171717"
              strokeWidth="1.2"
            />

            {/* Elevation datum callouts in Signal Orange */}
            <line x1="354" y1="168" x2="354" y2="80" stroke="#F04B1D" strokeWidth="1.6" />
            <line x1="346" y1="168" x2="362" y2="168" stroke="#F04B1D" strokeWidth="1.2" />
            <line x1="346" y1="80" x2="362" y2="80" stroke="#F04B1D" strokeWidth="1.2" />
            <text x="366" y="84" fill="#F04B1D" fontSize="9" fontFamily="monospace">+6.40M</text>
            <text x="366" y="171" fill="#171717" fontSize="9" fontFamily="monospace">±0.00M</text>
          </svg>
        )}

        {activeId === 3 && (
          <svg
            viewBox="0 0 420 270"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full max-w-[460px]"
            role="img"
            aria-label="Stage 03: Remodeled spatial configuration schematic"
          >
            {/* Main remodeled structural volume */}
            <polygon
              points="76,162 198,210 198,122 76,74"
              fill="#F1F0EC"
              stroke="#171717"
              strokeWidth="2"
            />
            <polygon
              points="198,210 318,162 318,74 198,122"
              fill="#FFFFFF"
              stroke="#171717"
              strokeWidth="2"
            />
            <polygon
              points="198,122 76,74 198,30 318,74"
              fill="#FFFFFF"
              stroke="#171717"
              strokeWidth="2"
            />

            {/* Remodeled cantilevered wing highlighted in Signal Orange */}
            <polygon
              points="256,187 354,148 354,96 256,135"
              fill="#F04B1D"
              fillOpacity="0.14"
              stroke="#F04B1D"
              strokeWidth="2"
            />
            <polygon
              points="256,135 354,96 306,77 208,116"
              fill="#F04B1D"
              fillOpacity="0.1"
              stroke="#F04B1D"
              strokeWidth="1.8"
            />

            {/* Expanded window opening on left facade */}
            <polygon
              points="96,102 174,133 174,175 96,144"
              fill="#FFFFFF"
              stroke="#F04B1D"
              strokeWidth="1.8"
            />
            <line x1="135" y1="118" x2="135" y2="160" stroke="#F04B1D" strokeWidth="1.2" />

            {/* Modification vector arrows */}
            <line x1="318" y1="126" x2="368" y2="106" stroke="#F04B1D" strokeWidth="1.6" />
            <polyline points="360,104 368,106 364,113" stroke="#F04B1D" strokeWidth="1.6" />
            <text x="272" y="212" fill="#F04B1D" fontSize="9" fontFamily="monospace">+2.80M EXTENSION</text>
          </svg>
        )}
      </div>

      {/* Bottom Schematic Metadata Strip */}
      <div className="absolute bottom-0 left-0 right-0 z-20 flex items-center justify-between px-4 sm:px-6 py-2.5 bg-[#F1F0EC]/95 border-t border-[#B8B8B4] font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.15em] text-[#171717]">
        <span>VIEWPORT: AXONOMETRIC / ORTHO</span>
        <span className="text-[#F04B1D]">ACTIVE STAGE: 0{activeId} / 03</span>
      </div>
    </div>
  );
}

export function HowItWorksSection() {
  const [activeStepId, setActiveStepId] = useState<1 | 2 | 3>(1);
  const activeStep =
    WORKFLOW_STEPS.find((step) => step.id === activeStepId) ?? WORKFLOW_STEPS[0];

  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="bg-[#F1F0EC] text-[#171717] border-b border-[#B8B8B4]"
    >
      <div className="max-w-[1440px] mx-auto border-x border-[#B8B8B4]">
        {/* Section Header */}
        <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#B8B8B4]">
          <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 lg:border-r border-[#B8B8B4]">
            <div className="flex items-center gap-3 mb-6">
              <span className="inline-block w-2 h-2 bg-[#F04B1D]" aria-hidden="true" />
              <span className="font-mono text-xs uppercase tracking-[0.18em] text-[#171717]/80">
                HOW IT WORKS / 03
              </span>
            </div>
            <h2
              id="how-it-works-heading"
              className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold uppercase tracking-[-0.03em] leading-[0.95] text-[#171717]"
            >
              FROM 2D DRAWING
              <br />
              TO 3D BUILDING.
            </h2>
          </div>

          <div className="lg:col-span-5 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-4 border-t lg:border-t-0 border-[#B8B8B4]">
            <p className="font-sans text-base sm:text-lg leading-relaxed text-[#171717]/80">
              Select a stage below to inspect how ArchNova progresses from raw
              plan linework to an editable three-dimensional architectural
              model.
            </p>
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#171717]/60">
              INTERACTIVE STAGE PROGRESSION — 01 → 02 → 03
            </div>
          </div>
        </div>

        {/* Main Split Progression Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column: Interactive 3-Step List */}
          <div className="lg:col-span-5 flex flex-col border-b lg:border-b-0 lg:border-r border-[#B8B8B4]">
            {WORKFLOW_STEPS.map((step, index) => {
              const isActive = step.id === activeStepId;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveStepId(step.id)}
                  onMouseEnter={() => setActiveStepId(step.id)}
                  aria-pressed={isActive}
                  className={[
                    "group w-full text-left p-6 sm:p-8 lg:p-9 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F04B1D]",
                    index < WORKFLOW_STEPS.length - 1 ? "border-b border-[#B8B8B4]" : "",
                    isActive
                      ? "bg-[#171717] text-[#F1F0EC]"
                      : "bg-[#FFFFFF] text-[#171717] hover:bg-[#F1F0EC]",
                  ].join(" ")}
                >
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-3">
                      <span
                        className={[
                          "inline-block w-2.5 h-2.5 transition-colors duration-200",
                          isActive ? "bg-[#F04B1D]" : "bg-[#B8B8B4] group-hover:bg-[#171717]",
                        ].join(" ")}
                        aria-hidden="true"
                      />
                      <span className="font-mono text-xs font-medium uppercase tracking-[0.18em]">
                        {step.index} — {step.label}
                      </span>
                    </div>
                    <span
                      className={[
                        "font-mono text-xs transition-transform duration-200",
                        isActive
                          ? "text-[#F04B1D] translate-x-0.5"
                          : "text-[#171717]/40 group-hover:translate-x-1",
                      ].join(" ")}
                      aria-hidden="true"
                    >
                      →
                    </span>
                  </div>

                  <h3 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-[-0.02em] mb-2">
                    {step.stageTitle}
                  </h3>

                  <p
                    className={[
                      "font-sans text-sm sm:text-base leading-relaxed mb-4",
                      isActive ? "text-[#F1F0EC]/80" : "text-[#171717]/75",
                    ].join(" ")}
                  >
                    {step.description}
                  </p>

                  <ul className="flex flex-wrap gap-2">
                    {step.specs.map((spec) => (
                      <li
                        key={spec}
                        className={[
                          "font-mono text-[10px] uppercase tracking-[0.12em] px-2.5 py-1 border",
                          isActive
                            ? "border-[#F1F0EC]/25 text-[#F1F0EC]/85"
                            : "border-[#B8B8B4] text-[#171717]/70",
                        ].join(" ")}
                      >
                        {spec}
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>

          {/* Right Column: Architectural Schematic Panel */}
          <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-6 bg-[#F1F0EC]">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#B8B8B4]">
              <div>
                <div className="font-mono text-xs uppercase tracking-[0.16em] text-[#F04B1D] font-medium">
                  {activeStep.stageCode}
                </div>
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#171717]/65 mt-1">
                  {activeStep.stageMeta}
                </div>
              </div>

              {/* Compact Stage Selector Pills */}
              <div className="flex items-center border border-[#B8B8B4] bg-[#FFFFFF]" role="tablist" aria-label="Workflow stages">
                {WORKFLOW_STEPS.map((step) => {
                  const selected = step.id === activeStepId;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveStepId(step.id)}
                      className={[
                        "px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors",
                        selected
                          ? "bg-[#171717] text-[#FFFFFF]"
                          : "text-[#171717]/70 hover:text-[#171717]",
                      ].join(" ")}
                    >
                      {step.index}
                    </button>
                  );
                })}
              </div>
            </div>

            <StageSchematic activeId={activeStep.id} />

            {/* Progression Legend */}
            <div className="grid grid-cols-3 border border-[#B8B8B4] bg-[#FFFFFF] font-mono text-[11px] uppercase tracking-[0.12em]">
              {WORKFLOW_STEPS.map((step, i) => {
                const current = step.id === activeStepId;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setActiveStepId(step.id)}
                    className={[
                      "px-3 py-3 flex items-center justify-between text-left cursor-pointer transition-colors",
                      i < 2 ? "border-r border-[#B8B8B4]" : "",
                      current
                        ? "bg-[#F04B1D]/10 text-[#171717] font-medium"
                        : "text-[#171717]/60 hover:bg-[#F1F0EC]/60 hover:text-[#171717]",
                    ].join(" ")}
                  >
                    <span>
                      {step.index} {step.label}
                    </span>
                    <span
                      className={[
                        "w-1.5 h-1.5 transition-colors",
                        current ? "bg-[#F04B1D]" : "bg-[#B8B8B4]",
                      ].join(" ")}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default HowItWorksSection;
