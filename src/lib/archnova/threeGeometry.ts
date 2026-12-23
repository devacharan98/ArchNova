import * as THREE from "three";
import type {
  ArchFloor,
  ArchOpening,
  ArchProject,
  ArchRoom,
  ArchStairVoid,
  ArchWall,
  RoomMaterial,
  SelectedElement,
  View3DMode,
} from "./types";
import { getArchitecturalTextureSet } from "./threeTextures";

export interface BuildSceneOptions {
  viewMode: View3DMode;
  activeFloorId: string;
  showRoofCap: boolean;
  explodedGap: number;
  selectedId?: string | null;
  performanceMode?: boolean;
}

export interface BuildingStats {
  floorCount: number;
  wallCount: number;
  roomCount: number;
  openingCount: number;
  meshCount: number;
  totalFloorAreaM2: number;
}

const ROOM_MATERIAL_COLORS: Record<RoomMaterial, number> = {
  concrete: 0xd9d7d0,
  slate: 0x9b9b96,
  timber: 0xcab99f,
  terrazzo: 0xe6e4dd,
};

function createEdgeLines(geometry: THREE.BufferGeometry, color = 0x171717, opacity = 0.28): THREE.LineSegments {
  const edges = new THREE.EdgesGeometry(geometry, 24);
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
  });
  return new THREE.LineSegments(edges, mat);
}

function assignSelectTarget(obj: THREE.Object3D, target: SelectedElement): void {
  obj.userData.selectTarget = target;
}

function buildRoomSlabMesh(
  room: ArchRoom,
  stairVoids: ArchStairVoid[],
  slabThickness: number,
  isSelected: boolean,
  performanceMode: boolean
): THREE.Group | null {
  const rx1 = room.x;
  const rx2 = room.x + room.width;
  const rz1 = room.z;
  const rz2 = room.z + room.depth;

  // Clip overlapping stair voids against this room's bounds
  const holes: { x1: number; z1: number; x2: number; z2: number }[] = [];
  for (const sv of stairVoids) {
    const ox1 = Math.max(rx1 + 0.01, sv.x);
    const ox2 = Math.min(rx2 - 0.01, sv.x + sv.width);
    const oz1 = Math.max(rz1 + 0.01, sv.z);
    const oz2 = Math.min(rz2 - 0.01, sv.z + sv.depth);
    if (ox2 - ox1 > 0.1 && oz2 - oz1 > 0.1) {
      // If void covers virtually the whole room, skip slab
      if (ox2 - ox1 >= room.width - 0.04 && oz2 - oz1 >= room.depth - 0.04) {
        return null;
      }
      holes.push({ x1: ox1, z1: oz1, x2: ox2, z2: oz2 });
    }
  }

  // Shape in XY where shapeX = worldX, shapeY = -worldZ (CCW outer loop)
  const shape = new THREE.Shape();
  shape.moveTo(rx1, -rz2);
  shape.lineTo(rx2, -rz2);
  shape.lineTo(rx2, -rz1);
  shape.lineTo(rx1, -rz1);
  shape.closePath();

  for (const h of holes) {
    const hole = new THREE.Path();
    // CW hole loop in (x, -z)
    hole.moveTo(h.x1, -h.z2);
    hole.lineTo(h.x1, -h.z1);
    hole.lineTo(h.x2, -h.z1);
    hole.lineTo(h.x2, -h.z2);
    hole.closePath();
    shape.holes.push(hole);
  }

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: slabThickness,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geometry.rotateX(-Math.PI / 2);

  const texSet = !performanceMode && !isSelected ? getArchitecturalTextureSet(room.material) : null;
  const color = isSelected
    ? 0xf04b1d
    : texSet?.map
    ? 0xffffff
    : ROOM_MATERIAL_COLORS[room.material];
  const material = new THREE.MeshStandardMaterial({
    color,
    map: texSet?.map ?? null,
    bumpMap: texSet?.bumpMap ?? null,
    bumpScale: texSet?.bumpMap ? 0.014 : 0,
    roughness: room.material === "timber" ? 0.72 : room.material === "terrazzo" ? 0.68 : 0.86,
    metalness: room.material === "slate" ? 0.08 : 0.03,
  });

  const slabGroup = new THREE.Group();
  slabGroup.name = `room_${room.id}`;
  assignSelectTarget(slabGroup, { kind: "room", id: room.id });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = -slabThickness;
  mesh.castShadow = !performanceMode;
  mesh.receiveShadow = true;
  assignSelectTarget(mesh, { kind: "room", id: room.id });
  slabGroup.add(mesh);

  const edges = createEdgeLines(geometry, isSelected ? 0x171717 : 0x52524e, 0.35);
  edges.position.y = -slabThickness;
  slabGroup.add(edges);

  return slabGroup;
}

