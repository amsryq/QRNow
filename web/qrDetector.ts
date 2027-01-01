import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import type { ReaderOptions } from "zxing-wasm/reader";
import { QR_SCAN_LIMITS } from "../src/features/qr/spec";
import { eligibility } from "../src/lib/duitnow";
import type { DecodeMode } from "./qrWorker";

const FAST_CAMERA_MAX_EDGE = 640;
const HARD_CAMERA_MAX_EDGE = 960;

const FAST_CAMERA_OPTIONS: ReaderOptions = {
  formats: ["QRCode"],
  tryHarder: false,
  tryRotate: false,
  tryInvert: false,
  tryDownscale: false,
  binarizer: "LocalAverage",
  maxNumberOfSymbols: 4,
};

const HARD_CAMERA_OPTIONS: ReaderOptions = {
  formats: ["QRCode"],
  tryHarder: true,
  tryRotate: false,
  tryInvert: true,
  tryDownscale: true,
  binarizer: "LocalAverage",
  maxNumberOfSymbols: 10,
};

const PHOTO_DENOISE_OPTIONS: ReaderOptions = {
  ...HARD_CAMERA_OPTIONS,
  tryDenoise: true,
  downscaleFactor: 2,
};

let directZxingConfigured = false;
let workerInstance: Worker | null = null;
let workerUnavailable = false;
let nextRequestId = 1;

const pendingRequests = new Map<
  number,
  {
    readonly resolve: (texts: ReadonlyArray<string>) => void;
    readonly reject: (error: Error) => void;
  }
>();

function getWorker(): Worker | null {
  if (workerUnavailable || typeof Worker !== "function") {
    return null;
  }
  if (workerInstance) {
    return workerInstance;
  }
  try {
    const worker = new Worker("/qr-worker.js");
    worker.onmessage = (
      event: MessageEvent<{
        readonly id: number;
        readonly texts?: ReadonlyArray<string>;
        readonly error?: string;
      }>,
    ) => {
      const pending = pendingRequests.get(event.data.id);
      if (!pending) {
        return;
      }
      pendingRequests.delete(event.data.id);
      if (event.data.error) {
        pending.reject(Error(event.data.error));
      } else {
        pending.resolve(event.data.texts ?? []);
      }
    };
    worker.onerror = () => {
      workerUnavailable = true;
      workerInstance = null;
      worker.terminate();
      for (const pending of pendingRequests.values()) {
        pending.reject(Error("QR worker failed"));
      }
      pendingRequests.clear();
    };
    workerInstance = worker;
    return worker;
  } catch {
    workerUnavailable = true;
    return null;
  }
}

async function detectWasmDirect(
  imageData: ImageData,
  mode: DecodeMode,
): Promise<ReadonlyArray<string>> {
  if (!directZxingConfigured) {
    directZxingConfigured = true;
    prepareZXingModule({
      overrides: {
        locateFile: (path, prefix) =>
          path.endsWith(".wasm") ? "/zxing_reader.wasm" : prefix + path,
      },
    });
  }
  const options =
    mode === "fast" ? FAST_CAMERA_OPTIONS : HARD_CAMERA_OPTIONS;
  const results = await readBarcodes(imageData, options);
  const texts = results
    .filter((entry) => entry.isValid && entry.text)
    .map((entry) => entry.text);
  if (texts.length > 0 || mode !== "photo") {
    return texts;
  }
  const fallback = await readBarcodes(imageData, PHOTO_DENOISE_OPTIONS);
  return fallback
    .filter((entry) => entry.isValid && entry.text)
    .map((entry) => entry.text);
}

async function detectWasm(
  imageData: ImageData,
  mode: DecodeMode,
): Promise<ReadonlyArray<string>> {
  const worker = getWorker();
  if (!worker) {
    return detectWasmDirect(imageData, mode);
  }
  const id = nextRequestId++;
  try {
    return await new Promise<ReadonlyArray<string>>((resolve, reject) => {
      pendingRequests.set(id, { resolve, reject });
      worker.postMessage({ id, imageData, mode }, [imageData.data.buffer]);
    });
  } catch {
    if (imageData.data.byteLength === 0) {
      return [];
    }
    return detectWasmDirect(imageData, mode);
  }
}

function getCanvasContext(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw Error("No canvas");
  }
  return ctx;
}

export function pickDuitNowPayload(
  texts: ReadonlyArray<string>,
): string | undefined {
  for (const raw of texts) {
    const { verdict } = eligibility(raw);
    if (verdict !== "invalid" && verdict !== "unsupported") {
      return raw;
    }
  }
  return undefined;
}

export function warmQrDetector(): void {
  const worker = getWorker();
  if (!worker && !directZxingConfigured) {
    directZxingConfigured = true;
    void prepareZXingModule({
      overrides: {
        locateFile: (path, prefix) =>
          path.endsWith(".wasm") ? "/zxing_reader.wasm" : prefix + path,
      },
      fireImmediately: true,
    });
  }
}

export async function detectCameraFrame(
  player: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  frameIndex = 0,
): Promise<string | undefined> {
  const { videoWidth, videoHeight } = player;
  if (!videoWidth || !videoHeight) {
    return undefined;
  }

  const hardPass = frameIndex % 4 === 3;
  const maxEdge = hardPass ? HARD_CAMERA_MAX_EDGE : FAST_CAMERA_MAX_EDGE;
  const scale = Math.min(1, maxEdge / Math.max(videoWidth, videoHeight));
  const width = Math.max(1, Math.round(videoWidth * scale));
  const height = Math.max(1, Math.round(videoHeight * scale));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = getCanvasContext(canvas);
  ctx.drawImage(player, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const texts = await detectWasm(imageData, hardPass ? "camera-hard" : "fast");
  return pickDuitNowPayload(texts);
}

export async function decodeCanvas(
  canvas: HTMLCanvasElement,
): Promise<string | undefined> {
  const ctx = getCanvasContext(canvas);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const texts = await detectWasm(imageData, "camera-hard");
  return pickDuitNowPayload(texts) ?? texts[0];
}

export async function decodeImageFile(file: File): Promise<string | undefined> {
  if (
    (file.type !== "" && !file.type.startsWith("image/")) ||
    file.size > 32 * 1024 * 1024
  ) {
    throw Error("Invalid image");
  }
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    const { naturalWidth: w, naturalHeight: h } = image;
    if (Math.max(w, h) > QR_SCAN_LIMITS.maxImageDimensionPx) {
      throw Error("Image too large");
    }

    const scale = Math.min(
      1,
      Math.sqrt(QR_SCAN_LIMITS.maxDecodePixels / (w * h)),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(w * scale));
    canvas.height = Math.max(1, Math.floor(h * scale));
    const ctx = getCanvasContext(canvas);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const texts = await detectWasm(imageData, "photo");

    return pickDuitNowPayload(texts) ?? texts[0];
  } finally {
    URL.revokeObjectURL(image.src);
  }
}
