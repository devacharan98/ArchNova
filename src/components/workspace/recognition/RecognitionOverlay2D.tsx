"use client";

import React, { useRef, useState } from "react";
import type {
  DetectedOpening,
  DetectedRoom,
  DetectedWall,
  ScaleCalibration,
} from "@/lib/recognition/types";
import {
  formatLengthMeters,
  type PixelPoint,
} from "@/lib/recognition/scaleCalibration";

export type OverlaySelection =
  | { kind: "wall"; id: string }
  | { kind: "room"; id: string }
  | { kind: "opening"; id: string }
  | null;

export type OverlayToolMode =
  | "select"
  | "draw-wall"
  | "add-door"
  | "add-window"
  | "calibrate";

export interface RecognitionOverlay2DProps {
  width: number;
  height: number;
  walls: DetectedWall[];
  rooms: DetectedRoom[];
  openings: DetectedOpening[];
  scale: ScaleCalibration;
  selection: OverlaySelection;
  toolMode: OverlayToolMode;
  calibrationPoints: PixelPoint[];
  onSelect: (sel: OverlaySelection) => void;
  onUpdateWallEndpoint: (
    wallId: string,
    end: 1 | 2,
    px: number,
    py: number
  ) => void;
  onMoveWall: (wallId: string, dxPx: number, dyPx: number) => void;
  onAddWall: (px1: number, py1: number, px2: number, py2: number) => void;
  onMoveOpening: (openingId: string, deltaAxisPx: number) => void;
  onAddOpeningAt: (px: number, py: number, type: "door" | "window") => void;
  onAddCalibrationPoint: (pt: PixelPoint) => void;
}

