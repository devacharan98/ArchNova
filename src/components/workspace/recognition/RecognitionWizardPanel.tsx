"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RoomMaterial } from "@/lib/archnova/types";
import {
  PRESET_DEFAULTS,
  type DetectedOpening,
  type DetectedRoom,
  type DetectedWall,
  type InputPreset,
  type PreprocessConfig,
  type PreprocessOutput,
  type ScaleCalibration,
} from "@/lib/recognition/types";
import { FloorplanCvWorkerClient } from "@/lib/recognition/workerClient";
import { refineDetectedWalls } from "@/lib/recognition/wallRefinement";
import { extractEnclosedRooms } from "@/lib/recognition/roomExtractor";
import {
  createManualOpeningAtPoint,
  detectWallOpenings,
  moveOpeningAlongAxis,
  resizeOpeningInPlace,
} from "@/lib/recognition/openingClassifier";
import {
  computePixelDistance,
  computeScaleFromTwoPoints,
  createDefaultScale,
  formatLengthMeters,
  type PixelPoint,
} from "@/lib/recognition/scaleCalibration";
import { convertRecognitionToFloorData } from "@/lib/recognition/toArchProject";
import {
  runLazyDimensionOcr,
  suggestScaleFromDimensions,
  type DetectedDimension,
} from "@/lib/recognition/dimensionOcr";
import {
  RecognitionOverlay2D,
  type OverlaySelection,
  type OverlayToolMode,
} from "./RecognitionOverlay2D";

export type ApprovalTargetChoice = "replace-floor" | "new-project";

export interface RecognitionWizardPanelProps {
  isOpen: boolean;
  existingProjectHasGeometry: boolean;
  activeFloorName: string;
  onClose: () => void;
  onApproveCommit: (
    target: ApprovalTargetChoice,
    floorData: ReturnType<typeof convertRecognitionToFloorData>,
    suggestedName: string
  ) => void;
}

type PreviewTab = "layout" | "original" | "threshold" | "wall-mask";

const MAX_PROCESS_DIMENSION = 1400;
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const MIN_IMAGE_DIMENSION = 120;

const TEST_FLOOR_PLANS: {
  id: string;
  label: string;
  url: string;
  preset: InputPreset;
}[] = [
  {
    id: "clean-cad",
    label: "Clean CAD",
    url: "/test-plans/clean-cad-studio.png",
    preset: "cad",
  },
  {
    id: "multi-room",
    label: "Multi-Room",
    url: "/test-plans/multi-room-courtyard.png",
    preset: "cad",
  },
  {
    id: "noisy-scan",
    label: "Noisy Scan",
    url: "/test-plans/noisy-scan-skewed.png",
    preset: "photo",
  },
  {
    id: "hand-sketch",
    label: "Hand Sketch",
    url: "/test-plans/hand-drawn-sketch.png",
    preset: "sketch",
  },
  {
    id: "photo-shadow",
    label: "Photo Plan",
    url: "/test-plans/photo-plan-shadow.jpg",
    preset: "photo",
  },
];

async function decodeOrientedImage(
  blob: Blob
): Promise<{
  naturalWidth: number;
  naturalHeight: number;
  imageData: ImageData;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: "from-image",
      });
      try {
        const naturalWidth = bitmap.width;
        const naturalHeight = bitmap.height;
        if (naturalWidth < MIN_IMAGE_DIMENSION || naturalHeight < MIN_IMAGE_DIMENSION) {
          throw new Error(
            `Image is too small (${naturalWidth}×${naturalHeight}px). Minimum size is ${MIN_IMAGE_DIMENSION}×${MIN_IMAGE_DIMENSION}px.`
          );
        }
        const scale = Math.min(
          1,
          MAX_PROCESS_DIMENSION / Math.max(1, naturalWidth, naturalHeight)
        );
        const w = Math.max(64, Math.round(naturalWidth * scale));
        const h = Math.max(64, Math.round(naturalHeight * scale));
        const offscreen = document.createElement("canvas");
        offscreen.width = w;
        offscreen.height = h;
        const ctx = offscreen.getContext("2d");
        if (!ctx) throw new Error("Could not acquire 2D canvas context.");
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(bitmap, 0, 0, w, h);
        return {
          naturalWidth,
          naturalHeight,
          imageData: ctx.getImageData(0, 0, w, h),
        };
      } finally {
        bitmap.close();
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("Minimum size")) {
        throw err;
      }
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error("The selected image appears corrupted or unreadable."));
      el.src = objectUrl;
    });

    const naturalWidth = img.naturalWidth;
    const naturalHeight = img.naturalHeight;
    if (naturalWidth < MIN_IMAGE_DIMENSION || naturalHeight < MIN_IMAGE_DIMENSION) {
      throw new Error(
        `Image is too small (${naturalWidth}×${naturalHeight}px). Minimum size is ${MIN_IMAGE_DIMENSION}×${MIN_IMAGE_DIMENSION}px.`
      );
    }

    const scale = Math.min(
      1,
      MAX_PROCESS_DIMENSION / Math.max(1, naturalWidth, naturalHeight)
    );
    const w = Math.max(64, Math.round(naturalWidth * scale));
    const h = Math.max(64, Math.round(naturalHeight * scale));
    const offscreen = document.createElement("canvas");
    offscreen.width = w;
    offscreen.height = h;
    const ctx = offscreen.getContext("2d");
    if (!ctx) throw new Error("Could not acquire 2D canvas context.");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return {
      naturalWidth,
      naturalHeight,
      imageData: ctx.getImageData(0, 0, w, h),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function rgbaToCompactUnderlayDataUrl(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): string | null {
  try {
    const src = document.createElement("canvas");
    src.width = width;
    src.height = height;
    const sCtx = src.getContext("2d");
    if (!sCtx) return null;
    sCtx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);

    // Cap stored underlay to <= 1024px JPEG (0.78) so localStorage stays well under quota
    const scale = Math.min(1, 1024 / Math.max(1, width, height));
    const outW = Math.max(64, Math.round(width * scale));
    const outH = Math.max(64, Math.round(height * scale));
    const out = document.createElement("canvas");
    out.width = outW;
    out.height = outH;
    const oCtx = out.getContext("2d");
    if (!oCtx) return null;
    oCtx.fillStyle = "#FFFFFF";
    oCtx.fillRect(0, 0, outW, outH);
    oCtx.drawImage(src, 0, 0, outW, outH);
    return out.toDataURL("image/jpeg", 0.78);
  } catch {
    return null;
  }
}

