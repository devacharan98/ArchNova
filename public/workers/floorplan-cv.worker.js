/**
 * ArchNova Intelligence — OpenCV.js Web Worker
 * Runs computer-vision preprocessing and vector extraction off the main UI thread.
 */

let cvInstance = null;
let cvReadyPromise = null;

function ensureOpenCvReady() {
  if (cvInstance && typeof cvInstance.Mat === "function") {
    return Promise.resolve(cvInstance);
  }
  if (cvReadyPromise) {
    return cvReadyPromise;
  }

  cvReadyPromise = new Promise((resolve, reject) => {
    try {
      self.Module = self.Module || {};
      if (typeof self.document === "undefined") {
        self.document = {
          currentScript: { src: "/opencv/opencv.js" },
        };
      }

      self.importScripts("/opencv/opencv.js");

      const finish = (resolvedCv) => {
        cvInstance = resolvedCv;
        resolve(resolvedCv);
      };

      const candidate = self.cv;
      if (candidate && typeof candidate.then === "function") {
        candidate.then(finish).catch(reject);
        return;
      }

      if (candidate && typeof candidate.Mat === "function") {
        finish(candidate);
        return;
      }

      if (candidate) {
        candidate.onRuntimeInitialized = () => finish(candidate);
        return;
      }

      reject(new Error("OpenCV.js did not expose global `cv` inside worker."));
    } catch (err) {
      cvReadyPromise = null;
      reject(err instanceof Error ? err : new Error("Failed to load OpenCV.js worker."));
    }
  });

  return cvReadyPromise;
}

function estimateSkewAngleDeg(cv, binaryInvMat, width, height) {
  const lines = new cv.Mat();
  try {
    const minLen = Math.max(28, Math.round(Math.min(width, height) * 0.08));
    cv.HoughLinesP(binaryInvMat, lines, 1, Math.PI / 180, 55, minLen, 10);

    const lineCount =
      lines.rows === 0 || lines.cols === 0 ? 0 : lines.rows * lines.cols;
    if (lineCount === 0) return 0;

    // Bin angles folded to [-45, +45] relative to horizontal/vertical axes
    const bins = new Map();
    for (let i = 0; i < lineCount; i += 1) {
      const x1 = lines.data32S[i * 4];
      const y1 = lines.data32S[i * 4 + 1];
      const x2 = lines.data32S[i * 4 + 2];
      const y2 = lines.data32S[i * 4 + 3];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < minLen) continue;

      let deg = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
      // Fold to [-45, 45]
      while (deg > 45) deg -= 90;
      while (deg < -45) deg += 90;

      if (Math.abs(deg) > 15) continue;
      const bucket = Math.round(deg * 2) / 2;
      bins.set(bucket, (bins.get(bucket) || 0) + len);
    }

    let bestAngle = 0;
    let bestWeight = 0;
    for (const [angle, weight] of bins.entries()) {
      if (weight > bestWeight) {
        bestWeight = weight;
        bestAngle = angle;
      }
    }
    return bestAngle;
  } finally {
    lines.delete();
  }
}

function sampleSegmentStats(width, height, wallBytes, coreBytes, distFloat32, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) {
    return { thicknessPx: 4, coreSupportRatio: 0, coverageRatio: 0 };
  }
  const nx = -dy / len;
  const ny = dx / len;
  const samples = Math.max(7, Math.min(25, Math.round(len / 12)));

  let wallHits = 0;
  let coreHits = 0;
  const widths = [];

  for (let i = 0; i < samples; i += 1) {
    const t = samples === 1 ? 0.5 : i / (samples - 1);
    const sx = x1 + dx * t;
    const sy = y1 + dy * t;

    let hitWall = false;
    let hitCore = false;
    let maxHalfW = 0;

    // Sample across +/-2px for wall continuity, +/-1px for structural core
    for (let p = -2; p <= 2; p += 1) {
      const ix = Math.round(sx + nx * p);
      const iy = Math.round(sy + ny * p);
      if (ix < 0 || ix >= width || iy < 0 || iy >= height) continue;
      const idx = iy * width + ix;
      if (wallBytes[idx] > 127) {
        hitWall = true;
        const d = distFloat32[idx];
        if (d > maxHalfW) maxHalfW = d;
      }
      if (Math.abs(p) <= 1 && coreBytes[idx] > 127) {
        hitCore = true;
      }
    }

    if (hitWall) {
      wallHits += 1;
      if (maxHalfW > 0) widths.push(maxHalfW * 2);
    }
    if (hitCore) {
      coreHits += 1;
    }
  }

  widths.sort((a, b) => a - b);
  const medianThickness =
    widths.length > 0 ? widths[Math.floor(widths.length / 2)] : 4;

  return {
    thicknessPx: Math.round(Math.min(28, Math.max(3, medianThickness)) * 10) / 10,
    coreSupportRatio: Math.round((coreHits / samples) * 100) / 100,
    coverageRatio: Math.round((wallHits / samples) * 100) / 100,
  };
}