export function RecognitionOverlay2D({
  width,
  height,
  walls,
  rooms,
  openings,
  scale,
  selection,
  toolMode,
  calibrationPoints,
  onSelect,
  onUpdateWallEndpoint,
  onMoveWall,
  onAddWall,
  onMoveOpening,
  onAddOpeningAt,
  onAddCalibrationPoint,
}: RecognitionOverlay2DProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [draftWallStart, setDraftWallStart] = useState<PixelPoint | null>(null);
  const [cursorPt, setCursorPt] = useState<PixelPoint | null>(null);
  const [dragging, setDragging] = useState<
    | { kind: "wall-end"; wallId: string; end: 1 | 2 }
    | { kind: "wall-body"; wallId: string; lastPt: PixelPoint }
    | { kind: "opening"; openingId: string; lastPt: PixelPoint }
    | null
  >(null);

  const clientToImagePx = (clientX: number, clientY: number): PixelPoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const x = Math.max(0, Math.min(width, ((clientX - rect.left) / rect.width) * width));
    const y = Math.max(0, Math.min(height, ((clientY - rect.top) / rect.height) * height));
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 2) {
      setDraftWallStart(null);
      return;
    }
    if (e.button !== 0) return;
    const pt = clientToImagePx(e.clientX, e.clientY);

    if (toolMode === "draw-wall") {
      if (!draftWallStart) {
        setDraftWallStart(pt);
      } else {
        if (Math.hypot(pt.x - draftWallStart.x, pt.y - draftWallStart.y) >= 16) {
          onAddWall(draftWallStart.x, draftWallStart.y, pt.x, pt.y);
        }
        setDraftWallStart(null);
      }
      return;
    }

    if (toolMode === "calibrate") {
      onAddCalibrationPoint(pt);
      return;
    }
    if (toolMode === "add-door" || toolMode === "add-window") {
      onAddOpeningAt(pt.x, pt.y, toolMode === "add-door" ? "door" : "window");
      return;
    }
    if (e.target === svgRef.current) {
      onSelect(null);
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = clientToImagePx(e.clientX, e.clientY);
    setCursorPt(pt);

    if (!dragging) return;
    if (dragging.kind === "wall-end") {
      onUpdateWallEndpoint(dragging.wallId, dragging.end, pt.x, pt.y);
      return;
    }
    if (dragging.kind === "wall-body") {
      const dx = pt.x - dragging.lastPt.x;
      const dy = pt.y - dragging.lastPt.y;
      if (Math.hypot(dx, dy) >= 1) {
        onMoveWall(dragging.wallId, dx, dy);
        setDragging({ kind: "wall-body", wallId: dragging.wallId, lastPt: pt });
      }
      return;
    }
    if (dragging.kind === "opening") {
      const op = openings.find((o) => o.id === dragging.openingId);
      if (!op) return;
      const dx = op.px2 - op.px1;
      const dy = op.py2 - op.py1;
      const len = Math.hypot(dx, dy);
      if (len < 1) return;
      const ux = dx / len;
      const uy = dy / len;
      const deltaAlong =
        (pt.x - dragging.lastPt.x) * ux + (pt.y - dragging.lastPt.y) * uy;
      if (Math.abs(deltaAlong) >= 1) {
        onMoveOpening(dragging.openingId, deltaAlong);
        setDragging({ kind: "opening", openingId: dragging.openingId, lastPt: pt });
      }
    }
  };

  const handleSvgPointerUp = () => {
    setDragging(null);
  };

  const fontSize = Math.max(11, Math.round(Math.min(width, height) * 0.016));
  const areaScaleM2 = scale.metersPerPx * scale.metersPerPx;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${width} ${height}`}
      onPointerDown={handleSvgPointerDown}
      onPointerMove={handleSvgPointerMove}
      onPointerUp={handleSvgPointerUp}
      onContextMenu={(e) => e.preventDefault()}
      className={`absolute inset-0 w-full h-full touch-none ${
        toolMode !== "select" ? "cursor-crosshair" : "cursor-default"
      }`}
      aria-label="Detected floor plan vector overlay"
    >
      {/* Layer 1: Non-overlapping Irregular Room Tiles */}
      {rooms.map((room) => {
        const isSel = selection?.kind === "room" && selection.id === room.id;
        const areaM2 = (room.areaPx * areaScaleM2).toFixed(1);
        const labelTile = room.tiles.reduce(
          (best, cur) =>
            cur.widthPx * cur.heightPx > best.widthPx * best.heightPx ? cur : best,
          room.tiles[0]
        );
        const cx = labelTile ? labelTile.px + labelTile.widthPx / 2 : room.px + room.widthPx / 2;
        const cy = labelTile ? labelTile.py + labelTile.heightPx / 2 : room.py + room.heightPx / 2;

        return (
          <g
            key={room.id}
            onPointerDown={(e) => {
              if (toolMode !== "select") return;
              e.stopPropagation();
              onSelect({ kind: "room", id: room.id });
            }}
            className={toolMode === "select" ? "cursor-pointer" : ""}
          >
            {room.tiles.map((tile, idx) => (
              <rect
                key={`${room.id}_tile_${idx}`}
                x={tile.px}
                y={tile.py}
                width={tile.widthPx}
                height={tile.heightPx}
                fill={
                  !room.accepted
                    ? "rgba(184, 184, 180, 0.14)"
                    : isSel
                    ? "rgba(240, 75, 29, 0.22)"
                    : "rgba(241, 240, 236, 0.42)"
                }
                stroke={isSel ? "#F04B1D" : room.accepted ? "#171717" : "#B8B8B4"}
                strokeOpacity={isSel ? 0.9 : 0.25}
                strokeWidth={isSel ? 2 : 1}
                strokeDasharray={room.accepted ? undefined : "5 4"}
              />
            ))}
            <g style={{ pointerEvents: "none" }}>
              <rect
                x={cx - fontSize * 3.1}
                y={cy - fontSize * 1.15}
                width={fontSize * 6.2}
                height={fontSize * 2.25}
                fill="#FFFFFF"
                fillOpacity={0.88}
                stroke={isSel ? "#F04B1D" : "#B8B8B4"}
                strokeWidth={1}
              />
              <text
                x={cx}
                y={cy - fontSize * 0.25}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={fontSize * 0.85}
                fontWeight={700}
                fill="#171717"
              >
                {room.name}
              </text>
              <text
                x={cx}
                y={cy + fontSize * 0.65}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={fontSize * 0.72}
                fontFamily="monospace"
                fill="#52524E"
              >
                {areaM2} m² · {room.tiles.length}t
              </text>
            </g>
          </g>
        );
      })}

      {/* Layer 2: Wall segments */}
      {walls.map((w) => {
        const isSelected = selection?.kind === "wall" && selection.id === w.id;
        const lenPx = Math.hypot(w.px2 - w.px1, w.py2 - w.py1);
        const midX = (w.px1 + w.px2) / 2;
        const midY = (w.py1 + w.py2) / 2;

        const strokeColor = !w.accepted
          ? "#757570"
          : w.tier === "high"
          ? "#F04B1D"
          : "#D97706";

        return (
          <g
            key={w.id}
            onPointerDown={(e) => {
              if (toolMode !== "select") return;
              e.stopPropagation();
              onSelect({ kind: "wall", id: w.id });
              setDragging({
                kind: "wall-body",
                wallId: w.id,
                lastPt: clientToImagePx(e.clientX, e.clientY),
              });
            }}
            className={toolMode === "select" ? "cursor-move" : ""}
          >
            {isSelected && (
              <line
                x1={w.px1}
                y1={w.py1}
                x2={w.px2}
                y2={w.py2}
                stroke="#171717"
                strokeWidth={Math.max(8, w.thicknessPx + 6)}
                strokeOpacity={0.85}
                strokeLinecap="square"
              />
            )}

            <line
              x1={w.px1}
              y1={w.py1}
              x2={w.px2}
              y2={w.py2}
              stroke={strokeColor}
              strokeWidth={Math.max(4, w.thicknessPx * 0.72)}
              strokeOpacity={w.accepted ? 0.85 : 0.45}
              strokeDasharray={w.accepted ? undefined : "8 6"}
              strokeLinecap="square"
            />

            {w.accepted && lenPx >= 42 && (
              <g style={{ pointerEvents: "none" }}>
                <rect
                  x={midX - fontSize * 1.75}
                  y={midY - fontSize * 0.65}
                  width={fontSize * 3.5}
                  height={fontSize * 1.2}
                  fill="#171717"
                  fillOpacity={0.86}
                />
                <text
                  x={midX}
                  y={midY}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={fontSize * 0.75}
                  fontFamily="monospace"
                  fontWeight={600}
                  fill="#FFFFFF"
                >
                  {formatLengthMeters(lenPx, scale.metersPerPx)}
                </text>
              </g>
            )}

            <circle
              cx={w.px1}
              cy={w.py1}
              r={isSelected ? 7 : 3.5}
              fill={isSelected ? "#FFFFFF" : "#171717"}
              stroke={strokeColor}
              strokeWidth={2}
              className={isSelected && toolMode === "select" ? "cursor-grab" : ""}
              onPointerDown={(e) => {
                if (!isSelected || toolMode !== "select") return;
                e.stopPropagation();
                setDragging({ kind: "wall-end", wallId: w.id, end: 1 });
              }}
            />
            <circle
              cx={w.px2}
              cy={w.py2}
              r={isSelected ? 7 : 3.5}
              fill={isSelected ? "#FFFFFF" : "#171717"}
              stroke={strokeColor}
              strokeWidth={2}
              className={isSelected && toolMode === "select" ? "cursor-grab" : ""}
              onPointerDown={(e) => {
                if (!isSelected || toolMode !== "select") return;
                e.stopPropagation();
                setDragging({ kind: "wall-end", wallId: w.id, end: 2 });
              }}
            />
          </g>
        );
      })}

      {/* Layer 3: Detected & Manual Doors / Windows */}
      {openings.map((op) => {
        const isSelected = selection?.kind === "opening" && selection.id === op.id;
        const dx = op.px2 - op.px1;
        const dy = op.py2 - op.py1;
        const len = Math.hypot(dx, dy);
        if (len < 4) return null;
        const ux = dx / len;
        const uy = dy / len;
        const nx = -uy;
        const ny = ux;
        const midX = (op.px1 + op.px2) / 2;
        const midY = (op.py1 + op.py2) / 2;
        const accent = !op.accepted
          ? "#757570"
          : op.tier === "high"
          ? "#171717"
          : "#D97706";

        return (
          <g
            key={op.id}
            onPointerDown={(e) => {
              if (toolMode !== "select") return;
              e.stopPropagation();
              onSelect({ kind: "opening", id: op.id });
              setDragging({
                kind: "opening",
                openingId: op.id,
                lastPt: clientToImagePx(e.clientX, e.clientY),
              });
            }}
            className={toolMode === "select" ? "cursor-move" : ""}
          >
            <line
              x1={op.px1}
              y1={op.py1}
              x2={op.px2}
              y2={op.py2}
              stroke={isSelected ? "#F04B1D" : "#FFFFFF"}
              strokeWidth={Math.max(10, op.thicknessPx + 4)}
              strokeOpacity={0.92}
            />

            {op.type === "door" ? (
              <>
                <line
                  x1={op.px1}
                  y1={op.py1}
                  x2={op.px1 + nx * len * 0.72}
                  y2={op.py1 + ny * len * 0.72}
                  stroke={isSelected ? "#F04B1D" : accent}
                  strokeWidth={3}
                />
                <path
                  d={`M ${op.px1 + nx * len * 0.72} ${op.py1 + ny * len * 0.72} A ${
                    len * 0.72
                  } ${len * 0.72} 0 0 1 ${op.px2} ${op.py2}`}
                  fill="none"
                  stroke="#F04B1D"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  strokeOpacity={op.accepted ? 0.9 : 0.4}
                />
              </>
            ) : (
              <>
                <line
                  x1={op.px1 + nx * 3}
                  y1={op.py1 + ny * 3}
                  x2={op.px2 + nx * 3}
                  y2={op.py2 + ny * 3}
                  stroke={isSelected ? "#F04B1D" : accent}
                  strokeWidth={2.5}
                />
                <line
                  x1={op.px1 - nx * 3}
                  y1={op.py1 - ny * 3}
                  x2={op.px2 - nx * 3}
                  y2={op.py2 - ny * 3}
                  stroke={isSelected ? "#F04B1D" : accent}
                  strokeWidth={2.5}
                />
                <line
                  x1={op.px1}
                  y1={op.py1}
                  x2={op.px2}
                  y2={op.py2}
                  stroke="#F04B1D"
                  strokeWidth={2}
                  strokeOpacity={op.accepted ? 0.9 : 0.4}
                />
              </>
            )}

            <g style={{ pointerEvents: "none" }}>
              <rect
                x={midX - fontSize * 1.3}
                y={midY - fontSize * 0.55}
                width={fontSize * 2.6}
                height={fontSize * 1.1}
                fill={isSelected ? "#F04B1D" : "#171717"}
              />
              <text
                x={midX}
                y={midY}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={fontSize * 0.68}
                fontFamily="monospace"
                fontWeight={700}
                fill="#FFFFFF"
              >
                {op.type === "door" ? "DR" : "WN"}
              </text>
            </g>
          </g>
        );
      })}

      {/* Live rubber-band wall drawing preview */}
      {toolMode === "draw-wall" && draftWallStart && cursorPt && (
        <g style={{ pointerEvents: "none" }}>
          <line
            x1={draftWallStart.x}
            y1={draftWallStart.y}
            x2={cursorPt.x}
            y2={cursorPt.y}
            stroke="#F04B1D"
            strokeWidth={8}
            strokeOpacity={0.85}
          />
          <text
            x={(draftWallStart.x + cursorPt.x) / 2}
            y={(draftWallStart.y + cursorPt.y) / 2 - fontSize}
            textAnchor="middle"
            fontSize={fontSize * 0.85}
            fontFamily="monospace"
            fontWeight={700}
            fill="#F04B1D"
          >
            {formatLengthMeters(
              Math.hypot(cursorPt.x - draftWallStart.x, cursorPt.y - draftWallStart.y),
              scale.metersPerPx
            )}
          </text>
        </g>
      )}

      {/* 2-Point Scale Calibration Ruler */}
      {calibrationPoints.length === 1 && (
        <circle
          cx={calibrationPoints[0].x}
          cy={calibrationPoints[0].y}
          r={7}
          fill="#F04B1D"
          stroke="#FFFFFF"
          strokeWidth={2}
        />
      )}
      {calibrationPoints.length === 2 && (
        <g style={{ pointerEvents: "none" }}>
          <line
            x1={calibrationPoints[0].x}
            y1={calibrationPoints[0].y}
            x2={calibrationPoints[1].x}
            y2={calibrationPoints[1].y}
            stroke="#171717"
            strokeWidth={4}
          />
          <line
            x1={calibrationPoints[0].x}
            y1={calibrationPoints[0].y}
            x2={calibrationPoints[1].x}
            y2={calibrationPoints[1].y}
            stroke="#F04B1D"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
          <circle
            cx={calibrationPoints[0].x}
            cy={calibrationPoints[0].y}
            r={6}
            fill="#F04B1D"
            stroke="#FFFFFF"
            strokeWidth={2}
          />
          <circle
            cx={calibrationPoints[1].x}
            cy={calibrationPoints[1].y}
            r={6}
            fill="#F04B1D"
            stroke="#FFFFFF"
            strokeWidth={2}
          />
        </g>
      )}
    </svg>
  );
}