function addBoxPart(
  parent: THREE.Group,
  width: number,
  height: number,
  depth: number,
  centerX: number,
  centerY: number,
  centerZ: number,
  material: THREE.Material,
  withEdges = true,
  edgeColor = 0x171717,
  selectTarget: SelectedElement = null,
  castShadow = true
): void {
  if (width <= 0.01 || height <= 0.01 || depth <= 0.01) return;
  const geom = new THREE.BoxGeometry(width, height, depth);
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.set(centerX, centerY, centerZ);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  if (selectTarget) assignSelectTarget(mesh, selectTarget);
  parent.add(mesh);
  if (withEdges) {
    const edges = createEdgeLines(geom, edgeColor, 0.3);
    edges.position.copy(mesh.position);
    parent.add(edges);
  }
}

function normalizeWallOpenings(wallLength: number, openings: ArchOpening[]): ArchOpening[] {
  const sorted = [...openings].sort((a, b) => a.offset - b.offset);
  const result: ArchOpening[] = [];
  let cursor = 0.05;
  for (const op of sorted) {
    const half = Math.min(op.width / 2, (wallLength - 0.1) / 2);
    if (half <= 0.12) continue;
    const minCenter = Math.max(cursor + half, half + 0.05);
    const maxCenter = wallLength - half - 0.05;
    if (minCenter > maxCenter) continue;
    const clampedCenter = Math.min(maxCenter, Math.max(minCenter, op.offset));
    result.push({
      ...op,
      offset: clampedCenter,
      width: half * 2,
    });
    cursor = clampedCenter + half + 0.04;
  }
  return result;
}

