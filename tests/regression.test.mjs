import "./ts-alias-loader.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { WORKSPACE_TEMPLATES, createId } from "../src/lib/archnova/templates.ts";
import {
  clampOpeningDimensions,
  clampWallOpenings,
  createEmptyHistory,
  moveWallEndpointConsistent,
  pushProjectHistory,
  redoProjectHistory,
  repositionOpeningAlongWall,
  resizeRoomConsistent,
  undoProjectHistory,
} from "../src/lib/archnova/editorHistory.ts";
import {
  ARCHNOVA_STORAGE_KEY,
  loadProjectFromLocalStorage,
  parseAndValidateProjectJson,
  saveProjectToLocalStorage,
  serializeProjectJson,
} from "../src/lib/archnova/storage.ts";
import { buildBuildingGroup, disposeObject3D } from "../src/lib/archnova/threeGeometry.ts";
import { exportBuildingGroupToObj, exportFloorToSvg } from "../src/lib/archnova/exporters.ts";
import { resolveSiteOrigin, DEFAULT_SITE_URL } from "../src/lib/archnova/siteConfig.ts";
import {
  MAX_DIAGNOSTIC_ENTRIES,
  clearDiagnostics,
  formatDiagnosticsReport,
  readDiagnostics,
  recordDiagnostic,
  sanitizeDiagnosticMessage,
} from "../src/lib/archnova/diagnostics.ts";
import { PRESET_DEFAULTS } from "../src/lib/recognition/types.ts";
import { refineDetectedWalls } from "../src/lib/recognition/wallRefinement.ts";
import { extractEnclosedRooms } from "../src/lib/recognition/roomExtractor.ts";
import { detectWallOpenings } from "../src/lib/recognition/openingClassifier.ts";
import { computeScaleFromTwoPoints } from "../src/lib/recognition/scaleCalibration.ts";
import {
  parseArchitecturalDimensions,
  suggestScaleFromDimensions,
} from "../src/lib/recognition/dimensionOcr.ts";
import { convertRecognitionToFloorData } from "../src/lib/recognition/toArchProject.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("Undo/Redo history tracks rooms, walls, openings, and skips identical states", () => {
  const initial = WORKSPACE_TEMPLATES[0].create();
  let history = createEmptyHistory();

  history = pushProjectHistory(history, initial);
  // Push identical duplicate state (simulates a zero-movement pointer click/drag)
  history = pushProjectHistory(history, initial);

  const modified = {
    ...initial,
    name: "Renamed Studio",
    floors: initial.floors.map((fl, i) =>
      i === 0
        ? {
            ...fl,
            wallHeight: 3.6,
            rooms: fl.rooms.map((rm) => ({ ...rm, material: "timber" })),
          }
        : fl
    ),
  };

  const undone = undoProjectHistory(history, modified);
  assert.ok(undone);
  assert.equal(undone.project.name, initial.name);
  assert.equal(undone.project.floors[0].wallHeight, initial.floors[0].wallHeight);

  const redone = redoProjectHistory(undone.history, undone.project);
  assert.ok(redone);
  assert.equal(redone.project.name, "Renamed Studio");
  assert.equal(redone.project.floors[0].wallHeight, 3.6);
  assert.equal(redone.project.floors[0].rooms[0].material, "timber");
});

