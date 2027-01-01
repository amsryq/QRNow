import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import type { ReaderOptions } from "zxing-wasm/reader";

void prepareZXingModule({
  overrides: {
    locateFile: (path, prefix) =>
      path.endsWith(".wasm") ? "/zxing_reader.wasm" : prefix + path,
  },
  fireImmediately: true,
});

export type DecodeMode = "fast" | "camera-hard" | "photo";

interface DecodeRequest {
  readonly id: number;
  readonly imageData: ImageData;
  readonly mode: DecodeMode;
}

interface DecodeResponse {
  readonly id: number;
  readonly texts?: ReadonlyArray<string>;
  readonly error?: string;
}

// QR codes have 3 finder patterns and are already 360-degree rotation-invariant
// in ZXing-C++; disabling tryRotate avoids 4x redundant scans on empty frames.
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

declare function postMessage(message: DecodeResponse): void;

async function decodeImageData(
  imageData: ImageData,
  mode: DecodeMode,
): Promise<Array<string>> {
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

function isImageData(value: unknown): value is ImageData {
  return (
    typeof value === "object" &&
    value !== null &&
    "width" in value &&
    typeof value.width === "number" &&
    "height" in value &&
    typeof value.height === "number" &&
    "data" in value &&
    ArrayBuffer.isView(value.data)
  );
}

function isDecodeMode(value: unknown): value is DecodeMode {
  return value === "fast" || value === "camera-hard" || value === "photo";
}

function isDecodeRequest(value: unknown): value is DecodeRequest {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number" &&
    "imageData" in value &&
    isImageData(value.imageData) &&
    "mode" in value &&
    isDecodeMode(value.mode)
  );
}

globalThis.addEventListener("message", (event: MessageEvent<unknown>) => {
  if (!isDecodeRequest(event.data)) {
    return;
  }
  const { id, imageData, mode } = event.data;
  void decodeImageData(imageData, mode)
    .then((texts) => {
      postMessage({ id, texts });
    })
    .catch((error: unknown) => {
      postMessage({
        id,
        error: error instanceof Error ? error.message : String(error),
      });
    });
});
