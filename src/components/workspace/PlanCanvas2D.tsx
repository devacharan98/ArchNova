"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ArchFloor,
  ArchOpening,
  ArchRoom,
  ArchStairVoid,
  ArchWall,
  EditorTool,
  SelectedElement,
} from "@/lib/archnova/types";
import { createId, createRoomRect } from "@/lib/archnova/templates";
import {
  moveWallEndpointConsistent,
  repositionOpeningAlongWall,
  resizeRoomConsistent,
} from "@/lib/archnova/editorHistory";

export interface PlanCanvas2DProps {
  floor: ArchFloor;
  belowFloor: ArchFloor | null;
  gridSnap: number;
  activeTool: EditorTool;
  selected: SelectedElement;
  showBelowGhost: boolean;
  onSelect: (sel: SelectedElement) => void;
  onBeforeDrag?: () => void;
  onUpdateFloor: (updater: (prev: ArchFloor) => ArchFloor, recordHistory?: boolean) => void;
}

interface WorldPoint {
  x: number;
  z: number;
}

function snapValue(v: number, step: number): number {
  return Math.round(v / step) * step;
}

function projectPointOnSegment(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): { dist: number; offsetAlong: number; projX: number; projZ: number; length: number } {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  const len = Math.sqrt(lenSq);
  if (len < 0.001) {
    return { dist: Math.hypot(px - x1, pz - z1), offsetAlong: 0, projX: x1, projZ: z1, length: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  const projX = x1 + t * dx;
  const projZ = z1 + t * dz;
  return {
    dist: Math.hypot(px - projX, pz - projZ),
    offsetAlong: t * len,
    projX,
    projZ,
    length: len,
  };
}

export function PlanCanvas2D({
  floor,
  belowFloor,
  gridSnap,
  activeTool,
  selected,
  showBelowGhost,
  onSelect,
  onBeforeDrag,
  onUpdateFloor,
}: PlanCanvas2DProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [pxPerMeter, setPxPerMeter] = useState(42);
  const [pan, setPan] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
  const [cursorWorld, setCursorWorld] = useState<WorldPoint | null>(null);
  const [draftStart, setDraftStart] = useState<WorldPoint | null>(null);
  const [magSnapPoint, setMagSnapPoint] = useState<WorldPoint | null>(null);

  const [dragState, setDragState] = useState<
    | { kind: "pan"; startClientX: number; startClientY: number; startPanX: number; startPanZ: number }
    | { kind: "endpoint"; wallId: string; end: "start" | "end" }
    | { kind: "room"; roomId: string; grabOffsetX: number; grabOffsetZ: number }
    | {
        kind: "room-resize";
        roomId: string;
        corner: "nw" | "ne" | "sw" | "se";
        anchorX: number;
        anchorZ: number;
      }
    | { kind: "opening"; wallId: string; openingId: string }
    | { kind: "stair"; stairId: string; grabOffsetX: number; grabOffsetZ: number }
    | null
  >(null);

  const vertexPool = useMemo(() => {
    const pts: WorldPoint[] = [];
    for (const w of floor.walls) {
      pts.push({ x: w.x1, z: w.z1 }, { x: w.x2, z: w.z2 });
    }
    if (showBelowGhost && belowFloor) {
      for (const w of belowFloor.walls) {
        pts.push({ x: w.x1, z: w.z1 }, { x: w.x2, z: w.z2 });
      }
    }
    return pts;
  }, [floor.walls, belowFloor, showBelowGhost]);

  const snapWorldPoint = useCallback(
    (rawX: number, rawZ: number, bypassSnap = false): { pt: WorldPoint; magnetic: WorldPoint | null } => {
      if (bypassSnap) {
        return {
          pt: { x: Math.round(rawX * 100) / 100, z: Math.round(rawZ * 100) / 100 },
          magnetic: null,
        };
      }
      // Magnetic corner endpoint snapping takes priority within 0.32m
      let bestVertex: WorldPoint | null = null;
      let bestDist = 0.32;
      for (const v of vertexPool) {
        const d = Math.hypot(v.x - rawX, v.z - rawZ);
        if (d < bestDist) {
          bestDist = d;
          bestVertex = v;
        }
      }
      if (bestVertex) {
        return { pt: { x: bestVertex.x, z: bestVertex.z }, magnetic: bestVertex };
      }
      return {
        pt: { x: snapValue(rawX, gridSnap), z: snapValue(rawZ, gridSnap) },
        magnetic: null,
      };
    },
    [vertexPool, gridSnap]
  );

  const clientToWorld = useCallback(
    (clientX: number, clientY: number, snap = false, bypassSnap = false): WorldPoint => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, z: 0 };
      const rect = svg.getBoundingClientRect();
      const cx = rect.width / 2 + pan.x;
      const cy = rect.height / 2 + pan.z;
      const rawX = (clientX - rect.left - cx) / pxPerMeter;
      const rawZ = (clientY - rect.top - cy) / pxPerMeter;
      if (!snap) return { x: rawX, z: rawZ };
      return snapWorldPoint(rawX, rawZ, bypassSnap).pt;
    },
    [pan, pxPerMeter, snapWorldPoint]
  );

  // Nearest wall candidate when placing doors or windows
  const hoveredOpeningPreview = useMemo(() => {
    if ((activeTool !== "door" && activeTool !== "window") || !cursorWorld) return null;
    let best: { wall: ArchWall; offsetAlong: number; projX: number; projZ: number; dist: number; length: number } | null =
      null;
    for (const wall of floor.walls) {
      const hit = projectPointOnSegment(cursorWorld.x, cursorWorld.z, wall.x1, wall.z1, wall.x2, wall.z2);
      if (hit.length >= 0.8 && hit.dist < 0.75 && (!best || hit.dist < best.dist)) {
        best = { wall, ...hit };
      }
    }
    return best;
  }, [activeTool, cursorWorld, floor.walls]);

  const handleFitView = () => {
    setPan({ x: 0, z: 0 });
    setPxPerMeter(42);
  };

  // Non-passive native wheel listener avoids browser passive-event console errors
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      setPxPerMeter((prev) => Math.min(96, Math.max(18, Math.round(prev * factor * 10) / 10)));
    };
    svgEl.addEventListener("wheel", onNativeWheel, { passive: false });
    return () => svgEl.removeEventListener("wheel", onNativeWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    // Middle click or Shift+click pans canvas
    if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragState({
        kind: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: pan.x,
        startPanZ: pan.z,
      });
      return;
    }

    if (e.button === 2) {
      setDraftStart(null);
      return;
    }
    if (e.button !== 0) return;

    const pt = clientToWorld(e.clientX, e.clientY, true, e.altKey);

    if (activeTool === "wall") {
      if (!draftStart) {
        setDraftStart(pt);
      } else {
        const len = Math.hypot(pt.x - draftStart.x, pt.z - draftStart.z);
        if (len >= 0.25) {
          const newWall: ArchWall = {
            id: createId("wall"),
            x1: draftStart.x,
            z1: draftStart.z,
            x2: pt.x,
            z2: pt.z,
            thickness: 0.22,
            openings: [],
          };
          onUpdateFloor((prev) => ({ ...prev, walls: [...prev.walls, newWall] }));
          onSelect({ kind: "wall", id: newWall.id });
        }
        setDraftStart(null);
      }
      return;
    }

    if (activeTool === "room") {
      if (!draftStart) {
        setDraftStart(pt);
      } else {
        const rx = Math.min(draftStart.x, pt.x);
        const rz = Math.min(draftStart.z, pt.z);
        const rw = Math.abs(pt.x - draftStart.x);
        const rd = Math.abs(pt.z - draftStart.z);
        if (rw >= 0.8 && rd >= 0.8) {
          const { room, walls } = createRoomRect(
            `Space ${floor.rooms.length + 1}`,
            rx,
            rz,
            rw,
            rd
          );
          onUpdateFloor((prev) => ({
            ...prev,
            rooms: [...prev.rooms, room],
            walls: [...prev.walls, ...walls],
          }));
          onSelect({ kind: "room", id: room.id });
        }
        setDraftStart(null);
      }
      return;
    }

    if (activeTool === "stair") {
      if (!draftStart) {
        setDraftStart(pt);
      } else {
        const sx = Math.min(draftStart.x, pt.x);
        const sz = Math.min(draftStart.z, pt.z);
        const sw = Math.abs(pt.x - draftStart.x);
        const sd = Math.abs(pt.z - draftStart.z);
        if (sw >= 1.0 && sd >= 1.0) {
          const stair: ArchStairVoid = {
            id: createId("stair"),
            label: "Stair Void",
            x: sx,
            z: sz,
            width: sw,
            depth: sd,
          };
          onUpdateFloor((prev) => ({ ...prev, stairVoids: [...prev.stairVoids, stair] }));
          onSelect({ kind: "stair", id: stair.id });
        }
        setDraftStart(null);
      }
      return;
    }

    if (activeTool === "door" || activeTool === "window") {
      if (hoveredOpeningPreview) {
        const opWidth = activeTool === "door" ? 1.1 : 1.6;
        const safeOffset = Math.max(
          opWidth / 2 + 0.1,
          Math.min(hoveredOpeningPreview.length - opWidth / 2 - 0.1, hoveredOpeningPreview.offsetAlong)
        );
        const opening: ArchOpening = {
          id: createId("op"),
          type: activeTool,
          offset: Math.round(safeOffset * 20) / 20,
          width: Math.min(opWidth, hoveredOpeningPreview.length - 0.2),
          sillHeight: activeTool === "door" ? 0 : 0.8,
          height: activeTool === "door" ? 2.2 : 1.45,
        };
        const wallId = hoveredOpeningPreview.wall.id;
        onUpdateFloor((prev) => ({
          ...prev,
          walls: prev.walls.map((w) =>
            w.id === wallId ? { ...w, openings: [...w.openings, opening] } : w
          ),
        }));
        onSelect({ kind: "opening", wallId, id: opening.id });
      }
      return;
    }

    // Select mode: click empty background clears selection
    if (e.target === svgRef.current) {
      onSelect(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragState?.kind === "pan") {
      const dx = e.clientX - dragState.startClientX;
      const dy = e.clientY - dragState.startClientY;
      setPan({ x: dragState.startPanX + dx, z: dragState.startPanZ + dy });
      return;
    }

    const unsnapped = clientToWorld(e.clientX, e.clientY, false);
    const { pt: snapped, magnetic } = snapWorldPoint(unsnapped.x, unsnapped.z, e.altKey);
    setCursorWorld(unsnapped);
    setMagSnapPoint(magnetic);

    if (dragState?.kind === "endpoint") {
      onUpdateFloor(
        (prev) => ({
          ...prev,
          walls: moveWallEndpointConsistent(
            prev.walls,
            dragState.wallId,
            dragState.end,
            snapped.x,
            snapped.z,
            !e.altKey
          ),
        }),
        false
      );
      return;
    }

    if (dragState?.kind === "room") {
      const nx = snapValue(unsnapped.x - dragState.grabOffsetX, gridSnap);
      const nz = snapValue(unsnapped.z - dragState.grabOffsetZ, gridSnap);
      onUpdateFloor(
        (prev) => {
          const rm = prev.rooms.find((r) => r.id === dragState.roomId);
          if (!rm) return prev;
          return resizeRoomConsistent(
            prev,
            dragState.roomId,
            { x: nx, z: nz, width: rm.width, depth: rm.depth },
            !e.altKey
          );
        },
        false
      );
      return;
    }

    if (dragState?.kind === "room-resize") {
      const { roomId, anchorX, anchorZ, corner } = dragState;
      const x1 = corner === "nw" || corner === "sw" ? Math.min(snapped.x, anchorX - 0.8) : anchorX;
      const x2 = corner === "ne" || corner === "se" ? Math.max(snapped.x, anchorX + 0.8) : anchorX;
      const z1 = corner === "nw" || corner === "ne" ? Math.min(snapped.z, anchorZ - 0.8) : anchorZ;
      const z2 = corner === "sw" || corner === "se" ? Math.max(snapped.z, anchorZ + 0.8) : anchorZ;
      onUpdateFloor(
        (prev) =>
          resizeRoomConsistent(
            prev,
            roomId,
            {
              x: x1,
              z: z1,
              width: Math.max(0.8, x2 - x1),
              depth: Math.max(0.8, z2 - z1),
            },
            !e.altKey
          ),
        false
      );
      return;
    }

    if (dragState?.kind === "opening") {
      onUpdateFloor((prev) => {
        const hostWall = prev.walls.find((w) => w.id === dragState.wallId);
        if (!hostWall) return prev;
        const proj = projectPointOnSegment(
          unsnapped.x,
          unsnapped.z,
          hostWall.x1,
          hostWall.z1,
          hostWall.x2,
          hostWall.z2
        );
        return {
          ...prev,
          walls: prev.walls.map((w) =>
            w.id === dragState.wallId
              ? repositionOpeningAlongWall(w, dragState.openingId, proj.offsetAlong)
              : w
          ),
        };
      }, false);
      return;
    }

    if (dragState?.kind === "stair") {
      const nx = snapValue(unsnapped.x - dragState.grabOffsetX, gridSnap);
      const nz = snapValue(unsnapped.z - dragState.grabOffsetZ, gridSnap);
      onUpdateFloor(
        (prev) => ({
          ...prev,
          stairVoids: prev.stairVoids.map((s) =>
            s.id === dragState.stairId ? { ...s, x: nx, z: nz } : s
          ),
        }),
        false
      );
    }
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  // SVG center transform uses CSS/SVG coordinates relative to center
  const worldToScreenGroup = `translate(${pan.x}, ${pan.z}) scale(${pxPerMeter})`;
  const snappedCursor = cursorWorld
    ? snapWorldPoint(cursorWorld.x, cursorWorld.z, false).pt
    : null;

  const gridLines: number[] = [];
  for (let m = -24; m <= 24; m += 1) {
    gridLines.push(m);
  }

  const selectedRoomObj =
    selected?.kind === "room"
      ? floor.rooms.find((r) => r.id === selected.id) ?? null
      : null;

  return (
    <div className="relative w-full h-full bg-[#F1F0EC] select-none overflow-hidden">
      <svg
        ref={svgRef}
        className="w-full h-full touch-none cursor-crosshair"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="2D CAD Floor Plan Canvas"
      >
        {/* Center coordinate group via nested SVG centered at 50% 50% */}
        <svg x="50%" y="50%" overflow="visible">
          <g transform={worldToScreenGroup}>
            {/* Uploaded tracing underlay */}
            {floor.underlay && (
              <image
                href={floor.underlay.dataUrl}
                x={floor.underlay.offsetX - (floor.underlay.naturalWidth * floor.underlay.scaleMetersPerPx) / 2}
                y={floor.underlay.offsetZ - (floor.underlay.naturalHeight * floor.underlay.scaleMetersPerPx) / 2}
                width={floor.underlay.naturalWidth * floor.underlay.scaleMetersPerPx}
                height={floor.underlay.naturalHeight * floor.underlay.scaleMetersPerPx}
                opacity={floor.underlay.opacity}
                preserveAspectRatio="none"
                style={{ pointerEvents: "none" }}
              />
            )}

            {/* Metric 1m Architectural Grid */}
            <g style={{ pointerEvents: "none" }}>
              {gridLines.map((m) => (
                <React.Fragment key={`grid_${m}`}>
                  <line
                    x1={-24}
                    y1={m}
                    x2={24}
                    y2={m}
                    stroke={m === 0 ? "#171717" : m % 5 === 0 ? "#B8B8B4" : "#DCDAD4"}
                    strokeWidth={(m === 0 ? 1.5 : 1) / pxPerMeter}
                    strokeOpacity={m === 0 ? 0.35 : 1}
                  />
                  <line
                    x1={m}
                    y1={-24}
                    x2={m}
                    y2={24}
                    stroke={m === 0 ? "#171717" : m % 5 === 0 ? "#B8B8B4" : "#DCDAD4"}
                    strokeWidth={(m === 0 ? 1.5 : 1) / pxPerMeter}
                    strokeOpacity={m === 0 ? 0.35 : 1}
                  />
                </React.Fragment>
              ))}
            </g>

            {/* Ghost underlay of floor below for multi-floor alignment */}
            {showBelowGhost && belowFloor && (
              <g opacity={0.32} style={{ pointerEvents: "none" }}>
                {belowFloor.walls.map((w) => (
                  <line
                    key={`ghost_${w.id}`}
                    x1={w.x1}
                    y1={w.z1}
                    x2={w.x2}
                    y2={w.z2}
                    stroke="#757570"
                    strokeWidth={w.thickness}
                    strokeDasharray={`${0.25} ${0.15}`}
                  />
                ))}
              </g>
            )}

            {/* Room slabs */}
            {floor.rooms.map((room: ArchRoom) => {
              const isSel = selected?.kind === "room" && selected.id === room.id;
              return (
                <g
                  key={room.id}
                  onPointerDown={(e) => {
                    if (activeTool !== "select" || e.button !== 0 || e.shiftKey) return;
                    e.stopPropagation();
                    onBeforeDrag?.();
                    onSelect({ kind: "room", id: room.id });
                    const pt = clientToWorld(e.clientX, e.clientY, false);
                    setDragState({
                      kind: "room",
                      roomId: room.id,
                      grabOffsetX: pt.x - room.x,
                      grabOffsetZ: pt.z - room.z,
                    });
                  }}
                  className={activeTool === "select" ? "cursor-move" : ""}
                >
                  <rect
                    x={room.x}
                    y={room.z}
                    width={room.width}
                    height={room.depth}
                    fill={isSel ? "rgba(240, 75, 29, 0.14)" : "#FFFFFF"}
                    fillOpacity={isSel ? 1 : 0.72}
                    stroke={isSel ? "#F04B1D" : "#B8B8B4"}
                    strokeWidth={(isSel ? 2 : 1) / pxPerMeter}
                  />
                  <text
                    x={room.x + room.width / 2}
                    y={room.z + room.depth / 2 - 0.16}
                    textAnchor="middle"
                    fontSize={12 / pxPerMeter}
                    fontWeight={600}
                    fill="#171717"
                    style={{ pointerEvents: "none" }}
                  >
                    {room.name}
                  </text>
                  <text
                    x={room.x + room.width / 2}
                    y={room.z + room.depth / 2 + 0.26}
                    textAnchor="middle"
                    fontSize={9.5 / pxPerMeter}
                    fontFamily="monospace"
                    fill="#52524E"
                    style={{ pointerEvents: "none" }}
                  >
                    {room.width.toFixed(1)}×{room.depth.toFixed(1)}m · {(room.width * room.depth).toFixed(1)}m²
                  </text>
                </g>
              );
            })}

            {/* Stair Voids */}
            {floor.stairVoids.map((sv: ArchStairVoid) => {
              const isSel = selected?.kind === "stair" && selected.id === sv.id;
              return (
                <g
                  key={sv.id}
                  onPointerDown={(e) => {
                    if (activeTool !== "select" || e.button !== 0 || e.shiftKey) return;
                    e.stopPropagation();
                    onBeforeDrag?.();
                    onSelect({ kind: "stair", id: sv.id });
                    const pt = clientToWorld(e.clientX, e.clientY, false);
                    setDragState({
                      kind: "stair",
                      stairId: sv.id,
                      grabOffsetX: pt.x - sv.x,
                      grabOffsetZ: pt.z - sv.z,
                    });
                  }}
                  className={activeTool === "select" ? "cursor-move" : ""}
                >
                  <rect
                    x={sv.x}
                    y={sv.z}
                    width={sv.width}
                    height={sv.depth}
                    fill="#F1F0EC"
                    stroke={isSel ? "#171717" : "#F04B1D"}
                    strokeWidth={2 / pxPerMeter}
                    strokeDasharray={`${0.18} ${0.12}`}
                  />
                  <line
                    x1={sv.x}
                    y1={sv.z}
                    x2={sv.x + sv.width}
                    y2={sv.z + sv.depth}
                    stroke="#F04B1D"
                    strokeWidth={1 / pxPerMeter}
                  />
                  <line
                    x1={sv.x + sv.width}
                    y1={sv.z}
                    x2={sv.x}
                    y2={sv.z + sv.depth}
                    stroke="#F04B1D"
                    strokeWidth={1 / pxPerMeter}
                  />
                  <text
                    x={sv.x + sv.width / 2}
                    y={sv.z + sv.depth / 2}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={9 / pxPerMeter}
                    fontFamily="monospace"
                    fontWeight={600}
                    fill="#171717"
                    style={{ pointerEvents: "none" }}
                  >
                    STAIR VOID
                  </text>
                </g>
              );
            })}

            {/* Walls + Door/Window Openings + Dimensions */}
            {floor.walls.map((wall: ArchWall) => {
              const isSel = selected?.kind === "wall" && selected.id === wall.id;
              const dx = wall.x2 - wall.x1;
              const dz = wall.z2 - wall.z1;
              const len = Math.hypot(dx, dz);
              const angleDeg = (Math.atan2(dz, dx) * 180) / Math.PI;
              const midX = (wall.x1 + wall.x2) / 2;
              const midZ = (wall.z1 + wall.z2) / 2;
              const nx = len > 0.001 ? -dz / len : 0;
              const nz = len > 0.001 ? dx / len : -1;

              return (
                <g key={wall.id}>
                  {/* Outer architectural wall envelope + lighter structural core infill */}
                  <line
                    x1={wall.x1}
                    y1={wall.z1}
                    x2={wall.x2}
                    y2={wall.z2}
                    stroke={isSel ? "#F04B1D" : "#171717"}
                    strokeWidth={wall.thickness}
                    strokeLinecap="square"
                    onPointerDown={(e) => {
                      if (activeTool !== "select" || e.button !== 0 || e.shiftKey) return;
                      e.stopPropagation();
                      onSelect({ kind: "wall", id: wall.id });
                    }}
                    className={activeTool === "select" ? "cursor-pointer" : ""}
                  />
                  {wall.thickness >= 0.14 && (
                    <line
                      x1={wall.x1}
                      y1={wall.z1}
                      x2={wall.x2}
                      y2={wall.z2}
                      stroke={isSel ? "#FDE7DF" : "#2D2D2A"}
                      strokeWidth={Math.max(0.04, wall.thickness - 0.06)}
                      strokeLinecap="butt"
                      style={{ pointerEvents: "none" }}
                    />
                  )}

                  {/* Openings along wall (click or drag smoothly along wall axis) */}
                  {len > 0.01 &&
                    wall.openings.map((op) => {
                      const t = Math.max(0, Math.min(1, op.offset / len));
                      const cx = wall.x1 + dx * t;
                      const cz = wall.z1 + dz * t;
                      const isOpSel =
                        selected?.kind === "opening" &&
                        selected.wallId === wall.id &&
                        selected.id === op.id;

                      return (
                        <g
                          key={op.id}
                          transform={`translate(${cx}, ${cz}) rotate(${angleDeg})`}
                          onPointerDown={(e) => {
                            if (activeTool !== "select" || e.button !== 0 || e.shiftKey) return;
                            e.stopPropagation();
                            onBeforeDrag?.();
                            onSelect({ kind: "opening", wallId: wall.id, id: op.id });
                            setDragState({
                              kind: "opening",
                              wallId: wall.id,
                              openingId: op.id,
                            });
                          }}
                          className={activeTool === "select" ? "cursor-ew-resize" : ""}
                        >
                          <rect
                            x={-op.width / 2}
                            y={-wall.thickness / 2 - 0.02}
                            width={op.width}
                            height={wall.thickness + 0.04}
                            fill={op.type === "door" ? "#F1F0EC" : "#FFFFFF"}
                            stroke={isOpSel ? "#F04B1D" : "#171717"}
                            strokeWidth={(isOpSel ? 2 : 1.4) / pxPerMeter}
                          />
                          {op.type === "door" ? (
                            <>
                              <line
                                x1={-op.width / 2}
                                y1={wall.thickness / 2}
                                x2={-op.width / 2}
                                y2={wall.thickness / 2 + op.width}
                                stroke="#171717"
                                strokeWidth={1.6 / pxPerMeter}
                              />
                              <path
                                d={`M ${-op.width / 2} ${wall.thickness / 2 + op.width} A ${op.width} ${op.width} 0 0 0 ${op.width / 2} ${wall.thickness / 2}`}
                                fill="none"
                                stroke="#F04B1D"
                                strokeWidth={1.3 / pxPerMeter}
                                strokeDasharray={`${0.1} ${0.07}`}
                              />
                            </>
                          ) : (
                            <>
                              <line
                                x1={-op.width / 2}
                                y1={-0.025}
                                x2={op.width / 2}
                                y2={-0.025}
                                stroke="#F04B1D"
                                strokeWidth={1.25 / pxPerMeter}
                              />
                              <line
                                x1={-op.width / 2}
                                y1={0.025}
                                x2={op.width / 2}
                                y2={0.025}
                                stroke="#F04B1D"
                                strokeWidth={1.25 / pxPerMeter}
                              />
                            </>
                          )}
                        </g>
                      );
                    })}

                  {/* Dimension callout on selected or >=1.5m walls */}
                  {(isSel || len >= 1.5) && (
                    <text
                      x={midX + nx * 0.42}
                      y={midZ + nz * 0.42}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={9 / pxPerMeter}
                      fontFamily="monospace"
                      fill={isSel ? "#F04B1D" : "#52524E"}
                      style={{ pointerEvents: "none" }}
                    >
                      {len.toFixed(2)}m
                    </text>
                  )}

                  {/* Draggable wall endpoints when selected */}
                  {isSel && (
                    <>
                      <circle
                        cx={wall.x1}
                        cy={wall.z1}
                        r={6.5 / pxPerMeter}
                        fill="#FFFFFF"
                        stroke="#F04B1D"
                        strokeWidth={2 / pxPerMeter}
                        className="cursor-grab"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onBeforeDrag?.();
                          setDragState({ kind: "endpoint", wallId: wall.id, end: "start" });
                        }}
                      />
                      <circle
                        cx={wall.x2}
                        cy={wall.z2}
                        r={6.5 / pxPerMeter}
                        fill="#FFFFFF"
                        stroke="#F04B1D"
                        strokeWidth={2 / pxPerMeter}
                        className="cursor-grab"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onBeforeDrag?.();
                          setDragState({ kind: "endpoint", wallId: wall.id, end: "end" });
                        }}
                      />
                    </>
                  )}
                </g>
              );
            })}

            {/* Selected Room Corner Resize Handles (rendered above walls for unobstructed interaction) */}
            {selectedRoomObj && activeTool === "select" && (
              <g>
                {[
                  {
                    corner: "nw" as const,
                    hx: selectedRoomObj.x,
                    hz: selectedRoomObj.z,
                    ax: selectedRoomObj.x + selectedRoomObj.width,
                    az: selectedRoomObj.z + selectedRoomObj.depth,
                    cursor: "cursor-nwse-resize",
                  },
                  {
                    corner: "ne" as const,
                    hx: selectedRoomObj.x + selectedRoomObj.width,
                    hz: selectedRoomObj.z,
                    ax: selectedRoomObj.x,
                    az: selectedRoomObj.z + selectedRoomObj.depth,
                    cursor: "cursor-nesw-resize",
                  },
                  {
                    corner: "sw" as const,
                    hx: selectedRoomObj.x,
                    hz: selectedRoomObj.z + selectedRoomObj.depth,
                    ax: selectedRoomObj.x + selectedRoomObj.width,
                    az: selectedRoomObj.z,
                    cursor: "cursor-nesw-resize",
                  },
                  {
                    corner: "se" as const,
                    hx: selectedRoomObj.x + selectedRoomObj.width,
                    hz: selectedRoomObj.z + selectedRoomObj.depth,
                    ax: selectedRoomObj.x,
                    az: selectedRoomObj.z,
                    cursor: "cursor-nwse-resize",
                  },
                ].map((h) => {
                  const hs = 10 / pxPerMeter;
                  return (
                    <rect
                      key={`overlay_${h.corner}`}
                      x={h.hx - hs / 2}
                      y={h.hz - hs / 2}
                      width={hs}
                      height={hs}
                      fill="#FFFFFF"
                      stroke="#F04B1D"
                      strokeWidth={2 / pxPerMeter}
                      className={h.cursor}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onBeforeDrag?.();
                        setDragState({
                          kind: "room-resize",
                          roomId: selectedRoomObj.id,
                          corner: h.corner,
                          anchorX: h.ax,
                          anchorZ: h.az,
                        });
                      }}
                    />
                  );
                })}
              </g>
            )}

            {/* Live draft previews for wall / room / stair with ortho guide */}
            {draftStart && snappedCursor && activeTool === "wall" && (() => {
              const ddx = snappedCursor.x - draftStart.x;
              const ddz = snappedCursor.z - draftStart.z;
              const dlen = Math.hypot(ddx, ddz);
              const rawAngle = Math.round((Math.atan2(ddz, ddx) * 180) / Math.PI);
              return (
                <g style={{ pointerEvents: "none" }}>
                  <line
                    x1={draftStart.x - 16}
                    y1={draftStart.z}
                    x2={draftStart.x + 16}
                    y2={draftStart.z}
                    stroke="#B8B8B4"
                    strokeWidth={0.8 / pxPerMeter}
                    strokeDasharray={`${0.16} ${0.12}`}
                  />
                  <line
                    x1={draftStart.x}
                    y1={draftStart.z - 16}
                    x2={draftStart.x}
                    y2={draftStart.z + 16}
                    stroke="#B8B8B4"
                    strokeWidth={0.8 / pxPerMeter}
                    strokeDasharray={`${0.16} ${0.12}`}
                  />
                  <line
                    x1={draftStart.x}
                    y1={draftStart.z}
                    x2={snappedCursor.x}
                    y2={snappedCursor.z}
                    stroke="#F04B1D"
                    strokeWidth={0.22}
                    strokeOpacity={0.8}
                  />
                  <text
                    x={(draftStart.x + snappedCursor.x) / 2}
                    y={(draftStart.z + snappedCursor.z) / 2 - 0.35}
                    textAnchor="middle"
                    fontSize={11 / pxPerMeter}
                    fontFamily="monospace"
                    fontWeight={700}
                    fill="#F04B1D"
                  >
                    {dlen.toFixed(2)}m · {rawAngle}°
                  </text>
                </g>
              );
            })()}

            {draftStart && snappedCursor && (activeTool === "room" || activeTool === "stair") && (
              <g style={{ pointerEvents: "none" }}>
                <rect
                  x={Math.min(draftStart.x, snappedCursor.x)}
                  y={Math.min(draftStart.z, snappedCursor.z)}
                  width={Math.abs(snappedCursor.x - draftStart.x)}
                  height={Math.abs(snappedCursor.z - draftStart.z)}
                  fill="rgba(240, 75, 29, 0.12)"
                  stroke="#F04B1D"
                  strokeWidth={2 / pxPerMeter}
                  strokeDasharray={`${0.18} ${0.12}`}
                />
                <text
                  x={(draftStart.x + snappedCursor.x) / 2}
                  y={(draftStart.z + snappedCursor.z) / 2}
                  textAnchor="middle"
                  fontSize={11 / pxPerMeter}
                  fontFamily="monospace"
                  fontWeight={700}
                  fill="#F04B1D"
                >
                  {Math.abs(snappedCursor.x - draftStart.x).toFixed(1)}m ×{" "}
                  {Math.abs(snappedCursor.z - draftStart.z).toFixed(1)}m
                </text>
              </g>
            )}

            {/* Door/Window wall placement ghost preview */}
            {hoveredOpeningPreview && (() => {
              const previewW = activeTool === "door" ? 1.1 : 1.6;
              const angle =
                (Math.atan2(
                  hoveredOpeningPreview.wall.z2 - hoveredOpeningPreview.wall.z1,
                  hoveredOpeningPreview.wall.x2 - hoveredOpeningPreview.wall.x1
                ) *
                  180) /
                Math.PI;
              return (
                <g
                  transform={`translate(${hoveredOpeningPreview.projX}, ${hoveredOpeningPreview.projZ}) rotate(${angle})`}
                  style={{ pointerEvents: "none" }}
                >
                  <rect
                    x={-previewW / 2}
                    y={-hoveredOpeningPreview.wall.thickness / 2 - 0.04}
                    width={previewW}
                    height={hoveredOpeningPreview.wall.thickness + 0.08}
                    fill="rgba(240, 75, 29, 0.28)"
                    stroke="#F04B1D"
                    strokeWidth={1.8 / pxPerMeter}
                  />
                </g>
              );
            })()}

            {/* Magnetic corner endpoint snap ring */}
            {magSnapPoint && (activeTool === "wall" || dragState?.kind === "endpoint") && (
              <circle
                cx={magSnapPoint.x}
                cy={magSnapPoint.z}
                r={9 / pxPerMeter}
                fill="none"
                stroke="#F04B1D"
                strokeWidth={2 / pxPerMeter}
                style={{ pointerEvents: "none" }}
              />
            )}

            {/* Snap cursor dot */}
            {snappedCursor && activeTool !== "select" && (
              <circle
                cx={snappedCursor.x}
                cy={snappedCursor.z}
                r={4 / pxPerMeter}
                fill="#F04B1D"
                style={{ pointerEvents: "none" }}
              />
            )}
          </g>
        </svg>
      </svg>

      {/* Bottom metric scale, coordinates & zoom HUD (responsive, zero-overlap) */}
      <div className="pointer-events-none z-20 absolute inset-x-4 bottom-3 flex flex-wrap items-end justify-between gap-2">
        <div className="pointer-events-none flex flex-wrap items-center gap-x-2.5 gap-y-1 border border-[#B8B8B4] bg-[#F1F0EC]/95 px-2.5 py-1.5 font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#171717]">
          <span>SNAP {gridSnap.toFixed(2)}M</span>
          <span className="text-[#B8B8B4]">|</span>
          <span>ZOOM {Math.round((pxPerMeter / 42) * 100)}%</span>
          <span className="text-[#B8B8B4]">|</span>
          <span>
            CURSOR{" "}
            {snappedCursor
              ? `${snappedCursor.x.toFixed(1)}M, ${snappedCursor.z.toFixed(1)}M`
              : "0.0M, 0.0M"}
          </span>
          {draftStart && (
            <>
              <span className="text-[#B8B8B4]">|</span>
              <span className="text-[#F04B1D] font-semibold">
                CLICK ENDPOINT · RIGHT-CLICK CANCEL
              </span>
            </>
          )}
        </div>

        <div className="pointer-events-auto flex items-center border border-[#B8B8B4] bg-[#FFFFFF]">
          <button
            type="button"
            onClick={() => setPxPerMeter((p) => Math.max(18, Math.round(p * 0.85)))}
            className="px-2.5 py-1.5 font-mono text-xs font-medium text-[#171717] hover:bg-[#F1F0EC] border-r border-[#B8B8B4]"
            aria-label="Zoom out 2D plan"
          >
            −
          </button>
          <button
            type="button"
            onClick={handleFitView}
            className="px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#171717] hover:bg-[#F1F0EC] border-r border-[#B8B8B4]"
          >
            FIT
          </button>
          <button
            type="button"
            onClick={() => setPxPerMeter((p) => Math.min(96, Math.round(p * 1.15)))}
            className="px-2.5 py-1.5 font-mono text-xs font-medium text-[#171717] hover:bg-[#F1F0EC]"
            aria-label="Zoom in 2D plan"
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}
