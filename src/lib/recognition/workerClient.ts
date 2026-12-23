import type { PreprocessConfig, PreprocessOutput, RawWallSegment } from "./types";

interface PendingTask {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
}

export class FloorplanCvWorkerClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingTask>();
  private activeRequestId: number | null = null;

  private ensureWorker(): Worker {
    if (typeof window === "undefined") {
      throw new Error("OpenCV worker can only run in the browser.");
    }
    if (!this.worker) {
      const worker = new Worker("/workers/floorplan-cv.worker.js");
      worker.onmessage = (event: MessageEvent) => {
        const { id, ok, payload, error } = event.data || {};
        const task = this.pending.get(id);
        if (!task) return;
        this.pending.delete(id);
        if (this.activeRequestId === id) {
          this.activeRequestId = null;
        }
        if (ok) {
          task.resolve(payload);
        } else {
          task.reject(new Error(typeof error === "string" ? error : "OpenCV processing error."));
        }
      };
      worker.onerror = (err) => {
        const message = err.message || "OpenCV Web Worker crashed.";
        for (const task of this.pending.values()) {
          task.reject(new Error(message));
        }
        this.pending.clear();
        this.activeRequestId = null;
      };
      this.worker = worker;
    }
    return this.worker;
  }

  private send<T>(type: string, payload: unknown, transfer: Transferable[] = []): Promise<T> {
    const worker = this.ensureWorker();
    const id = this.nextId++;
    this.activeRequestId = id;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
      });
      worker.postMessage({ id, type, payload }, transfer);
    });
  }

  cancelActive(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    for (const task of this.pending.values()) {
      task.reject(new Error("Recognition cancelled by user."));
    }
    this.pending.clear();
    this.activeRequestId = null;
  }

  async init(): Promise<void> {
    await this.send<{ ready: boolean }>("INIT", {});
  }

  async preprocessImage(
    imageData: ImageData,
    config: PreprocessConfig
  ): Promise<PreprocessOutput> {
    // Copy buffer so caller retains original ImageData if needed
    const rgbaCopy = new Uint8ClampedArray(imageData.data);
    const raw = await this.send<{
      width: number;
      height: number;
      originalBuffer: ArrayBuffer;
      thresholdBuffer: ArrayBuffer;
      wallMaskBuffer: ArrayBuffer;
      rawSegments: RawWallSegment[];
      diagnostics: PreprocessOutput["diagnostics"];
    }>(
      "PREPROCESS_IMAGE",
      {
        width: imageData.width,
        height: imageData.height,
        rgbaBuffer: rgbaCopy.buffer,
        config,
      },
      [rgbaCopy.buffer]
    );

    return {
      width: raw.width,
      height: raw.height,
      originalRgba: new Uint8ClampedArray(raw.originalBuffer),
      thresholdRgba: new Uint8ClampedArray(raw.thresholdBuffer),
      wallMaskRgba: new Uint8ClampedArray(raw.wallMaskBuffer),
      rawSegments: raw.rawSegments ?? [],
      diagnostics: raw.diagnostics,
    };
  }

  terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    for (const task of this.pending.values()) {
      task.reject(new Error("Recognition worker terminated."));
    }
    this.pending.clear();
  }
}
