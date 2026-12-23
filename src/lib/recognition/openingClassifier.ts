import type {
  ConfidenceTier,
  DetectedOpening,
  DetectedWall,
  ScaleCalibration,
} from "./types";

function angleDiffDeg(
  ax1: number,
  ay1: number,
  ax2: number,
  ay2: number,
  bx1: number,
  by1: number,
  bx2: number,
  by2: number
): number {
  const a = Math.atan2(ay2 - ay1, ax2 - ax1);
  const b = Math.atan2(by2 - by1, bx2 - bx1);
  let diff = Math.abs(((a - b) * 180) / Math.PI) % 180;
  if (diff > 90) diff = 180 - diff;
  return diff;
}

function pointToLineDist(
  px: number,
  py: number,
  lx1: number,
  ly1: number,
  lx2: number,
  ly2: number
): number {
  const dx = lx2 - lx1;
  const dy = ly2 - ly1;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return Math.hypot(px - lx1, py - ly1);
  return Math.abs((px - lx1) * dy - (py - ly1) * dx) / len;
}

function sampleInkRatio(
  thresholdRgba: Uint8ClampedArray,
  width: number,
  height: number,
  px: number,
  py: number
): boolean {
  const ix = Math.round(px);
  const iy = Math.round(py);
  if (ix < 0 || ix >= width || iy < 0 || iy >= height) return false;
  // thresholdRgba is black-on-white (0 = ink, 255 = paper)
  return thresholdRgba[(iy * width + ix) * 4] < 128;
}

function classifyGapEvidence(
  thresholdRgba: Uint8ClampedArray,
  width: number,
  height: number,
  gx1: number,
  gy1: number,
  gx2: number,
  gy2: number,
  thicknessPx: number,
  scale: ScaleCalibration
): {
  type: "door" | "window";
  confidence: number;
  tier: ConfidenceTier;
  reason: string;
} {
  const dx = gx2 - gx1;
  const dy = gy2 - gy1;
  const gapPx = Math.hypot(dx, dy);
  const ux = dx / Math.max(1, gapPx);
  const uy = dy / Math.max(1, gapPx);
  const nx = -uy;
  const ny = ux;

  const samples = Math.max(10, Math.min(28, Math.round(gapPx / 4)));
  let centerLineHits = 0;
  let posSideInk = 0;
  let negSideInk = 0;

  const halfBand = Math.max(3, Math.round(thicknessPx * 0.5));
  for (let i = 1; i < samples - 1; i += 1) {
    const t = i / (samples - 1);
    const cx = gx1 + dx * t;
    const cy = gy1 + dy * t;

    let hitCenter = false;
    for (let o = -halfBand; o <= halfBand; o += 1) {
      if (sampleInkRatio(thresholdRgba, width, height, cx + nx * o, cy + ny * o)) {
        hitCenter = true;
        break;
      }
    }
    if (hitCenter) centerLineHits += 1;

    // Sample arc / leaf zone perpendicular to gap on both sides (0.35x to 0.95x gap width)
    const rSteps = 4;
    for (let r = 1; r <= rSteps; r += 1) {
      const dist = gapPx * (0.25 + (r / rSteps) * 0.72);
      if (sampleInkRatio(thresholdRgba, width, height, cx + nx * dist, cy + ny * dist)) {
        posSideInk += 1;
      }
      if (sampleInkRatio(thresholdRgba, width, height, cx - nx * dist, cy - ny * dist)) {
        negSideInk += 1;
      }
    }
  }

  const centerRatio = centerLineHits / Math.max(1, samples - 2);
  const posRatio = posSideInk / Math.max(1, (samples - 2) * 4);
  const negRatio = negSideInk / Math.max(1, (samples - 2) * 4);
  const sideAsymmetry = Math.abs(posRatio - negRatio);
  const maxSide = Math.max(posRatio, negRatio);
  const widthMeters = gapPx * scale.metersPerPx;

  // 1. Strong glazing centerline signature -> Window
  if (centerRatio >= 0.42 && sideAsymmetry < 0.14) {
    const conf = Math.min(0.92, 0.68 + centerRatio * 0.24);
    return {
      type: "window",
      confidence: Math.round(conf * 100) / 100,
      tier: conf >= 0.72 ? "high" : "medium",
      reason: "Glazing bar ink detected across opening span",
    };
  }

  // 2. Clear one-sided swing arc / leaf signature -> Door
  if (maxSide >= 0.06 && sideAsymmetry >= 0.035 && widthMeters <= 1.8) {
    const conf = Math.min(0.91, 0.66 + Math.min(0.24, sideAsymmetry * 1.4));
    return {
      type: "door",
      confidence: Math.round(conf * 100) / 100,
      tier: conf >= 0.7 ? "high" : "medium",
      reason: "Asymmetric door swing / leaf stroke detected",
    };
  }

  // 3. Ambiguous opening break: infer cautiously by span width & tag uncertain (medium/low)
  if (widthMeters > 1.45) {
    return {
      type: "window",
      confidence: 0.48,
      tier: "medium",
      reason: "Wide wall break without swing arc",
    };
  }

  return {
    type: "door",
    confidence: 0.54,
    tier: "medium",
    reason: "Doorway-sized wall break (verify swing/type)",
  };
}

