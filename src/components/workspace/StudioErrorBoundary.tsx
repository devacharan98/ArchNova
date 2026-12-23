"use client";

import React, { Component, useEffect } from "react";
import Link from "next/link";
import { loadProjectFromLocalStorage, serializeProjectJson } from "@/lib/archnova/storage";
import { triggerDownload } from "@/lib/archnova/exporters";
import { formatDiagnosticsReport, recordDiagnostic } from "@/lib/archnova/diagnostics";

interface BoundaryState {
  hasError: boolean;
  errorMessage: string;
  copied: boolean;
}

export function StudioDiagnosticsListener() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      recordDiagnostic("error", "window.error", event.message || "Unhandled runtime error");
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason =
        event.reason instanceof Error ? event.reason.message : String(event.reason ?? "Rejected promise");
      recordDiagnostic("error", "unhandledrejection", reason);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}

export class StudioErrorBoundary extends Component<
  { children: React.ReactNode },
  BoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: "", copied: false };
  }

  static getDerivedStateFromError(error: Error): Partial<BoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || "Unexpected rendering exception.",
    };
  }

  componentDidCatch(error: Error): void {
    recordDiagnostic("error", "studio-boundary", error?.message || "Unknown boundary crash");
  }

  handleDownloadBackup = (): void => {
    const saved = loadProjectFromLocalStorage();
    if (!saved) return;
    const safeName = saved.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "archnova-recovery";
    triggerDownload(`${safeName}-recovery.archnova.json`, serializeProjectJson(saved), "application/json");
  };

  handleCopyDiagnostics = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(formatDiagnosticsReport());
      this.setState({ copied: true });
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  render() {
    if (this.state.hasError) {
      const hasBackup = typeof window !== "undefined" && loadProjectFromLocalStorage() !== null;
      return (
        <div className="min-h-screen w-full bg-[#F1F0EC] text-[#171717] flex items-center justify-center p-6">
          <div className="w-full max-w-lg border border-[#171717] bg-[#FFFFFF] p-6 space-y-4 shadow-lg">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-[#F04B1D]">
              <span className="inline-block w-2 h-2 bg-[#F04B1D]" />
              <span>STUDIO RECOVERY NOTICE</span>
            </div>
            <h1 className="font-display text-2xl font-bold uppercase tracking-tight">
              Workspace Encountered an Issue
            </h1>
            <p className="font-sans text-sm text-[#52524E]">
              {this.state.errorMessage || "An unexpected client error interrupted the workspace."}
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="bg-[#171717] text-[#FFFFFF] px-4 py-2 font-mono text-xs uppercase tracking-wider hover:bg-[#F04B1D] transition-colors"
              >
                RELOAD STUDIO
              </button>
              {hasBackup && (
                <button
                  type="button"
                  onClick={this.handleDownloadBackup}
                  className="border border-[#F04B1D] text-[#F04B1D] bg-[#FFFFFF] px-4 py-2 font-mono text-xs uppercase tracking-wider hover:bg-[#F04B1D] hover:text-white transition-colors"
                >
                  DOWNLOAD RECOVERY .JSON
                </button>
              )}
              <button
                type="button"
                onClick={() => void this.handleCopyDiagnostics()}
                className="border border-[#B8B8B4] bg-[#F1F0EC] text-[#171717] px-3 py-2 font-mono text-xs uppercase tracking-wider hover:border-[#171717]"
              >
                {this.state.copied ? "DIAGNOSTICS COPIED" : "COPY DIAGNOSTICS"}
              </button>
              <Link
                href="/"
                className="border border-[#B8B8B4] px-3 py-2 font-mono text-xs uppercase tracking-wider text-[#171717] hover:border-[#171717]"
              >
                HOME
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return (
      <>
        <StudioDiagnosticsListener />
        {this.props.children}
      </>
    );
  }
}
