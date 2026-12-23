import type {
  ConfidenceTier,
  DetectedWall,
  PreprocessConfig,
  RawWallSegment,
} from "./types";

interface MutableSeg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thicknessPx: number;
  coreSupportRatio: number;
  coverageRatio: number;
}

function segLength(s: { x1: number; y1: number; x2: number; y2: number }): number {
  return Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
}

function normalizeDirection(s: MutableSeg): MutableSeg {
  // Orient consistently left-to-right, or top-to-bottom if vertical
  if (s.x1 > s.x2 + 1 || (Math.abs(s.x1 - s.x2) <= 1 && s.y1 > s.y2)) {
    return {
      ...s,
      x1: s.x2,
      y1: s.y2,
      x2: s.x1,
      y2: s.y1,
    };
  }
  return s;
}

function snapOrthogonal(s: MutableSeg, toleranceDeg = 4.5): MutableSeg {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return s;

  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const midX = (s.x1 + s.x2) / 2;
  const midY = (s.y1 + s.y2) / 2;

  // Near horizontal (0° or ±180°)
  if (Math.abs(deg) <= toleranceDeg || Math.abs(Math.abs(deg) - 180) <= toleranceDeg) {
    const half = len / 2;
    return {
      ...s,
      x1: midX - half,
      y1: midY,
      x2: midX + half,
      y2: midY,
    };
  }

  // Near vertical (±90°)
  if (Math.abs(Math.abs(deg) - 90) <= toleranceDeg) {
    const half = len / 2;
    return {
      ...s,
      x1: midX,
      y1: midY - half,
      x2: midX,
      y2: midY + half,
    };
  }

  return s;
}

function angleDiffDeg(a: MutableSeg, b: MutableSeg): number {
  const angA = Math.atan2(a.y2 - a.y1, a.x2 - a.x1);
  const angB = Math.atan2(b.y2 - b.y1, b.x2 - b.x1);
  let diff = Math.abs(((angA - angB) * 180) / Math.PI) % 180;
  if (diff > 90) diff = 180 - diff;
  return diff;
}