function buildWallGroup(
  wall: ArchWall,
  defaultHeight: number,
  selectedId: string | null | undefined,
  performanceMode: boolean
): THREE.Group | null {
  const dx = wall.x2 - wall.x1;
  const dz = wall.z2 - wall.z1;
  const length = Math.hypot(dx, dz);
  if (length < 0.08) return null;

  const isSelected = selectedId === wall.id;
  const wallHeight = wall.height ?? defaultHeight;
  const angle = Math.atan2(dz, dx);

  const wallGroup = new THREE.Group();
  wallGroup.name = `wall_${wall.id}`;
  wallGroup.position.set(wall.x1, 0, wall.z1);
  wallGroup.rotation.y = -angle;
  assignSelectTarget(wallGroup, { kind: "wall", id: wall.id });

  const wallTex = !performanceMode && !isSelected ? getArchitecturalTextureSet("wall-concrete") : null;
  const wallMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0xf04b1d : wallTex?.map ? 0xffffff : 0xf1f0ec,
    map: wallTex?.map ?? null,
    bumpMap: wallTex?.bumpMap ?? null,
    bumpScale: wallTex?.bumpMap ? 0.01 : 0,
    roughness: 0.85,
    metalness: 0.03,
  });

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1c1c1a,
    roughness: 0.45,
    metalness: 0.35,
  });

  const glassMat = performanceMode
    ? new THREE.MeshStandardMaterial({
        color: 0xcfd6d8,
        roughness: 0.18,
        metalness: 0.1,
        transparent: true,
        opacity: 0.44,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xd9e1e3,
        roughness: 0.08,
        metalness: 0.05,
        clearcoat: 0.75,
        clearcoatRoughness: 0.08,
        transparent: true,
        opacity: 0.42,
      });

  const wallTarget: SelectedElement = { kind: "wall", id: wall.id };
  const openings = normalizeWallOpenings(length, wall.openings);
  let cursor = 0;

  for (const op of openings) {
    const start = op.offset - op.width / 2;
    const end = op.offset + op.width / 2;
    const opSelected = selectedId === op.id;
    const opTarget: SelectedElement = { kind: "opening", wallId: wall.id, id: op.id };
    const activeFrameMat = opSelected
      ? new THREE.MeshStandardMaterial({ color: 0xf04b1d, roughness: 0.4, metalness: 0.25 })
      : frameMat;

    // Solid wall segment before this opening
    if (start - cursor > 0.02) {
      const segW = start - cursor;
      addBoxPart(
        wallGroup,
        segW,
        wallHeight,
        wall.thickness,
        cursor + segW / 2,
        wallHeight / 2,
        0,
        wallMat,
        true,
        0x171717,
        wallTarget
      );
    }

    const opH = Math.min(op.height, wallHeight - 0.05);
    const sill = op.type === "door" ? 0 : Math.min(op.sillHeight, Math.max(0, wallHeight - opH - 0.05));
    const headY = sill + opH;

    // Sill beneath window
    if (sill > 0.02) {
      addBoxPart(
        wallGroup,
        op.width,
        sill,
        wall.thickness,
        op.offset,
        sill / 2,
        0,
        wallMat,
        true,
        0x171717,
        wallTarget
      );
    }

    // Header lintel above door or window
    const lintelH = wallHeight - headY;
    if (lintelH > 0.02) {
      addBoxPart(
        wallGroup,
        op.width,
        lintelH,
        wall.thickness,
        op.offset,
        headY + lintelH / 2,
        0,
        wallMat,
        true,
        0x171717,
        wallTarget
      );
    }

    // Jamb frames & glass pane / door panel
    const jambThickness = 0.05;
    const frameDepth = wall.thickness + 0.025;
    addBoxPart(
      wallGroup,
      jambThickness,
      opH,
      frameDepth,
      start + jambThickness / 2,
      sill + opH / 2,
      0,
      activeFrameMat,
      false,
      0x171717,
      opTarget,
      !performanceMode
    );
    addBoxPart(
      wallGroup,
      jambThickness,
      opH,
      frameDepth,
      end - jambThickness / 2,
      sill + opH / 2,
      0,
      activeFrameMat,
      false,
      0x171717,
      opTarget,
      !performanceMode
    );
    addBoxPart(
      wallGroup,
      op.width,
      jambThickness,
      frameDepth,
      op.offset,
      headY - jambThickness / 2,
      0,
      activeFrameMat,
      false,
      0x171717,
      opTarget,
      !performanceMode
    );

    if (op.type === "window") {
      // Window sill trim + center mullion + reflective glazing pane
      addBoxPart(
        wallGroup,
        op.width + 0.04,
        jambThickness,
        wall.thickness + 0.06,
        op.offset,
        sill + jambThickness / 2,
        0,
        activeFrameMat,
        false,
        0x171717,
        opTarget,
        !performanceMode
      );
      if (!performanceMode && op.width >= 1.35) {
        addBoxPart(
          wallGroup,
          0.035,
          Math.max(0.1, opH - 0.1),
          frameDepth * 0.72,
          op.offset,
          sill + opH / 2,
          0,
          activeFrameMat,
          false,
          0x171717,
          opTarget,
          false
        );
      }
      const glassGeom = new THREE.BoxGeometry(Math.max(0.05, op.width - 0.1), Math.max(0.05, opH - 0.1), 0.025);
      const glassMesh = new THREE.Mesh(glassGeom, glassMat);
      glassMesh.position.set(op.offset, sill + opH / 2, 0);
      assignSelectTarget(glassMesh, opTarget);
      wallGroup.add(glassMesh);
    } else {
      // Architectural door leaf angled open + threshold & brushed metal handle
      const doorLeafW = Math.max(0.2, op.width - 0.1);
      const doorLeafH = Math.max(0.2, opH - 0.05);
      const doorGeom = new THREE.BoxGeometry(doorLeafW, doorLeafH, 0.045);
      const doorPivot = new THREE.Group();
      doorPivot.position.set(start + 0.05, 0, wall.thickness / 2);
      doorPivot.rotation.y = -0.45;
      const doorMat = new THREE.MeshStandardMaterial({
        color: opSelected ? 0xf04b1d : 0x3b3a37,
        roughness: 0.65,
        metalness: 0.18,
      });
      const doorMesh = new THREE.Mesh(doorGeom, doorMat);
      doorMesh.position.set(doorLeafW / 2, doorLeafH / 2, 0);
      doorMesh.castShadow = !performanceMode;
      assignSelectTarget(doorMesh, opTarget);
      doorPivot.add(doorMesh);

      if (!performanceMode) {
        const handleMat = new THREE.MeshStandardMaterial({
          color: 0xd4d2cc,
          roughness: 0.25,
          metalness: 0.85,
        });
        addBoxPart(
          doorPivot,
          0.11,
          0.025,
          0.08,
          Math.max(0.12, doorLeafW - 0.11),
          Math.min(1.02, doorLeafH * 0.48),
          0,
          handleMat,
          false,
          0x171717,
          opTarget,
          false
        );
      }
      wallGroup.add(doorPivot);
    }

    cursor = end;
  }

  // Remaining solid segment after last opening
  if (length - cursor > 0.02) {
    const segW = length - cursor;
    addBoxPart(
      wallGroup,
      segW,
      wallHeight,
      wall.thickness,
      cursor + segW / 2,
      wallHeight / 2,
      0,
      wallMat,
      true,
      0x171717,
      wallTarget
    );
  }

  return wallGroup;
}

