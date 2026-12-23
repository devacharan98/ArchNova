import type {
  ConfidenceTier,
  DetectedOpening,
  DetectedRoom,
  DetectedWall,
  RoomTileRect,
} from "./types";

function drawThickSegment(
  grid: Uint8Array,
  cols: number,
  rows: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  radiusCells: number
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy) * 2));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const cx = Math.round(x1 + dx * t);
    const cy = Math.round(y1 + dy * t);
    for (let oy = -radiusCells; oy <= radiusCells; oy += 1) {
      for (let ox = -radiusCells; ox <= radiusCells; ox += 1) {
        const gx = cx + ox;
        const gy = cy + oy;
        if (gx >= 0 && gx < cols && gy >= 0 && gy < rows) {
          grid[gy * cols + gx] = 1;
        }
      }
    }
  }
}

function mergeScanlineTiles(
  labels: Int32Array,
  targetLabel: number,
  cols: number,
  rows: number,
  cellSize: number,
  imageWidth: number,
  imageHeight: number
): RoomTileRect[] {
  interface ActiveRun {
    startCol: number;
    endCol: number;
    startRow: number;
    endRow: number;
  }

  let activeRuns: ActiveRun[] = [];
  const completed: ActiveRun[] = [];

  for (let r = 0; r < rows; r += 1) {
    const rowRuns: { startCol: number; endCol: number }[] = [];
    let c = 0;
    while (c < cols) {
      if (labels[r * cols + c] === targetLabel) {
        const startCol = c;
        while (c < cols && labels[r * cols + c] === targetLabel) {
          c += 1;
        }
        rowRuns.push({ startCol, endCol: c });
      } else {
        c += 1;
      }
    }

    const nextActive: ActiveRun[] = [];
    const usedPrev = new Set<number>();

    for (const run of rowRuns) {
      const matchIdx = activeRuns.findIndex(
        (prev, idx) =>
          !usedPrev.has(idx) &&
          prev.startCol === run.startCol &&
          prev.endCol === run.endCol
      );
      if (matchIdx >= 0) {
        usedPrev.add(matchIdx);
        nextActive.push({
          ...activeRuns[matchIdx],
          endRow: r + 1,
        });
      } else {
        nextActive.push({
          startCol: run.startCol,
          endCol: run.endCol,
          startRow: r,
          endRow: r + 1,
        });
      }
    }

    activeRuns.forEach((prev, idx) => {
      if (!usedPrev.has(idx)) {
        completed.push(prev);
      }
    });

    activeRuns = nextActive;
  }

  completed.push(...activeRuns);

  return completed.map((rect) => {
    const px = rect.startCol * cellSize;
    const py = rect.startRow * cellSize;
    const maxPx = Math.min(imageWidth, rect.endCol * cellSize);
    const maxPy = Math.min(imageHeight, rect.endRow * cellSize);
    return {
      px,
      py,
      widthPx: Math.max(cellSize, maxPx - px),
      heightPx: Math.max(cellSize, maxPy - py),
    };
  });
}

/**
 * Extracts enclosed interior room regions from accepted walls & doorway bridges.
 * Decomposes irregular rooms into strictly non-overlapping, gapless rectangular tiles
 * so irregular footprints (L-shapes, courtyards) preserve exact area without overlap.
 */