/**
 * Detects potential door and window openings from:
 * 1) Collinear breaks between accepted walls (`28px..175px`)
 * 2) Low-core glazing breaks embedded inside continuous walls
 */
export function detectWallOpenings(
  walls: DetectedWall[],
  thresholdRgba: Uint8ClampedArray,
  wallMaskRgba: Uint8ClampedArray,
  imageWidth: number,
  imageHeight: number,
  scale: ScaleCalibration
): DetectedOpening[] {
  const acceptedWalls = walls.filter((w) => w.accepted);
  const minGapPx = Math.max(26, Math.round(Math.min(imageWidth, imageHeight) * 0.035));
  const maxGapPx = Math.min(200, Math.round(Math.min(imageWidth, imageHeight) * 0.22));
  const openings: DetectedOpening[] = [];

  // Pass 1: Collinear breaks between separate accepted walls
  for (let i = 0; i < acceptedWalls.length; i += 1) {
    const a = acceptedWalls[i];
    for (let j = i + 1; j < acceptedWalls.length; j += 1) {
      const b = acceptedWalls[j];
      if (
        angleDiffDeg(a.px1, a.py1, a.px2, a.py2, b.px1, b.py1, b.px2, b.py2) > 4.5
      ) {
        continue;
      }

      const d1 = pointToLineDist(b.px1, b.py1, a.px1, a.py1, a.px2, a.py2);
      const d2 = pointToLineDist(b.px2, b.py2, a.px1, a.py1, a.px2, a.py2);
      if (Math.max(d1, d2) > Math.max(14, Math.max(a.thicknessPx, b.thicknessPx) * 1.15)) {
        continue;
      }

      const pairs: { p1: { x: number; y: number }; p2: { x: number; y: number }; dist: number }[] = [
        { p1: { x: a.px1, y: a.py1 }, p2: { x: b.px1, y: b.py1 }, dist: Math.hypot(b.px1 - a.px1, b.py1 - a.py1) },
        { p1: { x: a.px1, y: a.py1 }, p2: { x: b.px2, y: b.py2 }, dist: Math.hypot(b.px2 - a.px1, b.py2 - a.py1) },
        { p1: { x: a.px2, y: a.py2 }, p2: { x: b.px1, y: b.py1 }, dist: Math.hypot(b.px1 - a.px2, b.py1 - a.py2) },
        { p1: { x: a.px2, y: a.py2 }, p2: { x: b.px2, y: b.py2 }, dist: Math.hypot(b.px2 - a.px2, b.py2 - a.py2) },
      ];
      pairs.sort((u, v) => u.dist - v.dist);
      const closest = pairs[0];
      if (closest.dist < minGapPx || closest.dist > maxGapPx) continue;

      // Ensure gap isn't bridged by another perpendicular wall right down the middle
      const midX = (closest.p1.x + closest.p2.x) / 2;
      const midY = (closest.p1.y + closest.p2.y) / 2;
      const duplicate = openings.some(
        (existing) =>
          Math.hypot((existing.px1 + existing.px2) / 2 - midX, (existing.py1 + existing.py2) / 2 - midY) < 25
      );
      if (duplicate) continue;

      const avgThickness = (a.thicknessPx + b.thicknessPx) / 2;
      const cls = classifyGapEvidence(
        thresholdRgba,
        imageWidth,
        imageHeight,
        closest.p1.x,
        closest.p1.y,
        closest.p2.x,
        closest.p2.y,
        avgThickness,
        scale
      );

      openings.push({
        id: `det_op_${openings.length + 1}`,
        type: cls.type,
        px1: Math.round(closest.p1.x * 10) / 10,
        py1: Math.round(closest.p1.y * 10) / 10,
        px2: Math.round(closest.p2.x * 10) / 10,
        py2: Math.round(closest.p2.y * 10) / 10,
        thicknessPx: Math.round(avgThickness * 10) / 10,
        confidence: cls.confidence,
        tier: cls.tier,
        accepted: true,
        reason: cls.reason,
      });
    }
  }

  // Pass 2: Scan along continuous walls for embedded window breaks (where Signal Orange structuralCore drops out)
  for (const w of acceptedWalls) {
    const dx = w.px2 - w.px1;
    const dy = w.py2 - w.py1;
    const len = Math.hypot(dx, dy);
    if (len < minGapPx * 2) continue;

    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const step = 4;
    const totalSteps = Math.floor(len / step);

    let runStartStep: number | null = null;
    for (let s = 2; s < totalSteps - 2; s += 1) {
      const sx = w.px1 + ux * (s * step);
      const sy = w.py1 + uy * (s * step);

      let hasCoreOrange = false;
      for (let o = -3; o <= 3; o += 1) {
        const ix = Math.round(sx + nx * o);
        const iy = Math.round(sy + ny * o);
        if (ix < 0 || ix >= imageWidth || iy < 0 || iy >= imageHeight) continue;
        const p = (iy * imageWidth + ix) * 4;
        // In wallMaskRgba, structural core is Signal Orange (#F04B1D => R=240, G=75, B=29)
        if (wallMaskRgba[p] > 200 && wallMaskRgba[p + 1] < 120) {
          hasCoreOrange = true;
          break;
        }
      }

      if (!hasCoreOrange) {
        if (runStartStep === null) runStartStep = s;
      } else if (runStartStep !== null) {
        const spanPx = (s - runStartStep) * step;
        if (spanPx >= minGapPx && spanPx <= maxGapPx) {
          const gx1 = w.px1 + ux * (runStartStep * step);
          const gy1 = w.py1 + uy * (runStartStep * step);
          const gx2 = w.px1 + ux * (s * step);
          const gy2 = w.py1 + uy * (s * step);
          const midX = (gx1 + gx2) / 2;
          const midY = (gy1 + gy2) / 2;
          const dup = openings.some(
            (ex) => Math.hypot((ex.px1 + ex.px2) / 2 - midX, (ex.py1 + ex.py2) / 2 - midY) < 30
          );
          if (!dup) {
            const cls = classifyGapEvidence(
              thresholdRgba,
              imageWidth,
              imageHeight,
              gx1,
              gy1,
              gx2,
              gy2,
              w.thicknessPx,
              scale
            );
            openings.push({
              id: `det_op_${openings.length + 1}`,
              type: cls.type,
              px1: Math.round(gx1 * 10) / 10,
              py1: Math.round(gy1 * 10) / 10,
              px2: Math.round(gx2 * 10) / 10,
              py2: Math.round(gy2 * 10) / 10,
              thicknessPx: w.thicknessPx,
              confidence: cls.confidence,
              tier: cls.tier,
              accepted: true,
              reason: cls.reason,
            });
          }
        }
        runStartStep = null;
      }
    }
  }

  return openings;
}

