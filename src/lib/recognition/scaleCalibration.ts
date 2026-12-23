import type { ScaleCalibration } from "./types";

export interface PixelPoint {
  x: number;
  y: number;
}

export function computePixelDistance(a: PixelPoint, b: PixelPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function computeScaleFromTwoPoints(
  a: PixelPoint,
  b: PixelPoint,
  realDistanceMeters: number
): ScaleCalibration | null {
  const pxDist = computePixelDistance(a, b);
  if (pxDist < 8 || !Number.isFinite(realDistanceMeters) || realDistanceMeters <= 0.1) {
    return null;
  }
  return {
    metersPerPx: realDistanceMeters / pxDist,
    referenceLabel: `${realDistanceMeters.toFixed(2)}m over ${Math.round(pxDist)}px`,
  };
}

export function createDefaultScale(imageWidthPx: number, targetSpanMeters = 14): ScaleCalibration {
  const safeWidth = Math.max(100, imageWidthPx);
  return {
    metersPerPx: targetSpanMeters / safeWidth,
    referenceLabel: `Estimated (${targetSpanMeters}m span)`,
  };
}

export function formatLengthMeters(pxLength: number, metersPerPx: number): string {
  const meters = pxLength * metersPerPx;
  return `${meters.toFixed(2)}m`;
}
