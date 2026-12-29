export type QrErrorCorrectionLevel = "L" | "M" | "Q" | "H";

export type QrCardDecorCircle = {
  readonly color: string;
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
};

export const QR_PARAMS = {
  maxPayloadLength: 2048,
  minPayloadCharCode: 0x20,
  maxPayloadCharCode: 0x7e,
  standaloneSizePx: 1024,
  cardQrSizePx: 752,
  marginModules: 4,
  errorCorrection: "M" as QrErrorCorrectionLevel,
  pngQuality: 100,
  inkColor: "#000000",
  previewInkColor: "#ED2E67",
  backgroundColor: "#FFFFFF",
} as const;

export const QR_HANDOFF_CARD = {
  width: 1152,
  height: 1152,
  background: {
    gradientStartColor: "#3176FF",
    gradientEndColor: "#172C92",
    gradientStartX: 0,
    gradientStartY: 0,
    gradientEndX: 1152,
    gradientEndY: 1152,
  },
  // Colors follow #RRGGBBAA (matching src/ui/theme/tokens.ts).
  decorCircles: [
    { color: "#FFFFFF18", cx: -60, cy: 180, radius: 420 },
    { color: "#FFFFFF18", cx: 1220, cy: 950, radius: 460 },
  ] as ReadonlyArray<QrCardDecorCircle>,
  brand: {
    text: "QRNow",
    color: "#FFFFFF",
    fontSize: 60,
    bold: true,
    x: 1092,
    baselineY: 94,
  },
  qrFrame: {
    color: "#FFFFFF",
    left: 180,
    top: 144,
    right: 972,
    bottom: 936,
    cornerRadius: 60,
    qrPadding: 20,
  },
  label: {
    defaultText: "DuitNow QR",
    color: "#FFFFFF",
    maxWidthPx: 1040,
    maxFontSize: 84,
    minFontSize: 56,
    fontSizeStep: 2,
    maxLines: 2,
    includePad: false,
  },
} as const;

export const QR_SCAN_LIMITS = {
  headerSniffBytes: 1024,
  maxPdfBytes: 32 * 1024 * 1024,
  maxPdfPages: 25,
  pdfTargetLongestPx: 2400,
  maxArchiveEntries: 64,
  maxArchiveFiles: 32,
  maxArchiveEntryBytes: 16 * 1024 * 1024,
  maxArchiveTotalBytes: 48 * 1024 * 1024,
  maxImageDimensionPx: 32_768,
  targetImageLongestPx: 3000,
  maxDecodePixels: 9_000_000,
  streamBufferBytes: 8192,
} as const;

export const QR_FILE_FORMATS = {
  imageMimePrefix: "image/",
  pdfMimeType: "application/pdf",
  wildcardMimeType: "*/*",
  pdfExtensions: ["pdf"] as ReadonlyArray<string>,
  imageExtensions: [
    "png",
    "jpg",
    "jpeg",
    "webp",
    "gif",
    "bmp",
    "heic",
    "heif",
  ] as ReadonlyArray<string>,
  supportedShareMimeTypes: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.oasis.opendocument.text",
    "application/vnd.oasis.opendocument.presentation",
    "application/vnd.oasis.opendocument.spreadsheet",
    "application/zip",
    "application/x-zip-compressed",
  ] as ReadonlyArray<string>,
  pdfMagicBytes: [0x25, 0x50, 0x44, 0x46, 0x2d] as ReadonlyArray<number>, // %PDF-
  zipMagicBytes: [0x50, 0x4b, 0x03, 0x04] as ReadonlyArray<number>, // PK\x03\x04
  ignoredArchiveDirPrefixes: ["__macosx/"] as ReadonlyArray<string>,
  ignoredArchiveFilePrefixes: ["._"] as ReadonlyArray<string>,
} as const;