function buildStairFlightGroup(
  voidItem: ArchStairVoid,
  floorHeight: number,
  isSelected: boolean
): THREE.Group {
  const stairGroup = new THREE.Group();
  stairGroup.name = `stair_${voidItem.id}`;
  assignSelectTarget(stairGroup, { kind: "stair", id: voidItem.id });

  const steps = Math.max(8, Math.min(16, Math.round(floorHeight / 0.22)));
  const alongX = voidItem.width >= voidItem.depth;
  const runLength = (alongX ? voidItem.width : voidItem.depth) - 0.16;
  const treadWidth = (alongX ? voidItem.depth : voidItem.width) - 0.16;
  const stepRun = runLength / steps;
  const stepRise = floorHeight / steps;

  const treadMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0xf04b1d : 0x52524e,
    roughness: 0.75,
    metalness: 0.1,
  });

  for (let i = 0; i < steps; i++) {
    const w = alongX ? stepRun * 0.96 : treadWidth;
    const d = alongX ? treadWidth : stepRun * 0.96;
    const h = 0.08;
    const cx = alongX
      ? voidItem.x + 0.08 + stepRun * (i + 0.5)
      : voidItem.x + voidItem.width / 2;
    const cz = alongX
      ? voidItem.z + voidItem.depth / 2
      : voidItem.z + 0.08 + stepRun * (i + 0.5);
    const cy = -floorHeight + stepRise * (i + 1) - h / 2;

    addBoxPart(
      stairGroup,
      w,
      h,
      d,
      cx,
      cy,
      cz,
      treadMat,
      true,
      0x171717,
      { kind: "stair", id: voidItem.id }
    );
  }

  // Signal Orange stair void perimeter rail marker on floor surface
  const railGeom = new THREE.EdgesGeometry(
    new THREE.BoxGeometry(voidItem.width, 0.04, voidItem.depth)
  );
  const railMat = new THREE.LineBasicMaterial({ color: 0xf04b1d });
  const rail = new THREE.LineSegments(railGeom, railMat);
  rail.position.set(voidItem.x + voidItem.width / 2, 0.02, voidItem.z + voidItem.depth / 2);
  stairGroup.add(rail);

  return stairGroup;
}