export function RecognitionWizardPanel({
  isOpen,
  existingProjectHasGeometry,
  activeFloorName,
  onClose,
  onApproveCommit,
}: RecognitionWizardPanelProps) {
  const [sourceInfo, setSourceInfo] = useState<{
    name: string;
    naturalWidth: number;
    naturalHeight: number;
    imageData: ImageData;
  } | null>(null);
  const [config, setConfig] = useState<PreprocessConfig>(PRESET_DEFAULTS.cad);
  const [previewTab, setPreviewTab] = useState<PreviewTab>("layout");
  const [underlayOpacity, setUnderlayOpacity] = useState(0.85);
  const [output, setOutput] = useState<PreprocessOutput | null>(null);
  const [walls, setWalls] = useState<DetectedWall[]>([]);
  const [rooms, setRooms] = useState<DetectedRoom[]>([]);
  const [openings, setOpenings] = useState<DetectedOpening[]>([]);
  const [selection, setSelection] = useState<OverlaySelection>(null);
  const [toolMode, setToolMode] = useState<OverlayToolMode>("select");
  const [scale, setScale] = useState<ScaleCalibration>(() =>
    createDefaultScale(1000)
  );
  const [calibrationPoints, setCalibrationPoints] = useState<PixelPoint[]>([]);
  const [knownMetersInput, setKnownMetersInput] = useState("10.0");
  const [status, setStatus] = useState<
    "idle" | "initializing" | "processing" | "ready" | "cancelled" | "error"
  >("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [runCount, setRunCount] = useState(0);

  // Pre-commit review & confirmation modal step
  const [reviewOpen, setReviewOpen] = useState(false);
  const [commitTarget, setCommitTarget] = useState<ApprovalTargetChoice | null>(null);

  // Phase 5: Optional lazy Tesseract.js dimension OCR + edge-case tuning
  const [showTuning, setShowTuning] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<"idle" | "scanning" | "ready" | "error">("idle");
  const [ocrDimensions, setOcrDimensions] = useState<DetectedDimension[]>([]);
  const [ocrNote, setOcrNote] = useState<string | null>(null);
  const [roomsStale, setRoomsStale] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const clientRef = useRef<FloorplanCvWorkerClient | null>(null);
  const runIdRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    return () => {
      clientRef.current?.terminate();
      clientRef.current = null;
    };
  }, []);

  const handleClose = useCallback(() => {
    runIdRef.current += 1;
    clientRef.current?.cancelActive();
    setReviewOpen(false);
    setCommitTarget(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (reviewOpen) {
          setReviewOpen(false);
        } else {
          handleClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, reviewOpen, handleClose]);

  const runRecognition = useCallback(
    async (imageData: ImageData, activeConfig: PreprocessConfig) => {
      const currentRunId = ++runIdRef.current;
      setErrorMsg(null);
      setReviewOpen(false);
      if (!clientRef.current) {
        clientRef.current = new FloorplanCvWorkerClient();
      }
      try {
        setStatus((prev) =>
          prev === "idle" || prev === "cancelled" || prev === "error"
            ? "initializing"
            : "processing"
        );
        await clientRef.current.init();
        if (runIdRef.current !== currentRunId) return;
        setStatus("processing");
        const result = await clientRef.current.preprocessImage(
          imageData,
          activeConfig
        );
        if (runIdRef.current !== currentRunId) return;

        const defaultScale = createDefaultScale(result.width);
        const refinedWalls = refineDetectedWalls(
          result.rawSegments,
          result.width,
          result.height,
          activeConfig
        );
        const detectedOpenings = detectWallOpenings(
          refinedWalls,
          result.thresholdRgba,
          result.wallMaskRgba,
          result.width,
          result.height,
          defaultScale
        );
        const detectedRooms = extractEnclosedRooms(
          refinedWalls,
          detectedOpenings,
          result.width,
          result.height
        );

        result.diagnostics.refinedWallCount = refinedWalls.length;

        setOutput(result);
        setWalls(refinedWalls);
        setOpenings(detectedOpenings);
        setRooms(detectedRooms);
        setSelection(null);
        setToolMode("select");
        setScale(defaultScale);
        setOcrStatus("idle");
        setOcrDimensions([]);
        setOcrNote(null);
        setRoomsStale(false);
        setRunCount((c) => c + 1);
        setStatus("ready");
      } catch (err) {
        if (runIdRef.current !== currentRunId) return;
        const message =
          err instanceof Error ? err.message : "OpenCV recognition failed.";
        if (message.toLowerCase().includes("cancelled")) {
          setStatus("cancelled");
          return;
        }
        setStatus("error");
        setErrorMsg(message);
      }
    },
    []
  );

  const handleRecomputeRooms = useCallback(() => {
    if (!output) return;
    const recomputed = extractEnclosedRooms(
      walls,
      openings,
      output.width,
      output.height
    );
    setRooms(recomputed);
    setRoomsStale(false);
  }, [output, walls, openings]);

  const handleCancelProcessing = () => {
    runIdRef.current += 1;
    clientRef.current?.cancelActive();
    setStatus("cancelled");
    setErrorMsg(null);
  };

  // Paint selected preview buffer onto the visible <canvas>
  // In "layout" mode, paint the deskewed original uploaded floor plan underneath the vector structures.
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !sourceInfo) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let frame: ImageData = sourceInfo.imageData;
    if (output && previewTab === "layout") {
      frame = new ImageData(
        new Uint8ClampedArray(output.originalRgba),
        output.width,
        output.height
      );
    } else if (output && previewTab === "threshold") {
      frame = new ImageData(
        new Uint8ClampedArray(output.thresholdRgba),
        output.width,
        output.height
      );
    } else if (output && previewTab === "wall-mask") {
      frame = new ImageData(
        new Uint8ClampedArray(output.wallMaskRgba),
        output.width,
        output.height
      );
    }

    canvas.width = frame.width;
    canvas.height = frame.height;
    ctx.putImageData(frame, 0, 0);
  }, [sourceInfo, output, previewTab]);

  const validateAndLoadBlob = useCallback(
    async (fileName: string, blob: Blob, overridePreset?: InputPreset) => {
      setErrorMsg(null);
      setReviewOpen(false);
      if (blob.size === 0) {
        setStatus("error");
        setErrorMsg("The selected file is empty (0 bytes).");
        return;
      }
      if (blob.size > MAX_FILE_SIZE_BYTES) {
        const sizeMb = (blob.size / (1024 * 1024)).toFixed(1);
        setStatus("error");
        setErrorMsg(
          `File exceeds 15 MB limit (${sizeMb} MB). Please upload a smaller JPG or PNG.`
        );
        return;
      }
      const validMime = blob.type === "image/jpeg" || blob.type === "image/png";
      const validExt = /\.(jpe?g|png)$/i.test(fileName);
      if (!validMime && !validExt) {
        setStatus("error");
        setErrorMsg(
          "Unsupported format. Please upload a JPG or PNG floor-plan image."
        );
        return;
      }

      try {
        const decoded = await decodeOrientedImage(blob);
        const activeConfig = overridePreset
          ? PRESET_DEFAULTS[overridePreset]
          : config;
        if (overridePreset) setConfig(activeConfig);

        setSourceInfo({
          name: fileName,
          naturalWidth: decoded.naturalWidth,
          naturalHeight: decoded.naturalHeight,
          imageData: decoded.imageData,
        });
        setOutput(null);
        setWalls([]);
        setRooms([]);
        setOpenings([]);
        setToolMode("select");
        setCalibrationPoints([]);
        setPreviewTab("layout");
        void runRecognition(decoded.imageData, activeConfig);
      } catch (err) {
        setStatus("error");
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Could not decode image. Verify it is a valid JPG or PNG."
        );
      }
    },
    [config, runRecognition]
  );

  const handleLoadTestPlan = async (sample: (typeof TEST_FLOOR_PLANS)[number]) => {
    try {
      setErrorMsg(null);
      const res = await fetch(sample.url);
      if (!res.ok) throw new Error(`Could not load sample plan (${res.status}).`);
      const blob = await res.blob();
      const filename = sample.url.split("/").pop() || `${sample.id}.png`;
      await validateAndLoadBlob(filename, blob, sample.preset);
    } catch (err) {
      setStatus("error");
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to fetch sample floor plan."
      );
    }
  };

  const handlePresetChange = (preset: InputPreset) => {
    const nextConfig = PRESET_DEFAULTS[preset];
    setConfig(nextConfig);
    if (sourceInfo) {
      void runRecognition(sourceInfo.imageData, nextConfig);
    }
  };

  const handleApplyCalibration = () => {
    if (calibrationPoints.length !== 2) return;
    const realM = Number(knownMetersInput);
    const nextScale = computeScaleFromTwoPoints(
      calibrationPoints[0],
      calibrationPoints[1],
      realM
    );
    if (!nextScale) {
      setErrorMsg("Enter a valid span (> 0.1m) over two distinct points (> 8px).");
      return;
    }
    setScale(nextScale);
    setToolMode("select");
    setCalibrationPoints([]);
  };

  const selectedWall = useMemo(
    () =>
      selection?.kind === "wall"
        ? walls.find((w) => w.id === selection.id) ?? null
        : null,
    [walls, selection]
  );
  const selectedRoom = useMemo(
    () =>
      selection?.kind === "room"
        ? rooms.find((r) => r.id === selection.id) ?? null
        : null,
    [rooms, selection]
  );
  const selectedOpening = useMemo(
    () =>
      selection?.kind === "opening"
        ? openings.find((o) => o.id === selection.id) ?? null
        : null,
    [openings, selection]
  );

  const summary = useMemo(() => {
    const acceptedWalls = walls.filter((w) => w.accepted).length;
    const acceptedRooms = rooms.filter((r) => r.accepted).length;
    const tileCount = rooms
      .filter((r) => r.accepted)
      .reduce((acc, r) => acc + r.tiles.length, 0);
    const doors = openings.filter((o) => o.accepted && o.type === "door").length;
    const windows = openings.filter((o) => o.accepted && o.type === "window").length;
    const areaM2 = rooms
      .filter((r) => r.accepted)
      .reduce((acc, r) => acc + r.areaPx * scale.metersPerPx * scale.metersPerPx, 0);
    return {
      acceptedWalls,
      totalWalls: walls.length,
      acceptedRooms,
      totalRooms: rooms.length,
      tileCount,
      doors,
      windows,
      totalOpenings: openings.length,
      areaM2: Math.round(areaM2 * 10) / 10,
    };
  }, [walls, rooms, openings, scale.metersPerPx]);

  const ocrScaleSuggestion = useMemo(
    () => suggestScaleFromDimensions(ocrDimensions, walls),
    [ocrDimensions, walls]
  );

  const handleScanDimensionsOcr = async () => {
    if (!output) return;
    setOcrStatus("scanning");
    setOcrNote(null);
    const res = await runLazyDimensionOcr(
      output.thresholdRgba,
      output.width,
      output.height
    );
    if (!res.ok) {
      setOcrStatus("error");
      setOcrDimensions([]);
      setOcrNote(res.error);
      return;
    }
    setOcrDimensions(res.dimensions);
    setOcrStatus("ready");
    if (res.dimensions.length === 0) {
      setOcrNote("No metric/imperial dimension labels detected — use 2-Point Ruler.");
    }
  };

  const handleOpenReview = () => {
    setCommitTarget(existingProjectHasGeometry ? null : "replace-floor");
    setReviewOpen(true);
  };

  const handleConfirmCommit = () => {
    if (!output || !sourceInfo || !commitTarget) return;
    const underlayUrl = rgbaToCompactUnderlayDataUrl(
      output.originalRgba,
      output.width,
      output.height
    );
    const floorData = convertRecognitionToFloorData({
      sourceName: sourceInfo.name,
      underlayDataUrl: underlayUrl,
      imageWidth: output.width,
      imageHeight: output.height,
      scale,
      walls,
      rooms,
      openings,
    });
    const baseName =
      sourceInfo.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") ||
      "Recognized Floor Plan";
    setReviewOpen(false);
    setCommitTarget(null);
    onApproveCommit(commitTarget, floorData, baseName);
  };

  if (!isOpen) return null;

  const isBusy = status === "initializing" || status === "processing";
  const canApprove =
    status === "ready" &&
    output !== null &&
    (summary.acceptedWalls > 0 || summary.acceptedRooms > 0);
  const activePipelineStep = reviewOpen
    ? 4
    : status === "ready" && output
    ? 3
    : sourceInfo
    ? 2
    : 1;

  const handleFileDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    const f = e.dataTransfer?.files?.[0];
    if (f) {
      void validateAndLoadBlob(f.name, f);
    }
  };

  const handleAcceptAllHighConfidence = () => {
    setWalls((prev) =>
      prev.map((w) => (w.tier === "high" || w.confidence >= 0.72 ? { ...w, accepted: true } : w))
    );
    setRooms((prev) =>
      prev.map((r) => (r.tier === "high" || r.confidence >= 0.72 ? { ...r, accepted: true } : r))
    );
    setOpenings((prev) =>
      prev.map((o) => (o.tier === "high" || o.confidence >= 0.72 ? { ...o, accepted: true } : o))
    );
    setRoomsStale(true);
  };

  const handlePruneRejected = () => {
    setWalls((prev) => prev.filter((w) => w.accepted));
    setOpenings((prev) => prev.filter((o) => o.accepted));
    setRooms((prev) => prev.filter((r) => r.accepted));
    setSelection(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recognition-panel-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171717]/70 backdrop-blur-xs p-4"
    >
      <div className="relative w-full max-w-6xl max-h-[92vh] flex flex-col border border-[#171717] bg-[#F1F0EC] text-[#171717] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#2E2E2B] bg-[#171717] text-[#F1F0EC] px-5 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-block w-2 h-2 bg-[#F04B1D]" />
            <h2
              id="recognition-panel-title"
              className="font-display text-sm sm:text-base font-bold uppercase tracking-wider truncate"
            >
              ArchNova Intelligence — Correction & Review Workspace
            </h2>
            <span className="hidden md:inline-block border border-[#B8B8B4]/40 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#B8B8B4]">
              OPTION B · REVIEW BEFORE 3D
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canApprove || isBusy}
              onClick={handleOpenReview}
              className="bg-[#F04B1D] px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#FFFFFF] hover:bg-[#FFFFFF] hover:text-[#171717] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              APPROVE &amp; GENERATE 3D →
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="border border-[#B8B8B4]/50 px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#F1F0EC] hover:border-[#F04B1D] hover:bg-[#F04B1D]"
            >
              ESC ×
            </button>
          </div>
        </div>

        {/* Guided 4-Step Pipeline Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[#B8B8B4] bg-[#FFFFFF] divide-y sm:divide-y-0 sm:divide-x divide-[#E4E2DC] font-mono text-[10px] uppercase tracking-wider">
          {[
            { step: 1, label: "01 · UPLOAD PLAN" },
            { step: 2, label: "02 · CV EXTRACTION" },
            { step: 3, label: "03 · CALIBRATE & EDIT" },
            { step: 4, label: "04 · COMMIT TO 3D" },
          ].map((item) => {
            const done = activePipelineStep > item.step;
            const current = activePipelineStep === item.step;
            return (
              <div
                key={item.step}
                className={`px-4 py-1.5 flex items-center justify-between ${
                  current
                    ? "bg-[#F1F0EC] text-[#171717] font-semibold"
                    : done
                    ? "text-[#171717]/80"
                    : "text-[#757570]"
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`inline-block w-1.5 h-1.5 ${
                    current ? "bg-[#F04B1D]" : done ? "bg-[#171717]" : "bg-[#B8B8B4]"
                  }`}
                />
              </div>
            );
          })}
        </div>

        {/* Main Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto">
          {/* Left Controls */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#B8B8B4] bg-[#FFFFFF] p-4 space-y-3.5 overflow-y-auto">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-[#757570] mb-1.5">
                01 / UPLOAD FLOOR PLAN (JPG, PNG · MAX 15 MB)
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={handleFileDrop}
                className={`w-full border border-dashed px-3 py-2.5 text-center transition-colors cursor-pointer ${
                  isDraggingFile
                    ? "border-[#F04B1D] bg-[#F04B1D]/10"
                    : "border-[#171717] bg-[#F1F0EC] hover:border-[#F04B1D] hover:bg-[#FFFFFF]"
                }`}
              >
                <span className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#171717]">
                  {isDraggingFile
                    ? "DROP FLOOR PLAN IMAGE HERE"
                    : sourceInfo
                    ? "REPLACE OR DROP FLOOR PLAN"
                    : "+ SELECT OR DROP JPG / PNG"}
                </span>
                <span className="mt-0.5 block font-mono text-[10px] text-[#52524E]">
                  {sourceInfo
                    ? `${sourceInfo.name} (${sourceInfo.naturalWidth}×${sourceInfo.naturalHeight}px)`
                    : "EXIF-oriented · OpenCV.js WASM"}
                </span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void validateAndLoadBlob(f.name, f);
                }}
                className="hidden"
              />

              <div className="mt-2 flex flex-wrap gap-1">
                {TEST_FLOOR_PLANS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleLoadTestPlan(sample)}
                    className="py-1 px-2 border border-[#B8B8B4] bg-[#F1F0EC] font-mono text-[10px] uppercase text-[#171717] hover:border-[#171717] hover:bg-[#FFFFFF] disabled:opacity-40 transition-colors"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Source Profile & Run */}
            <div className="pt-2.5 border-t border-[#E4E2DC] space-y-2">
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: "cad", label: "CAD SCAN" },
                    { id: "sketch", label: "SKETCH" },
                    { id: "photo", label: "PHOTO" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePresetChange(p.id)}
                    className={`py-1 font-mono text-[10px] uppercase border transition-colors ${
                      config.preset === p.id
                        ? "bg-[#171717] text-[#FFFFFF] border-[#171717]"
                        : "bg-[#F1F0EC] text-[#171717] border-[#B8B8B4] hover:border-[#171717]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!sourceInfo || isBusy}
                  onClick={() => {
                    if (sourceInfo) void runRecognition(sourceInfo.imageData, config);
                  }}
                  className="flex-1 bg-[#171717] text-[#FFFFFF] py-1.5 font-mono text-[11px] uppercase tracking-widest hover:bg-[#F04B1D] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {status === "initializing"
                    ? "LOADING OPENCV..."
                    : status === "processing"
                    ? "ANALYZING..."
                    : "RE-DETECT LAYOUT"}
                </button>
                {isBusy && (
                  <button
                    type="button"
                    onClick={handleCancelProcessing}
                    className="px-3 py-1.5 border border-[#171717] bg-[#FFFFFF] font-mono text-[11px] uppercase text-[#171717] hover:bg-[#171717] hover:text-white"
                  >
                    CANCEL
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowTuning((v) => !v)}
                className="w-full text-left font-mono text-[10px] uppercase tracking-wider text-[#52524E] hover:text-[#171717]"
              >
                {showTuning ? "▾ HIDE EDGE-CASE TUNING" : "▸ EDGE-CASE TUNING"}
              </button>

              {showTuning && (
                <div className="bg-[#F1F0EC] p-2.5 border border-[#B8B8B4] space-y-2">
                  <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                    Block Size ({config.blockSize}px)
                    <input
                      type="range"
                      min={31}
                      max={61}
                      step={2}
                      value={config.blockSize}
                      onChange={(e) =>
                        setConfig((c) => ({ ...c, blockSize: Number(e.target.value) }))
                      }
                      className="w-full accent-[#F04B1D]"
                    />
                  </label>
                  <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                    Sensitivity C ({config.thresholdC})
                    <input
                      type="range"
                      min={2}
                      max={22}
                      step={1}
                      value={config.thresholdC}
                      onChange={(e) =>
                        setConfig((c) => ({ ...c, thresholdC: Number(e.target.value) }))
                      }
                      className="w-full accent-[#F04B1D]"
                    />
                  </label>
                  <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                    Wall Morphology ({config.morphKernelSize}px)
                    <input
                      type="range"
                      min={3}
                      max={9}
                      step={2}
                      value={config.morphKernelSize}
                      onChange={(e) =>
                        setConfig((c) => ({
                          ...c,
                          morphKernelSize: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#F04B1D]"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="font-mono text-[9px] uppercase text-[#171717]">
                      AUTO-DESKEW
                    </span>
                    <input
                      type="checkbox"
                      checked={config.enableDeskew}
                      onChange={(e) =>
                        setConfig((c) => ({ ...c, enableDeskew: e.target.checked }))
                      }
                      className="accent-[#F04B1D]"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Interactive Correction Tools */}
            <div className="pt-2.5 border-t border-[#E4E2DC] space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-widest text-[#757570]">
                02 / CORRECTION TOOLS
              </p>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    { id: "select", label: "SELECT / MOVE" },
                    { id: "draw-wall", label: "+ DRAW WALL" },
                    { id: "add-door", label: "+ ADD DOOR" },
                    { id: "add-window", label: "+ ADD WINDOW" },
                    { id: "calibrate", label: "2-POINT RULER" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!output}
                    onClick={() => {
                      setPreviewTab("layout");
                      setToolMode(t.id);
                      if (t.id !== "calibrate") setCalibrationPoints([]);
                    }}
                    className={`py-1.5 px-2 font-mono text-[10px] uppercase border disabled:opacity-40 transition-colors ${
                      toolMode === t.id
                        ? "bg-[#171717] text-[#FFFFFF] border-[#171717]"
                        : "bg-[#F1F0EC] text-[#171717] border-[#B8B8B4] hover:border-[#171717]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {toolMode === "draw-wall" && (
                <p className="font-mono text-[10px] text-[#F04B1D]">
                  Click start point and end point on plan to draw a missing wall.
                </p>
              )}

              {toolMode === "calibrate" && (
                <div className="bg-[#F1F0EC] p-2 border border-[#171717] space-y-1.5">
                  <p className="font-mono text-[10px] text-[#171717]">
                    {calibrationPoints.length === 0
                      ? "1. Click first point on plan."
                      : calibrationPoints.length === 1
                      ? "2. Click second point on plan."
                      : `Span: ${Math.round(
                          computePixelDistance(
                            calibrationPoints[0],
                            calibrationPoints[1]
                          )
                        )} px`}
                  </p>
                  {calibrationPoints.length === 2 && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0.2}
                        max={200}
                        step={0.1}
                        aria-label="Known real-world distance in meters"
                        value={knownMetersInput}
                        onChange={(e) => setKnownMetersInput(e.target.value)}
                        className="w-20 bg-[#FFFFFF] border border-[#171717] px-2 py-1 font-mono text-xs"
                      />
                      <span className="font-mono text-[10px]">M</span>
                      <button
                        type="button"
                        onClick={handleApplyCalibration}
                        className="flex-1 bg-[#F04B1D] text-[#FFFFFF] py-1 font-mono text-[10px] uppercase hover:bg-[#171717]"
                      >
                        APPLY SCALE
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between text-[10px] font-mono text-[#52524E]">
                <span>{(scale.metersPerPx * 1000).toFixed(1)} mm/px</span>
                <span>{scale.referenceLabel}</span>
              </div>

              {/* Phase 5: Optional Dimension OCR */}
              <div className="pt-2 border-t border-[#E4E2DC] space-y-1.5">
                <button
                  type="button"
                  disabled={!output || isBusy || ocrStatus === "scanning"}
                  onClick={() => void handleScanDimensionsOcr()}
                  className="w-full py-1.5 px-2 border border-[#171717] bg-[#FFFFFF] font-mono text-[10px] uppercase tracking-wider text-[#171717] hover:bg-[#171717] hover:text-white disabled:opacity-40 transition-colors"
                >
                  {ocrStatus === "scanning"
                    ? "SCANNING DIMENSIONS (OCR)..."
                    : "SCAN DIMENSIONS (OCR)"}
                </button>

                {ocrDimensions.length > 0 && (
                  <div className="bg-[#F1F0EC] p-2 border border-[#B8B8B4] space-y-1.5">
                    <div className="flex flex-wrap gap-1">
                      {ocrDimensions.slice(0, 6).map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          title="Click to populate 2-Point Scale Ruler with this dimension"
                          onClick={() => {
                            setKnownMetersInput(d.meters.toFixed(2));
                            setPreviewTab("layout");
                            setToolMode("calibrate");
                            setCalibrationPoints([]);
                          }}
                          className="border border-[#171717]/30 bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[9px] text-[#171717] hover:border-[#F04B1D] hover:text-[#F04B1D]"
                        >
                          {d.rawText} ({d.meters.toFixed(2)}m)
                        </button>
                      ))}
                    </div>
                    {ocrScaleSuggestion && (
                      <button
                        type="button"
                        onClick={() => setScale(ocrScaleSuggestion.scale)}
                        className="w-full bg-[#F04B1D] text-[#FFFFFF] py-1 font-mono text-[10px] uppercase tracking-wider hover:bg-[#171717] transition-colors"
                      >
                        APPLY OCR SCALE ({ocrScaleSuggestion.matchedDimension.meters.toFixed(2)}M)
                      </button>
                    )}
                  </div>
                )}

                {ocrNote && (
                  <p className="font-mono text-[10px] text-[#52524E]">{ocrNote}</p>
                )}
              </div>
            </div>

            {/* Detection Summary */}
            <div className="pt-2.5 border-t border-[#E4E2DC] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-widest text-[#757570]">
                  03 / DETECTED STRUCTURES
                </span>
                {output && (
                  <button
                    type="button"
                    onClick={handleRecomputeRooms}
                    className={`font-mono text-[9px] uppercase hover:underline ${
                      roomsStale ? "font-bold text-[#F04B1D]" : "text-[#F04B1D]"
                    }`}
                  >
                    {roomsStale ? "● RE-EXTRACT ROOMS" : "RE-EXTRACT ROOMS"}
                  </button>
                )}
              </div>
              {roomsStale && (
                <p className="font-mono text-[9px] text-[#F04B1D]">
                  Walls updated — click RE-EXTRACT ROOMS to refresh boundaries.
                </p>
              )}

              <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                <div className="bg-[#F1F0EC] p-2 border border-[#E4E2DC]">
                  <span className="block text-[#757570]">WALLS</span>
                  <span className="font-bold text-[#171717]">
                    {summary.acceptedWalls} / {summary.totalWalls} ACCEPTED
                  </span>
                </div>
                <div className="bg-[#F1F0EC] p-2 border border-[#E4E2DC]">
                  <span className="block text-[#757570]">ROOMS / AREA</span>
                  <span className="font-bold text-[#171717]">
                    {summary.acceptedRooms} ({summary.areaM2} m²)
                  </span>
                </div>
                <div className="bg-[#F1F0EC] p-2 border border-[#E4E2DC]">
                  <span className="block text-[#757570]">DOORS / WINDOWS</span>
                  <span className="font-bold text-[#171717]">
                    {summary.doors} DR / {summary.windows} WN
                  </span>
                </div>
                <div className="bg-[#F1F0EC] p-2 border border-[#E4E2DC]">
                  <span className="block text-[#757570]">SKEW / TIME</span>
                  <span className="font-bold text-[#171717]">
                    {output
                      ? `${output.diagnostics.skewAngleDeg}° · ${output.diagnostics.processingMs}ms`
                      : "—"}
                  </span>
                </div>
              </div>
              {output && (
                <div className="grid grid-cols-2 gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={handleAcceptAllHighConfidence}
                    className="py-1 border border-[#B8B8B4] bg-[#FFFFFF] font-mono text-[9px] uppercase text-[#171717] hover:border-[#171717]"
                  >
                    ACCEPT HIGH CONF
                  </button>
                  <button
                    type="button"
                    onClick={handlePruneRejected}
                    className="py-1 border border-[#B8B8B4] bg-[#FFFFFF] font-mono text-[9px] uppercase text-[#52524E] hover:border-[#F04B1D] hover:text-[#F04B1D]"
                  >
                    PRUNE REJECTED
                  </button>
                </div>
              )}
            </div>

            {/* Selected Wall Inspector */}
            {selectedWall && (
              <div className="bg-[#F1F0EC] p-2.5 border border-[#171717] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#F04B1D] truncate">
                    {selectedWall.id} · {selectedWall.tier.toUpperCase()} (
                    {Math.round(selectedWall.confidence * 100)}%)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setWalls((prev) =>
                        prev.filter((w) => w.id !== selectedWall.id)
                      );
                      setSelection(null);
                      setRoomsStale(true);
                    }}
                    className="px-2 py-0.5 font-mono text-[10px] uppercase border border-[#171717] bg-[#FFFFFF] hover:bg-[#171717] hover:text-white"
                  >
                    DELETE
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[10px] text-[#52524E]">
                    Len:{" "}
                    {formatLengthMeters(
                      Math.hypot(
                        selectedWall.px2 - selectedWall.px1,
                        selectedWall.py2 - selectedWall.py1
                      ),
                      scale.metersPerPx
                    )}{" "}
                    · {(selectedWall.thicknessPx * scale.metersPerPx).toFixed(2)}m
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setWalls((prev) =>
                        prev.map((w) =>
                          w.id === selectedWall.id
                            ? { ...w, accepted: !w.accepted }
                            : w
                        )
                      );
                      setRoomsStale(true);
                    }}
                    className={`px-2 py-0.5 font-mono text-[10px] uppercase border ${
                      selectedWall.accepted
                        ? "bg-[#171717] text-white border-[#171717]"
                        : "bg-white text-[#171717] border-[#171717]"
                    }`}
                  >
                    {selectedWall.accepted ? "ACCEPTED" : "REJECTED"}
                  </button>
                </div>
                <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                  Wall Thickness ({selectedWall.thicknessPx.toFixed(1)}px /{" "}
                  {(selectedWall.thicknessPx * scale.metersPerPx).toFixed(2)}m)
                  <input
                    type="range"
                    min={4}
                    max={28}
                    step={0.5}
                    value={selectedWall.thicknessPx}
                    onChange={(e) =>
                      setWalls((prev) =>
                        prev.map((w) =>
                          w.id === selectedWall.id
                            ? { ...w, thicknessPx: Number(e.target.value) }
                            : w
                        )
                      )
                    }
                    className="w-full accent-[#F04B1D]"
                  />
                </label>
              </div>
            )}

            {/* Selected Room Inspector */}
            {selectedRoom && (
              <div className="bg-[#F1F0EC] p-2.5 border border-[#171717] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#F04B1D]">
                    {selectedRoom.id} · {selectedRoom.tier.toUpperCase()} (
                    {Math.round(selectedRoom.confidence * 100)}%)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setRooms((prev) =>
                        prev.map((r) =>
                          r.id === selectedRoom.id
                            ? { ...r, accepted: !r.accepted }
                            : r
                        )
                      )
                    }
                    className={`px-2 py-0.5 font-mono text-[10px] uppercase border ${
                      selectedRoom.accepted
                        ? "bg-[#171717] text-white border-[#171717]"
                        : "bg-white text-[#171717] border-[#171717]"
                    }`}
                  >
                    {selectedRoom.accepted ? "ACCEPTED" : "REJECTED"}
                  </button>
                </div>
                <input
                  type="text"
                  aria-label="Room Name"
                  value={selectedRoom.name}
                  onChange={(e) =>
                    setRooms((prev) =>
                      prev.map((r) =>
                        r.id === selectedRoom.id ? { ...r, name: e.target.value } : r
                      )
                    )
                  }
                  className="w-full bg-[#FFFFFF] border border-[#B8B8B4] px-2 py-1 text-xs"
                />
                <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                  Floor Material
                  <select
                    value={selectedRoom.material ?? "concrete"}
                    onChange={(e) =>
                      setRooms((prev) =>
                        prev.map((r) =>
                          r.id === selectedRoom.id
                            ? { ...r, material: e.target.value as RoomMaterial }
                            : r
                        )
                      )
                    }
                    className="mt-0.5 w-full border border-[#B8B8B4] bg-white px-2 py-1 font-mono text-xs uppercase"
                  >
                    <option value="concrete">Raw Concrete</option>
                    <option value="slate">Carbon Slate</option>
                    <option value="timber">Warm Timber</option>
                    <option value="terrazzo">Terrazzo Stone</option>
                  </select>
                </label>
                <p className="font-mono text-[10px] text-[#52524E]">
                  Area:{" "}
                  {(
                    selectedRoom.areaPx *
                    scale.metersPerPx *
                    scale.metersPerPx
                  ).toFixed(1)}{" "}
                  m² · Non-overlapping tiles: {selectedRoom.tiles.length}
                </p>
              </div>
            )}

            {/* Selected Opening Inspector */}
            {selectedOpening && (
              <div className="bg-[#F1F0EC] p-2.5 border border-[#171717] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#F04B1D] truncate">
                    {selectedOpening.type.toUpperCase()} ·{" "}
                    {selectedOpening.tier.toUpperCase()} (
                    {Math.round(selectedOpening.confidence * 100)}%)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenings((prev) =>
                        prev.filter((o) => o.id !== selectedOpening.id)
                      );
                      setSelection(null);
                    }}
                    className="px-2 py-0.5 font-mono text-[10px] uppercase border border-[#171717] bg-[#FFFFFF] hover:bg-[#171717] hover:text-white"
                  >
                    REMOVE
                  </button>
                </div>
                <p className="font-sans text-[11px] text-[#52524E]">
                  {selectedOpening.reason}
                </p>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenings((prev) =>
                        prev.map((o) =>
                          o.id === selectedOpening.id
                            ? {
                                ...o,
                                type: o.type === "door" ? "window" : "door",
                                reason: "User reclassified type",
                              }
                            : o
                        )
                      )
                    }
                    className="py-1 border border-[#171717] bg-[#FFFFFF] font-mono text-[10px] uppercase hover:bg-[#171717] hover:text-white"
                  >
                    FLIP TO {selectedOpening.type === "door" ? "WINDOW" : "DOOR"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenings((prev) =>
                        prev.map((o) =>
                          o.id === selectedOpening.id
                            ? { ...o, accepted: !o.accepted }
                            : o
                        )
                      )
                    }
                    className={`py-1 font-mono text-[10px] uppercase border ${
                      selectedOpening.accepted
                        ? "bg-[#171717] text-white border-[#171717]"
                        : "bg-white text-[#171717] border-[#171717]"
                    }`}
                  >
                    {selectedOpening.accepted ? "ACCEPTED" : "REJECTED"}
                  </button>
                </div>

                {(() => {
                  const widthPx = Math.hypot(
                    selectedOpening.px2 - selectedOpening.px1,
                    selectedOpening.py2 - selectedOpening.py1
                  );
                  const widthM = widthPx * scale.metersPerPx;
                  return (
                    <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                      Opening Width ({widthM.toFixed(2)}m)
                      <input
                        type="range"
                        min={0.5}
                        max={4.0}
                        step={0.05}
                        value={Math.min(4.0, Math.max(0.5, Number(widthM.toFixed(2))))}
                        onChange={(e) => {
                          const targetPx = Number(e.target.value) / scale.metersPerPx;
                          setOpenings((prev) =>
                            prev.map((o) =>
                              o.id === selectedOpening.id
                                ? resizeOpeningInPlace(o, targetPx)
                                : o
                            )
                          );
                        }}
                        className="w-full accent-[#F04B1D]"
                      />
                    </label>
                  );
                })()}

                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-mono text-[9px] uppercase text-[#52524E]">
                    MOVE ALONG WALL
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenings((prev) =>
                          prev.map((o) =>
                            o.id === selectedOpening.id
                              ? moveOpeningAlongAxis(o, -0.25 / scale.metersPerPx)
                              : o
                          )
                        )
                      }
                      className="px-2 py-0.5 border border-[#B8B8B4] bg-[#FFFFFF] font-mono text-[10px] hover:border-[#171717]"
                    >
                      −0.25M
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenings((prev) =>
                          prev.map((o) =>
                            o.id === selectedOpening.id
                              ? moveOpeningAlongAxis(o, 0.25 / scale.metersPerPx)
                              : o
                          )
                        )
                      }
                      className="px-2 py-0.5 border border-[#B8B8B4] bg-[#FFFFFF] font-mono text-[10px] hover:border-[#171717]"
                    >
                      +0.25M
                    </button>
                  </div>
                </div>
              </div>
            )}

            <p className="font-sans text-[11px] text-[#52524E]">
              Runs: {runCount}. Existing project remains untouched until explicit
              confirmation.
            </p>
          </div>

          {/* Right Preview Viewport */}
          <div className="lg:col-span-8 flex flex-col min-h-[440px] bg-[#F1F0EC]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#B8B8B4] bg-[#F1F0EC] px-4 py-2.5">
              <div
                role="tablist"
                aria-label="Recognition Preview Mode"
                className="flex border border-[#171717] bg-[#FFFFFF]"
              >
                {(
                  [
                    { id: "layout", label: "DETECTED LAYOUT" },
                    { id: "original", label: "ORIGINAL" },
                    { id: "threshold", label: "DESKEWED" },
                    { id: "wall-mask", label: "WALL MASK" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={previewTab === tab.id}
                    onClick={() => setPreviewTab(tab.id)}
                    className={`px-3 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                      previewTab === tab.id
                        ? "bg-[#171717] text-[#FFFFFF]"
                        : "text-[#171717] hover:bg-[#F1F0EC]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-wider text-[#52524E]">
                {previewTab === "layout" && sourceInfo && (
                  <label className="hidden sm:inline-flex items-center gap-1.5">
                    <span>PLAN {Math.round(underlayOpacity * 100)}%</span>
                    <input
                      type="range"
                      min={0.2}
                      max={1}
                      step={0.05}
                      value={underlayOpacity}
                      onChange={(e) => setUnderlayOpacity(Number(e.target.value))}
                      className="w-16 accent-[#F04B1D]"
                    />
                  </label>
                )}
                <span>
                  {status === "ready" && output
                    ? `${output.width}×${output.height}PX · READY`
                    : status.toUpperCase()}
                </span>
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleFileDrop}
              className={`flex-1 relative flex items-center justify-center p-4 overflow-auto transition-colors ${
                isDraggingFile ? "bg-[#F04B1D]/10" : ""
              }`}
            >
              {isBusy && (
                <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#F1F0EC]/85 backdrop-blur-xs p-4">
                  <div className="w-full max-w-sm border border-[#171717] bg-[#FFFFFF] p-5 shadow-lg space-y-3">
                    <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-[#F04B1D]">
                      <span className="inline-block w-2 h-2 bg-[#F04B1D] animate-pulse" />
                      <span>
                        {status === "initializing"
                          ? "INITIALIZING OPENCV RUNTIME"
                          : "ANALYZING FLOOR PLAN GEOMETRY"}
                      </span>
                    </div>
                    <p className="font-sans text-xs text-[#52524E]">
                      Running browser-side grayscale thresholding, skew correction, wall extraction,
                      and room/opening analysis.
                    </p>
                    <button
                      type="button"
                      onClick={handleCancelProcessing}
                      className="w-full py-1.5 border border-[#171717] bg-[#F1F0EC] font-mono text-[10px] uppercase tracking-wider text-[#171717] hover:bg-[#171717] hover:text-white"
                    >
                      CANCEL PROCESSING
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="max-w-md border border-[#F04B1D] bg-[#FFFFFF] p-4 space-y-2 z-10">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#F04B1D]">
                    UPLOAD / PROCESSING ERROR
                  </p>
                  <p className="font-sans text-xs text-[#171717]">{errorMsg}</p>
                  {sourceInfo && (
                    <button
                      type="button"
                      onClick={() =>
                        void runRecognition(sourceInfo.imageData, config)
                      }
                      className="px-3 py-1 bg-[#171717] text-[#FFFFFF] font-mono text-[10px] uppercase tracking-wider hover:bg-[#F04B1D]"
                    >
                      RETRY PROCESSING
                    </button>
                  )}
                </div>
              )}

              {status === "cancelled" && !errorMsg && (
                <div className="border border-[#171717] bg-[#FFFFFF] p-4 font-mono text-xs uppercase tracking-wider text-[#171717]">
                  PROCESSING CANCELLED — PROJECT UNCHANGED
                </div>
              )}

              {!sourceInfo && !errorMsg && status !== "cancelled" && (
                <div className="text-center max-w-lg border border-dashed border-[#171717] bg-[#FFFFFF] p-7 space-y-4">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-[#F04B1D]">
                    OPTION B CORRECTION WORKSPACE
                  </p>
                  <p className="font-sans text-sm text-[#171717]">
                    Drop a JPG or PNG floor plan anywhere here, review and refine detected walls,
                    rooms, doors, and windows directly over the plan, and approve before 3D extrusion.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="bg-[#171717] text-[#FFFFFF] px-4 py-2 font-mono text-[10px] uppercase tracking-widest hover:bg-[#F04B1D] transition-colors"
                    >
                      + BROWSE FLOOR PLAN
                    </button>
                    {TEST_FLOOR_PLANS.slice(0, 3).map((sample) => (
                      <button
                        key={`welcome_${sample.id}`}
                        type="button"
                        onClick={() => void handleLoadTestPlan(sample)}
                        className="border border-[#B8B8B4] bg-[#F1F0EC] px-3 py-2 font-mono text-[10px] uppercase text-[#171717] hover:border-[#171717] hover:bg-[#FFFFFF]"
                      >
                        TRY {sample.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {sourceInfo && !errorMsg && (
                <div className="relative inline-block border border-[#B8B8B4] bg-[#FFFFFF] max-w-full max-h-[62vh]">
                  <canvas
                    ref={previewCanvasRef}
                    aria-label="Floor plan preprocessing preview"
                    style={{
                      opacity: previewTab === "layout" ? underlayOpacity : 1,
                    }}
                    className="block max-w-full max-h-[62vh] w-auto h-auto"
                  />
                  {output && previewTab === "layout" && (
                    <RecognitionOverlay2D
                      width={output.width}
                      height={output.height}
                      walls={walls}
                      rooms={rooms}
                      openings={openings}
                      scale={scale}
                      selection={selection}
                      toolMode={toolMode}
                      calibrationPoints={calibrationPoints}
                      onSelect={setSelection}
                      onUpdateWallEndpoint={(wallId, end, px, py) => {
                        setWalls((prev) =>
                          prev.map((w) =>
                            w.id === wallId
                              ? end === 1
                                ? { ...w, px1: px, py1: py }
                                : { ...w, px2: px, py2: py }
                              : w
                          )
                        );
                      }}
                      onMoveWall={(wallId, dxPx, dyPx) => {
                        setWalls((prev) =>
                          prev.map((w) =>
                            w.id === wallId
                              ? {
                                  ...w,
                                  px1: Math.round((w.px1 + dxPx) * 10) / 10,
                                  py1: Math.round((w.py1 + dyPx) * 10) / 10,
                                  px2: Math.round((w.px2 + dxPx) * 10) / 10,
                                  py2: Math.round((w.py2 + dyPx) * 10) / 10,
                                }
                              : w
                          )
                        );
                      }}
                      onAddWall={(px1, py1, px2, py2) => {
                        const newWall: DetectedWall = {
                          id: `det_wall_manual_${Date.now().toString(36).slice(-4)}`,
                          px1,
                          py1,
                          px2,
                          py2,
                          thicknessPx: 11,
                          confidence: 1.0,
                          tier: "high",
                          accepted: true,
                        };
                        setWalls((prev) => [...prev, newWall]);
                        setSelection({ kind: "wall", id: newWall.id });
                        setToolMode("select");
                        setRoomsStale(true);
                      }}
                      onMoveOpening={(openingId, deltaAxisPx) => {
                        setOpenings((prev) =>
                          prev.map((o) =>
                            o.id === openingId
                              ? moveOpeningAlongAxis(o, deltaAxisPx)
                              : o
                          )
                        );
                      }}
                      onAddOpeningAt={(px, py, type) => {
                        const created = createManualOpeningAtPoint(
                          px,
                          py,
                          type,
                          walls,
                          scale,
                          openings.length
                        );
                        if (!created) return;
                        setOpenings((prev) => [...prev, created]);
                        setSelection({ kind: "opening", id: created.id });
                        setToolMode("select");
                      }}
                      onAddCalibrationPoint={(pt) => {
                        setCalibrationPoints((prev) =>
                          prev.length >= 2 ? [pt] : [...prev, pt]
                        );
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Pre-Commit Review Summary & Target Confirmation Dialog */}
        {reviewOpen && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#171717]/75 p-4">
            <div className="w-full max-w-lg border border-[#171717] bg-[#F1F0EC] p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-[#B8B8B4] pb-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[#F04B1D]">
                    FINAL REVIEW SUMMARY
                  </p>
                  <h3 className="font-display text-lg font-bold uppercase tracking-tight">
                    Commit Layout to 3D Workspace
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewOpen(false)}
                  className="border border-[#B8B8B4] bg-[#FFFFFF] px-2.5 py-1 font-mono text-[10px] uppercase hover:border-[#171717]"
                >
                  BACK
                </button>
              </div>

              {/* Summary Counts */}
              <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                <div className="bg-[#FFFFFF] border border-[#B8B8B4] p-3">
                  <span className="block text-[10px] text-[#757570]">
                    ACCEPTED WALLS
                  </span>
                  <span className="text-base font-bold">
                    {summary.acceptedWalls}
                  </span>
                </div>
                <div className="bg-[#FFFFFF] border border-[#B8B8B4] p-3">
                  <span className="block text-[10px] text-[#757570]">
                    ROOMS &amp; AREA
                  </span>
                  <span className="text-base font-bold">
                    {summary.acceptedRooms} ({summary.areaM2} m²)
                  </span>
                </div>
                <div className="bg-[#FFFFFF] border border-[#B8B8B4] p-3">
                  <span className="block text-[10px] text-[#757570]">
                    DOORS &amp; WINDOWS
                  </span>
                  <span className="text-base font-bold">
                    {summary.doors} DR · {summary.windows} WN
                  </span>
                </div>
                <div className="bg-[#FFFFFF] border border-[#B8B8B4] p-3">
                  <span className="block text-[10px] text-[#757570]">
                    CALIBRATED SCALE
                  </span>
                  <span className="text-base font-bold">
                    {(scale.metersPerPx * 1000).toFixed(1)} mm/px
                  </span>
                </div>
              </div>

              {/* Explicit Confirmation Policy */}
              {existingProjectHasGeometry ? (
                <div className="border border-[#F04B1D] bg-[#FFFFFF] p-3.5 space-y-2.5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#F04B1D]">
                    EXISTING PROJECT DETECTED — CONFIRM TARGET
                  </p>
                  <p className="font-sans text-xs text-[#52524E]">
                    Your current workspace contains geometry. Choose how to
                    apply this recognized plan (an Undo snapshot is created
                    automatically):
                  </p>
                  <div className="space-y-1.5">
                    <label className="flex items-start gap-2.5 border border-[#B8B8B4] p-2.5 cursor-pointer hover:border-[#171717]">
                      <input
                        type="radio"
                        name="commit-target"
                        checked={commitTarget === "new-project"}
                        onChange={() => setCommitTarget("new-project")}
                        className="mt-0.5 accent-[#F04B1D]"
                      />
                      <span className="font-sans text-xs">
                        <strong className="block uppercase font-mono text-[11px]">
                          Import as New Project
                        </strong>
                        Creates a fresh ArchProject from this recognized layout.
                      </span>
                    </label>
                    <label className="flex items-start gap-2.5 border border-[#B8B8B4] p-2.5 cursor-pointer hover:border-[#171717]">
                      <input
                        type="radio"
                        name="commit-target"
                        checked={commitTarget === "replace-floor"}
                        onChange={() => setCommitTarget("replace-floor")}
                        className="mt-0.5 accent-[#F04B1D]"
                      />
                      <span className="font-sans text-xs">
                        <strong className="block uppercase font-mono text-[11px]">
                          Replace Active Floor ({activeFloorName})
                        </strong>
                        Replaces walls and rooms on the current floor only.
                      </span>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="border border-[#B8B8B4] bg-[#FFFFFF] p-3 font-sans text-xs text-[#171717]">
                  Active workspace is empty — recognized geometry will populate{" "}
                  <strong>{activeFloorName}</strong>.
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewOpen(false)}
                  className="px-4 py-2 border border-[#171717] bg-[#FFFFFF] font-mono text-xs uppercase tracking-wider hover:bg-[#171717] hover:text-white"
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  disabled={!commitTarget}
                  onClick={handleConfirmCommit}
                  className="px-5 py-2 bg-[#F04B1D] text-[#FFFFFF] font-mono text-xs font-semibold uppercase tracking-wider hover:bg-[#171717] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  CONFIRM &amp; GENERATE 3D →
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