test("Geometric consistency keeps connected wall corners sealed and openings inside bounds", () => {
  const walls = [
    {
      id: "w1",
      x1: 0,
      z1: 0,
      x2: 6,
      z2: 0,
      thickness: 0.22,
      openings: [{ id: "o1", type: "window", offset: 4.9, width: 1.6, sillHeight: 0.8, height: 1.4 }],
    },
    {
      id: "w2",
      x1: 6,
      z1: 0,
      x2: 6,
      z2: 4,
      thickness: 0.22,
      openings: [],
    },
  ];

  const movedWalls = moveWallEndpointConsistent(walls, "w1", "end", 3.5, 0, true);
  assert.equal(movedWalls[0].x2, 3.5);
  assert.equal(movedWalls[1].x1, 3.5, "Connected perpendicular wall start should follow shared corner");

  const op = movedWalls[0].openings[0];
  assert.ok(op.offset + op.width / 2 <= 3.5 - 0.05, "Opening must stay inside shortened wall");

  const slid = repositionOpeningAlongWall(movedWalls[0], "o1", 99);
  assert.ok(slid.openings[0].offset + slid.openings[0].width / 2 <= 3.5 - 0.05);

  const clampedDoor = clampOpeningDimensions(
    { id: "d1", type: "door", offset: 1, width: 5, sillHeight: 0.9, height: 4 },
    3.0,
    2.8
  );
  assert.equal(clampedDoor.sillHeight, 0, "Door sill must clamp to 0m");
  assert.ok(clampedDoor.width <= 3.0 - 0.16);
  assert.ok(clampedDoor.height <= 2.74);

  // Room resize syncs aligned perimeter walls cleanly
  const floor = {
    id: "f1",
    index: 0,
    name: "L01",
    wallHeight: 3.0,
    slabThickness: 0.24,
    rooms: [{ id: "r1", name: "Main", x: 0, z: 0, width: 6, depth: 4, material: "concrete" }],
    walls: [
      { id: "wt", x1: 0, z1: 0, x2: 6, z2: 0, thickness: 0.22, openings: [] },
      { id: "wr", x1: 6, z1: 0, x2: 6, z2: 4, thickness: 0.22, openings: [] },
      { id: "wb", x1: 0, z1: 4, x2: 6, z2: 4, thickness: 0.22, openings: [] },
      { id: "wl", x1: 0, z1: 0, x2: 0, z2: 4, thickness: 0.22, openings: [] },
    ],
    stairVoids: [],
    underlay: null,
  };
  const resized = resizeRoomConsistent(floor, "r1", { x: 0, z: 0, width: 8, depth: 5 }, true);
  assert.equal(resized.rooms[0].width, 8);
  assert.equal(resized.rooms[0].depth, 5);
  assert.equal(resized.walls.find((w) => w.id === "wr")?.x1, 8);
  assert.equal(resized.walls.find((w) => w.id === "wb")?.z1, 5);
  assert.equal(clampWallOpenings({ ...walls[0], x2: 0.4 }).openings.length, 0);
});

test("Recognition workers, OCR runtime, and benchmark floor plans exist", () => {
  const requiredFiles = [
    "public/opencv/opencv.js",
    "public/workers/floorplan-cv.worker.js",
    "public/tesseract/worker.min.js",
    "public/test-plans/clean-cad-studio.png",
    "public/test-plans/multi-room-courtyard.png",
    "public/test-plans/noisy-scan-skewed.png",
    "public/test-plans/hand-drawn-sketch.png",
    "public/test-plans/photo-plan-shadow.jpg",
  ];
  for (const rel of requiredFiles) {
    const full = path.join(rootDir, rel);
    assert.ok(fs.existsSync(full), `Missing asset: ${rel}`);
    assert.ok(fs.statSync(full).size > 1000, `Empty asset: ${rel}`);
  }
});

