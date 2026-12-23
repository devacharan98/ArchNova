"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArchNovaLogo } from "./ArchNovaLogo";

export interface WorkspaceModalProps {
  isOpen: boolean;
  initialMode: "signin" | "get-started";
  onClose: () => void;
}

type DisciplineOption =
  | "Architect"
  | "Civil Engineer"
  | "Urban Planner"
  | "Homeowner";

type PlanSourceOption =
  | "Scanned Floor Plan"
  | "Hand-Drawn Sketch"
  | "CAD / PDF Sheet";

const DISCIPLINES: DisciplineOption[] = [
  "Architect",
  "Civil Engineer",
  "Urban Planner",
  "Homeowner",
];

const PLAN_SOURCES: PlanSourceOption[] = [
  "Scanned Floor Plan",
  "Hand-Drawn Sketch",
  "CAD / PDF Sheet",
];

export function WorkspaceModal({
  isOpen,
  initialMode,
  onClose,
}: WorkspaceModalProps) {
  const [mode, setMode] = useState<"signin" | "get-started">(initialMode);

  // Get-started project setup state
  const [projectName, setProjectName] = useState("");
  const [discipline, setDiscipline] = useState<DisciplineOption>("Architect");
  const [planSource, setPlanSource] =
    useState<PlanSourceOption>("Scanned Floor Plan");
  const [setupEmail, setSetupEmail] = useState("");

  // Sign-in state
  const [signinEmail, setSigninEmail] = useState("");
  const [accessKey, setAccessKey] = useState("");

  // Validation and preview confirmation state
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedMode, setSubmittedMode] = useState<
    "signin" | "get-started" | null
  >(null);

  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Body scroll lock & Escape key handler
  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 10);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const isValidEmail = (value: string) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  const handleModeSwitch = (nextMode: "signin" | "get-started") => {
    setMode(nextMode);
    setErrorMessage(null);
    setSubmittedMode(null);
  };

  const handleGetStartedSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!projectName.trim()) {
      setErrorMessage("Please enter a project title to configure your brief.");
      return;
    }
    if (!isValidEmail(setupEmail)) {
      setErrorMessage("Please enter a valid work or studio email address.");
      return;
    }
    setErrorMessage(null);
    setSubmittedMode("get-started");
  };

  const handleSignInSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!isValidEmail(signinEmail)) {
      setErrorMessage("Please enter a valid account email address.");
      return;
    }
    if (accessKey.trim().length < 6) {
      setErrorMessage(
        "Please enter a workspace passphrase of at least 6 characters."
      );
      return;
    }
    setErrorMessage(null);
    setSubmittedMode("signin");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171717]/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-modal-title"
    >
      <div
        className="relative w-full max-w-xl border border-[#171717] bg-[#F1F0EC] text-[#171717] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Top Architectural Header Bar */}
        <div className="flex items-center justify-between border-b border-[#B8B8B4] bg-[#FFFFFF] px-6 py-4">
          <div className="flex items-center gap-3">
            <ArchNovaLogo theme="light" size="sm" showWordmark />
            <span className="hidden sm:inline-block border-l border-[#B8B8B4] pl-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[#171717]/70">
              WORKSPACE PREVIEW
            </span>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close workspace dialog"
            className="cursor-pointer border border-[#B8B8B4] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#171717] transition-colors hover:border-[#171717] hover:bg-[#171717] hover:text-[#FFFFFF]"
          >
            ESC &times;
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-2 border-b border-[#B8B8B4] bg-[#F1F0EC]">
          <button
            type="button"
            onClick={() => handleModeSwitch("get-started")}
            className={`cursor-pointer border-r border-[#B8B8B4] px-4 py-3 text-left font-mono text-xs uppercase tracking-[0.12em] transition-colors ${
              mode === "get-started"
                ? "bg-[#171717] text-[#FFFFFF]"
                : "bg-[#F1F0EC] text-[#171717]/75 hover:bg-[#FFFFFF]"
            }`}
          >
            <span className="mr-2 text-[#F04B1D]">01</span>
            Project Setup
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch("signin")}
            className={`cursor-pointer px-4 py-3 text-left font-mono text-xs uppercase tracking-[0.12em] transition-colors ${
              mode === "signin"
                ? "bg-[#171717] text-[#FFFFFF]"
                : "bg-[#F1F0EC] text-[#171717]/75 hover:bg-[#FFFFFF]"
            }`}
          >
            <span className="mr-2 text-[#F04B1D]">02</span>
            Studio Sign In
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-8">
          {submittedMode === "get-started" ? (
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 border border-[#F04B1D] bg-[#FFFFFF] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F04B1D]">
                <span className="h-1.5 w-1.5 bg-[#F04B1D]" aria-hidden="true" />
                PROJECT BRIEF CONFIGURED
              </div>

              <div className="space-y-2">
                <h2
                  id="workspace-modal-title"
                  className="font-display text-2xl font-bold uppercase tracking-tight text-[#171717]"
                >
                  {projectName.trim()}
                </h2>
                <p className="text-sm leading-relaxed text-[#171717]/80">
                  This interactive preview validates your project parameters locally.
                  No files are uploaded and no live backend session is attached to this
                  static showcase.
                </p>
              </div>

              <div className="border border-[#B8B8B4] bg-[#FFFFFF] divide-y divide-[#B8B8B4] font-mono text-xs">
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#171717]/60">DISCIPLINE</span>
                  <span className="text-[#171717]">{discipline}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#171717]/60">INPUT FORMAT</span>
                  <span className="text-[#171717]">{planSource}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#171717]/60">CONTACT</span>
                  <span className="text-[#171717]">{setupEmail.trim()}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmittedMode(null)}
                  className="cursor-pointer border border-[#B8B8B4] bg-[#FFFFFF] px-4 py-2.5 font-mono text-xs uppercase tracking-[0.1em] text-[#171717] transition-colors hover:border-[#171717]"
                >
                  EDIT BRIEF
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer border border-[#171717] bg-[#171717] px-5 py-2.5 font-mono text-xs uppercase tracking-[0.1em] text-[#FFFFFF] transition-colors hover:border-[#F04B1D] hover:bg-[#F04B1D]"
                >
                  RETURN TO OVERVIEW
                </button>
              </div>
            </div>
          ) : submittedMode === "signin" ? (
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 border border-[#171717] bg-[#FFFFFF] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#171717]">
                <span className="h-1.5 w-1.5 bg-[#F04B1D]" aria-hidden="true" />
                PREVIEW ENVIRONMENT NOTICE
              </div>

              <div className="space-y-2">
                <h2
                  id="workspace-modal-title"
                  className="font-display text-2xl font-bold uppercase tracking-tight text-[#171717]"
                >
                  AUTHENTICATION PREVIEW
                </h2>
                <p className="text-sm leading-relaxed text-[#171717]/80">
                  Credentials for <span className="font-mono text-[#171717]">{signinEmail.trim()}</span>{" "}
                  were validated in the interface. Because this is a front-end editorial
                  preview without a connected authentication server, no live studio
                  session was started.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleModeSwitch("get-started")}
                  className="cursor-pointer border border-[#B8B8B4] bg-[#FFFFFF] px-4 py-2.5 font-mono text-xs uppercase tracking-[0.1em] text-[#171717] transition-colors hover:border-[#171717]"
                >
                  CONFIGURE PROJECT BRIEF
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer border border-[#171717] bg-[#171717] px-5 py-2.5 font-mono text-xs uppercase tracking-[0.1em] text-[#FFFFFF] transition-colors hover:border-[#F04B1D] hover:bg-[#F04B1D]"
                >
                  CLOSE PREVIEW
                </button>
              </div>
            </div>
          ) : mode === "get-started" ? (
            <form onSubmit={handleGetStartedSubmit} noValidate className="space-y-5">
              <div className="space-y-1.5">
                <h2
                  id="workspace-modal-title"
                  className="font-display text-2xl font-bold uppercase tracking-tight text-[#171717]"
                >
                  CONFIGURE YOUR 3D PROJECT
                </h2>
                <p className="text-sm text-[#171717]/75">
                  Preview the ArchNova project intake workflow. Define your drawing
                  source and spatial role to prepare a studio workspace brief.
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="border border-[#F04B1D] bg-[#FFFFFF] px-3.5 py-2.5 font-mono text-xs text-[#F04B1D]"
                >
                  [VALIDATION] {errorMessage}
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="archnova-project-name"
                    className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.12em] text-[#171717]"
                  >
                    Project Title
                  </label>
                  <input
                    id="archnova-project-name"
                    type="text"
                    value={projectName}
                    onChange={(event) => setProjectName(event.target.value)}
                    placeholder="e.g. Courtyard Residence — Level 01"
                    className="w-full border border-[#B8B8B4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#171717] placeholder:text-[#B8B8B4] focus:border-[#171717] focus:outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="archnova-discipline"
                      className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.12em] text-[#171717]"
                    >
                      Discipline
                    </label>
                    <select
                      id="archnova-discipline"
                      value={discipline}
                      onChange={(event) =>
                        setDiscipline(event.target.value as DisciplineOption)
                      }
                      className="w-full border border-[#B8B8B4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
                    >
                      {DISCIPLINES.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="archnova-plan-source"
                      className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.12em] text-[#171717]"
                    >
                      2D Plan Input
                    </label>
                    <select
                      id="archnova-plan-source"
                      value={planSource}
                      onChange={(event) =>
                        setPlanSource(event.target.value as PlanSourceOption)
                      }
                      className="w-full border border-[#B8B8B4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
                    >
                      {PLAN_SOURCES.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="archnova-setup-email"
                    className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.12em] text-[#171717]"
                  >
                    Studio / Contact Email
                  </label>
                  <input
                    id="archnova-setup-email"
                    type="email"
                    value={setupEmail}
                    onChange={(event) => setSetupEmail(event.target.value)}
                    placeholder="architect@studio.example"
                    className="w-full border border-[#B8B8B4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#171717] placeholder:text-[#B8B8B4] focus:border-[#171717] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-[#B8B8B4]">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#171717]/60">
                  LOCAL WORKFLOW PREVIEW // NO DATA TRANSMITTED
                </span>
                <button
                  type="submit"
                  className="cursor-pointer border border-[#F04B1D] bg-[#F04B1D] px-5 py-2.5 font-mono text-xs uppercase tracking-[0.12em] text-[#FFFFFF] transition-colors hover:border-[#171717] hover:bg-[#171717]"
                >
                  PREVIEW PROJECT BRIEF &rarr;
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSignInSubmit} noValidate className="space-y-5">
              <div className="space-y-1.5">
                <h2
                  id="workspace-modal-title"
                  className="font-display text-2xl font-bold uppercase tracking-tight text-[#171717]"
                >
                  ACCESS YOUR WORKSPACE
                </h2>
                <p className="text-sm text-[#171717]/75">
                  Sign in to review saved 2D floor plans, extruded 3D models, and
                  remodeling revisions.
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="border border-[#F04B1D] bg-[#FFFFFF] px-3.5 py-2.5 font-mono text-xs text-[#F04B1D]"
                >
                  [VALIDATION] {errorMessage}
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="archnova-signin-email"
                    className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.12em] text-[#171717]"
                  >
                    Account Email
                  </label>
                  <input
                    id="archnova-signin-email"
                    type="email"
                    value={signinEmail}
                    onChange={(event) => setSigninEmail(event.target.value)}
                    placeholder="architect@studio.example"
                    className="w-full border border-[#B8B8B4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#171717] placeholder:text-[#B8B8B4] focus:border-[#171717] focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="archnova-signin-key"
                    className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.12em] text-[#171717]"
                  >
                    Workspace Passphrase
                  </label>
                  <input
                    id="archnova-signin-key"
                    type="password"
                    value={accessKey}
                    onChange={(event) => setAccessKey(event.target.value)}
                    placeholder="Enter passphrase"
                    className="w-full border border-[#B8B8B4] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#171717] placeholder:text-[#B8B8B4] focus:border-[#171717] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-[#B8B8B4]">
                <button
                  type="button"
                  onClick={() => handleModeSwitch("get-started")}
                  className="cursor-pointer text-left font-mono text-[11px] uppercase tracking-[0.12em] text-[#171717]/75 underline underline-offset-4 hover:text-[#F04B1D]"
                >
                  Need a new project brief?
                </button>
                <button
                  type="submit"
                  className="cursor-pointer border border-[#171717] bg-[#171717] px-5 py-2.5 font-mono text-xs uppercase tracking-[0.12em] text-[#FFFFFF] transition-colors hover:border-[#F04B1D] hover:bg-[#F04B1D]"
                >
                  SIGN IN &rarr;
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
