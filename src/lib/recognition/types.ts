export type InputPreset = "cad" | "sketch" | "photo";

export type ConfidenceTier = "high" | "medium" | "low";

export interface PreprocessConfig {
  preset: InputPreset;
  blockSize: number;
  thresholdC: number;
  morphKernelSize: number;
  enableDeskew: boolean;
}

export const PRESET_DEFAULTS: Record<InputPreset, PreprocessConfig> = {
  cad: {
    preset: "cad",
    blockSize: 41,
    thresholdC: 10,
    morphKernelSize: 3,
    enableDeskew: true,
  },
  sketch: {
    preset: "sketch",
    blockSize: 45,
    thresholdC: 12,
    morphKernelSize: 5,
    enableDeskew: true,
  },
  photo: {
    preset: "photo",
    blockSize: 51,
    thresholdC: 14,
    morphKernelSize: 5,
    enableDeskew: true,
  },
};

export interface RawWallSegment {
  px1: number;
  py1: number;
  px2: number;
  py2: number;
  thicknessPx: number;
  coreSupportRatio: number;
  coverageRatio: number;
}

export interface PreprocessDiagnostics {
  width: number;
  height: number;
  skewAngleDeg: number;
  wallPixelRatio: number;
  rawSegmentCount: number;
  refinedWallCount: number;
  processingMs: number;
}

export interface PreprocessOutput {
  width: number;
  height: number;
  originalRgba: Uint8ClampedArray;
  thresholdRgba: Uint8ClampedArray;
  wallMaskRgba: Uint8ClampedArray;
  rawSegments: RawWallSegment[];
  diagnostics: PreprocessDiagnostics;
}

export interface DetectedOpening {
  id: string;
  type: "door" | "window";
  px1: number;
  py1: number;
  px2: number;
  py2: number;
  thicknessPx: number;
  confidence: number;
  tier: ConfidenceTier;
  accepted: boolean;
  reason: string;
}

export interface DetectedWall {
  id: string;
  /** Pixel coordinates in preprocessed image space */
  px1: number;
  py1: number;
  px2: number;
  py2: number;
  thicknessPx: number;
  confidence: number;
  tier: ConfidenceTier;
  accepted: boolean;
}

export interface RoomTileRect {
  px: number;
  py: number;
  widthPx: number;
  heightPx: number;
}

export interface DetectedRoom {
  id: string;
  name: string;
  material?: "concrete" | "slate" | "timber" | "terrazzo";
  /** Non-overlapping, gapless rectangular tiles covering irregular room shape */
  tiles: RoomTileRect[];
  /** Bounding box in pixels */
  px: number;
  py: number;
  widthPx: number;
  heightPx: number;
  /** Exact interior pixel area (sum of tile areas) */
  areaPx: number;
  confidence: number;
  tier: ConfidenceTier;
  accepted: boolean;
}

export interface ScaleCalibration {
  metersPerPx: number;
  referenceLabel: string;
}

export interface RecognitionDraft {
  sourceName: string;
  sourceDataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  processedWidth: number;
  processedHeight: number;
  config: PreprocessConfig;
  diagnostics: PreprocessDiagnostics;
  scale: ScaleCalibration;
  walls: DetectedWall[];
  rooms: DetectedRoom[];
  openings: DetectedOpening[];
}