test("OpenCV post-processing, enclosed room extraction, openings, calibration & ArchProject conversion", () => {
  const rawSegments = [
    { px1: 100, py1: 100, px2: 700, py2: 102, thicknessPx: 12, coreSupportRatio: 0.9, coverageRatio: 0.95 },
    { px1: 700, py1: 100, px2: 701, py2: 500, thicknessPx: 12, coreSupportRatio: 0.9, coverageRatio: 0.95 },
    { px1: 100, py1: 500, px2: 700, py2: 500, thicknessPx: 12, coreSupportRatio: 0.9, coverageRatio: 0.95 },
    { px1: 100, py1: 100, px2: 100, py2: 500, thicknessPx: 12, coreSupportRatio: 0.9, coverageRatio: 0.95 },
    { px1: 400, py1: 100, px2: 400, py2: 320, thicknessPx: 10, coreSupportRatio: 0.85, coverageRatio: 0.9 },
    { px1: 400, py1: 410, px2: 400, py2: 500, thicknessPx: 10, coreSupportRatio: 0.85, coverageRatio: 0.9 },
  ];

  const walls = refineDetectedWalls(rawSegments, 800, 600, PRESET_DEFAULTS.cad);
  assert.ok(walls.length >= 4, "Should refine perimeter and interior partition walls");
  const scale = computeScaleFromTwoPoints({ x: 100, y: 100 }, { x: 700, y: 100 }, 12.0);
  assert.ok(scale);
  assert.equal(Number(scale.metersPerPx.toFixed(4)), 0.02);

  const blankRgba = new Uint8ClampedArray(800 * 600 * 4);
  const openings = detectWallOpenings(walls, blankRgba, blankRgba, 800, 600, scale);
  assert.ok(openings.length >= 1, "Collinear gap in partition wall should yield an opening");
  const rooms = extractEnclosedRooms(walls, openings, 800, 600);
  assert.ok(rooms.length >= 1, "Should extract enclosed room region(s)");

  // Ensure non-overlapping rectangular decomposition tiles
  for (const room of rooms) {
    for (let i = 0; i < room.tiles.length; i += 1) {
      for (let j = i + 1; j < room.tiles.length; j += 1) {
        const a = room.tiles[i];
        const b = room.tiles[j];
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        assert.ok(!(overlapX > 0.5 && overlapY > 0.5), "Room tiles must not overlap");
      }
    }
  }

  const floorData = convertRecognitionToFloorData({
    sourceName: "unit-test.png",
    underlayDataUrl: "data:image/jpeg;base64,/9j/",
    imageWidth: 800,
    imageHeight: 600,
    scale,
    walls,
    rooms,
    openings,
  });
  assert.ok(floorData.walls.length >= 4);
  assert.ok(floorData.rooms.length >= 1);
  assert.ok(floorData.underlay);
});

test("Tesseract OCR architectural dimension parser & scale matcher", () => {
  const dims = parseArchitecturalDimensions(
    "STUDIO 11,200 MM x 6.40m · KITCHEN 4.5m · ENTRY 12'-6\" · TINY 0.1m"
  );
  const meters = dims.map((d) => d.meters);
  assert.ok(meters.includes(11.2));
  assert.ok(meters.includes(6.4));
  assert.ok(meters.includes(4.5));
  assert.ok(meters.includes(3.81));
  assert.ok(!meters.includes(0.1), "Out-of-range dimensions < 0.5m should be filtered");

  const sampleWalls = [
    {
      id: "w1",
      px1: 100,
      py1: 100,
      px2: 660,
      py2: 100,
      thicknessPx: 10,
      confidence: 0.9,
      tier: "high",
      accepted: true,
    },
  ];
  const suggestion = suggestScaleFromDimensions(dims, sampleWalls);
  assert.ok(suggestion);
  assert.equal(suggestion.matchedDimension.meters, 11.2);
  assert.equal(Math.round(suggestion.spanPx), 560);
});

