import * as THREE from "three";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import type { ArchFloor } from "./types";

export interface ObjExportResult {
  objText: string;
  meshCount: number;
  vertexCount: number;
  faceCount: number;
}

export function exportBuildingGroupToObj(group: THREE.Object3D): ObjExportResult | null {
  let meshCount = 0;
  let vertexCount = 0;
  let faceCount = 0;

  // Clone mesh-only hierarchy so architectural LineSegments aren't serialized as stray geometry
  const meshOnlyGroup = new THREE.Group();
  meshOnlyGroup.name = group.name || "ArchNovaBuilding";

  group.updateWorldMatrix(true, true);
  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      meshCount += 1;
      const cloned = new THREE.Mesh(mesh.geometry.clone());
      cloned.name = mesh.name || `Mesh_${meshCount}`;
      cloned.applyMatrix4(mesh.matrixWorld);
      meshOnlyGroup.add(cloned);

      const pos = mesh.geometry.getAttribute("position");
      if (pos) vertexCount += pos.count;
      const idx = mesh.geometry.getIndex();
      faceCount += idx ? Math.floor(idx.count / 3) : pos ? Math.floor(pos.count / 3) : 0;
    }
  });

  if (meshCount === 0 || vertexCount === 0) {
    return null;
  }

  const exporter = new OBJExporter();
  const objText = exporter.parse(meshOnlyGroup);

  meshOnlyGroup.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
  });

  return {
    objText,
    meshCount,
    vertexCount,
    faceCount,
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function exportFloorToSvg(floor: ArchFloor, projectName: string): string {
  const padding = 2.5;
  let minX = -8;
  let maxX = 8;
  let minZ = -6;
  let maxZ = 6;

  const xs: number[] = [];
  const zs: number[] = [];
  for (const r of floor.rooms) {
    xs.push(r.x, r.x + r.width);
    zs.push(r.z, r.z + r.depth);
  }
  for (const w of floor.walls) {
    xs.push(w.x1, w.x2);
    zs.push(w.z1, w.z2);
  }
  if (xs.length > 0 && zs.length > 0) {
    minX = Math.min(...xs) - padding;
    maxX = Math.max(...xs) + padding;
    minZ = Math.min(...zs) - padding;
    maxZ = Math.max(...zs) + padding;
  }

  const scale = 48; // 1 meter = 48px
  const widthPx = Math.max(640, Math.round((maxX - minX) * scale));
  const heightPx = Math.max(460, Math.round((maxZ - minZ) * scale)) + 56;
  const toSvgX = (x: number) => ((x - minX) * scale).toFixed(1);
  const toSvgY = (z: number) => ((z - minZ) * scale).toFixed(1);

  const roomEls = floor.rooms
    .map((r) => {
      const rx = toSvgX(r.x);
      const ry = toSvgY(r.z);
      const rw = (r.width * scale).toFixed(1);
      const rh = (r.depth * scale).toFixed(1);
      const cx = toSvgX(r.x + r.width / 2);
      const cy = toSvgY(r.z + r.depth / 2);
      const area = (r.width * r.depth).toFixed(1);
      return `<g>
  <rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="#FFFFFF" stroke="#B8B8B4" stroke-width="1" />
  <text x="${cx}" y="${Number(cy) - 4}" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" font-weight="600" fill="#171717">${escapeXml(r.name)}</text>
  <text x="${cx}" y="${Number(cy) + 11}" text-anchor="middle" font-family="monospace" font-size="9" fill="#52524E">${r.width.toFixed(1)}m × ${r.depth.toFixed(1)}m (${area} m²)</text>
</g>`;
    })
    .join("\n");

  const stairEls = floor.stairVoids
    .map((sv) => {
      const sx = toSvgX(sv.x);
      const sy = toSvgY(sv.z);
      const sw = (sv.width * scale).toFixed(1);
      const sh = (sv.depth * scale).toFixed(1);
      return `<g>
  <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" fill="#F1F0EC" stroke="#F04B1D" stroke-width="1.5" stroke-dasharray="5 3" />
  <line x1="${sx}" y1="${sy}" x2="${(Number(sx) + Number(sw)).toFixed(1)}" y2="${(Number(sy) + Number(sh)).toFixed(1)}" stroke="#F04B1D" stroke-width="1" />
  <line x1="${(Number(sx) + Number(sw)).toFixed(1)}" y1="${sy}" x2="${sx}" y2="${(Number(sy) + Number(sh)).toFixed(1)}" stroke="#F04B1D" stroke-width="1" />
</g>`;
    })
    .join("\n");

  const wallEls = floor.walls
    .map((w) => {
      const x1 = toSvgX(w.x1);
      const y1 = toSvgY(w.z1);
      const x2 = toSvgX(w.x2);
      const y2 = toSvgY(w.z2);
      const strokeW = Math.max(4, w.thickness * scale).toFixed(1);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#171717" stroke-width="${strokeW}" stroke-linecap="square" />`;
    })
    .join("\n");

  const openingEls = floor.walls
    .flatMap((w) => {
      const dx = w.x2 - w.x1;
      const dz = w.z2 - w.z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) return [];
      const ux = dx / len;
      const uz = dz / len;
      const nx = -uz;
      const nz = ux;
      const wallPx = Math.max(4, w.thickness * scale);

      return w.openings.map((op) => {
        const startM = Math.max(0, op.offset - op.width / 2);
        const endM = Math.min(len, op.offset + op.width / 2);
        const sx = w.x1 + ux * startM;
        const sz = w.z1 + uz * startM;
        const ex = w.x1 + ux * endM;
        const ez = w.z1 + uz * endM;
        const opPx = Math.max(6, (endM - startM) * scale);
        const cutStroke = (wallPx + 2).toFixed(1);

        if (op.type === "door") {
          const swingX = sx + nx * (endM - startM);
          const swingZ = sz + nz * (endM - startM);
          const rPx = opPx.toFixed(1);
          return `<g>
  <line x1="${toSvgX(sx)}" y1="${toSvgY(sz)}" x2="${toSvgX(ex)}" y2="${toSvgY(ez)}" stroke="#F1F0EC" stroke-width="${cutStroke}" />
  <line x1="${toSvgX(sx)}" y1="${toSvgY(sz)}" x2="${toSvgX(swingX)}" y2="${toSvgY(swingZ)}" stroke="#171717" stroke-width="2" />
  <path d="M ${toSvgX(swingX)} ${toSvgY(swingZ)} A ${rPx} ${rPx} 0 0 1 ${toSvgX(ex)} ${toSvgY(ez)}" fill="none" stroke="#F04B1D" stroke-width="1.5" stroke-dasharray="4 3" />
</g>`;
        }

        return `<g>
  <line x1="${toSvgX(sx)}" y1="${toSvgY(sz)}" x2="${toSvgX(ex)}" y2="${toSvgY(ez)}" stroke="#FFFFFF" stroke-width="${cutStroke}" />
  <line x1="${toSvgX(sx)}" y1="${toSvgY(sz)}" x2="${toSvgX(ex)}" y2="${toSvgY(ez)}" stroke="#F04B1D" stroke-width="2" />
</g>`;
      });
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${widthPx}" height="${heightPx}" viewBox="0 0 ${widthPx} ${heightPx}">
  <rect width="${widthPx}" height="${heightPx}" fill="#F1F0EC" />
  ${roomEls}
  ${stairEls}
  ${wallEls}
  ${openingEls}
  <rect x="0" y="${heightPx - 52}" width="${widthPx}" height="52" fill="#171717" />
  <text x="20" y="${heightPx - 28}" font-family="monospace" font-size="11" fill="#F04B1D">ARCHNOVA CAD SHEET</text>
  <text x="20" y="${heightPx - 12}" font-family="sans-serif" font-size="12" font-weight="600" fill="#F1F0EC">${escapeXml(projectName)} — ${escapeXml(floor.name)} (H: ${floor.wallHeight.toFixed(2)}m)</text>
</svg>`;
}

export function triggerDownload(filename: string, content: string | Blob, mimeType = "text/plain"): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
