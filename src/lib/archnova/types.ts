export type RoomMaterial = "concrete" | "slate" | "timber" | "terrazzo";

export type OpeningType = "door" | "window";

export interface ArchOpening {
  id: string;
  type: OpeningType;
  /** Center offset in meters along the wall from (x1, z1) toward (x2, z2) */
  offset: number;
  /** Opening width in meters */
  width: number;
  /** Sill height from floor datum in meters (0 for doors) */
  sillHeight: number;
  /** Opening height in meters */
  height: number;
}

export interface ArchWall {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  thickness: number;
  /** Optional override height in meters; defaults to floor.wallHeight */
  height?: number;
  openings: ArchOpening[];
}

export interface ArchRoom {
  id: string;
  name: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  material: RoomMaterial;
}

export interface ArchStairVoid {
  id: string;
  label: string;
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface ArchUnderlay {
  dataUrl: string;
  name: string;
  opacity: number;
  /** Meters represented by 1 image pixel in world space */
  scaleMetersPerPx: number;
  offsetX: number;
  offsetZ: number;
  naturalWidth: number;
  naturalHeight: number;
}

export interface ArchFloor {
  id: string;
  index: number;
  name: string;
  wallHeight: number;
  slabThickness: number;
  walls: ArchWall[];
  rooms: ArchRoom[];
  stairVoids: ArchStairVoid[];
  underlay: ArchUnderlay | null;
}

export interface ArchProject {
  version: 1;
  id: string;
  name: string;
  updatedAt: string;
  gridSnap: number;
  activeFloorId: string;
  floors: ArchFloor[];
}

export type View3DMode = "stacked" | "active" | "exploded";

export type EditorTool =
  | "select"
  | "wall"
  | "room"
  | "door"
  | "window"
  | "stair";

export type SelectedElement =
  | { kind: "wall"; id: string }
  | { kind: "room"; id: string }
  | { kind: "stair"; id: string }
  | { kind: "opening"; wallId: string; id: string }
  | null;