/**
 * Helper to place a new manual door or window cleanly along the nearest wall or wall-gap bridge.
 */
export function createManualOpeningAtPoint(
  px: number,
  py: number,
  type: "door" | "window",
  walls: DetectedWall[],
  scale: ScaleCalibration,
  existingCount: number
): DetectedOpening | null {
  const acceptedWalls = walls.filter((w) => w.accepted);
  if (acceptedWalls.length === 0) return null;

  let best: { wall: DetectedWall; dist: number; projX: number; projY: number } | null =
    null;

  for (const wall of acceptedWalls) {
    const dx = wall.px2 - wall.px1;
    const dy = wall.py2 - wall.py1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1) continue;
    const t = Math.max(0, Math.min(1, ((px - wall.px1) * dx + (py - wall.py1) * dy) / lenSq));
    const projX = wall.px1 + t * dx;
    const projY = wall.py1 + t * dy;
    const dist = Math.hypot(px - projX, py - projY);
    if (!best || dist < best.dist) {
      best = { wall, dist, projX, projY };
    }
  }

  if (!best || best.dist > 60) return null;

  const dx = best.wall.px2 - best.wall.px1;
  const dy = best.wall.py2 - best.wall.py1;
  const len = Math.hypot(dx, dy);
  const ux = dx / Math.max(1, len);
  const uy = dy / Math.max(1, len);
  const desiredMeters = type === "door" ? 1.0 : 1.5;
  const halfPx = Math.max(14, (desiredMeters / Math.max(0.001, scale.metersPerPx)) / 2);

  return {
    id: `det_op_manual_${existingCount + 1}_${Date.now().toString(36).slice(-3)}`,
    type,
    px1: Math.round((best.projX - ux * halfPx) * 10) / 10,
    py1: Math.round((best.projY - uy * halfPx) * 10) / 10,
    px2: Math.round((best.projX + ux * halfPx) * 10) / 10,
    py2: Math.round((best.projY + uy * halfPx) * 10) / 10,
    thicknessPx: best.wall.thicknessPx,
    confidence: 1.0,
    tier: "high",
    accepted: true,
    reason: "Manually placed by user",
  };
}

