import type { ArchFloor, ArchProject, ArchRoom, ArchWall, RoomMaterial } from "./types";

export function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createRoomRect(
  name: string,
  x: number,
  z: number,
  width: number,
  depth: number,
  material: RoomMaterial = "concrete",
  thickness = 0.22
): { room: ArchRoom; walls: ArchWall[] } {
  const room: ArchRoom = {
    id: createId("room"),
    name,
    x,
    z,
    width,
    depth,
    material,
  };
  const walls: ArchWall[] = [
    { id: createId("wall"), x1: x, z1: z, x2: x + width, z2: z, thickness, openings: [] },
    {
      id: createId("wall"),
      x1: x + width,
      z1: z,
      x2: x + width,
      z2: z + depth,
      thickness,
      openings: [],
    },
    {
      id: createId("wall"),
      x1: x + width,
      z1: z + depth,
      x2: x,
      z2: z + depth,
      thickness,
      openings: [],
    },
    { id: createId("wall"), x1: x, z1: z + depth, x2: x, z2: z, thickness, openings: [] },
  ];
  return { room, walls };
}

export interface TemplateDefinition {
  id: string;
  name: string;
  subtitle: string;
  create: () => ArchProject;
}

function buildCourtyardResidence(): ArchProject {
  const f1Id = "floor_l01";
  const f2Id = "floor_l02";

  const floor1: ArchFloor = {
    id: f1Id,
    index: 0,
    name: "L01 — Ground Level",
    wallHeight: 3.2,
    slabThickness: 0.24,
    underlay: null,
    rooms: [
      { id: "r_living", name: "Living Gallery", x: -6, z: -4.5, width: 7.5, depth: 5, material: "concrete" },
      { id: "r_dining", name: "Dining & Kitchen", x: 1.5, z: -4.5, width: 4.5, depth: 5, material: "terrazzo" },
      { id: "r_studio", name: "Atelier Wing", x: -6, z: 0.5, width: 5, depth: 4, material: "timber" },
      { id: "r_hall", name: "Stair Atrium", x: -1, z: 0.5, width: 4, depth: 4, material: "slate" },
    ],
    stairVoids: [],
    walls: [
      // North facade
      {
        id: "w_f1_n",
        x1: -6,
        z1: -4.5,
        x2: 6,
        z2: -4.5,
        thickness: 0.25,
        openings: [
          { id: "op_1", type: "window", offset: 3.4, width: 4.0, sillHeight: 0.45, height: 2.25 },
          { id: "op_2", type: "window", offset: 9.6, width: 2.8, sillHeight: 0.9, height: 1.75 },
        ],
      },
      // East facade (dining)
      {
        id: "w_f1_e1",
        x1: 6,
        z1: -4.5,
        x2: 6,
        z2: 0.5,
        thickness: 0.25,
        openings: [
          { id: "op_3", type: "window", offset: 2.5, width: 2.6, sillHeight: 0.5, height: 2.15 },
        ],
      },
      // Courtyard inner corner
      {
        id: "w_f1_s1",
        x1: 6,
        z1: 0.5,
        x2: 3,
        z2: 0.5,
        thickness: 0.25,
        openings: [{ id: "op_4", type: "door", offset: 1.5, width: 1.4, sillHeight: 0, height: 2.35 }],
      },
      {
        id: "w_f1_e2",
        x1: 3,
        z1: 0.5,
        x2: 3,
        z2: 4.5,
        thickness: 0.25,
        openings: [{ id: "op_5", type: "window", offset: 2.0, width: 2.0, sillHeight: 0.45, height: 2.25 }],
      },
      // South facade
      {
        id: "w_f1_s2",
        x1: 3,
        z1: 4.5,
        x2: -6,
        z2: 4.5,
        thickness: 0.25,
        openings: [
          { id: "op_6", type: "door", offset: 2.0, width: 1.2, sillHeight: 0, height: 2.35 },
          { id: "op_7", type: "window", offset: 6.3, width: 2.4, sillHeight: 0.85, height: 1.75 },
        ],
      },
      // West facade
      {
        id: "w_f1_w",
        x1: -6,
        z1: 4.5,
        x2: -6,
        z2: -4.5,
        thickness: 0.25,
        openings: [
          { id: "op_8", type: "window", offset: 2.2, width: 1.8, sillHeight: 0.85, height: 1.7 },
          { id: "op_9", type: "window", offset: 6.5, width: 2.2, sillHeight: 0.6, height: 2.0 },
        ],
      },
      // Interior partitions
      {
        id: "w_f1_p1",
        x1: 1.5,
        z1: -4.5,
        x2: 1.5,
        z2: 0.5,
        thickness: 0.16,
        openings: [{ id: "op_10", type: "door", offset: 2.6, width: 1.3, sillHeight: 0, height: 2.25 }],
      },
      {
        id: "w_f1_p2",
        x1: -6,
        z1: 0.5,
        x2: 3,
        z2: 0.5,
        thickness: 0.16,
        openings: [
          { id: "op_11", type: "door", offset: 2.5, width: 1.1, sillHeight: 0, height: 2.2 },
          { id: "op_12", type: "door", offset: 6.8, width: 1.6, sillHeight: 0, height: 2.25 },
        ],
      },
      {
        id: "w_f1_p3",
        x1: -1,
        z1: 0.5,
        x2: -1,
        z2: 4.5,
        thickness: 0.16,
        openings: [{ id: "op_13", type: "door", offset: 1.9, width: 1.0, sillHeight: 0, height: 2.2 }],
      },
    ],
  };

  const floor2: ArchFloor = {
    id: f2Id,
    index: 1,
    name: "L02 — Upper Cantilever",
    wallHeight: 3.0,
    slabThickness: 0.24,
    underlay: null,
    rooms: [
      { id: "r_suite", name: "Primary Suite", x: -6, z: -4.5, width: 6, depth: 5, material: "timber" },
      { id: "r_gallery2", name: "Upper Gallery", x: -6, z: 0.5, width: 9, depth: 4, material: "concrete" },
    ],
    stairVoids: [
      { id: "sv_main", label: "Stair Void", x: -0.5, z: 1.0, width: 2.8, depth: 2.4 },
    ],
    walls: [
      {
        id: "w_f2_n",
        x1: -6,
        z1: -4.5,
        x2: 0,
        z2: -4.5,
        thickness: 0.24,
        openings: [{ id: "op_21", type: "window", offset: 3.0, width: 3.4, sillHeight: 0.55, height: 2.05 }],
      },
      {
        id: "w_f2_e1",
        x1: 0,
        z1: -4.5,
        x2: 0,
        z2: 0.5,
        thickness: 0.24,
        openings: [{ id: "op_22", type: "door", offset: 2.5, width: 1.4, sillHeight: 0, height: 2.25 }],
      },
      {
        id: "w_f2_n2",
        x1: 0,
        z1: 0.5,
        x2: 3,
        z2: 0.5,
        thickness: 0.24,
        openings: [{ id: "op_23", type: "window", offset: 1.5, width: 1.8, sillHeight: 0.7, height: 1.8 }],
      },
      {
        id: "w_f2_e2",
        x1: 3,
        z1: 0.5,
        x2: 3,
        z2: 4.5,
        thickness: 0.24,
        openings: [{ id: "op_24", type: "window", offset: 2.0, width: 2.4, sillHeight: 0.5, height: 2.1 }],
      },
      {
        id: "w_f2_s",
        x1: 3,
        z1: 4.5,
        x2: -6,
        z2: 4.5,
        thickness: 0.24,
        openings: [
          { id: "op_25", type: "window", offset: 2.5, width: 2.2, sillHeight: 0.75, height: 1.8 },
          { id: "op_26", type: "window", offset: 6.7, width: 2.4, sillHeight: 0.75, height: 1.8 },
        ],
      },
      {
        id: "w_f2_w",
        x1: -6,
        z1: 4.5,
        x2: -6,
        z2: -4.5,
        thickness: 0.24,
        openings: [{ id: "op_27", type: "window", offset: 6.7, width: 2.4, sillHeight: 0.65, height: 1.95 }],
      },
      {
        id: "w_f2_p1",
        x1: -6,
        z1: 0.5,
        x2: 0,
        z2: 0.5,
        thickness: 0.16,
        openings: [{ id: "op_28", type: "door", offset: 4.2, width: 1.1, sillHeight: 0, height: 2.2 }],
      },
    ],
  };

  return {
    version: 1,
    id: "proj_courtyard_residence",
    name: "Courtyard Concrete Residence",
    updatedAt: "2026-01-01T00:00:00.000Z",
    gridSnap: 0.5,
    activeFloorId: f1Id,
    floors: [floor1, floor2],
  };
}