test("Multi-floor 3D scene builder (Studio & Performance modes) + OBJ and SVG exports", () => {
  const project = WORKSPACE_TEMPLATES[0].create();
  assert.ok(project.floors.length >= 2, "Starter template has multiple floors");

  // Studio build
  const studio = buildBuildingGroup(project, {
    viewMode: "stacked",
    activeFloorId: project.activeFloorId,
    showRoofCap: true,
    explodedGap: 1.8,
    selectedId: project.floors[0].rooms[0]?.id,
    performanceMode: false,
  });
  assert.ok(studio.stats.floorCount >= 2);
  assert.ok(studio.stats.meshCount > 0);
  assert.ok(studio.stats.totalFloorAreaM2 > 0);

  // Verify 3D click-to-select metadata exists on built meshes
  let taggedMeshes = 0;
  studio.group.traverse((obj) => {
    if (obj.userData && obj.userData.selectTarget) taggedMeshes += 1;
  });
  assert.ok(taggedMeshes > 0, "3D meshes should expose selectTarget metadata");

  // OBJ Export
  const objRes = exportBuildingGroupToObj(studio.group);
  assert.ok(objRes);
  assert.ok(objRes.faceCount > 0);
  assert.ok(objRes.objText.includes("v ") && objRes.objText.includes("f "));
  disposeObject3D(studio.group);

  // Performance mode build
  const perf = buildBuildingGroup(project, {
    viewMode: "exploded",
    activeFloorId: project.activeFloorId,
    showRoofCap: false,
    explodedGap: 1.8,
    performanceMode: true,
  });
  assert.ok(perf.stats.meshCount > 0);
  disposeObject3D(perf.group);

  // SVG Export with openings
  const svg = exportFloorToSvg(project.floors[0], project.name);
  assert.ok(svg.startsWith("<?xml"));
  assert.ok(svg.includes("<svg"));
  assert.ok(svg.includes('<path d="M '), "SVG must include door swing arcs");
  assert.ok(svg.includes('stroke="#F04B1D" stroke-width="2"'), "SVG must include window symbols");
});

test("localStorage persistence & strict JSON validation preserve multi-floor projects", () => {
  const store = new Map();
  let simulateQuota = false;
  globalThis.window = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => {
        if (simulateQuota) throw new Error("QuotaExceededError");
        store.set(k, String(v));
      },
    },
  };

  const project = WORKSPACE_TEMPLATES[0].create();
  project.id = createId("proj");
  assert.equal(saveProjectToLocalStorage(project), true);
  assert.ok(store.has(ARCHNOVA_STORAGE_KEY));

  const restored = loadProjectFromLocalStorage();
  assert.ok(restored);
  assert.equal(restored.id, project.id);
  assert.equal(restored.floors.length, project.floors.length);

  simulateQuota = true;
  assert.equal(saveProjectToLocalStorage(project), false);

  const json = serializeProjectJson(project);
  const validParse = parseAndValidateProjectJson(json);
  assert.equal(validParse.ok, true);
  assert.equal(validParse.project.floors.length, project.floors.length);

  const badJson = parseAndValidateProjectJson("{not valid json");
  assert.equal(badJson.ok, false);

  const missingFloors = parseAndValidateProjectJson('{"name":"Empty","floors":[]}');
  assert.equal(missingFloors.ok, false);
});

test("Production metadata origin fallback and privacy-safe diagnostics ring buffer", () => {
  assert.equal(resolveSiteOrigin("https://archnova.example.com/workspace"), "https://archnova.example.com");
  assert.equal(resolveSiteOrigin("ftp://invalid.example.com"), DEFAULT_SITE_URL);
  assert.equal(resolveSiteOrigin("not-a-url"), DEFAULT_SITE_URL);
  assert.equal(resolveSiteOrigin(""), DEFAULT_SITE_URL);

  const scrubbed = sanitizeDiagnosticMessage("Failed loading data:image/png;base64,iVBORw0KGgoAAAANS==");
  assert.ok(scrubbed.includes("[REDACTED_IMAGE_DATA]"));
  assert.ok(!scrubbed.includes("iVBORw0KGgo"));

  const sessionMap = new Map();
  globalThis.window = {
    sessionStorage: {
      getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null),
      setItem: (k, v) => sessionMap.set(k, String(v)),
      removeItem: (k) => sessionMap.delete(k),
    },
  };

  clearDiagnostics();
  for (let i = 0; i < MAX_DIAGNOSTIC_ENTRIES + 5; i += 1) {
    recordDiagnostic("warn", "test-harness", `Diagnostic message #${i}`);
  }
  const stored = readDiagnostics();
  assert.equal(stored.length, MAX_DIAGNOSTIC_ENTRIES);
  assert.ok(stored[stored.length - 1].message.includes(`#${MAX_DIAGNOSTIC_ENTRIES + 4}`));

  const report = formatDiagnosticsReport(stored);
  assert.ok(report.includes("ArchNova Studio Diagnostics"));
});