export function resizeOpeningInPlace(
  op: DetectedOpening,
  newWidthPx: number
): DetectedOpening {
  const cx = (op.px1 + op.px2) / 2;
  const cy = (op.py1 + op.py2) / 2;
  const dx = op.px2 - op.px1;
  const dy = op.py2 - op.py1;
  const len = Math.hypot(dx, dy);
  const ux = len > 0.1 ? dx / len : 1;
  const uy = len > 0.1 ? dy / len : 0;
  const half = Math.max(10, newWidthPx / 2);
  return {
    ...op,
    px1: Math.round((cx - ux * half) * 10) / 10,
    py1: Math.round((cy - uy * half) * 10) / 10,
    px2: Math.round((cx + ux * half) * 10) / 10,
    py2: Math.round((cy + uy * half) * 10) / 10,
  };
}

export function moveOpeningAlongAxis(
  op: DetectedOpening,
  deltaAxisPx: number
): DetectedOpening {
  const dx = op.px2 - op.px1;
  const dy = op.py2 - op.py1;
  const len = Math.hypot(dx, dy);
  const ux = len > 0.1 ? dx / len : 1;
  const uy = len > 0.1 ? dy / len : 0;
  return {
    ...op,
    px1: Math.round((op.px1 + ux * deltaAxisPx) * 10) / 10,
    py1: Math.round((op.py1 + uy * deltaAxisPx) * 10) / 10,
    px2: Math.round((op.px2 + ux * deltaAxisPx) * 10) / 10,
    py2: Math.round((op.py2 + uy * deltaAxisPx) * 10) / 10,
  };
}
