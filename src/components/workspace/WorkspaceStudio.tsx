"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArchNovaLogo } from "@/components/ArchNovaLogo";
import type {
  ArchFloor,
  ArchProject,
  EditorTool,
  RoomMaterial,
  SelectedElement,
  View3DMode,
} from "@/lib/archnova/types";
import { createId, WORKSPACE_TEMPLATES } from "@/lib/archnova/templates";
import {
  clampOpeningDimensions,
  clampWallOpenings,
  cloneProjectSnapshot,
  createEmptyHistory,
  pushProjectHistory,
  redoProjectHistory,
  repositionOpeningAlongWall,
  resizeRoomConsistent,
  undoProjectHistory,
  type EditorHistoryState,
} from "@/lib/archnova/editorHistory";
import {
  loadProjectFromLocalStorage,
  parseAndValidateProjectJson,
  saveProjectToLocalStorage,
  serializeProjectJson,
} from "@/lib/archnova/storage";
import { buildBuildingGroup, type BuildingStats } from "@/lib/archnova/threeGeometry";
import { exportBuildingGroupToObj, exportFloorToSvg, triggerDownload } from "@/lib/archnova/exporters";
import { PlanCanvas2D } from "./PlanCanvas2D";
import { Viewport3D, type LightingPreset, type Viewport3DHandle } from "./Viewport3D";
import {
  RecognitionWizardPanel,
  type ApprovalTargetChoice,
} from "./recognition/RecognitionWizardPanel";
import type { convertRecognitionToFloorData } from "@/lib/recognition/toArchProject";

const TOOLS: { id: EditorTool; label: string; keyHint: string; hint: string }[] = [
  { id: "select", label: "SELECT", keyHint: "V", hint: "Select & move elements (V)" },
  { id: "wall", label: "WALL", keyHint: "W", hint: "Draw structural wall (W)" },
  { id: "room", label: "ROOM", keyHint: "R", hint: "Draw enclosed room (R)" },
  { id: "door", label: "DOOR", keyHint: "D", hint: "Place door on wall (D)" },
  { id: "window", label: "WINDOW", keyHint: "N", hint: "Place window on wall (N)" },
  { id: "stair", label: "STAIR", keyHint: "S", hint: "Place stair void (S)" },
];

const ROOM_MATERIAL_SWATCHES: {
  id: RoomMaterial;
  label: string;
  swatchStyle: string;
}[] = [
  { id: "concrete", label: "Concrete", swatchStyle: "bg-[#D9D7D0]" },
  { id: "slate", label: "Slate", swatchStyle: "bg-[#7A7A76]" },
  { id: "timber", label: "Timber", swatchStyle: "bg-[#C7AD8B]" },
  { id: "terrazzo", label: "Terrazzo", swatchStyle: "bg-[#EAE7DF]" },
];

function ToolVectorIcon({ tool }: { tool: EditorTool }) {
  switch (tool) {
    case "select":
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M3 2L12.5 8.5L8.2 9.4L6.2 13.5L3 2Z" />
        </svg>
      );
    case "wall":
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M2.5 13.5L13.5 2.5" strokeWidth="2.4" strokeLinecap="square" />
          <circle cx="2.5" cy="13.5" r="1.4" fill="currentColor" />
          <circle cx="13.5" cy="2.5" r="1.4" fill="currentColor" />
        </svg>
      );
    case "room":
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="2.5" y="2.5" width="11" height="11" />
          <path d="M2.5 8H7.5V13.5" />
        </svg>
      );
    case "door":
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.4">
          <path d="M3 13V3H4" />
          <path d="M3 13H13" />
          <path d="M4 3A9 9 0 0 1 13 12" strokeDasharray="2 1.5" />
        </svg>
      );
    case "window":
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.4">
          <rect x="2" y="5" width="12" height="6" />
          <line x1="2" y1="8" x2="14" y2="8" />
        </svg>
      );
    case "stair":
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.4">
          <path d="M2.5 13.5H6V10H9.5V6.5H13.5V2.5" />
        </svg>
      );
  }
}

