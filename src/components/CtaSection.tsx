"use client";

import React from "react";

export interface CtaSectionProps {
  onStartProject: () => void;
}

export function CtaSection({ onStartProject }: CtaSectionProps) {
  return (
    <section
      aria-labelledby="cta-heading"
      className="relative bg-[#F04B1D] text-[#171717] border-b border-[#171717]"
    >
      <div className="max-w-[1440px] mx-auto border-x border-[#171717]/25">
        {/* Top Technical Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 sm:px-10 lg:px-12 py-4 border-b border-[#171717]/20 font-mono text-[11px] uppercase tracking-[0.18em] text-[#171717]">
          <div className="flex items-center gap-3">
            <span className="inline-block w-2 h-2 bg-[#171717]" aria-hidden="true" />
            <span>INITIATE WORKSPACE / 05</span>
          </div>
          <span className="text-[#FFFFFF] font-medium">
            2D FLOOR PLAN → 3D BUILDING
          </span>
        </div>

        {/* Main CTA Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 items-end">
          <div className="lg:col-span-8 p-6 sm:p-10 lg:p-14 xl:p-16 lg:border-r border-[#171717]/20">
            <h2
              id="cta-heading"
              className="font-display text-5xl sm:text-6xl lg:text-7xl xl:text-[5.25rem] font-bold uppercase tracking-[-0.035em] leading-[0.92] text-[#FFFFFF]"
            >
              LET&apos;S BUILD
              <br />
              <span className="text-[#171717]">WHAT&apos;S NEXT.</span>
            </h2>
          </div>

          <div className="lg:col-span-4 p-6 sm:p-10 lg:p-12 xl:p-14 flex flex-col justify-between gap-8 border-t lg:border-t-0 border-[#171717]/20">
            <p className="font-sans text-lg sm:text-xl leading-relaxed text-[#171717] font-medium">
              Your next architectural idea deserves to be seen in three
              dimensions.
            </p>

            <div>
              <button
                type="button"
                onClick={onStartProject}
                className="group inline-flex w-full sm:w-auto items-center justify-between gap-6 bg-[#171717] text-[#FFFFFF] px-7 py-4 font-mono text-xs sm:text-sm font-medium uppercase tracking-[0.16em] border border-[#171717] transition-all duration-200 hover:bg-[#FFFFFF] hover:text-[#171717] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F04B1D] cursor-pointer"
              >
                <span>START YOUR PROJECT</span>
                <span
                  aria-hidden="true"
                  className="transition-transform duration-200 group-hover:translate-x-1"
                >
                  →
                </span>
              </button>

              <div className="mt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-[#171717]/80">
                UPLOAD FLOOR PLAN · INSPECT 3D MODEL
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default CtaSection;
