import type { ArchFloor, ArchOpening, ArchProject, ArchWall } from "./types";

export interface EditorHistoryState {
  past: ArchProject[];
  future: ArchProject[];
}

export const MAX_EDITOR_HISTORY = 35;

export function createEmptyHistory(): EditorHistoryState {
  return { past: [], future: [] };
}

export function cloneProjectSnapshot(project: ArchProject): ArchProject {
  if (typeof structuredClone === "function") {
    return structuredClone(project);
  }
  return JSON.parse(JSON.stringify(project)) as ArchProject;
}

export function pushProjectHistory(
  history: EditorHistoryState,
  snapshot: ArchProject
): EditorHistoryState {
  const cloned = cloneProjectSnapshot(snapshot);
  const nextPast = [...history.past, cloned];
  if (nextPast.length > MAX_EDITOR_HISTORY) {
    nextPast.splice(0, nextPast.length - MAX_EDITOR_HISTORY);
  }
  return {
    past: nextPast,
    future: [],
  };
}

export function undoProjectHistory(
  history: EditorHistoryState,
  current: ArchProject
): { project: ArchProject; history: EditorHistoryState } | null {
  const currentJson = JSON.stringify(current);
  let past = history.past;
  while (past.length > 0) {
    const candidate = past[past.length - 1];
    past = past.slice(0, -1);
    if (JSON.stringify(candidate) !== currentJson) {
      return {
        project: cloneProjectSnapshot(candidate),
        history: {
          past,
          future: [cloneProjectSnapshot(current), ...history.future].slice(0, MAX_EDITOR_HISTORY),
        },
      };
    }
  }
  return null;
}

export function redoProjectHistory(
  history: EditorHistoryState,
  current: ArchProject
): { project: ArchProject; history: EditorHistoryState } | null {
  if (history.future.length === 0) return null;
  const [next, ...restFuture] = history.future;
  return {
    project: cloneProjectSnapshot(next),
    history: {
      past: [...history.past, cloneProjectSnapshot(current)].slice(-MAX_EDITOR_HISTORY),
      future: restFuture,
    },
  };
}

/**
 * Ensures all openings on a wall fit cleanly inside the wall span without floating outside
 * or colliding after wall length/endpoint edits.
 */
export function clampWallOpenings(wall: ArchWall): ArchWall {
  const len = Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1);
  if (wall.openings.length === 0) return wall;
  if (len < 0.55) {
    return { ...wall, openings: [] };
  }

  const sorted = [...wall.openings].sort((a, b) => a.offset - b.offset);
  const clamped: ArchOpening[] = [];
  let cursor = 0.06;

  for (const op of sorted) {
    const maxWidth = Math.max(0.35, len - 0.14);
    const width = Math.min(maxWidth, Math.max(0.35, op.width));
    const half = width / 2;
    const minOffset = Math.max(cursor + half, half + 0.06);
    const maxOffset = len - half - 0.06;
    if (minOffset > maxOffset + 0.01) continue;
    const offset = Math.round(Math.min(maxOffset, Math.max(minOffset, op.offset)) * 100) / 100;
    clamped.push({
      ...op,
      width: Math.round(width * 100) / 100,
      offset,
    });
    cursor = offset + half + 0.04;
  }

  return { ...wall, openings: clamped };
}

export function clampOpeningDimensions(
  opening: ArchOpening,
  wallLength: number,
  wallHeight: number
): ArchOpening {
  const safeMaxW = Math.max(0.5, wallLength - 0.16);
  const width = Math.round(Math.min(safeMaxW, Math.max(0.5, opening.width)) * 100) / 100;
  const sillHeight =
    opening.type === "door"
      ? 0
      : Math.round(Math.min(Math.max(0.2, opening.sillHeight), Math.max(0.2, wallHeight - 0.6)) * 100) /
        100;
  const maxH = Math.max(0.5, wallHeight - sillHeight - 0.06);
  const height = Math.floor(Math.min(maxH, Math.max(0.5, opening.height)) * 100) / 100;
  const half = width / 2;
  const offset =
    wallLength > width + 0.12
      ? Math.round(Math.min(wallLength - half - 0.06, Math.max(half + 0.06, opening.offset)) * 100) /
        100
      : Math.round((wallLength / 2) * 100) / 100;

  return {
    ...opening,
    width,
    sillHeight,
    height,
    offset,
  };
}