function buildCantileverPavilion(): ArchProject {
  const f1Id = "floor_pav_1";
  const f2Id = "floor_pav_2";

  const floor1: ArchFloor = {
    id: f1Id,
    index: 0,
    name: "L01 — Exhibition Hall",
    wallHeight: 3.6,
    slabThickness: 0.26,
    underlay: null,
    rooms: [
      { id: "rp_1", name: "Main Hall", x: -5.5, z: -3.5, width: 11, depth: 7, material: "concrete" },
    ],
    stairVoids: [],
    walls: [
      {
        id: "wp_n",
        x1: -5.5,
        z1: -3.5,
        x2: 5.5,
        z2: -3.5,
        thickness: 0.26,
        openings: [
          { id: "opp_1", type: "window", offset: 3.0, width: 3.5, sillHeight: 0.3, height: 2.8 },
          { id: "opp_2", type: "window", offset: 8.2, width: 3.5, sillHeight: 0.3, height: 2.8 },
        ],
      },
      {
        id: "wp_e",
        x1: 5.5,
        z1: -3.5,
        x2: 5.5,
        z2: 3.5,
        thickness: 0.26,
        openings: [{ id: "opp_3", type: "window", offset: 3.5, width: 4.2, sillHeight: 0.4, height: 2.7 }],
      },
      {
        id: "wp_s",
        x1: 5.5,
        z1: 3.5,
        x2: -5.5,
        z2: 3.5,
        thickness: 0.26,
        openings: [{ id: "opp_4", type: "door", offset: 5.5, width: 2.2, sillHeight: 0, height: 2.6 }],
      },
      {
        id: "wp_w",
        x1: -5.5,
        z1: 3.5,
        x2: -5.5,
        z2: -3.5,
        thickness: 0.26,
        openings: [{ id: "opp_5", type: "window", offset: 3.5, width: 3.6, sillHeight: 0.6, height: 2.4 }],
      },
    ],
  };

  const floor2: ArchFloor = {
    id: f2Id,
    index: 1,
    name: "L02 — Mezzanine Deck",
    wallHeight: 3.0,
    slabThickness: 0.24,
    underlay: null,
    rooms: [
      { id: "rp_2", name: "Drafting Loft", x: -6.5, z: -2.5, width: 8.5, depth: 5, material: "slate" },
    ],
    stairVoids: [{ id: "svp_1", label: "Mezzanine Stair", x: -1.5, z: -0.5, width: 2.6, depth: 2.2 }],
    walls: [
      {
        id: "wp2_n",
        x1: -6.5,
        z1: -2.5,
        x2: 2.0,
        z2: -2.5,
        thickness: 0.22,
        openings: [{ id: "opp2_1", type: "window", offset: 4.2, width: 5.2, sillHeight: 0.5, height: 2.1 }],
      },
      {
        id: "wp2_e",
        x1: 2.0,
        z1: -2.5,
        x2: 2.0,
        z2: 2.5,
        thickness: 0.22,
        openings: [{ id: "opp2_2", type: "window", offset: 2.5, width: 2.8, sillHeight: 0.4, height: 2.2 }],
      },
      {
        id: "wp2_s",
        x1: 2.0,
        z1: 2.5,
        x2: -6.5,
        z2: 2.5,
        thickness: 0.22,
        openings: [{ id: "opp2_3", type: "window", offset: 4.2, width: 4.5, sillHeight: 0.6, height: 1.9 }],
      },
      {
        id: "wp2_w",
        x1: -6.5,
        z1: 2.5,
        x2: -6.5,
        z2: -2.5,
        thickness: 0.22,
        openings: [{ id: "opp2_4", type: "window", offset: 2.5, width: 2.5, sillHeight: 0.7, height: 1.8 }],
      },
    ],
  };

  return {
    version: 1,
    id: "proj_cantilever_pavilion",
    name: "Cantilever Pavilion Studio",
    updatedAt: "2026-01-01T00:00:00.000Z",
    gridSnap: 0.5,
    activeFloorId: f1Id,
    floors: [floor1, floor2],
  };
}

function buildBlankGrid(): ArchProject {
  const f1Id = "floor_blank_1";
  return {
    version: 1,
    id: createId("proj"),
    name: "Untitled Architectural Plan",
    updatedAt: "2026-01-01T00:00:00.000Z",
    gridSnap: 0.5,
    activeFloorId: f1Id,
    floors: [
      {
        id: f1Id,
        index: 0,
        name: "L01 — Ground Level",
        wallHeight: 3.0,
        slabThickness: 0.22,
        walls: [],
        rooms: [],
        stairVoids: [],
        underlay: null,
      },
    ],
  };
}

export const WORKSPACE_TEMPLATES: TemplateDefinition[] = [
  {
    id: "courtyard-residence",
    name: "Courtyard Concrete Residence",
    subtitle: "2-story residence · 4 rooms · stair void",
    create: buildCourtyardResidence,
  },
  {
    id: "cantilever-pavilion",
    name: "Cantilever Pavilion Studio",
    subtitle: "2-story studio · mezzanine · ribbon glazing",
    create: buildCantileverPavilion,
  },
  {
    id: "blank-grid",
    name: "Blank Architectural Grid",
    subtitle: "Empty metric canvas for blueprint tracing",
    create: buildBlankGrid,
  },
];
