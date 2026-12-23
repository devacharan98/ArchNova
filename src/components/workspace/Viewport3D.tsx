"use client";

import React, { Component, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { ArchProject, SelectedElement, View3DMode } from "@/lib/archnova/types";
import {
  buildBuildingGroup,
  computeBuildingBounds,
  disposeObject3D,
  type BuildingStats,
} from "@/lib/archnova/threeGeometry";

export type LightingPreset = "daylight" | "golden" | "technical";

export interface Viewport3DHandle {
  resetCamera: () => void;
  zoomBy: (factor: number) => void;
  setElevationDeg: (deg: number) => void;
  stepElevationDeg: (deltaDeg: number) => void;
  stepAzimuthDeg: (deltaDeg: number) => void;
  capturePngDataUrl: () => string | null;
  getExportGroup: () => THREE.Group | null;
}

export interface Viewport3DProps {
  project: ArchProject;
  view3DMode: View3DMode;
  showRoofCap: boolean;
  selectedId?: string | null;
  lightingPreset?: LightingPreset;
  performanceMode?: boolean;
  onSelect?: (sel: SelectedElement) => void;
  onStatsChange?: (stats: BuildingStats) => void;
  viewportRef?: React.MutableRefObject<Viewport3DHandle | null>;
}

interface CameraReadout {
  azimDeg: number;
  elevDeg: number;
  distM: number;
}

class CanvasErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#F1F0EC] p-8">
          <div className="max-w-md border border-[#171717] bg-[#FFFFFF] p-6">
            <p className="font-mono text-xs uppercase tracking-widest text-[#F04B1D]">
              WEBGL NOTICE
            </p>
            <p className="mt-2 font-sans text-sm text-[#171717]">
              WebGL context could not be initialized on this device.
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

interface BuildingSceneProps {
  project: ArchProject;
  view3DMode: View3DMode;
  showRoofCap: boolean;
  selectedId?: string | null;
  performanceMode: boolean;
  onSelect?: (sel: SelectedElement) => void;
  buildingGroupRef: React.MutableRefObject<THREE.Group | null>;
  onStatsChange?: (stats: BuildingStats) => void;
}

function findSelectTarget(obj: THREE.Object3D | null): SelectedElement {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (curr.userData && curr.userData.selectTarget) {
      return curr.userData.selectTarget as SelectedElement;
    }
    curr = curr.parent;
  }
  return null;
}

function BuildingScene({
  project,
  view3DMode,
  showRoofCap,
  selectedId,
  performanceMode,
  onSelect,
  buildingGroupRef,
  onStatsChange,
}: BuildingSceneProps) {
  const { group, stats } = useMemo(
    () =>
      buildBuildingGroup(project, {
        viewMode: view3DMode,
        activeFloorId: project.activeFloorId,
        showRoofCap,
        explodedGap: 1.8,
        selectedId,
        performanceMode,
      }),
    [project, view3DMode, showRoofCap, selectedId, performanceMode]
  );

  useEffect(() => {
    buildingGroupRef.current = group;
    onStatsChange?.(stats);
    return () => {
      if (buildingGroupRef.current === group) {
        buildingGroupRef.current = null;
      }
      disposeObject3D(group);
    };
  }, [group, stats, buildingGroupRef, onStatsChange]);

  return (
    <primitive
      object={group}
      onClick={(e: { stopPropagation: () => void; object: THREE.Object3D; delta: number }) => {
        if (!onSelect || e.delta > 6) return;
        e.stopPropagation();
        const target = findSelectTarget(e.object);
        if (target) {
          onSelect(target);
        }
      }}
    />
  );
}

interface CameraControllerProps {
  projectId: string;
  buildingGroupRef: React.MutableRefObject<THREE.Group | null>;
  viewportRef?: React.MutableRefObject<Viewport3DHandle | null>;
  autoRotate: boolean;
  onCameraReadout: React.Dispatch<React.SetStateAction<CameraReadout>>;
}

