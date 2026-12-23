import type {
  ArchFloor,
  ArchOpening,
  ArchProject,
  ArchRoom,
  ArchStairVoid,
  ArchUnderlay,
  ArchWall,
  RoomMaterial,
} from "./types";

export const ARCHNOVA_STORAGE_KEY = "archnova_workspace_project_v1";

const VALID_MATERIALS = new Set<RoomMaterial>(["concrete", "slate", "timber", "terrazzo"]);

function asFiniteNumber(val: unknown, fallback: number, min = -500, max = 500): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}

function asNonEmptyString(val: unknown, fallback: string): string {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : fallback;
}

function parseOpening(raw: unknown, idx: number): ArchOpening | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const type = obj.type === "door" || obj.type === "window" ? obj.type : null;
  if (!type) return null;
  return {
    id: asNonEmptyString(obj.id, `op_${idx}`),
    type,
    offset: asFiniteNumber(obj.offset, 1, 0, 200),
    width: asFiniteNumber(obj.width, type === "door" ? 1.0 : 1.6, 0.3, 40),
    sillHeight: type === "door" ? 0 : asFiniteNumber(obj.sillHeight, 0.8, 0, 5),
    height: asFiniteNumber(obj.height, type === "door" ? 2.2 : 1.5, 0.4, 8),
  };
}

function parseWall(raw: unknown, idx: number): ArchWall | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const openingsRaw = Array.isArray(obj.openings) ? obj.openings : [];
  const openings = openingsRaw
    .map((o, i) => parseOpening(o, i))
    .filter((o): o is ArchOpening => o !== null);

  const wall: ArchWall = {
    id: asNonEmptyString(obj.id, `wall_${idx}`),
    x1: asFiniteNumber(obj.x1, 0),
    z1: asFiniteNumber(obj.z1, 0),
    x2: asFiniteNumber(obj.x2, 4),
    z2: asFiniteNumber(obj.z2, 0),
    thickness: asFiniteNumber(obj.thickness, 0.22, 0.08, 1.2),
    openings,
  };
  if (typeof obj.height === "number" && Number.isFinite(obj.height)) {
    wall.height = asFiniteNumber(obj.height, 3.0, 1.0, 12);
  }
  return wall;
}

function parseRoom(raw: unknown, idx: number): ArchRoom | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const material = VALID_MATERIALS.has(obj.material as RoomMaterial)
    ? (obj.material as RoomMaterial)
    : "concrete";
  return {
    id: asNonEmptyString(obj.id, `room_${idx}`),
    name: asNonEmptyString(obj.name, `Room ${idx + 1}`),
    x: asFiniteNumber(obj.x, 0),
    z: asFiniteNumber(obj.z, 0),
    width: asFiniteNumber(obj.width, 4, 0.5, 200),
    depth: asFiniteNumber(obj.depth, 4, 0.5, 200),
    material,
  };
}

function parseStairVoid(raw: unknown, idx: number): ArchStairVoid | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  return {
    id: asNonEmptyString(obj.id, `stair_${idx}`),
    label: asNonEmptyString(obj.label, "Stair Void"),
    x: asFiniteNumber(obj.x, 0),
    z: asFiniteNumber(obj.z, 0),
    width: asFiniteNumber(obj.width, 2.4, 0.8, 30),
    depth: asFiniteNumber(obj.depth, 2.4, 0.8, 30),
  };
}

function parseUnderlay(raw: unknown): ArchUnderlay | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.dataUrl !== "string" || !obj.dataUrl.startsWith("data:image/")) {
    return null;
  }
  return {
    dataUrl: obj.dataUrl,
    name: asNonEmptyString(obj.name, "floor-plan-underlay"),
    opacity: asFiniteNumber(obj.opacity, 0.45, 0.05, 1),
    scaleMetersPerPx: asFiniteNumber(obj.scaleMetersPerPx, 0.02, 0.001, 1),
    offsetX: asFiniteNumber(obj.offsetX, 0, -200, 200),
    offsetZ: asFiniteNumber(obj.offsetZ, 0, -200, 200),
    naturalWidth: asFiniteNumber(obj.naturalWidth, 1000, 1, 20000),
    naturalHeight: asFiniteNumber(obj.naturalHeight, 800, 1, 20000),
  };
}

function parseFloor(raw: unknown, idx: number): ArchFloor | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const walls = (Array.isArray(obj.walls) ? obj.walls : [])
    .map((w, i) => parseWall(w, i))
    .filter((w): w is ArchWall => w !== null);
  const rooms = (Array.isArray(obj.rooms) ? obj.rooms : [])
    .map((r, i) => parseRoom(r, i))
    .filter((r): r is ArchRoom => r !== null);
  const stairVoids = (Array.isArray(obj.stairVoids) ? obj.stairVoids : [])
    .map((s, i) => parseStairVoid(s, i))
    .filter((s): s is ArchStairVoid => s !== null);

  return {
    id: asNonEmptyString(obj.id, `floor_${idx}`),
    index: idx,
    name: asNonEmptyString(obj.name, `L0${idx + 1} — Level ${idx + 1}`),
    wallHeight: asFiniteNumber(obj.wallHeight, 3.0, 2.0, 8.0),
    slabThickness: asFiniteNumber(obj.slabThickness, 0.24, 0.1, 0.8),
    walls,
    rooms,
    stairVoids,
    underlay: parseUnderlay(obj.underlay),
  };
}

export function serializeProjectJson(project: ArchProject): string {
  return JSON.stringify(project, null, 2);
}

export function parseAndValidateProjectJson(
  raw: string
): { ok: true; project: ArchProject } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "Invalid JSON syntax. Please select a valid ArchNova .json file." };
  }

  if (!parsed || typeof parsed !== "object") {
    return { ok: false, error: "Project file must contain a JSON object." };
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.floors) || obj.floors.length === 0) {
    return { ok: false, error: "Project JSON must include at least one floor in `floors`." };
  }

  const floors = obj.floors
    .map((f, i) => parseFloor(f, i))
    .filter((f): f is ArchFloor => f !== null);

  if (floors.length === 0) {
    return { ok: false, error: "No valid floor definitions were found in the JSON file." };
  }

  const requestedActive = typeof obj.activeFloorId === "string" ? obj.activeFloorId : "";
  const activeFloorId = floors.some((f) => f.id === requestedActive)
    ? requestedActive
    : floors[0].id;

  const project: ArchProject = {
    version: 1,
    id: asNonEmptyString(obj.id, "proj_imported"),
    name: asNonEmptyString(obj.name, "Imported ArchNova Project"),
    updatedAt: asNonEmptyString(obj.updatedAt, new Date().toISOString()),
    gridSnap: asFiniteNumber(obj.gridSnap, 0.5, 0.1, 2.0),
    activeFloorId,
    floors,
  };

  return { ok: true, project };
}

export function saveProjectToLocalStorage(project: ArchProject): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(ARCHNOVA_STORAGE_KEY, JSON.stringify(project));
    return true;
  } catch {
    return false;
  }
}

export function loadProjectFromLocalStorage(): ArchProject | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ARCHNOVA_STORAGE_KEY);
    if (!raw) return null;
    const result = parseAndValidateProjectJson(raw);
    return result.ok ? result.project : null;
  } catch {
    return null;
  }
}