function extractRawWallSegments(cv, wallMask, structuralCore, width, height) {
  const minDim = Math.min(width, height);
  const minLen = Math.max(22, Math.round(minDim * 0.032));

  const distMat = new cv.Mat();
  const linesCore = new cv.Mat();
  const linesFull = new cv.Mat();

  try {
    cv.distanceTransform(wallMask, distMat, cv.DIST_L2, 3);
    cv.HoughLinesP(structuralCore, linesCore, 1, Math.PI / 180, 38, minLen, 14);
    cv.HoughLinesP(wallMask, linesFull, 1, Math.PI / 180, 50, minLen, 12);

    const wallBytes = wallMask.data;
    const coreBytes = structuralCore.data;
    const distFloat32 = distMat.data32F;

    const raw = [];
    const collect = (mat, cap) => {
      const total = mat.rows === 0 || mat.cols === 0 ? 0 : mat.rows * mat.cols;
      const count = Math.min(total, cap);
      for (let i = 0; i < count; i += 1) {
        const px1 = mat.data32S[i * 4];
        const py1 = mat.data32S[i * 4 + 1];
        const px2 = mat.data32S[i * 4 + 2];
        const py2 = mat.data32S[i * 4 + 3];
        if (Math.hypot(px2 - px1, py2 - py1) < minLen) continue;
        const stats = sampleSegmentStats(
          width,
          height,
          wallBytes,
          coreBytes,
          distFloat32,
          px1,
          py1,
          px2,
          py2
        );
        raw.push({
          px1,
          py1,
          px2,
          py2,
          ...stats,
        });
      }
    };

    collect(linesCore, 350);
    collect(linesFull, 250);
    return raw;
  } finally {
    distMat.delete();
    linesCore.delete();
    linesFull.delete();
  }
}