function CameraController({
  projectId,
  buildingGroupRef,
  viewportRef,
  autoRotate,
  onCameraReadout,
}: CameraControllerProps) {
  const { camera, gl, scene } = useThree();
  const controlsRef = useRef<OrbitControls | null>(null);
  const frameCounterRef = useRef(0);
  const lastFramedProjectIdRef = useRef<string | null>(null);
  const cameraGoalRef = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.85;
    controls.screenSpacePanning = false;
    controls.minDistance = 4;
    controls.maxDistance = 75;
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.minPolarAngle = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.autoRotateSpeed = 1.4;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.target.set(0, 1.5, 0);
    controls.update();
    const cancelGoal = () => {
      cameraGoalRef.current = null;
    };
    controls.addEventListener("start", cancelGoal);
    controlsRef.current = controls;

    return () => {
      controls.removeEventListener("start", cancelGoal);
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, gl]);

  // Re-frame camera cleanly on initial load or when switching/importing/undoing a project
  useEffect(() => {
    const controls = controlsRef.current;
    const group = buildingGroupRef.current;
    if (!controls || !group) return;
    if (lastFramedProjectIdRef.current === projectId) return;
    lastFramedProjectIdRef.current = projectId;
    cameraGoalRef.current = null;
    const bounds = computeBuildingBounds(group);
    controls.target.copy(bounds.center);
    const dist = Math.max(14, bounds.radius * 2.1);
    camera.position.set(
      bounds.center.x + dist * 0.68,
      bounds.center.y + dist * 0.48,
      bounds.center.z + dist * 0.68
    );
    controls.update();
  }, [projectId, camera, buildingGroupRef]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const clampedDelta = Math.min(delta, 0.1);

    // Smooth camera preset / reset animation
    if (cameraGoalRef.current) {
      const alpha = 1 - Math.exp(-10 * clampedDelta);
      camera.position.lerp(cameraGoalRef.current.position, alpha);
      controls.target.lerp(cameraGoalRef.current.target, alpha);
      if (
        camera.position.distanceTo(cameraGoalRef.current.position) < 0.04 &&
        controls.target.distanceTo(cameraGoalRef.current.target) < 0.03
      ) {
        camera.position.copy(cameraGoalRef.current.position);
        controls.target.copy(cameraGoalRef.current.target);
        cameraGoalRef.current = null;
      }
    }

    if (controls.target.y < 0) {
      controls.target.setY(0);
    } else if (controls.target.y > 20) {
      controls.target.setY(20);
    }
    controls.update(clampedDelta);
    if (camera.position.y < 0.35) {
      camera.position.setY(0.35);
    }

    frameCounterRef.current += 1;
    if (frameCounterRef.current % 10 === 0) {
      const offset = camera.position.clone().sub(controls.target);
      const dist = offset.length();
      const horiz = Math.hypot(offset.x, offset.z);
      const elev = Math.round((Math.atan2(offset.y, horiz) * 180) / Math.PI);
      const azim =
        ((Math.round((Math.atan2(offset.x, offset.z) * 180) / Math.PI) % 360) + 360) % 360;
      const roundedDist = Math.round(dist);
      onCameraReadout((prev) =>
        prev.azimDeg === azim &&
        prev.elevDeg === elev &&
        Math.abs(prev.distM - roundedDist) < 1
          ? prev
          : { azimDeg: azim, elevDeg: elev, distM: roundedDist }
      );
    }
  });

  useEffect(() => {
    if (!viewportRef) return;

    const animateSphericalGoal = (fn: (spherical: THREE.Spherical) => void) => {
      const controls = controlsRef.current;
      if (!controls) return;
      const baseTarget = cameraGoalRef.current
        ? cameraGoalRef.current.target.clone()
        : controls.target.clone();
      const basePos = cameraGoalRef.current
        ? cameraGoalRef.current.position.clone()
        : camera.position.clone();
      const offset = basePos.sub(baseTarget);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      fn(spherical);
      spherical.phi = Math.max(0.06, Math.min(Math.PI / 2 - 0.04, spherical.phi));
      spherical.radius = Math.max(4, Math.min(75, spherical.radius));
      offset.setFromSpherical(spherical);
      cameraGoalRef.current = {
        position: baseTarget.clone().add(offset),
        target: baseTarget,
      };
    };

    viewportRef.current = {
      resetCamera: () => {
        const controls = controlsRef.current;
        if (!controls) return;
        const group = buildingGroupRef.current;
        const bounds = group
          ? computeBuildingBounds(group)
          : { center: new THREE.Vector3(0, 1.5, 0), radius: 10 };
        const dist = Math.max(14, bounds.radius * 2.1);
        cameraGoalRef.current = {
          target: bounds.center.clone(),
          position: new THREE.Vector3(
            bounds.center.x + dist * 0.68,
            bounds.center.y + dist * 0.48,
            bounds.center.z + dist * 0.68
          ),
        };
      },
      zoomBy: (factor: number) => {
        animateSphericalGoal((s) => {
          s.radius *= factor;
        });
      },
      setElevationDeg: (deg: number) => {
        const clamped = Math.max(5, Math.min(86, deg));
        const polarRad = ((90 - clamped) * Math.PI) / 180;
        animateSphericalGoal((s) => {
          s.phi = polarRad;
        });
      },
      stepElevationDeg: (deltaDeg: number) => {
        animateSphericalGoal((s) => {
          const currentElev = 90 - (s.phi * 180) / Math.PI;
          const nextElev = Math.max(5, Math.min(86, currentElev + deltaDeg));
          s.phi = ((90 - nextElev) * Math.PI) / 180;
        });
      },
      stepAzimuthDeg: (deltaDeg: number) => {
        animateSphericalGoal((s) => {
          s.theta += (deltaDeg * Math.PI) / 180;
        });
      },
      capturePngDataUrl: () => {
        gl.render(scene, camera);
        return gl.domElement.toDataURL("image/png");
      },
      getExportGroup: () => buildingGroupRef.current,
    };

    return () => {
      viewportRef.current = null;
    };
  }, [viewportRef, camera, gl, scene, buildingGroupRef]);

  return null;
}