export function repositionOpeningAlongWall(
  wall: ArchWall,
  openingId: string,
  desiredOffset: number
): ArchWall {
  const len = Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1);
  const target = wall.openings.find((o) => o.id === openingId);
  if (!target || len < 0.6) return wall;

  const half = target.width / 2;
  const minOffset = half + 0.06;
  const maxOffset = Math.max(minOffset, len - half - 0.06);
  const clamped = Math.round(Math.min(maxOffset, Math.max(minOffset, desiredOffset)) * 20) / 20;

  return clampWallOpenings({
    ...wall,
    openings: wall.openings.map((o) => (o.id === openingId ? { ...o, offset: clamped } : o)),
  });
}

/**
 * Moves a wall endpoint and propagates the corner coordinate to any connected walls sharing
 * that vertex within 6cm, keeping room corners closed and clamping wall openings.
 */
export function moveWallEndpointConsistent(
  walls: ArchWall[],
  wallId: string,
  end: "start" | "end",
  nextX: number,
  nextZ: number,
  connectSharedCorners = true
): ArchWall[] {
  const active = walls.find((w) => w.id === wallId);
  if (!active) return walls;

  const oldX = end === "start" ? active.x1 : active.x2;
  const oldZ = end === "start" ? active.z1 : active.z2;
  const otherX = end === "start" ? active.x2 : active.x1;
  const otherZ = end === "start" ? active.z2 : active.z1;

  if (Math.hypot(nextX - otherX, nextZ - otherZ) < 0.25) {
    return walls;
  }

  const CORNER_TOL = 0.06;

  return walls.map((w) => {
    let changed = false;
    let x1 = w.x1;
    let z1 = w.z1;
    let x2 = w.x2;
    let z2 = w.z2;

    if (w.id === wallId) {
      if (end === "start") {
        x1 = nextX;
        z1 = nextZ;
      } else {
        x2 = nextX;
        z2 = nextZ;
      }
      changed = true;
    } else if (connectSharedCorners) {
      const dStart = Math.hypot(w.x1 - oldX, w.z1 - oldZ);
      const dEnd = Math.hypot(w.x2 - oldX, w.z2 - oldZ);
      if (dStart <= CORNER_TOL && Math.hypot(nextX - w.x2, nextZ - w.z2) >= 0.25) {
        x1 = nextX;
        z1 = nextZ;
        changed = true;
      } else if (dEnd <= CORNER_TOL && Math.hypot(nextX - w.x1, nextZ - w.z1) >= 0.25) {
        x2 = nextX;
        z2 = nextZ;
        changed = true;
      }
    }

    if (!changed) return w;
    return clampWallOpenings({ ...w, x1, z1, x2, z2 });
  });
}

/**
 * Updates a room bounding rectangle and keeps collinear boundary walls synchronized when edges shift.
 */