export function WorkspaceStudio() {
  const [studio, setStudio] = useState<{
    present: ArchProject;
    history: EditorHistoryState;
    lastCoalesce: { key: string; at: number } | null;
  }>(() => ({
    present: WORKSPACE_TEMPLATES[0].create(),
    history: createEmptyHistory(),
    lastCoalesce: null,
  }));
  const project = studio.present;
  const history = studio.history;

  const [viewportMode, setViewportMode] = useState<"2d" | "3d">("2d");
  const [activeTool, setActiveTool] = useState<EditorTool>("select");
  const [selected, setSelected] = useState<SelectedElement>(null);
  const [showBelowGhost, setShowBelowGhost] = useState(true);
  const [view3DMode, setView3DMode] = useState<View3DMode>("stacked");
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>("daylight");
  const [performanceMode, setPerformanceMode] = useState(false);
  const [showRoofCap, setShowRoofCap] = useState(false);
  const [railOpen, setRailOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [live3DStats, setLive3DStats] = useState<BuildingStats | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [recognitionOpen, setRecognitionOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [templatesMenuOpen, setTemplatesMenuOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [undoSnapshot, setUndoSnapshot] = useState<{
    previousProject: ArchProject;
    label: string;
  } | null>(null);

  const viewport3DRef = useRef<Viewport3DHandle | null>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const underlayInputRef = useRef<HTMLInputElement>(null);

  // Restore saved localStorage project on client mount without clobbering StrictMode remounts
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = loadProjectFromLocalStorage();
      if (saved) {
        setStudio({
          present: saved,
          history: createEmptyHistory(),
          lastCoalesce: null,
        });
        setStatusNotice("Restored last local project.");
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Auto-save to localStorage on project changes after initial hydration (with underlay-strip fallback on quota)
  useEffect(() => {
    if (!hydrated) return;
    const saved = saveProjectToLocalStorage(project);
    if (!saved) {
      const compact: ArchProject = {
        ...project,
        floors: project.floors.map((f) => ({ ...f, underlay: null })),
      };
      saveProjectToLocalStorage(compact);
    }
  }, [project, hydrated]);

  // Clear notice automatically
  useEffect(() => {
    if (!statusNotice) return;
    const t = window.setTimeout(() => setStatusNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [statusNotice]);

  const sortedFloors = useMemo(
    () => [...project.floors].sort((a, b) => a.index - b.index),
    [project.floors]
  );

  const activeFloor = useMemo(
    () => sortedFloors.find((f) => f.id === project.activeFloorId) ?? sortedFloors[0],
    [sortedFloors, project.activeFloorId]
  );

  const belowFloor = useMemo(() => {
    const idx = sortedFloors.findIndex((f) => f.id === activeFloor.id);
    return idx > 0 ? sortedFloors[idx - 1] : null;
  }, [sortedFloors, activeFloor]);

  // Synchronized geometry stats available in both 2D and 3D views
  const computedStats = useMemo(() => {
    if (viewportMode === "3d" && live3DStats) return live3DStats;
    const walls = project.floors.reduce((acc, f) => acc + f.walls.length, 0);
    const rooms = project.floors.reduce((acc, f) => acc + f.rooms.length, 0);
    const openings = project.floors.reduce(
      (acc, f) => acc + f.walls.reduce((wAcc, w) => wAcc + w.openings.length, 0),
      0
    );
    const area = project.floors.reduce(
      (acc, f) => acc + f.rooms.reduce((rAcc, r) => rAcc + r.width * r.depth, 0),
      0
    );
    return {
      floorCount: project.floors.length,
      wallCount: walls,
      roomCount: rooms,
      openingCount: openings,
      meshCount: walls + rooms,
      totalFloorAreaM2: Math.round(area * 10) / 10,
    };
  }, [project, viewportMode, live3DStats]);

  const captureHistoryCheckpoint = useCallback(() => {
    setStudio((prev) => ({
      ...prev,
      history: pushProjectHistory(prev.history, prev.present),
      lastCoalesce: null,
    }));
  }, []);

  const mutateProject = useCallback(
    (
      updater: (prev: ArchProject) => ArchProject,
      coalesceKey?: string,
      recordHistory = true
    ) => {
      const now = Date.now();
      setStudio((prev) => {
        const shouldPush =
          recordHistory &&
          (!coalesceKey ||
            !prev.lastCoalesce ||
            prev.lastCoalesce.key !== coalesceKey ||
            now - prev.lastCoalesce.at > 650);
        const nextHistory = shouldPush ? pushProjectHistory(prev.history, prev.present) : prev.history;
        const nextCoalesce =
          shouldPush && coalesceKey
            ? { key: coalesceKey, at: now }
            : shouldPush
            ? null
            : prev.lastCoalesce;
        return {
          present: updater(prev.present),
          history: nextHistory,
          lastCoalesce: nextCoalesce,
        };
      });
    },
    []
  );

  const updateActiveFloor = useCallback(
    (updater: (prev: ArchFloor) => ArchFloor, coalesceKey?: string, recordHistory = true) => {
      mutateProject(
        (prev) => ({
          ...prev,
          updatedAt: new Date().toISOString(),
          floors: prev.floors.map((f) => (f.id === activeFloor.id ? updater(f) : f)),
        }),
        coalesceKey,
        recordHistory
      );
    },
    [activeFloor.id, mutateProject]
  );

  const handleUndo = useCallback(() => {
    if (history.past.length === 0) return;
    setStudio((prev) => {
      const res = undoProjectHistory(prev.history, prev.present);
      if (!res) return prev;
      return {
        present: res.project,
        history: res.history,
        lastCoalesce: null,
      };
    });
    setSelected(null);
    setStatusNotice("Undid last change.");
  }, [history.past.length]);

  const handleRedo = useCallback(() => {
    if (history.future.length === 0) return;
    setStudio((prev) => {
      const res = redoProjectHistory(prev.history, prev.present);
      if (!res) return prev;
      return {
        present: res.project,
        history: res.history,
        lastCoalesce: null,
      };
    });
    setSelected(null);
    setStatusNotice("Redid change.");
  }, [history.future.length]);

  const handleLoadTemplate = (templateId: string) => {
    const tpl = WORKSPACE_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    mutateProject(() => tpl.create());
    setSelected(null);
    setTemplatesMenuOpen(false);
    setStatusNotice(`Loaded template: ${tpl.name}`);
  };

  const handleAddFloor = () => {
    const nextIndex = sortedFloors.length;
    const newId = createId("floor");
    const newFloor: ArchFloor = {
      id: newId,
      index: nextIndex,
      name: `L0${nextIndex + 1} — Level ${nextIndex + 1}`,
      wallHeight: 3.0,
      slabThickness: 0.24,
      walls: [],
      rooms: [],
      stairVoids: [],
      underlay: null,
    };
    mutateProject((prev) => ({
      ...prev,
      activeFloorId: newId,
      updatedAt: new Date().toISOString(),
      floors: [...prev.floors, newFloor],
    }));
    setSelected(null);
    setStatusNotice(`Added ${newFloor.name}`);
  };

  const handleRemoveActiveFloor = () => {
    if (project.floors.length <= 1) return;
    const remaining = sortedFloors
      .filter((f) => f.id !== activeFloor.id)
      .map((f, i) => ({ ...f, index: i }));
    mutateProject((prev) => ({
      ...prev,
      activeFloorId: remaining[0].id,
      updatedAt: new Date().toISOString(),
      floors: remaining,
    }));
    setSelected(null);
  };

  const handleSaveJson = () => {
    const ok = saveProjectToLocalStorage(project);
    const json = serializeProjectJson(project);
    const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "archnova-project";
    triggerDownload(`${safeName}.archnova.json`, json, "application/json");
    setStatusNotice(ok ? "Saved locally & downloaded .archnova.json" : "Downloaded .archnova.json");
  };

  const handleLoadJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseAndValidateProjectJson(text);
      if (!parsed.ok) {
        setStatusNotice(parsed.error);
        return;
      }
      mutateProject(() => parsed.project);
      setSelected(null);
      setStatusNotice(`Loaded project: ${parsed.project.name}`);
    } catch {
      setStatusNotice("Could not read the selected JSON file.");
    }
  };

  const handleUnderlayUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      const img = new window.Image();
      img.onload = () => {
        const targetSpanM = 16;
        const scaleMetersPerPx = targetSpanM / Math.max(1, img.naturalWidth);
        updateActiveFloor((prev) => ({
          ...prev,
          underlay: {
            dataUrl,
            name: file.name,
            opacity: 0.45,
            scaleMetersPerPx,
            offsetX: 0,
            offsetZ: 0,
            naturalWidth: img.naturalWidth || 1000,
            naturalHeight: img.naturalHeight || 800,
          },
        }));
        setStatusNotice(`Attached underlay: ${file.name}`);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleExportObj = () => {
    // Only export when actual 3D mesh geometry exists
    const activeGroup = viewport3DRef.current?.getExportGroup();
    const { group, stats } = activeGroup
      ? { group: activeGroup, stats: computedStats }
      : buildBuildingGroup(project, {
          viewMode: view3DMode,
          activeFloorId: project.activeFloorId,
          showRoofCap,
          explodedGap: 1.8,
        });

    if (stats.meshCount === 0) {
      setStatusNotice("Cannot export .OBJ: add at least one room or wall first.");
      return;
    }

    const result = exportBuildingGroupToObj(group);
    if (!result) {
      setStatusNotice("No exportable 3D mesh geometry found.");
      return;
    }

    const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "archnova-model";
    triggerDownload(`${safeName}.obj`, result.objText, "text/plain");
    setStatusNotice(
      `Exported ${safeName}.obj (${result.meshCount} meshes, ${result.faceCount} faces)`
    );
  };

  const handleExportSvg = () => {
    const svg = exportFloorToSvg(activeFloor, project.name);
    const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "archnova-plan";
    triggerDownload(`${safeName}-L0${activeFloor.index + 1}.svg`, svg, "image/svg+xml");
    setStatusNotice(`Exported 2D CAD vector sheet (.SVG)`);
  };

  const handleExportPng = () => {
    if (viewportMode !== "3d" || !viewport3DRef.current) {
      setStatusNotice("Switch to 3D MODEL view to capture a 3D PNG snapshot.");
      return;
    }
    const url = viewport3DRef.current.capturePngDataUrl();
    if (!url) {
      setStatusNotice("3D viewport is not ready for snapshot.");
      return;
    }
    const link = document.createElement("a");
    const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "archnova-3d";
    link.href = url;
    link.download = `${safeName}-3d.png`;
    link.click();
    setStatusNotice("Captured 3D viewport PNG snapshot.");
  };

  const handleDeleteSelected = useCallback(() => {
    if (!selected) return;
    updateActiveFloor((prev) => {
      if (selected.kind === "wall") {
        return { ...prev, walls: prev.walls.filter((w) => w.id !== selected.id) };
      }
      if (selected.kind === "room") {
        return { ...prev, rooms: prev.rooms.filter((r) => r.id !== selected.id) };
      }
      if (selected.kind === "stair") {
        return { ...prev, stairVoids: prev.stairVoids.filter((s) => s.id !== selected.id) };
      }
      if (selected.kind === "opening") {
        return {
          ...prev,
          walls: prev.walls.map((w) =>
            w.id === selected.wallId
              ? { ...w, openings: w.openings.filter((o) => o.id !== selected.id) }
              : w
          ),
        };
      }
      return prev;
    });
    setSelected(null);
  }, [selected, updateActiveFloor]);

  // Input-safe studio keyboard shortcuts (disabled when typing or inside modal dialogs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (recognitionOpen) return;

      const target = e.target as HTMLElement | null;
      const isTextControl =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        setExportMenuOpen(false);
        setTemplatesMenuOpen(false);
        if (!isTextControl) {
          setSelected(null);
          setActiveTool("select");
        }
        return;
      }

      if (isTextControl) return;

      // Undo / Redo (Ctrl/Cmd + Z, Ctrl/Cmd + Y, Ctrl/Cmd + Shift + Z)
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === "z" && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if ((lower === "z" && e.shiftKey) || (lower === "y" && !e.shiftKey)) {
          e.preventDefault();
          handleRedo();
          return;
        }
        return;
      }

      if (e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === "v") {
        setActiveTool("select");
      } else if (key === "w") {
        setViewportMode("2d");
        setActiveTool("wall");
      } else if (key === "r") {
        setViewportMode("2d");
        setActiveTool("room");
      } else if (key === "d") {
        setViewportMode("2d");
        setActiveTool("door");
      } else if (key === "n") {
        setViewportMode("2d");
        setActiveTool("window");
      } else if (key === "s") {
        setViewportMode("2d");
        setActiveTool("stair");
      } else if ((key === "delete" || key === "backspace") && selected) {
        e.preventDefault();
        handleDeleteSelected();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [recognitionOpen, selected, handleUndo, handleRedo, handleDeleteSelected]);

  const selectedWall =
    selected?.kind === "wall"
      ? activeFloor.walls.find((w) => w.id === selected.id) ?? null
      : null;
  const selectedRoom =
    selected?.kind === "room"
      ? activeFloor.rooms.find((r) => r.id === selected.id) ?? null
      : null;
  const selectedStair =
    selected?.kind === "stair"
      ? activeFloor.stairVoids.find((s) => s.id === selected.id) ?? null
      : null;
  const selectedOpeningHostWall =
    selected?.kind === "opening"
      ? activeFloor.walls.find((w) => w.id === selected.wallId) ?? null
      : null;
  const selectedOpening =
    selected?.kind === "opening" && selectedOpeningHostWall
      ? selectedOpeningHostWall.openings.find((o) => o.id === selected.id) ?? null
      : null;
  const selectedOpeningHostLen = selectedOpeningHostWall
    ? Math.hypot(
        selectedOpeningHostWall.x2 - selectedOpeningHostWall.x1,
        selectedOpeningHostWall.z2 - selectedOpeningHostWall.z1
      )
    : 4.0;
  const selectedOpeningHostH = selectedOpeningHostWall?.height ?? activeFloor.wallHeight;

  const selectedId = selected ? selected.id : null;
  const hasGeometry = computedStats.wallCount > 0 || computedStats.roomCount > 0;
  const existingProjectHasGeometry = project.floors.some(
    (f) => f.walls.length > 0 || f.rooms.length > 0 || f.stairVoids.length > 0
  );

  const handleApproveRecognition = useCallback(
    (
      target: ApprovalTargetChoice,
      floorData: ReturnType<typeof convertRecognitionToFloorData>,
      suggestedName: string
    ) => {
      // Save reliable pre-commit undo snapshot before modifying ArchProject
      const snapshotCopy = cloneProjectSnapshot(project);
      setUndoSnapshot({
        previousProject: snapshotCopy,
        label: project.name,
      });

      if (target === "new-project") {
        const floorId = createId("floor");
        const newProj: ArchProject = {
          version: 1,
          id: createId("proj"),
          name: suggestedName,
          updatedAt: new Date().toISOString(),
          gridSnap: project.gridSnap,
          activeFloorId: floorId,
          floors: [
            {
              id: floorId,
              index: 0,
              name: "L01 — Recognized Plan",
              wallHeight: floorData.wallHeight,
              slabThickness: floorData.slabThickness,
              walls: floorData.walls,
              rooms: floorData.rooms,
              stairVoids: floorData.stairVoids,
              underlay: floorData.underlay,
            },
          ],
        };
        mutateProject(() => newProj);
        setStatusNotice(`Created new project "${suggestedName}" & generated 3D model.`);
      } else {
        mutateProject((prev) => ({
          ...prev,
          updatedAt: new Date().toISOString(),
          floors: prev.floors.map((f) =>
            f.id === activeFloor.id
              ? {
                  ...f,
                  wallHeight: floorData.wallHeight,
                  slabThickness: floorData.slabThickness,
                  walls: floorData.walls,
                  rooms: floorData.rooms,
                  stairVoids: floorData.stairVoids,
                  underlay: floorData.underlay,
                }
              : f
          ),
        }));
        setStatusNotice(`Applied recognized layout to ${activeFloor.name} & generated 3D.`);
      }

      setSelected(null);
      setRecognitionOpen(false);
      setViewportMode("3d");
    },
    [project, activeFloor.id, activeFloor.name, mutateProject]
  );

  const handleUndoRecognitionImport = useCallback(() => {
    if (!undoSnapshot) return;
    mutateProject(() => undoSnapshot.previousProject);
    setSelected(null);
    setStatusNotice(`Restored previous project "${undoSnapshot.label}".`);
    setUndoSnapshot(null);
  }, [undoSnapshot, mutateProject]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#F1F0EC] text-[#171717] overflow-hidden">
      {/* Top Studio Navigation Bar */}
      <header className="min-h-14 shrink-0 border-b border-[#B8B8B4] bg-[#F1F0EC] px-3 sm:px-5 py-1.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-3 z-30">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link
            href="/"
            className="shrink-0 flex items-center gap-2 hover:opacity-80 transition-opacity"
            title="Back to ArchNova Homepage"
          >
            <ArchNovaLogo size="sm" showWordmark={false} />
            <span className="hidden md:inline font-display text-xs font-bold uppercase tracking-wider">
              ArchNova
            </span>
          </Link>
          <span className="text-[#B8B8B4] hidden sm:inline">/</span>
          <input
            type="text"
            value={project.name}
            onChange={(e) => {
              const name = e.target.value;
              mutateProject(
                (prev) => ({
                  ...prev,
                  name,
                  updatedAt: new Date().toISOString(),
                }),
                "project-name"
              );
            }}
            aria-label="Project Name"
            className="min-w-0 w-28 sm:w-44 xl:w-52 bg-[#FFFFFF] border border-[#B8B8B4] px-2 sm:px-2.5 py-1 font-sans text-xs font-medium text-[#171717] focus:outline-none focus:border-[#F04B1D]"
          />
          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => {
                setTemplatesMenuOpen((v) => !v);
                setExportMenuOpen(false);
              }}
              aria-expanded={templatesMenuOpen}
              className="whitespace-nowrap px-2.5 py-1 border border-[#B8B8B4] bg-[#FFFFFF] font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#171717] hover:border-[#171717]"
            >
              TEMPLATES ▾
            </button>
            {templatesMenuOpen && (
              <div className="absolute left-0 mt-1 w-56 border border-[#171717] bg-[#FFFFFF] shadow-lg z-40 divide-y divide-[#E4E2DC]">
                {WORKSPACE_TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleLoadTemplate(t.id)}
                    className="w-full px-3 py-2 text-left hover:bg-[#F1F0EC]"
                  >
                    <span className="block font-mono text-[11px] uppercase text-[#171717]">
                      {t.name}
                    </span>
                    <span className="block font-sans text-[10px] text-[#757570] truncate">
                      {t.subtitle}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="hidden md:flex items-center border border-[#B8B8B4] bg-[#FFFFFF]">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.past.length === 0}
              title={`Undo (Ctrl+Z) · ${history.past.length} steps`}
              aria-label="Undo"
              className="px-2 py-1 font-mono text-xs text-[#171717] hover:bg-[#F1F0EC] disabled:opacity-35 border-r border-[#B8B8B4]"
            >
              ↶
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={history.future.length === 0}
              title={`Redo (Ctrl+Y) · ${history.future.length} steps`}
              aria-label="Redo"
              className="px-2 py-1 font-mono text-xs text-[#171717] hover:bg-[#F1F0EC] disabled:opacity-35"
            >
              ↷
            </button>
          </div>
        </div>

        {/* Center 2D PLAN / 3D MODEL Mode Switcher */}
        <div
          role="tablist"
          aria-label="Workspace Viewport Mode"
          className="shrink-0 flex items-center border border-[#171717] bg-[#FFFFFF]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewportMode === "2d"}
            onClick={() => setViewportMode("2d")}
            className={`whitespace-nowrap px-2.5 sm:px-4 py-1.5 font-mono text-[10px] sm:text-[11px] uppercase tracking-widest transition-colors ${
              viewportMode === "2d"
                ? "bg-[#171717] text-[#FFFFFF]"
                : "text-[#171717] hover:bg-[#F1F0EC]"
            }`}
          >
            2D PLAN
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewportMode === "3d"}
            onClick={() => setViewportMode("3d")}
            className={`whitespace-nowrap px-2.5 sm:px-4 py-1.5 font-mono text-[10px] sm:text-[11px] uppercase tracking-widest transition-colors flex items-center gap-1.5 ${
              viewportMode === "3d"
                ? "bg-[#171717] text-[#FFFFFF]"
                : "text-[#171717] hover:bg-[#F1F0EC]"
            }`}
          >
            <span className="inline-block w-1.5 h-1.5 bg-[#F04B1D]" />
            3D MODEL
          </button>
        </div>

        {/* Right File & Export Controls */}
        <div className="w-full lg:w-auto flex flex-wrap lg:flex-nowrap items-center justify-end gap-1.5 sm:gap-2">
          {undoSnapshot && (
            <button
              type="button"
              onClick={handleUndoRecognitionImport}
              title={`Undo recognition import and restore "${undoSnapshot.label}"`}
              className="whitespace-nowrap shrink-0 px-2 sm:px-2.5 py-1.5 border border-[#171717] bg-[#171717] font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#FFFFFF] hover:bg-[#F04B1D] hover:border-[#F04B1D] transition-colors"
            >
              UNDO IMPORT
            </button>
          )}
          <button
            type="button"
            onClick={() => setRecognitionOpen(true)}
            className="whitespace-nowrap shrink-0 px-2 sm:px-2.5 py-1.5 border border-[#F04B1D] bg-[#FFFFFF] font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#F04B1D] hover:bg-[#F04B1D] hover:text-white transition-colors"
          >
            RECOGNIZE PLAN
          </button>
          <button
            type="button"
            onClick={handleSaveJson}
            className="whitespace-nowrap shrink-0 px-2 sm:px-2.5 py-1.5 border border-[#171717] bg-[#FFFFFF] font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#171717] hover:bg-[#171717] hover:text-white transition-colors"
          >
            SAVE JSON
          </button>
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="whitespace-nowrap shrink-0 px-2 sm:px-2.5 py-1.5 border border-[#B8B8B4] bg-[#FFFFFF] font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#171717] hover:border-[#171717] transition-colors"
          >
            LOAD JSON
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleLoadJsonFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleExportObj}
            disabled={!hasGeometry}
            title={
              hasGeometry
                ? "Export real 3D geometry as Wavefront .OBJ"
                : "Add walls or rooms before exporting .OBJ"
            }
            className="whitespace-nowrap shrink-0 hidden xl:inline-flex px-2.5 py-1.5 bg-[#F04B1D] text-[#FFFFFF] font-mono text-[11px] uppercase tracking-wider hover:bg-[#171717] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            EXPORT .OBJ
          </button>

          {/* Compact Export Menu for .OBJ / .SVG / .PNG across all viewports */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setExportMenuOpen((v) => !v);
                setTemplatesMenuOpen(false);
              }}
              aria-expanded={exportMenuOpen}
              className="whitespace-nowrap px-2 sm:px-2.5 py-1.5 border border-[#B8B8B4] bg-[#FFFFFF] font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#171717] hover:border-[#171717]"
            >
              EXPORT ▾
            </button>
            {exportMenuOpen && (
              <div className="absolute right-0 mt-1 w-44 border border-[#171717] bg-[#FFFFFF] shadow-lg z-40 divide-y divide-[#E4E2DC]">
                <button
                  type="button"
                  disabled={!hasGeometry}
                  onClick={() => {
                    setExportMenuOpen(false);
                    handleExportObj();
                  }}
                  className="w-full px-3 py-2 text-left font-mono text-[11px] uppercase text-[#171717] hover:bg-[#F1F0EC] disabled:opacity-40"
                >
                  EXPORT .OBJ (3D)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    handleExportSvg();
                  }}
                  className="w-full px-3 py-2 text-left font-mono text-[11px] uppercase text-[#171717] hover:bg-[#F1F0EC]"
                >
                  EXPORT .SVG (2D)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    handleExportPng();
                  }}
                  className="w-full px-3 py-2 text-left font-mono text-[11px] uppercase text-[#171717] hover:bg-[#F1F0EC]"
                >
                  EXPORT .PNG (3D)
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileInspectorOpen((v) => !v)}
            className="whitespace-nowrap shrink-0 md:hidden px-2 py-1.5 border border-[#171717] bg-[#FFFFFF] font-mono text-[10px] uppercase tracking-wider text-[#171717]"
          >
            {mobileInspectorOpen ? "CLOSE INFO" : "INFO"}
          </button>
        </div>
      </header>

      {/* Full-Width Single Viewport + Floating Tool Rail & Inspector */}
      <div className="relative flex-1 min-h-0">
        {viewportMode === "2d" ? (
          <PlanCanvas2D
            floor={activeFloor}
            belowFloor={belowFloor}
            gridSnap={project.gridSnap}
            activeTool={activeTool}
            selected={selected}
            showBelowGhost={showBelowGhost}
            onSelect={setSelected}
            onBeforeDrag={captureHistoryCheckpoint}
            onUpdateFloor={(updater, recordHistory = true) =>
              updateActiveFloor(updater, undefined, recordHistory)
            }
          />
        ) : (
          <Viewport3D
            project={project}
            view3DMode={view3DMode}
            showRoofCap={showRoofCap}
            selectedId={selectedId}
            lightingPreset={lightingPreset}
            performanceMode={performanceMode}
            onSelect={setSelected}
            onStatsChange={setLive3DStats}
            viewportRef={viewport3DRef}
          />
        )}

        {/* Status Toast */}
        {statusNotice && (
          <div
            role="status"
            className="absolute top-4 left-1/2 -translate-x-1/2 z-30 border border-[#171717] bg-[#171717] text-[#F1F0EC] px-4 py-2 font-mono text-[11px] uppercase tracking-wider shadow-sm flex items-center gap-2"
          >
            <span className="inline-block w-2 h-2 bg-[#F04B1D]" />
            <span>{statusNotice}</span>
          </div>
        )}

        {/* Floating Left Tool & Floor Stack Rail */}
        <aside className="absolute top-4 left-4 z-20 w-64 max-h-[calc(100%-5.5rem)] flex flex-col border border-[#171717] bg-[#FFFFFF]/95 backdrop-blur-sm shadow-sm">
          <div className="flex items-center justify-between px-3 py-2 border-b border-[#B8B8B4] bg-[#F1F0EC]">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#171717]">
              {viewportMode === "2d" ? "CAD TOOLS / FLOORS" : "3D CONTROLS / FLOORS"}
            </span>
            <button
              type="button"
              onClick={() => setRailOpen((v) => !v)}
              className="font-mono text-[10px] uppercase text-[#52524E] hover:text-[#171717]"
            >
              {railOpen ? "HIDE" : "SHOW"}
            </button>
          </div>

          {railOpen && (
            <div className="overflow-y-auto p-3 space-y-4">
              {viewportMode === "2d" ? (
                <>
                  {/* 2D Drafting Tools with Icons & Shortcuts */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="font-mono text-[10px] uppercase tracking-widest text-[#757570]">
                        DRAFTING TOOL
                      </p>
                      <div className="flex md:hidden items-center gap-1">
                        <button
                          type="button"
                          onClick={handleUndo}
                          disabled={history.past.length === 0}
                          aria-label="Undo"
                          className="px-1.5 py-0.5 border border-[#B8B8B4] font-mono text-[10px] disabled:opacity-35"
                        >
                          ↶
                        </button>
                        <button
                          type="button"
                          onClick={handleRedo}
                          disabled={history.future.length === 0}
                          aria-label="Redo"
                          className="px-1.5 py-0.5 border border-[#B8B8B4] font-mono text-[10px] disabled:opacity-35"
                        >
                          ↷
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {TOOLS.map((tool) => {
                        const active = activeTool === tool.id;
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => setActiveTool(tool.id)}
                            title={tool.hint}
                            className={`px-2 py-1.5 text-left font-mono text-[10px] uppercase tracking-wider border transition-colors flex items-center justify-between gap-1 ${
                              active
                                ? "bg-[#171717] text-[#FFFFFF] border-[#171717]"
                                : "bg-[#F1F0EC] text-[#171717] border-[#B8B8B4] hover:border-[#171717] hover:bg-[#FFFFFF]"
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <ToolVectorIcon tool={tool.id} />
                              <span className="truncate">{tool.label}</span>
                            </span>
                            <span
                              className={`text-[8px] px-1 border shrink-0 ${
                                active
                                  ? "border-[#FFFFFF]/30 text-[#F04B1D]"
                                  : "border-[#B8B8B4] text-[#757570]"
                              }`}
                            >
                              {tool.keyHint}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Grid Snap */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E4E2DC]">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#52524E]">
                      GRID SNAP
                    </span>
                    <div className="flex border border-[#B8B8B4]">
                      {[0.1, 0.25, 0.5, 1.0].map((snap) => (
                        <button
                          key={snap}
                          type="button"
                          onClick={() =>
                            mutateProject(
                              (p) => ({ ...p, gridSnap: snap }),
                              "grid-snap"
                            )
                          }
                          className={`px-1.5 py-0.5 font-mono text-[10px] ${
                            project.gridSnap === snap
                              ? "bg-[#F04B1D] text-white"
                              : "bg-white text-[#171717] hover:bg-[#F1F0EC]"
                          }`}
                        >
                          {snap}m
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Blueprint Image Underlay */}
                  <div className="pt-2 border-t border-[#E4E2DC] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[#757570]">
                        PLAN UNDERLAY
                      </span>
                      <button
                        type="button"
                        onClick={() => underlayInputRef.current?.click()}
                        className="font-mono text-[10px] uppercase text-[#F04B1D] hover:underline"
                      >
                        {activeFloor.underlay ? "REPLACE" : "+ UPLOAD"}
                      </button>
                      <input
                        ref={underlayInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={handleUnderlayUpload}
                        className="hidden"
                      />
                    </div>
                    {activeFloor.underlay && (
                      <div className="space-y-1.5 bg-[#F1F0EC] p-2 border border-[#B8B8B4]">
                        <div className="flex items-center justify-between">
                          <span className="truncate font-mono text-[10px] text-[#171717] max-w-[130px]">
                            {activeFloor.underlay.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateActiveFloor((f) => ({ ...f, underlay: null }))}
                            className="font-mono text-[10px] text-[#F04B1D]"
                          >
                            CLEAR
                          </button>
                        </div>
                        <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                          Opacity ({Math.round(activeFloor.underlay.opacity * 100)}%)
                          <input
                            type="range"
                            min={0.1}
                            max={1}
                            step={0.05}
                            value={activeFloor.underlay.opacity}
                            onChange={(e) =>
                              updateActiveFloor((f) =>
                                f.underlay
                                  ? {
                                      ...f,
                                      underlay: { ...f.underlay, opacity: Number(e.target.value) },
                                    }
                                  : f
                              )
                            }
                            className="w-full accent-[#F04B1D]"
                          />
                        </label>
                        <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                          Scale ({(activeFloor.underlay.scaleMetersPerPx * 1000).toFixed(1)} mm/px)
                          <input
                            type="range"
                            min={0.005}
                            max={0.08}
                            step={0.001}
                            value={activeFloor.underlay.scaleMetersPerPx}
                            onChange={(e) =>
                              updateActiveFloor((f) =>
                                f.underlay
                                  ? {
                                      ...f,
                                      underlay: {
                                        ...f.underlay,
                                        scaleMetersPerPx: Number(e.target.value),
                                      },
                                    }
                                  : f
                              )
                            }
                            className="w-full accent-[#F04B1D]"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* 3D Display Stack Mode */}
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-widest text-[#757570] mb-1.5">
                      3D FLOOR DISPLAY
                    </p>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: "stacked", label: "ALL" },
                          { id: "active", label: "ACTIVE" },
                          { id: "exploded", label: "SPLIT" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setView3DMode(m.id)}
                          className={`py-1 font-mono text-[10px] uppercase border ${
                            view3DMode === m.id
                              ? "bg-[#171717] text-white border-[#171717]"
                              : "bg-[#F1F0EC] text-[#171717] border-[#B8B8B4]"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Camera Elevation Presets */}
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-widest text-[#757570] mb-1.5">
                      ELEVATION ANGLE
                    </p>
                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { label: "LOW", deg: 15 },
                        { label: "ISO", deg: 35 },
                        { label: "HIGH", deg: 60 },
                        { label: "TOP", deg: 85 },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => viewport3DRef.current?.setElevationDeg(p.deg)}
                          className="py-1 font-mono text-[10px] bg-[#F1F0EC] border border-[#B8B8B4] hover:border-[#171717]"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Studio Lighting & Laptop Performance Mode */}
                  <div className="pt-2 border-t border-[#E4E2DC] space-y-2">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-widest text-[#757570] mb-1.5">
                        LIGHTING MOOD
                      </p>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: "daylight", label: "DAY" },
                            { id: "golden", label: "SUN" },
                            { id: "technical", label: "TECH" },
                          ] as const
                        ).map((l) => (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => setLightingPreset(l.id)}
                            className={`py-1 font-mono text-[9px] uppercase border ${
                              lightingPreset === l.id
                                ? "bg-[#171717] text-white border-[#171717]"
                                : "bg-[#F1F0EC] text-[#171717] border-[#B8B8B4]"
                            }`}
                          >
                            {l.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9px] uppercase tracking-wider text-[#52524E]">
                        RENDER MODE
                      </span>
                      <div className="flex border border-[#B8B8B4]">
                        <button
                          type="button"
                          onClick={() => setPerformanceMode(false)}
                          className={`px-2 py-0.5 font-mono text-[9px] uppercase ${
                            !performanceMode
                              ? "bg-[#171717] text-white"
                              : "bg-white text-[#171717]"
                          }`}
                        >
                          STUDIO
                        </button>
                        <button
                          type="button"
                          onClick={() => setPerformanceMode(true)}
                          className={`px-2 py-0.5 font-mono text-[9px] uppercase ${
                            performanceMode
                              ? "bg-[#F04B1D] text-white"
                              : "bg-white text-[#171717]"
                          }`}
                        >
                          PERF
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Roof Cutaway Toggle */}
                  <label className="flex items-center justify-between pt-2 border-t border-[#E4E2DC] cursor-pointer">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#171717]">
                      TOP ROOF CAP
                    </span>
                    <input
                      type="checkbox"
                      checked={showRoofCap}
                      onChange={(e) => setShowRoofCap(e.target.checked)}
                      className="accent-[#F04B1D]"
                    />
                  </label>
                </>
              )}

              {/* Multi-Floor Stack Switcher */}
              <div className="pt-2 border-t border-[#E4E2DC] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-[#757570]">
                    FLOORS ({sortedFloors.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleAddFloor}
                    className="font-mono text-[10px] uppercase text-[#F04B1D] hover:underline"
                  >
                    + ADD FLOOR
                  </button>
                </div>
                <div className="space-y-1">
                  {[...sortedFloors].reverse().map((fl) => {
                    const isActive = fl.id === activeFloor.id;
                    return (
                      <button
                        key={fl.id}
                        type="button"
                        onClick={() => {
                          mutateProject(
                            (p) => ({ ...p, activeFloorId: fl.id }),
                            undefined,
                            false
                          );
                          setSelected(null);
                        }}
                        className={`w-full px-2.5 py-1.5 text-left font-mono text-[10px] uppercase tracking-wider border flex items-center justify-between ${
                          isActive
                            ? "bg-[#171717] text-[#FFFFFF] border-[#171717]"
                            : "bg-[#F1F0EC] text-[#171717] border-[#B8B8B4] hover:border-[#171717]"
                        }`}
                      >
                        <span className="truncate">{fl.name}</span>
                        <span className="text-[9px] opacity-75">{fl.wallHeight.toFixed(1)}m</span>
                      </button>
                    );
                  })}
                </div>
                {viewportMode === "2d" && belowFloor && (
                  <label className="flex items-center justify-between pt-1 cursor-pointer">
                    <span className="font-mono text-[10px] uppercase text-[#52524E]">
                      GHOST FLOOR BELOW
                    </span>
                    <input
                      type="checkbox"
                      checked={showBelowGhost}
                      onChange={(e) => setShowBelowGhost(e.target.checked)}
                      className="accent-[#F04B1D]"
                    />
                  </label>
                )}
              </div>
            </div>
          )}
        </aside>

        {/* Floating Right Inspector & Telemetry Panel */}
        <aside
          className={`${
            mobileInspectorOpen
              ? "flex z-30 w-[calc(100%-2rem)] sm:w-72 shadow-xl"
              : "hidden md:flex z-20 w-72 shadow-sm"
          } absolute top-4 right-4 max-h-[calc(100%-5.5rem)] flex-col border border-[#171717] bg-[#FFFFFF]/95 backdrop-blur-sm`}
        >
          <div className="flex items-center justify-between px-3 py-2 border-b border-[#B8B8B4] bg-[#F1F0EC]">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#171717]">
              INSPECTOR & METRICS
            </span>
            <button
              type="button"
              onClick={() => setInspectorOpen((v) => !v)}
              className="font-mono text-[10px] uppercase text-[#52524E] hover:text-[#171717]"
            >
              {inspectorOpen ? "HIDE" : "SHOW"}
            </button>
          </div>

          {inspectorOpen && (
            <div className="overflow-y-auto p-3 space-y-3">
              {/* Live Telemetry */}
              <div className="grid grid-cols-2 gap-1.5">
                <div className="bg-[#F1F0EC] p-2 border border-[#E4E2DC]">
                  <p className="font-mono text-[9px] uppercase text-[#757570]">FLOOR AREA</p>
                  <p className="font-display text-sm font-bold">{computedStats.totalFloorAreaM2} m²</p>
                </div>
                <div className="bg-[#F1F0EC] p-2 border border-[#E4E2DC]">
                  <p className="font-mono text-[9px] uppercase text-[#757570]">WALLS / OPENS</p>
                  <p className="font-display text-sm font-bold">
                    {computedStats.wallCount} / {computedStats.openingCount}
                  </p>
                </div>
              </div>

              {/* Active Floor Parameters */}
              <div className="pt-2 border-t border-[#E4E2DC] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-[#757570]">
                    ACTIVE LEVEL
                  </span>
                  {project.floors.length > 1 && (
                    <button
                      type="button"
                      onClick={handleRemoveActiveFloor}
                      className="font-mono text-[10px] uppercase text-[#F04B1D] hover:underline"
                    >
                      REMOVE
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  aria-label="Active Level Name"
                  value={activeFloor.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    updateActiveFloor((f) => ({ ...f, name }), `floor-name-${activeFloor.id}`);
                  }}
                  className="w-full border border-[#B8B8B4] bg-white px-2 py-1 font-mono text-[10px] text-[#171717] focus:outline-none focus:border-[#F04B1D]"
                />
                <label className="block font-mono text-[10px] uppercase text-[#52524E]">
                  Wall Height ({activeFloor.wallHeight.toFixed(2)}m)
                  <input
                    type="range"
                    min={2.2}
                    max={5.5}
                    step={0.1}
                    value={activeFloor.wallHeight}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      updateActiveFloor(
                        (f) => ({ ...f, wallHeight: val }),
                        `floor-height-${activeFloor.id}`
                      );
                    }}
                    className="w-full accent-[#F04B1D]"
                  />
                </label>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[9px] uppercase text-[#52524E]">SLAB</span>
                  <div className="flex border border-[#B8B8B4]">
                    {[0.18, 0.24, 0.32].map((thick) => (
                      <button
                        key={thick}
                        type="button"
                        onClick={() =>
                          updateActiveFloor((f) => ({ ...f, slabThickness: thick }))
                        }
                        className={`px-1.5 py-0.5 font-mono text-[9px] ${
                          Math.abs(activeFloor.slabThickness - thick) < 0.01
                            ? "bg-[#171717] text-white"
                            : "bg-white text-[#171717] hover:bg-[#F1F0EC]"
                        }`}
                      >
                        {thick.toFixed(2)}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Selected Element Editor */}
              {selectedRoom && (
                <div className="pt-2 border-t border-[#171717] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold uppercase text-[#F04B1D]">
                      SELECTED ROOM · {(selectedRoom.width * selectedRoom.depth).toFixed(1)}m²
                    </span>
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      className="font-mono text-[10px] uppercase text-[#171717] hover:text-[#F04B1D]"
                    >
                      DELETE
                    </button>
                  </div>
                  <input
                    type="text"
                    aria-label="Room Name"
                    value={selectedRoom.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateActiveFloor(
                        (f) => ({
                          ...f,
                          rooms: f.rooms.map((r) =>
                            r.id === selectedRoom.id ? { ...r, name: val } : r
                          ),
                        }),
                        `room-name-${selectedRoom.id}`
                      );
                    }}
                    className="w-full border border-[#B8B8B4] px-2 py-1 text-xs focus:outline-none focus:border-[#F04B1D]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="font-mono text-[9px] uppercase text-[#52524E]">
                      Width (m)
                      <input
                        type="number"
                        min={0.8}
                        max={30}
                        step={0.25}
                        value={selectedRoom.width}
                        onChange={(e) => {
                          const nextW = Math.max(0.8, Number(e.target.value) || 0.8);
                          updateActiveFloor(
                            (f) =>
                              resizeRoomConsistent(f, selectedRoom.id, {
                                x: selectedRoom.x,
                                z: selectedRoom.z,
                                width: nextW,
                                depth: selectedRoom.depth,
                              }),
                            `room-w-${selectedRoom.id}`
                          );
                        }}
                        className="mt-0.5 w-full border border-[#B8B8B4] px-2 py-1 font-mono text-xs focus:outline-none focus:border-[#F04B1D]"
                      />
                    </label>
                    <label className="font-mono text-[9px] uppercase text-[#52524E]">
                      Depth (m)
                      <input
                        type="number"
                        min={0.8}
                        max={30}
                        step={0.25}
                        value={selectedRoom.depth}
                        onChange={(e) => {
                          const nextD = Math.max(0.8, Number(e.target.value) || 0.8);
                          updateActiveFloor(
                            (f) =>
                              resizeRoomConsistent(f, selectedRoom.id, {
                                x: selectedRoom.x,
                                z: selectedRoom.z,
                                width: selectedRoom.width,
                                depth: nextD,
                              }),
                            `room-d-${selectedRoom.id}`
                          );
                        }}
                        className="mt-0.5 w-full border border-[#B8B8B4] px-2 py-1 font-mono text-xs focus:outline-none focus:border-[#F04B1D]"
                      />
                    </label>
                  </div>
                  <div>
                    <span className="block font-mono text-[9px] uppercase text-[#52524E] mb-1">
                      Surface Material
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {ROOM_MATERIAL_SWATCHES.map((mat) => {
                        const isMat = selectedRoom.material === mat.id;
                        return (
                          <button
                            key={mat.id}
                            type="button"
                            onClick={() =>
                              updateActiveFloor((f) => ({
                                ...f,
                                rooms: f.rooms.map((r) =>
                                  r.id === selectedRoom.id ? { ...r, material: mat.id } : r
                                ),
                              }))
                            }
                            className={`flex items-center gap-1.5 px-2 py-1 border font-mono text-[9px] uppercase transition-colors ${
                              isMat
                                ? "border-[#F04B1D] bg-[#171717] text-[#FFFFFF]"
                                : "border-[#B8B8B4] bg-[#FFFFFF] text-[#171717] hover:border-[#171717]"
                            }`}
                          >
                            <span
                              className={`inline-block w-2.5 h-2.5 border border-[#171717]/30 shrink-0 ${mat.swatchStyle}`}
                            />
                            <span className="truncate">{mat.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {selectedWall && (
                <div className="pt-2 border-t border-[#171717] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold uppercase text-[#F04B1D]">
                      SELECTED WALL
                    </span>
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      className="font-mono text-[10px] uppercase text-[#171717] hover:text-[#F04B1D]"
                    >
                      DELETE
                    </button>
                  </div>
                  <p className="font-mono text-[10px] text-[#52524E]">
                    Length:{" "}
                    {Math.hypot(
                      selectedWall.x2 - selectedWall.x1,
                      selectedWall.z2 - selectedWall.z1
                    ).toFixed(2)}
                    m · Openings: {selectedWall.openings.length}
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { label: "0.12m INT", value: 0.12 },
                      { label: "0.22m EXT", value: 0.22 },
                      { label: "0.30m STR", value: 0.3 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          updateActiveFloor((f) => ({
                            ...f,
                            walls: f.walls.map((w) =>
                              w.id === selectedWall.id ? { ...w, thickness: preset.value } : w
                            ),
                          }))
                        }
                        className={`py-1 font-mono text-[9px] border ${
                          Math.abs(selectedWall.thickness - preset.value) < 0.015
                            ? "bg-[#171717] text-white border-[#171717]"
                            : "bg-[#F1F0EC] text-[#171717] border-[#B8B8B4]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                    Thickness ({selectedWall.thickness.toFixed(2)}m)
                    <input
                      type="range"
                      min={0.1}
                      max={0.5}
                      step={0.02}
                      value={selectedWall.thickness}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateActiveFloor(
                          (f) => ({
                            ...f,
                            walls: f.walls.map((w) =>
                              w.id === selectedWall.id ? { ...w, thickness: val } : w
                            ),
                          }),
                          `wall-thick-${selectedWall.id}`
                        );
                      }}
                      className="w-full accent-[#F04B1D]"
                    />
                  </label>
                  <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                    Height Override ({(selectedWall.height ?? activeFloor.wallHeight).toFixed(2)}m)
                    <input
                      type="range"
                      min={1.0}
                      max={5.5}
                      step={0.1}
                      value={selectedWall.height ?? activeFloor.wallHeight}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateActiveFloor(
                          (f) => ({
                            ...f,
                            walls: f.walls.map((w) =>
                              w.id === selectedWall.id
                                ? clampWallOpenings({ ...w, height: val })
                                : w
                            ),
                          }),
                          `wall-height-${selectedWall.id}`
                        );
                      }}
                      className="w-full accent-[#F04B1D]"
                    />
                  </label>
                </div>
              )}

              {selectedOpening && selected?.kind === "opening" && (
                <div className="pt-2 border-t border-[#171717] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold uppercase text-[#F04B1D]">
                      {selectedOpening.type.toUpperCase()} OPENING
                    </span>
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      className="font-mono text-[10px] uppercase text-[#171717] hover:text-[#F04B1D]"
                    >
                      DELETE
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveFloor((f) => ({
                        ...f,
                        walls: f.walls.map((w) =>
                          w.id === selected.wallId
                            ? {
                                ...w,
                                openings: w.openings.map((o) =>
                                  o.id === selectedOpening.id
                                    ? clampOpeningDimensions(
                                        {
                                          ...o,
                                          type: o.type === "door" ? "window" : "door",
                                          sillHeight: o.type === "door" ? 0.85 : 0,
                                          height: o.type === "door" ? 1.4 : 2.15,
                                        },
                                        selectedOpeningHostLen,
                                        selectedOpeningHostH
                                      )
                                    : o
                                ),
                              }
                            : w
                        ),
                      }))
                    }
                    className="w-full py-1 border border-[#171717] bg-[#F1F0EC] font-mono text-[9px] uppercase hover:bg-[#171717] hover:text-white transition-colors"
                  >
                    SWITCH TO {selectedOpening.type === "door" ? "WINDOW" : "DOOR"}
                  </button>
                  <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                    Width ({selectedOpening.width.toFixed(2)}m)
                    <input
                      type="range"
                      min={0.6}
                      max={Math.max(0.8, Math.min(5.0, selectedOpeningHostLen - 0.16))}
                      step={0.1}
                      value={selectedOpening.width}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateActiveFloor(
                          (f) => ({
                            ...f,
                            walls: f.walls.map((w) =>
                              w.id === selected.wallId
                                ? {
                                    ...w,
                                    openings: w.openings.map((o) =>
                                      o.id === selectedOpening.id
                                        ? clampOpeningDimensions(
                                            { ...o, width: val },
                                            selectedOpeningHostLen,
                                            selectedOpeningHostH
                                          )
                                        : o
                                    ),
                                  }
                                : w
                            ),
                          }),
                          `op-w-${selectedOpening.id}`
                        );
                      }}
                      className="w-full accent-[#F04B1D]"
                    />
                  </label>
                  <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                    Height ({selectedOpening.height.toFixed(2)}m)
                    <input
                      type="range"
                      min={0.6}
                      max={Math.max(
                        0.8,
                        selectedOpeningHostH - selectedOpening.sillHeight - 0.06
                      )}
                      step={0.05}
                      value={selectedOpening.height}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateActiveFloor(
                          (f) => ({
                            ...f,
                            walls: f.walls.map((w) =>
                              w.id === selected.wallId
                                ? {
                                    ...w,
                                    openings: w.openings.map((o) =>
                                      o.id === selectedOpening.id
                                        ? clampOpeningDimensions(
                                            { ...o, height: val },
                                            selectedOpeningHostLen,
                                            selectedOpeningHostH
                                          )
                                        : o
                                    ),
                                  }
                                : w
                            ),
                          }),
                          `op-h-${selectedOpening.id}`
                        );
                      }}
                      className="w-full accent-[#F04B1D]"
                    />
                  </label>
                  {selectedOpening.type === "window" && (
                    <label className="block font-mono text-[9px] uppercase text-[#52524E]">
                      Sill Height ({selectedOpening.sillHeight.toFixed(2)}m)
                      <input
                        type="range"
                        min={0.2}
                        max={Math.max(
                          0.3,
                          selectedOpeningHostH - selectedOpening.height - 0.08
                        )}
                        step={0.05}
                        value={selectedOpening.sillHeight}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          updateActiveFloor(
                            (f) => ({
                              ...f,
                              walls: f.walls.map((w) =>
                                w.id === selected.wallId
                                  ? {
                                      ...w,
                                      openings: w.openings.map((o) =>
                                        o.id === selectedOpening.id
                                          ? clampOpeningDimensions(
                                              { ...o, sillHeight: val },
                                              selectedOpeningHostLen,
                                              selectedOpeningHostH
                                            )
                                          : o
                                      ),
                                    }
                                  : w
                              ),
                            }),
                            `op-sill-${selectedOpening.id}`
                          );
                        }}
                        className="w-full accent-[#F04B1D]"
                      />
                    </label>
                  )}
                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    <span className="font-mono text-[9px] uppercase text-[#52524E]">
                      POSITION ({selectedOpening.offset.toFixed(2)}m)
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveFloor((f) => ({
                            ...f,
                            walls: f.walls.map((w) =>
                              w.id === selected.wallId
                                ? repositionOpeningAlongWall(
                                    w,
                                    selectedOpening.id,
                                    selectedOpening.offset - 0.25
                                  )
                                : w
                            ),
                          }))
                        }
                        className="px-1.5 py-0.5 border border-[#171717] bg-white font-mono text-[9px] hover:bg-[#171717] hover:text-white"
                      >
                        −0.25M
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveFloor((f) => ({
                            ...f,
                            walls: f.walls.map((w) =>
                              w.id === selected.wallId
                                ? repositionOpeningAlongWall(
                                    w,
                                    selectedOpening.id,
                                    selectedOpening.offset + 0.25
                                  )
                                : w
                            ),
                          }))
                        }
                        className="px-1.5 py-0.5 border border-[#171717] bg-white font-mono text-[9px] hover:bg-[#171717] hover:text-white"
                      >
                        +0.25M
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {selectedStair && (
                <div className="pt-2 border-t border-[#171717] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold uppercase text-[#F04B1D]">
                      STAIR VOID
                    </span>
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      className="font-mono text-[10px] uppercase text-[#171717] hover:text-[#F04B1D]"
                    >
                      DELETE
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="font-mono text-[9px] uppercase text-[#52524E]">
                      Width (m)
                      <input
                        type="number"
                        min={1}
                        max={12}
                        step={0.25}
                        value={selectedStair.width}
                        onChange={(e) => {
                          const val = Math.max(1, Number(e.target.value) || 1);
                          updateActiveFloor(
                            (f) => ({
                              ...f,
                              stairVoids: f.stairVoids.map((s) =>
                                s.id === selectedStair.id ? { ...s, width: val } : s
                              ),
                            }),
                            `stair-w-${selectedStair.id}`
                          );
                        }}
                        className="mt-0.5 w-full border border-[#B8B8B4] px-2 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="font-mono text-[9px] uppercase text-[#52524E]">
                      Depth (m)
                      <input
                        type="number"
                        min={1}
                        max={12}
                        step={0.25}
                        value={selectedStair.depth}
                        onChange={(e) => {
                          const val = Math.max(1, Number(e.target.value) || 1);
                          updateActiveFloor(
                            (f) => ({
                              ...f,
                              stairVoids: f.stairVoids.map((s) =>
                                s.id === selectedStair.id ? { ...s, depth: val } : s
                              ),
                            }),
                            `stair-d-${selectedStair.id}`
                          );
                        }}
                        className="mt-0.5 w-full border border-[#B8B8B4] px-2 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Compact Shortcuts Guide */}
              <div className="pt-2 border-t border-[#E4E2DC]">
                <button
                  type="button"
                  onClick={() => setShortcutsOpen((v) => !v)}
                  className="w-full flex items-center justify-between font-mono text-[9px] uppercase tracking-wider text-[#757570] hover:text-[#171717]"
                >
                  <span>KEYBOARD SHORTCUTS</span>
                  <span>{shortcutsOpen ? "−" : "+"}</span>
                </button>
                {shortcutsOpen && (
                  <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1 bg-[#F1F0EC] p-2 border border-[#E4E2DC] font-mono text-[9px] text-[#52524E]">
                    <span>V · SELECT</span>
                    <span>W · WALL</span>
                    <span>R · ROOM</span>
                    <span>D · DOOR</span>
                    <span>N · WINDOW</span>
                    <span>S · STAIR</span>
                    <span>CTRL+Z · UNDO</span>
                    <span>DEL · REMOVE</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      <RecognitionWizardPanel
        isOpen={recognitionOpen}
        existingProjectHasGeometry={existingProjectHasGeometry}
        activeFloorName={activeFloor.name}
        onClose={() => setRecognitionOpen(false)}
        onApproveCommit={handleApproveRecognition}
      />
    </div>
  );
}