export function Viewport3D({
  project,
  view3DMode,
  showRoofCap,
  selectedId,
  lightingPreset = "daylight",
  performanceMode = false,
  onSelect,
  onStatsChange,
  viewportRef,
}: Viewport3DProps) {
  const [autoRotate, setAutoRotate] = useState(false);
  const [cameraReadout, setCameraReadout] = useState<CameraReadout>({
    azimDeg: 45,
    elevDeg: 35,
    distM: 22,
  });
  const buildingGroupRef = useRef<THREE.Group | null>(null);

  const bgHex =
    lightingPreset === "golden"
      ? "#ECE7DF"
      : lightingPreset === "technical"
      ? "#F5F4F0"
      : "#F1F0EC";

  const keyLightPos: [number, number, number] =
    lightingPreset === "golden"
      ? [24, 15, -14]
      : lightingPreset === "technical"
      ? [12, 32, 12]
      : [18, 28, 16];

  const keyLightColor =
    lightingPreset === "golden" ? 0xffe4c4 : lightingPreset === "technical" ? 0xffffff : 0xfffdf8;

  const keyLightIntensity =
    lightingPreset === "golden" ? 1.32 : lightingPreset === "technical" ? 0.72 : 1.15;

  const hemiIntensity =
    lightingPreset === "golden" ? 0.78 : lightingPreset === "technical" ? 1.25 : 0.95;

  return (
    <div
      className="relative w-full h-full bg-[#F1F0EC] touch-none select-none"
      onContextMenu={(e) => e.preventDefault()}
      aria-label="React Three Fiber 3D Building Viewport"
    >
      <CanvasErrorBoundary>
        <Canvas
          shadows={!performanceMode}
          dpr={performanceMode ? 1 : [1, 1.75]}
          camera={{ position: [16, 13, 18], fov: 42, near: 0.2, far: 250 }}
          gl={{
            antialias: !performanceMode,
            preserveDrawingBuffer: true,
            powerPreference: performanceMode ? "low-power" : "default",
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.0,
          }}
          onPointerMissed={() => onSelect?.(null)}
          onCreated={({ gl, scene, camera }) => {
            gl.render(scene, camera);
          }}
          className="w-full h-full block touch-none"
        >
          <color attach="background" args={[bgHex]} />

          {/* Architectural studio lighting */}
          <hemisphereLight args={[0xffffff, 0xb8b8b4, hemiIntensity]} />
          <directionalLight
            position={keyLightPos}
            intensity={keyLightIntensity}
            color={keyLightColor}
            castShadow={!performanceMode && lightingPreset !== "technical"}
            shadow-mapSize={performanceMode ? [512, 512] : [2048, 2048]}
            shadow-camera-near={2}
            shadow-camera-far={85}
            shadow-camera-left={-22}
            shadow-camera-right={22}
            shadow-camera-top={22}
            shadow-camera-bottom={-22}
            shadow-bias={-0.0004}
          />
          <directionalLight
            position={[-14, 10, -14]}
            intensity={lightingPreset === "golden" ? 0.35 : 0.45}
            color={0xeae9e4}
          />

          {/* Matte architectural plinth base & datum grid */}
          <gridHelper
            args={[48, 48, 0x171717, 0xc8c7c1]}
            position={[0, -0.255, 0]}
          />
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, -0.265, 0]}
            receiveShadow={!performanceMode}
          >
            <planeGeometry args={[48, 48]} />
            <meshStandardMaterial color="#E9E7E1" roughness={0.95} metalness={0.0} />
          </mesh>

          <BuildingScene
            project={project}
            view3DMode={view3DMode}
            showRoofCap={showRoofCap}
            selectedId={selectedId}
            performanceMode={performanceMode}
            onSelect={onSelect}
            buildingGroupRef={buildingGroupRef}
            onStatsChange={onStatsChange}
          />

          <CameraController
            projectId={project.id}
            buildingGroupRef={buildingGroupRef}
            viewportRef={viewportRef}
            autoRotate={autoRotate}
            onCameraReadout={setCameraReadout}
          />
        </Canvas>
      </CanvasErrorBoundary>

      {/* Bottom Camera Telemetry & Quick Orbit Controls HUD */}
      <div className="pointer-events-none z-20 absolute inset-x-4 bottom-3 flex flex-wrap items-end justify-between gap-2">
        <div className="pointer-events-none flex flex-wrap items-center gap-x-2.5 gap-y-1 border border-[#B8B8B4] bg-[#F1F0EC]/95 px-2.5 py-1.5 font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#171717]">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-1.5 h-1.5 bg-[#F04B1D]" />
            R3F · THREE.JS {performanceMode ? "PERF" : "STUDIO"}
          </span>
          <span className="text-[#B8B8B4]">|</span>
          <span>AZIM {cameraReadout.azimDeg}°</span>
          <span className="text-[#B8B8B4]">|</span>
          <span>ELEV {cameraReadout.elevDeg}°</span>
          <span className="text-[#B8B8B4]">|</span>
          <span>DIST {cameraReadout.distM}M</span>
          <span className="text-[#B8B8B4] hidden 2xl:inline">|</span>
          <span className="text-[#52524E] hidden 2xl:inline">
            CLICK MODEL TO INSPECT · LEFT DRAG 360° · SCROLL ZOOM
          </span>
        </div>

        {/* Quick camera orbit / zoom / elevation / auto-rotate / reset pill */}
        <div className="pointer-events-auto flex flex-wrap items-center border border-[#B8B8B4] bg-[#FFFFFF]">
          <button
            type="button"
            onClick={() => viewportRef?.current?.stepAzimuthDeg(-45)}
            className="px-2 sm:px-2.5 py-1.5 font-mono text-[10px] sm:text-[11px] text-[#171717] hover:bg-[#F1F0EC] border-r border-[#B8B8B4]"
            title="Orbit Left 45°"
            aria-label="Orbit Left"
          >
            ⟲ 45°
          </button>
          <button
            type="button"
            onClick={() => viewportRef?.current?.stepAzimuthDeg(45)}
            className="px-2 sm:px-2.5 py-1.5 font-mono text-[10px] sm:text-[11px] text-[#171717] hover:bg-[#F1F0EC] border-r border-[#B8B8B4]"
            title="Orbit Right 45°"
            aria-label="Orbit Right"
          >
            45° ⟳
          </button>
          <button
            type="button"
            onClick={() => viewportRef?.current?.stepElevationDeg(10)}
            className="px-2 sm:px-2.5 py-1.5 font-mono text-[10px] sm:text-[11px] text-[#171717] hover:bg-[#F1F0EC] border-r border-[#B8B8B4]"
            title="Raise Camera Elevation"
            aria-label="Raise Elevation"
          >
            EL +
          </button>
          <button
            type="button"
            onClick={() => viewportRef?.current?.stepElevationDeg(-10)}
            className="px-2 sm:px-2.5 py-1.5 font-mono text-[10px] sm:text-[11px] text-[#171717] hover:bg-[#F1F0EC] border-r border-[#B8B8B4]"
            title="Lower Camera Elevation"
            aria-label="Lower Elevation"
          >
            EL −
          </button>
          <button
            type="button"
            onClick={() => viewportRef?.current?.zoomBy(0.84)}
            className="px-2 sm:px-2.5 py-1.5 font-mono text-xs text-[#171717] hover:bg-[#F1F0EC] border-r border-[#B8B8B4]"
            title="Zoom In"
            aria-label="Zoom In"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => viewportRef?.current?.zoomBy(1.18)}
            className="px-2 sm:px-2.5 py-1.5 font-mono text-xs text-[#171717] hover:bg-[#F1F0EC] border-r border-[#B8B8B4]"
            title="Zoom Out"
            aria-label="Zoom Out"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            aria-pressed={autoRotate}
            title="Toggle continuous 360-degree auto-rotation"
            className={`px-2 sm:px-2.5 py-1.5 font-mono text-[10px] sm:text-[11px] uppercase tracking-wider border-r border-[#B8B8B4] transition-colors flex items-center gap-1.5 ${
              autoRotate
                ? "bg-[#171717] text-[#FFFFFF]"
                : "bg-[#FFFFFF] text-[#171717] hover:bg-[#F1F0EC]"
            }`}
          >
            <span
              className={`inline-block w-1.5 h-1.5 ${
                autoRotate ? "bg-[#F04B1D]" : "bg-[#B8B8B4]"
              }`}
            />
            AUTO ROTATE
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoRotate(false);
              viewportRef?.current?.resetCamera();
            }}
            className="px-2 sm:px-2.5 py-1.5 font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#171717] hover:bg-[#F04B1D] hover:text-white transition-colors"
          >
            RESET VIEW
          </button>
        </div>
      </div>
    </div>
  );
}