function buildRoofCapGroup(floor: ArchFloor): THREE.Group | null {
  if (floor.rooms.length === 0) return null;
  const roofGroup = new THREE.Group();
  roofGroup.name = `roof_${floor.id}`;
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xc5c4be,
    roughness: 0.9,
    metalness: 0.04,
    transparent: true,
    opacity: 0.86,
  });

  for (const room of floor.rooms) {
    addBoxPart(
      roofGroup,
      room.width + 0.35,
      0.16,
      room.depth + 0.35,
      room.x + room.width / 2,
      floor.wallHeight + 0.08,
      room.z + room.depth / 2,
      roofMat,
      true,
      0x171717
    );
  }

  return roofGroup;
}

export function buildBuildingGroup(
  project: ArchProject,
  options: BuildSceneOptions
): { group: THREE.Group; stats: BuildingStats } {
  const root = new THREE.Group();
  root.name = `ArchNova_${project.name.replace(/\s+/g, "_")}`;

  const sortedFloors = [...project.floors].sort((a, b) => a.index - b.index);
  const floorsToRender =
    options.viewMode === "active"
      ? sortedFloors.filter((f) => f.id === options.activeFloorId)
      : sortedFloors;

  let cumulativeY = 0;
  let wallCount = 0;
  let roomCount = 0;
  let openingCount = 0;
  let totalFloorAreaM2 = 0;

  const lastPopulatedIdx = floorsToRender.reduce(
    (last, f, i) => (f.rooms.length > 0 ? i : last),
    -1
  );

  const perf = Boolean(options.performanceMode);

  floorsToRender.forEach((floor, idx) => {
    const floorGroup = new THREE.Group();
    floorGroup.name = `Floor_${floor.index + 1}`;
    const gapOffset = options.viewMode === "exploded" ? idx * options.explodedGap : 0;
    floorGroup.position.y = cumulativeY + gapOffset;

    // Room floor slabs (with stair void holes)
    for (const room of floor.rooms) {
      roomCount += 1;
      totalFloorAreaM2 += room.width * room.depth;
      const slab = buildRoomSlabMesh(
        room,
        floor.stairVoids,
        floor.slabThickness,
        options.selectedId === room.id,
        perf
      );
      if (slab) floorGroup.add(slab);
    }

    // Walls with door/window openings
    for (const wall of floor.walls) {
      wallCount += 1;
      openingCount += wall.openings.length;
      const wallObj = buildWallGroup(wall, floor.wallHeight, options.selectedId, perf);
      if (wallObj) floorGroup.add(wallObj);
    }

    // Stair flights inside stair voids
    for (const sv of floor.stairVoids) {
      const stairObj = buildStairFlightGroup(sv, floor.wallHeight, options.selectedId === sv.id);
      floorGroup.add(stairObj);
    }

    // Optional roof cap on the top rendered floor that contains rooms
    if (options.showRoofCap && idx === lastPopulatedIdx) {
      const roof = buildRoofCapGroup(floor);
      if (roof) floorGroup.add(roof);
    }

    root.add(floorGroup);
    cumulativeY += floor.wallHeight + floor.slabThickness;
  });

  let meshCount = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshCount += 1;
    }
  });

  return {
    group: root,
    stats: {
      floorCount: floorsToRender.length,
      wallCount,
      roomCount,
      openingCount,
      meshCount,
      totalFloorAreaM2: Math.round(totalFloorAreaM2 * 10) / 10,
    },
  };
}

export function computeBuildingBounds(group: THREE.Object3D): {
  center: THREE.Vector3;
  radius: number;
  size: THREE.Vector3;
} {
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) {
    return {
      center: new THREE.Vector3(0, 1.5, 0),
      radius: 10,
      size: new THREE.Vector3(12, 3, 10),
    };
  }
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  const sphere = new THREE.Sphere();
  box.getBoundingSphere(sphere);
  return { center, radius: Math.max(5, sphere.radius), size };
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}
