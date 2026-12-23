import type {
  ArchFloor,
  ArchOpening,
  ArchRoom,
  ArchUnderlay,
  ArchWall,
} from "@/lib/archnova/types";
import { createId } from "@/lib/archnova/templates";
import type {
  DetectedOpening,
  DetectedRoom,
  DetectedWall,
  ScaleCalibration,
} from "./types";

export interface ConvertRecognitionInput {
  sourceName: string;
  underlayDataUrl: string | null;
  imageWidth: number;
  imageHeight: number;
  scale: ScaleCalibration;
  walls: DetectedWall[];
  rooms: DetectedRoom[];
  openings: DetectedOpening[];
  wallHeight?: number;
  slabThickness?: number;
}

function roundMeters(v: number): number {
  return Math.round(v * 100) / 100;
}

export function convertRecognitionToFloorData(
  input: ConvertRecognitionInput
): Pick<
  ArchFloor,
  "walls" | "rooms" | "stairVoids" | "underlay" | "wallHeight" | "slabThickness"
> {
  const {
    sourceName,
    underlayDataUrl,
    imageWidth,
    imageHeight,
    scale,
    walls,
    rooms,
    openings,
  } = input;

  const mpp = scale.metersPerPx;
  const cx = imageWidth / 2;
  const cz = imageHeight / 2;
  const toWorldX = (px: number) => roundMeters((px - cx) * mpp);
  const toWorldZ = (py: number) => roundMeters((py - cz) * mpp);

  const wallHeight = input.wallHeight ?? 3.0;
  const slabThickness = input.slabThickness ?? 0.24;

  // 1. Convert accepted walls
  const archWalls: ArchWall[] = walls
    .filter((w) => w.accepted)
    .map((w) => ({
      id: createId("wall"),
      x1: toWorldX(w.px1),
      z1: toWorldZ(w.py1),
      x2: toWorldX(w.px2),
      z2: toWorldZ(w.py2),
      thickness: roundMeters(Math.min(0.55, Math.max(0.12, w.thicknessPx * mpp))),
      openings: [],
    }))
    .filter((w) => Math.hypot(w.x2 - w.x1, w.z2 - w.z1) >= 0.25);

  // 2. Attach accepted openings to host walls, or create bridged gap walls so 3D headers/sills align seamlessly
  for (const op of openings) {
    if (!op.accepted) continue;
    const ox1 = toWorldX(op.px1);
    const oz1 = toWorldZ(op.py1);
    const ox2 = toWorldX(op.px2);
    const oz2 = toWorldZ(op.py2);
    const opWidth = Math.max(0.45, roundMeters(Math.hypot(ox2 - ox1, oz2 - oz1)));
    const midX = (ox1 + ox2) / 2;
    const midZ = (oz1 + oz2) / 2;

    let bestWall: ArchWall | null = null;
    let bestDist = Infinity;
    let bestOffset = 0;
    let bestLen = 0;

    for (const w of archWalls) {
      const dx = w.x2 - w.x1;
      const dz = w.z2 - w.z1;
      const lenSq = dx * dx + dz * dz;
      const len = Math.sqrt(lenSq);
      if (len < opWidth + 0.1) continue;

      const t = ((midX - w.x1) * dx + (midZ - w.z1) * dz) / lenSq;
      if (t < 0.03 || t > 0.97) continue;
      const projX = w.x1 + t * dx;
      const projZ = w.z1 + t * dz;
      const dist = Math.hypot(midX - projX, midZ - projZ);
      if (dist <= Math.max(0.35, w.thickness * 1.4) && dist < bestDist) {
        bestDist = dist;
        bestWall = w;
        bestOffset = roundMeters(t * len);
        bestLen = len;
      }
    }

    const openingRecord: ArchOpening = {
      id: createId("op"),
      type: op.type,
      offset: bestWall
        ? Math.max(opWidth / 2 + 0.05, Math.min(bestLen - opWidth / 2 - 0.05, bestOffset))
        : roundMeters(opWidth / 2),
      width: opWidth,
      sillHeight: op.type === "door" ? 0 : 0.85,
      height: op.type === "door" ? Math.min(2.2, wallHeight - 0.15) : Math.min(1.45, wallHeight - 1.0),
    };

    if (bestWall) {
      bestWall.openings.push(openingRecord);
    } else {
      // Collinear doorway/window gap bridge wall containing this opening
      archWalls.push({
        id: createId("wall"),
        x1: ox1,
        z1: oz1,
        x2: ox2,
        z2: oz2,
        thickness: roundMeters(Math.min(0.45, Math.max(0.16, op.thicknessPx * mpp))),
        openings: [{ ...openingRecord, offset: roundMeters(opWidth / 2), width: Math.max(0.35, roundMeters(opWidth - 0.04)) }],
      });
    }
  }

  // 3. Convert non-overlapping, gapless room tiles into canonical ArchRoom slabs
  const archRooms: ArchRoom[] = [];
  for (const room of rooms) {
    if (!room.accepted) continue;
    const mat = room.material ?? "concrete";
    room.tiles.forEach((tile, idx) => {
      const w = roundMeters(tile.widthPx * mpp);
      const d = roundMeters(tile.heightPx * mpp);
      if (w < 0.2 || d < 0.2) return;
      archRooms.push({
        id: createId("room"),
        name: room.tiles.length > 1 ? `${room.name} (${idx + 1})` : room.name,
        x: toWorldX(tile.px),
        z: toWorldZ(tile.py),
        width: w,
        depth: d,
        material: mat,
      });
    });
  }

  const underlay: ArchUnderlay | null = underlayDataUrl
    ? {
        dataUrl: underlayDataUrl,
        name: sourceName,
        opacity: 0.35,
        scaleMetersPerPx: mpp,
        offsetX: 0,
        offsetZ: 0,
        naturalWidth: imageWidth,
        naturalHeight: imageHeight,
      }
    : null;

  return {
    walls: archWalls,
    rooms: archRooms,
    stairVoids: [],
    underlay,
    wallHeight,
    slabThickness,
  };
}
