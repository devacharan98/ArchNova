"use client";

import React, { useEffect, useState } from "react";
import { ArchNovaLogo } from "./ArchNovaLogo";

export interface NavbarProps {
  onOpenModal: (mode: "signin" | "get-started") => void;
}

const NAV_LINKS = [
  { label: "Home", href: "#home" },
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "About", href: "#about" },
] as const;

export function Navbar({ onOpenModal }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeHref, setActiveHref] = useState<string>("#home");

  useEffect(() => {
    const sectionIds = ["home", "features", "how-it-works", "about"];
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0 || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveHref(`#${visible[0].target.id}`);
        }
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: [0.1, 0.3, 0.6] }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  const handleLinkClick = () => {
    setMobileOpen(false);
  };

  const handleModalTrigger = (mode: "signin" | "get-started") => {
    setMobileOpen(false);
    onOpenModal(mode);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-[#F1F0EC]/95 backdrop-blur-sm border-b border-[#B8B8B4]">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Left: Brand Logo */}
          <a
            href="#home"
            className="inline-flex items-center focus-visible:outline-2 focus-visible:outline-[#F04B1D]"
            aria-label="ArchNova Home"
          >
            <ArchNovaLogo theme="light" size="md" showWordmark />
          </a>

          {/* Center: Desktop Navigation */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-8"
          >
            {NAV_LINKS.map((link) => {
              const isActive = activeHref === link.href;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setActiveHref(link.href)}
                  className={`group relative py-1 font-mono text-xs uppercase tracking-[0.12em] transition-colors ${
                    isActive
                      ? "text-[#171717] font-medium"
                      : "text-[#171717]/75 hover:text-[#171717]"
                  }`}
                >
                  {link.label}
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-0 left-0 h-[1.5px] bg-[#F04B1D] transition-all duration-200 ${
                      isActive ? "w-full" : "w-0 group-hover:w-full"
                    }`}
                  />
                </a>
              );
            })}
          </nav>

          {/* Right: Desktop Actions */}
          <div className="hidden md:flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleModalTrigger("signin")}
              className="cursor-pointer border border-[#B8B8B4] bg-transparent px-4 py-2 font-mono text-xs uppercase tracking-[0.1em] text-[#171717] transition-colors hover:border-[#171717] hover:bg-[#FFFFFF]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => handleModalTrigger("get-started")}
              className="cursor-pointer border border-[#171717] bg-[#171717] px-4 py-2 font-mono text-xs uppercase tracking-[0.1em] text-[#FFFFFF] transition-colors hover:border-[#F04B1D] hover:bg-[#F04B1D]"
            >
              Get Started
            </button>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation-drawer"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex md:hidden items-center justify-center border border-[#B8B8B4] bg-[#FFFFFF] px-3 py-2 font-mono text-xs uppercase tracking-[0.1em] text-[#171717] transition-colors hover:border-[#171717]"
          >
            <span className="mr-2">{mobileOpen ? "CLOSE" : "MENU"}</span>
            <span className="flex flex-col gap-1" aria-hidden="true">
              <span
                className={`block h-[1.5px] w-4 bg-[#171717] transition-transform duration-200 ${
                  mobileOpen ? "translate-y-[2.5px] rotate-45" : ""
                }`}
              />
              <span
                className={`block h-[1.5px] w-4 bg-[#171717] transition-transform duration-200 ${
                  mobileOpen ? "-translate-y-[3px] -rotate-45" : ""
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          id="mobile-navigation-drawer"
          className="md:hidden border-t border-[#B8B8B4] bg-[#F1F0EC]"
        >
          <nav
            aria-label="Mobile Navigation"
            className="mx-auto max-w-[1440px] divide-y divide-[#B8B8B4] px-4 sm:px-6"
          >
            {NAV_LINKS.map((link, idx) => {
              const isActive = activeHref === link.href;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => {
                    setActiveHref(link.href);
                    handleLinkClick();
                  }}
                  className={`flex items-center justify-between py-3.5 font-mono text-xs uppercase tracking-[0.12em] transition-colors hover:text-[#F04B1D] ${
                    isActive ? "text-[#F04B1D] font-medium" : "text-[#171717]"
                  }`}
                >
                  <span>{link.label}</span>
                  <span className={isActive ? "text-[#F04B1D]" : "text-[#B8B8B4]"}>0{idx + 1}</span>
                </a>
              );
            })}
            <div className="flex flex-col gap-2.5 py-4">
              <button
                type="button"
                onClick={() => handleModalTrigger("signin")}
                className="w-full cursor-pointer border border-[#B8B8B4] bg-[#FFFFFF] px-4 py-2.5 text-center font-mono text-xs uppercase tracking-[0.1em] text-[#171717] transition-colors hover:border-[#171717]"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => handleModalTrigger("get-started")}
                className="w-full cursor-pointer border border-[#F04B1D] bg-[#F04B1D] px-4 py-2.5 text-center font-mono text-xs uppercase tracking-[0.1em] text-[#FFFFFF] transition-colors hover:border-[#171717] hover:bg-[#171717]"
              >
                Get Started
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