function pointToLineDistance(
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

function mergeCollinearSegments(
  segments: MutableSeg[],
  maxGapPx: number,
  maxPerpOffsetPx: number
): MutableSeg[] {
  const remaining = segments.map((s) => normalizeDirection(s));
  let mergedAny = true;

  while (mergedAny) {
    mergedAny = false;
    for (let i = 0; i < remaining.length; i += 1) {
      const a = remaining[i];
      if (!a) continue;
      const lenA = segLength(a);
      if (lenA < 1) continue;
      const ux = (a.x2 - a.x1) / lenA;
      const uy = (a.y2 - a.y1) / lenA;

      for (let j = i + 1; j < remaining.length; j += 1) {
        const b = remaining[j];
        if (!b) continue;
        if (angleDiffDeg(a, b) > 4.5) continue;

        const d1 = pointToLineDistance(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2);
        const d2 = pointToLineDistance(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2);
        const perpLimit = Math.max(maxPerpOffsetPx, Math.max(a.thicknessPx, b.thicknessPx) * 0.9);
        if (Math.max(d1, d2) > perpLimit) continue;

        // Project b endpoints onto a's axis
        const tB1 = (b.x1 - a.x1) * ux + (b.y1 - a.y1) * uy;
        const tB2 = (b.x2 - a.x1) * ux + (b.y2 - a.y1) * uy;
        const bMin = Math.min(tB1, tB2);
        const bMax = Math.max(tB1, tB2);

        const gap = Math.max(0, Math.max(bMin - lenA, -bMax));
        if (gap > maxGapPx) continue;

        const minT = Math.min(0, bMin);
        const maxT = Math.max(lenA, bMax);
        const lenB = segLength(b);
        const totalW = lenA + lenB;

        const nx = -uy;
        const ny = ux;
        const perpB = (b.x1 - a.x1) * nx + (b.y1 - a.y1) * ny;
        const shift = (perpB * lenB) / totalW;
        const avgAnchorX = a.x1 + nx * shift;
        const avgAnchorY = a.y1 + ny * shift;

        remaining[i] = normalizeDirection({
          x1: avgAnchorX + ux * minT,
          y1: avgAnchorY + uy * minT,
          x2: avgAnchorX + ux * maxT,
          y2: avgAnchorY + uy * maxT,
          thicknessPx: (a.thicknessPx * lenA + b.thicknessPx * lenB) / totalW,
          coreSupportRatio:
            (a.coreSupportRatio * lenA + b.coreSupportRatio * lenB) / totalW,
          coverageRatio: (a.coverageRatio * lenA + b.coverageRatio * lenB) / totalW,
        });
        remaining.splice(j, 1);
        mergedAny = true;
        break;
      }
      if (mergedAny) break;
    }
  }

  return remaining;
}

function snapCornersAndTJunctions(
  segments: MutableSeg[],
  cornerRadiusPx: number,
  tJunctionRadiusPx: number
): MutableSeg[] {
  const result = segments.map((s) => ({ ...s }));

  // 1. Cluster nearby endpoints to crisp shared corners
  const points: { segIdx: number; end: 1 | 2; x: number; y: number }[] = [];
  result.forEach((s, idx) => {
    points.push({ segIdx: idx, end: 1, x: s.x1, y: s.y1 });
    points.push({ segIdx: idx, end: 2, x: s.x2, y: s.y2 });
  });

  const visited = new Array<boolean>(points.length).fill(false);
  for (let i = 0; i < points.length; i += 1) {
    if (visited[i]) continue;
    const cluster = [points[i]];
    visited[i] = true;
    for (let j = i + 1; j < points.length; j += 1) {
      if (visited[j]) continue;
      if (Math.hypot(points[j].x - points[i].x, points[j].y - points[i].y) <= cornerRadiusPx) {
        cluster.push(points[j]);
        visited[j] = true;
      }
    }
    if (cluster.length > 1) {
      const cx = cluster.reduce((sum, p) => sum + p.x, 0) / cluster.length;
      const cy = cluster.reduce((sum, p) => sum + p.y, 0) / cluster.length;
      for (const p of cluster) {
        if (p.end === 1) {
          result[p.segIdx].x1 = cx;
          result[p.segIdx].y1 = cy;
        } else {
          result[p.segIdx].x2 = cx;
          result[p.segIdx].y2 = cy;
        }
      }
    }
  }

  // 2. Snap loose endpoints onto nearby perpendicular/intersecting wall centerlines (T-junctions)
  for (let i = 0; i < result.length; i += 1) {
    const s = result[i];
    const endpoints: (1 | 2)[] = [1, 2];
    for (const end of endpoints) {
      const px = end === 1 ? s.x1 : s.x2;
      const py = end === 1 ? s.y1 : s.y2;

      for (let j = 0; j < result.length; j += 1) {
        if (i === j) continue;
        const target = result[j];
        const dx = target.x2 - target.x1;
        const dy = target.y2 - target.y1;
        const lenSq = dx * dx + dy * dy;
        if (lenSq < 1) continue;
        const t = ((px - target.x1) * dx + (py - target.y1) * dy) / lenSq;
        if (t < 0.02 || t > 0.98) continue;
        const projX = target.x1 + t * dx;
        const projY = target.y1 + t * dy;
        const dist = Math.hypot(px - projX, py - projY);
        if (dist <= tJunctionRadiusPx) {
          if (end === 1) {
            s.x1 = projX;
            s.y1 = projY;
          } else {
            s.x2 = projX;
            s.y2 = projY;
          }
          break;
        }
      }
    }
  }

  return result;
}

export function refineDetectedWalls(
  rawSegments: RawWallSegment[],
  imageWidth: number,
  imageHeight: number,
  config: PreprocessConfig
): DetectedWall[] {
  const minDim = Math.min(imageWidth, imageHeight);
  const minWallLenPx = Math.max(32, minDim * 0.045);

  // Convert & snap nearly orthogonal walls
  const initial: MutableSeg[] = rawSegments
    .map((r) =>
      snapOrthogonal(
        {
          x1: r.px1,
          y1: r.py1,
          x2: r.px2,
          y2: r.py2,
          thicknessPx: r.thicknessPx,
          coreSupportRatio: r.coreSupportRatio,
          coverageRatio: r.coverageRatio,
        },
        config.preset === "sketch" ? 6.0 : 4.0
      )
    )
    .filter((s) => segLength(s) >= 16);

  const isSketch = config.preset === "sketch";
  const merged = mergeCollinearSegments(initial, isSketch ? 30 : 22, 10);
  const snapped = snapCornersAndTJunctions(
    merged,
    isSketch ? 22 : 16,
    isSketch ? 15 : 12
  )
    .map((s) => snapOrthogonal(s, isSketch ? 4.0 : 2.5))
    .filter((s) => segLength(s) >= minWallLenPx);

  return snapped.map((s, idx) => {
    const length = segLength(s);
    const lengthScore = Math.min(1, length / Math.max(60, minDim * 0.14));
    const thicknessScore =
      s.thicknessPx >= 5 ? 1 : s.thicknessPx >= 3.2 ? 0.65 : 0.25;

    // Structural core support distinguishes thick structural walls from thin furniture/annotations
    const confidenceRaw =
      0.52 * s.coreSupportRatio +
      0.22 * s.coverageRatio +
      0.16 * thicknessScore +
      0.1 * lengthScore;
    const confidence = Math.round(Math.min(0.99, Math.max(0.08, confidenceRaw)) * 100) / 100;

    let tier: ConfidenceTier = "low";
    const highCore = isSketch ? 0.35 : 0.55;
    const medCore = isSketch ? 0.15 : 0.25;
    if (confidence >= (isSketch ? 0.56 : 0.66) && s.coreSupportRatio >= highCore) {
      tier = "high";
    } else if (confidence >= (isSketch ? 0.36 : 0.44) && s.coreSupportRatio >= medCore) {
      tier = "medium";
    }

    return {
      id: `det_wall_${idx + 1}`,
      px1: Math.round(s.x1 * 10) / 10,
      py1: Math.round(s.y1 * 10) / 10,
      px2: Math.round(s.x2 * 10) / 10,
      py2: Math.round(s.y2 * 10) / 10,
      thicknessPx: Math.round(Math.min(28, Math.max(4, s.thicknessPx)) * 10) / 10,
      confidence,
      tier,
      // High and medium confidence walls default accepted; thin/uncertain detections default unaccepted & editable
      accepted: tier !== "low",
    };
  });
}
