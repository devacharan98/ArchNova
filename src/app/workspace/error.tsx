"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { loadProjectFromLocalStorage, serializeProjectJson } from "@/lib/archnova/storage";
import { triggerDownload } from "@/lib/archnova/exporters";
import { recordDiagnostic } from "@/lib/archnova/diagnostics";

export default function WorkspaceRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    recordDiagnostic("error", "workspace-route", error?.message || "Route boundary error");
  }, [error]);

  const handleEmergencyExport = () => {
    const saved = loadProjectFromLocalStorage();
    if (!saved) return;
    triggerDownload("archnova-recovery.archnova.json", serializeProjectJson(saved), "application/json");
  };

  return (
    <div className="min-h-screen w-full bg-[#F1F0EC] text-[#171717] flex items-center justify-center p-6">
      <div className="w-full max-w-lg border border-[#171717] bg-[#FFFFFF] p-6 space-y-4">
        <p className="font-mono text-[11px] uppercase tracking-widest text-[#F04B1D]">
          WORKSPACE RECOVERY
        </p>
        <h1 className="font-display text-2xl font-bold uppercase">
          Unable to Render Workspace
        </h1>
        <p className="font-sans text-sm text-[#52524E]">
          {error?.message || "An unexpected client error occurred."}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={reset}
            className="bg-[#171717] text-[#FFFFFF] px-4 py-2 font-mono text-xs uppercase tracking-wider hover:bg-[#F04B1D]"
          >
            RETRY WORKSPACE
          </button>
          <button
            type="button"
            onClick={handleEmergencyExport}
            className="border border-[#F04B1D] text-[#F04B1D] px-4 py-2 font-mono text-xs uppercase tracking-wider hover:bg-[#F04B1D] hover:text-white"
          >
            BACKUP LOCAL PROJECT
          </button>
          <Link
            href="/"
            className="border border-[#B8B8B4] px-4 py-2 font-mono text-xs uppercase tracking-wider hover:border-[#171717]"
          >
            HOME
          </Link>
        </div>
      </div>
    </div>
  );
}