function runPreprocess(cv, payload) {
  const startMs = performance.now();
  const { width, height, rgbaBuffer, config } = payload;

  const mats = [];
  const track = (mat) => {
    mats.push(mat);
    return mat;
  };

  try {
    const srcData = new ImageData(new Uint8ClampedArray(rgbaBuffer), width, height);
    const src = track(cv.matFromImageData(srcData));
    const gray = track(new cv.Mat());
    const blurred = track(new cv.Mat());
    const threshInv = track(new cv.Mat());

    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

    const blurSize = config.preset === "cad" ? 3 : 5;
    cv.GaussianBlur(gray, blurred, new cv.Size(blurSize, blurSize), 0);

    let blockSize = Math.max(31, Math.round(config.blockSize || 41));
    if (blockSize % 2 === 0) blockSize += 1;
    const thresholdC = Math.max(2, Math.round(config.thresholdC || 10));

    cv.adaptiveThreshold(
      blurred,
      threshInv,
      255,
      cv.ADAPTIVE_THRESH_GAUSSIAN_C,
      cv.THRESH_BINARY_INV,
      blockSize,
      thresholdC
    );

    // Ensure deep dark wall interiors never hollow out without turning photo shadows into false walls
    const darkCap = config.preset === "photo" ? 38 : 75;
    const darkCore = track(new cv.Mat());
    cv.threshold(blurred, darkCore, darkCap, 255, cv.THRESH_BINARY_INV);
    cv.bitwise_or(threshInv, darkCore, threshInv);

    let activeThresh = threshInv;
    let activeOriginal = src;
    let skewAngleDeg = 0;

    if (config.enableDeskew) {
      skewAngleDeg = estimateSkewAngleDeg(cv, threshInv, width, height);
      if (Math.abs(skewAngleDeg) >= 0.35 && Math.abs(skewAngleDeg) <= 15) {
        const deskewed = track(new cv.Mat());
        const deskewedSrc = track(new cv.Mat());
        const center = new cv.Point(width / 2, height / 2);
        const rotMat = track(cv.getRotationMatrix2D(center, skewAngleDeg, 1.0));
        cv.warpAffine(
          threshInv,
          deskewed,
          rotMat,
          new cv.Size(width, height),
          cv.INTER_NEAREST,
          cv.BORDER_CONSTANT,
          new cv.Scalar(0, 0, 0, 0)
        );
        cv.warpAffine(
          src,
          deskewedSrc,
          rotMat,
          new cv.Size(width, height),
          cv.INTER_LINEAR,
          cv.BORDER_CONSTANT,
          new cv.Scalar(255, 255, 255, 255)
        );
        activeThresh = deskewed;
        activeOriginal = deskewedSrc;
      }
    }

    // Morphological wall-mask isolation: suppress thin noise, bridge slight wall gaps
    const kSize = Math.max(3, Math.round(config.morphKernelSize || 3));
    const openKernel = track(
      cv.Mat.ones(
        Math.max(2, Math.floor(kSize * 0.7)),
        Math.max(2, Math.floor(kSize * 0.7)),
        cv.CV_8U
      )
    );
    const closeKernel = track(cv.Mat.ones(kSize, kSize, cv.CV_8U));
    const structDim = config.preset === "sketch" ? 3 : Math.max(5, kSize + 2);
    const structKernel = track(cv.Mat.ones(structDim, structDim, cv.CV_8U));

    const opened = track(new cv.Mat());
    const wallMask = track(new cv.Mat());
    const structuralCore = track(new cv.Mat());
    cv.morphologyEx(activeThresh, opened, cv.MORPH_OPEN, openKernel);
    cv.morphologyEx(opened, wallMask, cv.MORPH_CLOSE, closeKernel);
    // Isolate thick structural walls (>=5px) from thin furniture/dimension/text lines
    cv.morphologyEx(wallMask, structuralCore, cv.MORPH_OPEN, structKernel);

    const rawSegments = extractRawWallSegments(
      cv,
      wallMask,
      structuralCore,
      width,
      height
    );

    // Build readable black-on-white threshold preview RGBA
    const threshWhiteBg = track(new cv.Mat());
    const threshRgbaMat = track(new cv.Mat());
    cv.bitwise_not(activeThresh, threshWhiteBg);
    cv.cvtColor(threshWhiteBg, threshRgbaMat, cv.COLOR_GRAY2RGBA);

    // Build editorial Signal-Orange/White wall mask on Carbon Black RGBA
    const wallMaskRgba = new Uint8ClampedArray(width * height * 4);
    const maskBytes = wallMask.data;
    const coreBytes = structuralCore.data;
    for (let i = 0; i < width * height; i += 1) {
      const p = i * 4;
      if (coreBytes[i] > 127) {
        // Primary structural wall core in Signal Orange (#F04B1D)
        wallMaskRgba[p] = 240;
        wallMaskRgba[p + 1] = 75;
        wallMaskRgba[p + 2] = 29;
        wallMaskRgba[p + 3] = 255;
      } else if (maskBytes[i] > 127) {
        // Thin/secondary stroke in Concrete Grey (#B8B8B4)
        wallMaskRgba[p] = 184;
        wallMaskRgba[p + 1] = 184;
        wallMaskRgba[p + 2] = 180;
        wallMaskRgba[p + 3] = 255;
      } else {
        // Carbon Black backdrop (#171717)
        wallMaskRgba[p] = 23;
        wallMaskRgba[p + 1] = 23;
        wallMaskRgba[p + 2] = 23;
        wallMaskRgba[p + 3] = 255;
      }
    }

    const originalRgba = new Uint8ClampedArray(activeOriginal.data);
    const thresholdRgba = new Uint8ClampedArray(threshRgbaMat.data);
    const nonZero = cv.countNonZero(wallMask);
    const wallPixelRatio = nonZero / Math.max(1, width * height);
    const processingMs = Math.round(performance.now() - startMs);

    return {
      width,
      height,
      originalBuffer: originalRgba.buffer,
      thresholdBuffer: thresholdRgba.buffer,
      wallMaskBuffer: wallMaskRgba.buffer,
      rawSegments,
      diagnostics: {
        width,
        height,
        skewAngleDeg: Math.round(skewAngleDeg * 100) / 100,
        wallPixelRatio: Math.round(wallPixelRatio * 10000) / 10000,
        rawSegmentCount: rawSegments.length,
        refinedWallCount: 0,
        processingMs,
      },
    };
  } finally {
    for (let i = mats.length - 1; i >= 0; i -= 1) {
      try {
        mats[i].delete();
      } catch {
        // Ignore already freed mat
      }
    }
  }
}

self.onmessage = async (event) => {
  const { id, type, payload } = event.data || {};
  try {
    const cv = await ensureOpenCvReady();

    if (type === "INIT") {
      self.postMessage({ id, ok: true, payload: { ready: true } });
      return;
    }

    if (type === "PREPROCESS_IMAGE") {
      const result = runPreprocess(cv, payload);
      self.postMessage(
        { id, ok: true, payload: result },
        [result.originalBuffer, result.thresholdBuffer, result.wallMaskBuffer]
      );
      return;
    }

    self.postMessage({ id, ok: false, error: `Unknown worker task: ${type}` });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : "OpenCV worker processing failed.",
    });
  }
};
