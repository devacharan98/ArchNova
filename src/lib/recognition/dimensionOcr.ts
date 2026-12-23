import type { DetectedWall, ScaleCalibration } from "./types";

export interface DetectedDimension {
  id: string;
  rawText: string;
  meters: number;
  sourceFormat: "mm" | "m" | "pair" | "ft-in";
}

export interface DimensionOcrResult {
  ok: true;
  rawText: string;
  dimensions: DetectedDimension[];
}

export interface DimensionOcrFailure {
  ok: false;
  error: string;
}

export function parseArchitecturalDimensions(rawText: string): DetectedDimension[] {
  const found: DetectedDimension[] = [];
  const seenMeters = new Set<string>();

  const pushDim = (
    raw: string,
    meters: number,
    sourceFormat: DetectedDimension["sourceFormat"]
  ) => {
    if (!Number.isFinite(meters) || meters < 0.5 || meters > 150) return;
    const rounded = Math.round(meters * 100) / 100;
    const key = rounded.toFixed(2);
    if (seenMeters.has(key)) return;
    seenMeters.add(key);
    found.push({
      id: `dim_${found.length + 1}`,
      rawText: raw.trim(),
      meters: rounded,
      sourceFormat,
    });
  };

  // 1. Millimeter labels: e.g. "11,200 MM", "4500mm"
  const mmRegex = /\b(\d{1,3}(?:,\d{3})+|\d{3,5})\s*mm\b/gi;
  for (const match of rawText.matchAll(mmRegex)) {
    const num = Number(match[1].replace(/,/g, ""));
    pushDim(match[0], num / 1000, "mm");
  }

  // 2. Paired room dimensions: e.g. "6.4m x 5.0m" or "6.4 x 5.0 m"
  const pairRegex =
    /\b(\d+(?:\.\d{1,2})?)\s*m?\s*(?:x|×|by)\s*(\d+(?:\.\d{1,2})?)\s*m\b/gi;
  for (const match of rawText.matchAll(pairRegex)) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    pushDim(`${match[1]}m`, a, "pair");
    pushDim(`${match[2]}m`, b, "pair");
  }

  // 3. Standalone meter labels: e.g. "11.2m", "6.40 m"
  const mRegex = /\b(\d+(?:\.\d{1,2})?)\s*m\b/gi;
  for (const match of rawText.matchAll(mRegex)) {
    const num = Number(match[1]);
    pushDim(match[0], num, "m");
  }

  // 4. Imperial feet-inches: e.g. 12'-6" or 12' 6"
  const imperialRegex = /(\d{1,3})\s*['’]\s*-?\s*(\d{1,2})?\s*["”]?/g;
  for (const match of rawText.matchAll(imperialRegex)) {
    const feet = Number(match[1]);
    const inches = match[2] ? Number(match[2]) : 0;
    if (inches >= 12) continue;
    const meters = (feet * 12 + inches) * 0.0254;
    pushDim(match[0], meters, "ft-in");
  }

  return found.sort((a, b) => b.meters - a.meters);
}

export function suggestScaleFromDimensions(
  dimensions: DetectedDimension[],
  walls: DetectedWall[]
): {
  scale: ScaleCalibration;
  matchedDimension: DetectedDimension;
  spanPx: number;
} | null {
  if (dimensions.length === 0) return null;
  const accepted = walls.filter((w) => w.accepted);
  if (accepted.length === 0) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const w of accepted) {
    minX = Math.min(minX, w.px1, w.px2);
    maxX = Math.max(maxX, w.px1, w.px2);
    minY = Math.min(minY, w.py1, w.py2);
    maxY = Math.max(maxY, w.py1, w.py2);
  }

  const maxSpanPx = Math.max(maxX - minX, maxY - minY);
  if (maxSpanPx < 40) return null;

  const primary = dimensions[0]; // Largest dimension most often corresponds to overall facade span
  const metersPerPx = primary.meters / maxSpanPx;
  if (!Number.isFinite(metersPerPx) || metersPerPx < 0.002 || metersPerPx > 0.25) {
    return null;
  }

  return {
    matchedDimension: primary,
    spanPx: Math.round(maxSpanPx),
    scale: {
      metersPerPx,
      referenceLabel: `OCR ${primary.rawText} (${primary.meters.toFixed(2)}m / ${Math.round(
        maxSpanPx
      )}px)`,
    },
  };
}

export async function runLazyDimensionOcr(
  thresholdRgba: Uint8ClampedArray,
  width: number,
  height: number,
  timeoutMs = 15000
): Promise<DimensionOcrResult | DimensionOcrFailure> {
  if (typeof window === "undefined") {
    return { ok: false, error: "OCR only runs in the browser." };
  }

  // Upscale 1.5x–2x on crisp canvas to boost small architectural font recognition
  const scaleFactor = Math.max(1, Math.min(2, 1800 / Math.max(1, width, height)));
  const outW = Math.round(width * scaleFactor);
  const outH = Math.round(height * scaleFactor);

  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = width;
  srcCanvas.height = height;
  const sCtx = srcCanvas.getContext("2d");
  if (!sCtx) {
    return { ok: false, error: "Canvas context unavailable for OCR." };
  }
  sCtx.putImageData(
    new ImageData(new Uint8ClampedArray(thresholdRgba), width, height),
    0,
    0
  );

  const upscaled = document.createElement("canvas");
  upscaled.width = outW;
  upscaled.height = outH;
  const uCtx = upscaled.getContext("2d");
  if (!uCtx) {
    return { ok: false, error: "Canvas context unavailable for OCR." };
  }
  uCtx.fillStyle = "#FFFFFF";
  uCtx.fillRect(0, 0, outW, outH);
  uCtx.drawImage(srcCanvas, 0, 0, outW, outH);

  let worker: Awaited<
    ReturnType<(typeof import("tesseract.js"))["createWorker"]>
  > | null = null;

  try {
    const { createWorker } = await import("tesseract.js");
    worker = await createWorker("eng", 1, {
      workerPath: "/tesseract/worker.min.js",
    });

    const recognizePromise = worker.recognize(upscaled);
    const timeoutPromise = new Promise<never>((_, reject) =>
      window.setTimeout(
        () => reject(new Error("Dimension OCR timed out.")),
        timeoutMs
      )
    );

    const result = await Promise.race([recognizePromise, timeoutPromise]);
    const rawText = result?.data?.text ?? "";
    const dimensions = parseArchitecturalDimensions(rawText);

    return {
      ok: true,
      rawText,
      dimensions,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `${err.message} — use 2-Point Scale Ruler manually.`
          : "Dimension OCR unavailable — use 2-Point Scale Ruler manually.",
    };
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Ignore termination errors
      }
    }
  }
}