export function resizeRoomConsistent(
  floor: ArchFloor,
  roomId: string,
  nextRect: { x: number; z: number; width: number; depth: number },
  syncAlignedWalls = true
): ArchFloor {
  const prevRoom = floor.rooms.find((r) => r.id === roomId);
  if (!prevRoom) return floor;

  const clampedRect = {
    x: Math.round(nextRect.x * 100) / 100,
    z: Math.round(nextRect.z * 100) / 100,
    width: Math.max(0.8, Math.round(nextRect.width * 100) / 100),
    depth: Math.max(0.8, Math.round(nextRect.depth * 100) / 100),
  };

  const oldX1 = prevRoom.x;
  const oldX2 = prevRoom.x + prevRoom.width;
  const oldZ1 = prevRoom.z;
  const oldZ2 = prevRoom.z + prevRoom.depth;

  const newX1 = clampedRect.x;
  const newX2 = clampedRect.x + clampedRect.width;
  const newZ1 = clampedRect.z;
  const newZ2 = clampedRect.z + clampedRect.depth;

  const EDGE_TOL = 0.08;
  const dx1 = newX1 - oldX1;
  const dx2 = newX2 - oldX2;
  const dz1 = newZ1 - oldZ1;
  const dz2 = newZ2 - oldZ2;

  const isTranslateOnly =
    Math.abs(dx1 - dx2) < 0.02 && Math.abs(dz1 - dz2) < 0.02;

  const nextWalls = !syncAlignedWalls
    ? floor.walls
    : floor.walls.map((w) => {
        const horiz = Math.abs(w.z1 - w.z2) <= 0.04;
        const vert = Math.abs(w.x1 - w.x2) <= 0.04;
        const minWX = Math.min(w.x1, w.x2);
        const maxWX = Math.max(w.x1, w.x2);
        const minWZ = Math.min(w.z1, w.z2);
        const maxWZ = Math.max(w.z1, w.z2);

        let updated = { ...w };
        let touched = false;

        if (isTranslateOnly) {
          // Shift walls that sit inside/on this room's old footprint
          const onFootprint =
            minWX >= oldX1 - EDGE_TOL &&
            maxWX <= oldX2 + EDGE_TOL &&
            minWZ >= oldZ1 - EDGE_TOL &&
            maxWZ <= oldZ2 + EDGE_TOL;
          if (onFootprint) {
            updated = {
              ...updated,
              x1: Math.round((w.x1 + dx1) * 100) / 100,
              z1: Math.round((w.z1 + dz1) * 100) / 100,
              x2: Math.round((w.x2 + dx1) * 100) / 100,
              z2: Math.round((w.z2 + dz1) * 100) / 100,
            };
            touched = true;
          }
          return touched ? clampWallOpenings(updated) : w;
        }

        // Resizing: move perimeter walls that match old room edges
        if (horiz && minWX >= oldX1 - EDGE_TOL && maxWX <= oldX2 + EDGE_TOL) {
          const avgZ = (w.z1 + w.z2) / 2;
          if (Math.abs(avgZ - oldZ1) <= EDGE_TOL) {
            updated.z1 = newZ1;
            updated.z2 = newZ1;
            touched = true;
          } else if (Math.abs(avgZ - oldZ2) <= EDGE_TOL) {
            updated.z1 = newZ2;
            updated.z2 = newZ2;
            touched = true;
          }
          if (touched) {
            if (Math.abs(updated.x1 - oldX1) <= EDGE_TOL) updated.x1 = newX1;
            if (Math.abs(updated.x1 - oldX2) <= EDGE_TOL) updated.x1 = newX2;
            if (Math.abs(updated.x2 - oldX1) <= EDGE_TOL) updated.x2 = newX1;
            if (Math.abs(updated.x2 - oldX2) <= EDGE_TOL) updated.x2 = newX2;
          }
        } else if (vert && minWZ >= oldZ1 - EDGE_TOL && maxWZ <= oldZ2 + EDGE_TOL) {
          const avgX = (w.x1 + w.x2) / 2;
          if (Math.abs(avgX - oldX1) <= EDGE_TOL) {
            updated.x1 = newX1;
            updated.x2 = newX1;
            touched = true;
          } else if (Math.abs(avgX - oldX2) <= EDGE_TOL) {
            updated.x1 = newX2;
            updated.x2 = newX2;
            touched = true;
          }
          if (touched) {
            if (Math.abs(updated.z1 - oldZ1) <= EDGE_TOL) updated.z1 = newZ1;
            if (Math.abs(updated.z1 - oldZ2) <= EDGE_TOL) updated.z1 = newZ2;
            if (Math.abs(updated.z2 - oldZ1) <= EDGE_TOL) updated.z2 = newZ1;
            if (Math.abs(updated.z2 - oldZ2) <= EDGE_TOL) updated.z2 = newZ2;
          }
        }

        if (!touched) return w;
        if (Math.hypot(updated.x2 - updated.x1, updated.z2 - updated.z1) < 0.25) return w;
        return clampWallOpenings(updated);
      });

  return {
    ...floor,
    rooms: floor.rooms.map((r) => (r.id === roomId ? { ...r, ...clampedRect } : r)),
    walls: nextWalls,
  };
}
