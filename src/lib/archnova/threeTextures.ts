import * as THREE from "three";
import type { RoomMaterial } from "./types";

export type ArchitecturalTextureKind = RoomMaterial | "wall-concrete";

export interface ArchitecturalTextureSet {
  map: THREE.CanvasTexture | null;
  bumpMap: THREE.CanvasTexture | null;
}

const textureCache = new Map<ArchitecturalTextureKind, ArchitecturalTextureSet>();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvasTexture(
  drawFn: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  drawFn(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.userData = { sharedCache: true };
  tex.needsUpdate = true;
  return tex;
}

function buildTextureSet(kind: ArchitecturalTextureKind): ArchitecturalTextureSet {
  const rand = mulberry32(
    kind === "wall-concrete"
      ? 101
      : kind === "concrete"
      ? 202
      : kind === "slate"
      ? 303
      : kind === "timber"
      ? 404
      : 505
  );

  if (kind === "wall-concrete") {
    const map = makeCanvasTexture(
      (ctx, size) => {
        ctx.fillStyle = "#F1F0EC";
        ctx.fillRect(0, 0, size, size);
        // Subtle formwork bands and natural aggregate pores
        ctx.strokeStyle = "rgba(23, 23, 23, 0.045)";
        ctx.lineWidth = 1;
        for (let y = 0; y < size; y += 64) {
          ctx.beginPath();
          ctx.moveTo(0, y + 0.5);
          ctx.lineTo(size, y + 0.5);
          ctx.stroke();
        }
        for (let i = 0; i < 650; i++) {
          const x = rand() * size;
          const y = rand() * size;
          const v = rand() > 0.5 ? "rgba(23,23,23,0.035)" : "rgba(255,255,255,0.22)";
          ctx.fillStyle = v;
          ctx.fillRect(x, y, 1.5, 1.5);
        }
      },
      1,
      1,
      true
    );
    const bumpMap = makeCanvasTexture(
      (ctx, size) => {
        ctx.fillStyle = "#808080";
        ctx.fillRect(0, 0, size, size);
        for (let i = 0; i < 900; i++) {
          const x = rand() * size;
          const y = rand() * size;
          const shade = Math.round(115 + rand() * 30);
          ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
          ctx.fillRect(x, y, 2, 2);
        }
      },
      1,
      1,
      false
    );
    return { map, bumpMap };
  }

  if (kind === "concrete") {
    const map = makeCanvasTexture(
      (ctx, size) => {
        ctx.fillStyle = "#DBD9D2";
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = "rgba(23, 23, 23, 0.07)";
        ctx.lineWidth = 1;
        ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
        for (let i = 0; i < 700; i++) {
          ctx.fillStyle = rand() > 0.5 ? "rgba(23,23,23,0.04)" : "rgba(255,255,255,0.18)";
          ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
        }
      },
      1,
      1,
      true
    );
    const bumpMap = makeCanvasTexture(
      (ctx, size) => {
        ctx.fillStyle = "#808080";
        ctx.fillRect(0, 0, size, size);
        for (let i = 0; i < 600; i++) {
          const shade = Math.round(118 + rand() * 24);
          ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
          ctx.fillRect(rand() * size, rand() * size, 2, 2);
        }
      },
      1,
      1,
      false
    );
    return { map, bumpMap };
  }

  if (kind === "slate") {
    const map = makeCanvasTexture(
      (ctx, size) => {
        ctx.fillStyle = "#8C8C87";
        ctx.fillRect(0, 0, size, size);
        const step = 128;
        for (let gx = 0; gx < size; gx += step) {
          for (let gy = 0; gy < size; gy += step) {
            const delta = Math.round((rand() - 0.5) * 14);
            const c = 140 + delta;
            ctx.fillStyle = `rgb(${c},${c},${c - 4})`;
            ctx.fillRect(gx + 1, gy + 1, step - 2, step - 2);
          }
        }
        for (let i = 0; i < 500; i++) {
          ctx.fillStyle = "rgba(23,23,23,0.05)";
          ctx.fillRect(rand() * size, rand() * size, 2, 1);
        }
      },
      1,
      1,
      true
    );
    const bumpMap = makeCanvasTexture(
      (ctx, size) => {
        ctx.fillStyle = "#909090";
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = "#484848";
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, size / 2, size / 2);
        ctx.strokeRect(size / 2, 0, size / 2, size / 2);
        ctx.strokeRect(0, size / 2, size / 2, size / 2);
        ctx.strokeRect(size / 2, size / 2, size / 2, size / 2);
      },
      1,
      1,
      false
    );
    return { map, bumpMap };
  }

  if (kind === "timber") {
    const map = makeCanvasTexture(
      (ctx, size) => {
        ctx.fillStyle = "#C9B393";
        ctx.fillRect(0, 0, size, size);
        const plankH = 32;
        for (let y = 0; y < size; y += plankH) {
          const tone = Math.round((rand() - 0.5) * 16);
          ctx.fillStyle = `rgb(${200 + tone},${176 + tone},${144 + tone})`;
          ctx.fillRect(0, y, size, plankH - 1);
          ctx.fillStyle = "rgba(85, 62, 38, 0.22)";
          ctx.fillRect(0, y + plankH - 1, size, 1);
          // Subtle oak grain lines
          for (let g = 0; g < 6; g++) {
            ctx.fillStyle = "rgba(92, 65, 36, 0.08)";
            ctx.fillRect(0, y + 4 + rand() * (plankH - 6), size, 1);
          }
        }
      },
      1,
      1,
      true
    );
    const bumpMap = makeCanvasTexture(
      (ctx, size) => {
        ctx.fillStyle = "#888888";
        ctx.fillRect(0, 0, size, size);
        for (let y = 0; y < size; y += 32) {
          ctx.fillStyle = "#525252";
          ctx.fillRect(0, y + 31, size, 1);
        }
      },
      1,
      1,
      false
    );
    return { map, bumpMap };
  }

  // Terrazzo mineral aggregate
  const map = makeCanvasTexture(
    (ctx, size) => {
      ctx.fillStyle = "#EAE7DF";
      ctx.fillRect(0, 0, size, size);
      const chips = ["#8A8984", "#C7BEB0", "#B2ABA0", "#696863", "#D8896D"];
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = chips[Math.floor(rand() * chips.length)];
        const x = rand() * size;
        const y = rand() * size;
        const s = 1.5 + rand() * 3.5;
        ctx.beginPath();
        ctx.arc(x, y, s * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    1,
    1,
    true
  );
  return { map, bumpMap: null };
}

export function getArchitecturalTextureSet(
  kind: ArchitecturalTextureKind
): ArchitecturalTextureSet {
  const existing = textureCache.get(kind);
  if (existing) return existing;
  const created = buildTextureSet(kind);
  textureCache.set(kind, created);
  return created;
}
