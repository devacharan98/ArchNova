import React from "react";
import { ArchNovaLogo } from "./ArchNovaLogo";

const FOOTER_LINKS = [
  { label: "Home", href: "#home", index: "01" },
  { label: "Features", href: "#features", index: "02" },
  { label: "How It Works", href: "#how-it-works", index: "03" },
  { label: "About", href: "#about", index: "04" },
] as const;

export function Footer() {
  return (
    <footer className="bg-[#171717] text-[#F1F0EC] border-t border-[#2E2E2B] arch-grid-dark">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        {/* Top Editorial Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 border-x border-[#B8B8B4]/20">
          {/* Brand Column */}
          <div className="md:col-span-5 p-6 sm:p-8 lg:p-10 border-b md:border-b-0 md:border-r border-[#B8B8B4]/20 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <ArchNovaLogo theme="dark" size="lg" showWordmark />
              <p className="font-display text-lg sm:text-xl font-medium tracking-tight text-[#F1F0EC]">
                Design Beyond Dimensions.
              </p>
              <p className="max-w-sm text-sm leading-relaxed text-[#B8B8B4]">
                Architectural visualization platform transforming 2D floor plans
                into navigable 3D building geometry for spatial review and remodeling.
              </p>
            </div>

            <div className="inline-flex w-fit items-center gap-2.5 border border-[#B8B8B4]/25 bg-[#171717] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#B8B8B4]">
              <span className="h-1.5 w-1.5 bg-[#F04B1D]" aria-hidden="true" />
              <span>2D PLAN &rarr; 3D BUILDING GEOMETRY</span>
            </div>
          </div>

          {/* Navigation Links Column */}
          <div className="md:col-span-4 p-6 sm:p-8 lg:p-10 border-b md:border-b-0 md:border-r border-[#B8B8B4]/20">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#B8B8B4] mb-5">
              INDEX / NAVIGATION
            </p>
            <nav aria-label="Footer Navigation">
              <ul className="divide-y divide-[#B8B8B4]/15 border-y border-[#B8B8B4]/15">
                {FOOTER_LINKS.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      className="group flex items-center justify-between py-3 font-mono text-xs uppercase tracking-[0.12em] text-[#F1F0EC] transition-colors hover:text-[#F04B1D]"
                    >
                      <span>{link.label}</span>
                      <span className="text-[#B8B8B4]/70 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#F04B1D]">
                        {link.index} &rarr;
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          {/* Technical Spec Badge Column */}
          <div className="md:col-span-3 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#B8B8B4] mb-5">
                TECHNICAL SPECIFICATION
              </p>
              <div className="border border-[#B8B8B4]/25 bg-[#171717]/90 p-4 font-mono text-[11px] leading-relaxed text-[#B8B8B4] space-y-2">
                <div className="flex items-center justify-between border-b border-[#B8B8B4]/15 pb-2">
                  <span>SYSTEM</span>
                  <span className="text-[#F1F0EC]">ARCHNOVA.CAD</span>
                </div>
                <div className="flex items-center justify-between border-b border-[#B8B8B4]/15 pb-2">
                  <span>DATUM</span>
                  <span className="text-[#F1F0EC]">00.00 / METRIC</span>
                </div>
                <div className="flex items-center justify-between border-b border-[#B8B8B4]/15 pb-2">
                  <span>AXIS</span>
                  <span className="text-[#F1F0EC]">X &middot; Y &middot; Z</span>
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <span>ACCESS</span>
                  <span className="text-[#F04B1D]">STUDIO PREVIEW</span>
                </div>
              </div>
            </div>

            <a
              href="#home"
              className="inline-flex w-fit items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#B8B8B4] transition-colors hover:text-[#F1F0EC]"
            >
              <span>BACK TO TOP</span>
              <span aria-hidden="true">&uarr;</span>
            </a>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="border-x border-t border-[#B8B8B4]/20 px-6 sm:px-8 lg:px-10 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 font-mono text-[11px] uppercase tracking-[0.12em] text-[#B8B8B4]">
          <p>&copy; 2026 ArchNova. All rights reserved.</p>
          <p className="text-[#B8B8B4]/80">
            INDUSTRIAL EDITORIAL ARCHITECTURE // PRECISION SPATIAL TOOLS
          </p>
        </div>
      </div>
    </footer>
  );
}