export function extractEnclosedRooms(
  walls: DetectedWall[],
  openings: DetectedOpening[],
  imageWidth: number,
  imageHeight: number
): DetectedRoom[] {
  const acceptedWalls = walls.filter((w) => w.accepted);
  if (acceptedWalls.length < 3) return [];

  const cellSize = 4;
  const cols = Math.ceil(imageWidth / cellSize);
  const rows = Math.ceil(imageHeight / cellSize);
  const totalCells = cols * rows;

  // 0 = empty, 1 = wall/bridge barrier
  const barrier = new Uint8Array(totalCells);

  for (const w of acceptedWalls) {
    const rad = Math.max(1, Math.round(w.thicknessPx / (2 * cellSize)));
    drawThickSegment(
      barrier,
      cols,
      rows,
      w.px1 / cellSize,
      w.py1 / cellSize,
      w.px2 / cellSize,
      w.py2 / cellSize,
      rad
    );
  }

  // Bridge detected door/window openings so rooms do not leak into exterior
  for (const op of openings) {
    if (!op.accepted) continue;
    const rad = Math.max(1, Math.round(op.thicknessPx / (2 * cellSize)));
    drawThickSegment(
      barrier,
      cols,
      rows,
      op.px1 / cellSize,
      op.py1 / cellSize,
      op.px2 / cellSize,
      op.py2 / cellSize,
      rad
    );
  }

  // Bridge small residual corner/endpoint gaps (< 26px) between nearby wall endpoints
  const endpoints: { x: number; y: number; wallId: string }[] = [];
  for (const w of acceptedWalls) {
    endpoints.push({ x: w.px1, y: w.py1, wallId: w.id });
    endpoints.push({ x: w.px2, y: w.py2, wallId: w.id });
  }
  for (let i = 0; i < endpoints.length; i += 1) {
    for (let j = i + 1; j < endpoints.length; j += 1) {
      if (endpoints[i].wallId === endpoints[j].wallId) continue;
      const dist = Math.hypot(
        endpoints[j].x - endpoints[i].x,
        endpoints[j].y - endpoints[i].y
      );
      if (dist > 2 && dist <= 28) {
        drawThickSegment(
          barrier,
          cols,
          rows,
          endpoints[i].x / cellSize,
          endpoints[i].y / cellSize,
          endpoints[j].x / cellSize,
          endpoints[j].y / cellSize,
          1
        );
      }
    }
  }

  // Flood-fill exterior starting from all border cells
  const visited = new Uint8Array(totalCells);
  const queue = new Int32Array(totalCells);
  let qHead = 0;
  let qTail = 0;

  const enqueueExterior = (c: number, r: number) => {
    const idx = r * cols + c;
    if (barrier[idx] === 0 && visited[idx] === 0) {
      visited[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let c = 0; c < cols; c += 1) {
    enqueueExterior(c, 0);
    enqueueExterior(c, rows - 1);
  }
  for (let r = 0; r < rows; r += 1) {
    enqueueExterior(0, r);
    enqueueExterior(cols - 1, r);
  }

  while (qHead < qTail) {
    const idx = queue[qHead++];
    const r = Math.floor(idx / cols);
    const c = idx - r * cols;
    if (c > 0) enqueueExterior(c - 1, r);
    if (c + 1 < cols) enqueueExterior(c + 1, r);
    if (r > 0) enqueueExterior(c, r - 1);
    if (r + 1 < rows) enqueueExterior(c, r + 1);
  }

  // Label remaining enclosed connected interior components
  const labels = new Int32Array(totalCells);
  const minRoomAreaPx = Math.max(1800, imageWidth * imageHeight * 0.008);
  const cellAreaPx = cellSize * cellSize;
  const rooms: DetectedRoom[] = [];
  let nextLabel = 1;

  for (let idx = 0; idx < totalCells; idx += 1) {
    if (barrier[idx] !== 0 || visited[idx] !== 0 || labels[idx] !== 0) continue;

    const label = nextLabel++;
    let head = 0;
    let tail = 0;
    labels[idx] = label;
    queue[tail++] = idx;

    let minC = cols;
    let maxC = 0;
    let minR = rows;
    let maxR = 0;

    while (head < tail) {
      const cur = queue[head++];
      const r = Math.floor(cur / cols);
      const c = cur - r * cols;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;

      const tryNeighbor = (nc: number, nr: number) => {
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) return;
        const nIdx = nr * cols + nc;
        if (barrier[nIdx] === 0 && visited[nIdx] === 0 && labels[nIdx] === 0) {
          labels[nIdx] = label;
          queue[tail++] = nIdx;
        }
      };

      tryNeighbor(c - 1, r);
      tryNeighbor(c + 1, r);
      tryNeighbor(c, r - 1);
      tryNeighbor(c, r + 1);
    }

    const cellCount = tail;
    const rawAreaPx = cellCount * cellAreaPx;
    if (rawAreaPx < minRoomAreaPx) continue;

    const tiles = mergeScanlineTiles(
      labels,
      label,
      cols,
      rows,
      cellSize,
      imageWidth,
      imageHeight
    );
    if (tiles.length === 0) continue;

    const exactTileAreaPx = tiles.reduce((sum, t) => sum + t.widthPx * t.heightPx, 0);
    const bboxPx = minC * cellSize;
    const bboxPy = minR * cellSize;
    const bboxW = Math.min(imageWidth - bboxPx, (maxC + 1 - minC) * cellSize);
    const bboxH = Math.min(imageHeight - bboxPy, (maxR + 1 - minR) * cellSize);

    // Compact rooms enclosed cleanly by high-confidence walls score highest
    const fillRatio = exactTileAreaPx / Math.max(1, bboxW * bboxH);
    const confidence = Math.round(Math.min(0.95, 0.62 + fillRatio * 0.3) * 100) / 100;
    const tier: ConfidenceTier =
      confidence >= 0.75 ? "high" : confidence >= 0.55 ? "medium" : "low";

    const roomNum = rooms.length + 1;
    rooms.push({
      id: `det_room_${roomNum}`,
      name: `Room ${roomNum < 10 ? `0${roomNum}` : roomNum}`,
      tiles,
      px: bboxPx,
      py: bboxPy,
      widthPx: bboxW,
      heightPx: bboxH,
      areaPx: exactTileAreaPx,
      confidence,
      tier,
      accepted: true,
    });
  }

  return rooms;
}
