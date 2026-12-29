import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import {
  QR_FILE_FORMATS,
  QR_HANDOFF_CARD,
  QR_PARAMS,
  QR_SCAN_LIMITS,
} from "../../src/features/qr/spec.ts";

const OUTPUT_PATH =
  "Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/qrtools/QrSpec.kt";
const VALID_ECL = new Set(["L", "M", "Q", "H"]);

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Invalid QR spec: ${message}`);
  }
}

function toKotlinColor(hex) {
  assert(
    typeof hex === "string" && /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(hex),
    `expected #RRGGBB or #RRGGBBAA color, got ${String(hex)}`,
  );
  const raw = hex.slice(1).toUpperCase();
  const argb = raw.length === 6 ? `FF${raw}` : `${raw.slice(6)}${raw.slice(0, 6)}`;
  return `0x${argb}.toInt()`;
}

function toKotlinFloat(value) {
  assert(Number.isFinite(value), `expected finite number, got ${String(value)}`);
  return `${value}f`;
}

function toKotlinChar(code) {
  assert(
    Number.isInteger(code) && code >= 0 && code <= 0xff_ff,
    `expected UTF-16 char code, got ${String(code)}`,
  );
  return `'\\u${code.toString(16).toUpperCase().padStart(4, "0")}'`;
}

function toKotlinString(value) {
  assert(typeof value === "string", `expected string, got ${typeof value}`);
  const escaped = value
    .replaceAll("\\", String.raw`\\`)
    .replaceAll('"', String.raw`\"`)
    .replaceAll("\n", String.raw`\n`)
    .replaceAll("\r", String.raw`\r`)
    .replaceAll("\t", String.raw`\t`)
    .replaceAll("$", String.raw`\$`);
  return `"${escaped}"`;
}

function toKotlinStringSet(values, indent = "  ") {
  assert(Array.isArray(values), "expected string array");
  const lines = values.map((value) => `${indent}  ${toKotlinString(value)},`);
  return ["setOf(", ...lines, `${indent})`].join("\n");
}

function toKotlinByteArray(bytes) {
  assert(Array.isArray(bytes) && bytes.length > 0, "expected non-empty byte array");
  const items = bytes.map((byte) => {
    assert(
      Number.isInteger(byte) && byte >= 0 && byte <= 0xff,
      `expected byte 0..255, got ${String(byte)}`,
    );
    return `0x${byte.toString(16).toUpperCase().padStart(2, "0")}.toByte()`;
  });
  return `byteArrayOf(${items.join(", ")})`;
}

function validateSpec() {
  assert(QR_PARAMS.maxPayloadLength > 0, "maxPayloadLength must be > 0");
  assert(
    QR_PARAMS.minPayloadCharCode <= QR_PARAMS.maxPayloadCharCode,
    "minPayloadCharCode must be <= maxPayloadCharCode",
  );
  assert(QR_PARAMS.standaloneSizePx > 0, "standaloneSizePx must be > 0");
  assert(QR_PARAMS.cardQrSizePx > 0, "cardQrSizePx must be > 0");
  assert(QR_PARAMS.marginModules >= 4, "marginModules must be >= 4");
  assert(VALID_ECL.has(QR_PARAMS.errorCorrection), "unsupported errorCorrection");
  assert(QR_PARAMS.pngQuality >= 0 && QR_PARAMS.pngQuality <= 100, "pngQuality out of range");

  const { qrFrame, label, width, height } = QR_HANDOFF_CARD;
  assert(width > 0 && height > 0, "card dimensions must be > 0");
  assert(
    qrFrame.right - qrFrame.left - 2 * qrFrame.qrPadding === QR_PARAMS.cardQrSizePx,
    "qrFrame inner width must equal cardQrSizePx",
  );
  assert(
    qrFrame.bottom - qrFrame.top - 2 * qrFrame.qrPadding === QR_PARAMS.cardQrSizePx,
    "qrFrame inner height must equal cardQrSizePx",
  );
  assert(
    label.minFontSize > 0 && label.minFontSize <= label.maxFontSize,
    "label font size bounds invalid",
  );
  assert(label.fontSizeStep > 0, "label fontSizeStep must be > 0");
  assert(label.maxWidthPx > 0 && label.maxWidthPx <= width, "label maxWidthPx invalid");
  assert(label.maxLines > 0, "label maxLines must be > 0");

  for (const [key, value] of Object.entries(QR_SCAN_LIMITS)) {
    assert(Number.isInteger(value) && value > 0, `scan limit ${key} must be a positive integer`);
  }
  assert(
    QR_SCAN_LIMITS.maxArchiveEntryBytes <= QR_SCAN_LIMITS.maxArchiveTotalBytes,
    "maxArchiveEntryBytes must be <= maxArchiveTotalBytes",
  );
  assert(
    QR_SCAN_LIMITS.targetImageLongestPx <= QR_SCAN_LIMITS.maxImageDimensionPx,
    "targetImageLongestPx must be <= maxImageDimensionPx",
  );
}

export function renderQrSpecKotlin() {
  validateSpec();
  const { background, brand, decorCircles, label, qrFrame } = QR_HANDOFF_CARD;
  const qrLeft = qrFrame.left + qrFrame.qrPadding;
  const qrTop = qrFrame.top + qrFrame.qrPadding;

  const circleLines = decorCircles.map(
    (circle) =>
      `    DecorCircle(${toKotlinColor(circle.color)}, ${toKotlinFloat(circle.cx)}, ${toKotlinFloat(circle.cy)}, ${toKotlinFloat(circle.radius)}),`,
  );

  return [
    "// Generated from src/features/qr/spec.ts by bun scripts/sync/qr-spec.mjs. Do not edit by hand.",
    "package com.margelo.nitro.app.qrtools",
    "",
    "import java.util.Locale",
    "",
    "internal object QrSpec {",
    "  internal data class DecorCircle(",
    "    val color: Int,",
    "    val cx: Float,",
    "    val cy: Float,",
    "    val radius: Float,",
    "  )",
    "",
    "  // QR encoding and verification parameters",
    `  const val MAX_PAYLOAD_LENGTH: Int = ${QR_PARAMS.maxPayloadLength}`,
    `  const val MIN_PAYLOAD_CHAR: Char = ${toKotlinChar(QR_PARAMS.minPayloadCharCode)}`,
    `  const val MAX_PAYLOAD_CHAR: Char = ${toKotlinChar(QR_PARAMS.maxPayloadCharCode)}`,
    `  const val STANDALONE_SIZE_PX: Int = ${QR_PARAMS.standaloneSizePx}`,
    `  const val CARD_QR_SIZE_PX: Int = ${QR_PARAMS.cardQrSizePx}`,
    `  const val MARGIN_MODULES: Int = ${QR_PARAMS.marginModules}`,
    `  const val ERROR_CORRECTION_LEVEL: String = ${toKotlinString(QR_PARAMS.errorCorrection)}`,
    `  const val PNG_QUALITY: Int = ${QR_PARAMS.pngQuality}`,
    `  val INK_COLOR: Int = ${toKotlinColor(QR_PARAMS.inkColor)}`,
    `  val PREVIEW_INK_COLOR: Int = ${toKotlinColor(QR_PARAMS.previewInkColor)}`,
    `  val BACKGROUND_COLOR: Int = ${toKotlinColor(QR_PARAMS.backgroundColor)}`,
    "",
    "  // Handoff card geometry, typography, and colors",
    `  const val CARD_WIDTH_PX: Int = ${QR_HANDOFF_CARD.width}`,
    `  const val CARD_HEIGHT_PX: Int = ${QR_HANDOFF_CARD.height}`,
    `  val CARD_GRADIENT_START_COLOR: Int = ${toKotlinColor(background.gradientStartColor)}`,
    `  val CARD_GRADIENT_END_COLOR: Int = ${toKotlinColor(background.gradientEndColor)}`,
    `  const val CARD_GRADIENT_START_X: Float = ${toKotlinFloat(background.gradientStartX)}`,
    `  const val CARD_GRADIENT_START_Y: Float = ${toKotlinFloat(background.gradientStartY)}`,
    `  const val CARD_GRADIENT_END_X: Float = ${toKotlinFloat(background.gradientEndX)}`,
    `  const val CARD_GRADIENT_END_Y: Float = ${toKotlinFloat(background.gradientEndY)}`,
    "  val CARD_DECOR_CIRCLES: List<DecorCircle> = listOf(",
    ...circleLines,
    "  )",
    `  const val CARD_BRAND_TEXT: String = ${toKotlinString(brand.text)}`,
    `  val CARD_BRAND_COLOR: Int = ${toKotlinColor(brand.color)}`,
    `  const val CARD_BRAND_FONT_SIZE: Float = ${toKotlinFloat(brand.fontSize)}`,
    `  const val CARD_BRAND_BOLD: Boolean = ${brand.bold}`,
    `  const val CARD_BRAND_X: Float = ${toKotlinFloat(brand.x)}`,
    `  const val CARD_BRAND_BASELINE_Y: Float = ${toKotlinFloat(brand.baselineY)}`,
    `  val CARD_FRAME_COLOR: Int = ${toKotlinColor(qrFrame.color)}`,
    `  const val CARD_FRAME_LEFT: Float = ${toKotlinFloat(qrFrame.left)}`,
    `  const val CARD_FRAME_TOP: Float = ${toKotlinFloat(qrFrame.top)}`,
    `  const val CARD_FRAME_RIGHT: Float = ${toKotlinFloat(qrFrame.right)}`,
    `  const val CARD_FRAME_BOTTOM: Float = ${toKotlinFloat(qrFrame.bottom)}`,
    `  const val CARD_FRAME_CORNER_RADIUS: Float = ${toKotlinFloat(qrFrame.cornerRadius)}`,
    `  const val CARD_QR_LEFT: Float = ${toKotlinFloat(qrLeft)}`,
    `  const val CARD_QR_TOP: Float = ${toKotlinFloat(qrTop)}`,
    `  val CARD_LABEL_COLOR: Int = ${toKotlinColor(label.color)}`,
    `  const val CARD_LABEL_MAX_WIDTH_PX: Int = ${label.maxWidthPx}`,
    `  const val CARD_LABEL_MAX_FONT_SIZE: Float = ${toKotlinFloat(label.maxFontSize)}`,
    `  const val CARD_LABEL_MIN_FONT_SIZE: Float = ${toKotlinFloat(label.minFontSize)}`,
    `  const val CARD_LABEL_FONT_SIZE_STEP: Float = ${toKotlinFloat(label.fontSizeStep)}`,
    `  const val CARD_LABEL_MAX_LINES: Int = ${label.maxLines}`,
    `  const val CARD_LABEL_INCLUDE_PAD: Boolean = ${label.includePad}`,
    "",
    "  // Scan limits",
    `  const val HEADER_SNIFF_BYTES: Int = ${QR_SCAN_LIMITS.headerSniffBytes}`,
    `  const val MAX_PDF_BYTES: Long = ${QR_SCAN_LIMITS.maxPdfBytes}L`,
    `  const val MAX_PDF_PAGES: Int = ${QR_SCAN_LIMITS.maxPdfPages}`,
    `  const val PDF_TARGET_LONGEST_PX: Int = ${QR_SCAN_LIMITS.pdfTargetLongestPx}`,
    `  const val MAX_ARCHIVE_ENTRIES: Int = ${QR_SCAN_LIMITS.maxArchiveEntries}`,
    `  const val MAX_ARCHIVE_FILES: Int = ${QR_SCAN_LIMITS.maxArchiveFiles}`,
    `  const val MAX_ARCHIVE_ENTRY_BYTES: Long = ${QR_SCAN_LIMITS.maxArchiveEntryBytes}L`,
    `  const val MAX_ARCHIVE_TOTAL_BYTES: Long = ${QR_SCAN_LIMITS.maxArchiveTotalBytes}L`,
    `  const val MAX_IMAGE_DIMENSION_PX: Int = ${QR_SCAN_LIMITS.maxImageDimensionPx}`,
    `  const val TARGET_IMAGE_LONGEST_PX: Int = ${QR_SCAN_LIMITS.targetImageLongestPx}`,
    `  const val MAX_DECODE_PIXELS: Long = ${QR_SCAN_LIMITS.maxDecodePixels}L`,
    `  const val STREAM_BUFFER_BYTES: Int = ${QR_SCAN_LIMITS.streamBufferBytes}`,
    "",
    "  // Supported file formats and magic bytes",
    `  const val IMAGE_MIME_PREFIX: String = ${toKotlinString(QR_FILE_FORMATS.imageMimePrefix)}`,
    `  const val PDF_MIME_TYPE: String = ${toKotlinString(QR_FILE_FORMATS.pdfMimeType)}`,
    `  const val WILDCARD_MIME_TYPE: String = ${toKotlinString(QR_FILE_FORMATS.wildcardMimeType)}`,
    `  val PDF_EXTENSIONS: Set<String> = ${toKotlinStringSet(QR_FILE_FORMATS.pdfExtensions)}`,
    `  val IMAGE_EXTENSIONS: Set<String> = ${toKotlinStringSet(QR_FILE_FORMATS.imageExtensions)}`,
    `  val SUPPORTED_SHARE_MIME_TYPES: Set<String> = ${toKotlinStringSet(QR_FILE_FORMATS.supportedShareMimeTypes)}`,
    `  val PDF_MAGIC_BYTES: ByteArray = ${toKotlinByteArray(QR_FILE_FORMATS.pdfMagicBytes)}`,
    `  val ZIP_MAGIC_BYTES: ByteArray = ${toKotlinByteArray(QR_FILE_FORMATS.zipMagicBytes)}`,
    `  val IGNORED_ARCHIVE_DIR_PREFIXES: Set<String> = ${toKotlinStringSet(QR_FILE_FORMATS.ignoredArchiveDirPrefixes)}`,
    `  val IGNORED_ARCHIVE_FILE_PREFIXES: Set<String> = ${toKotlinStringSet(QR_FILE_FORMATS.ignoredArchiveFilePrefixes)}`,
    "",
    "  internal fun normalizeMimeType(mimeType: String?): String? =",
    "    mimeType?.substringBefore(';')?.trim()?.lowercase(Locale.ROOT)",
    "}",
    "",
  ].join("\n");
}

function normalizeNewlines(text) {
  return text.replaceAll("\r\n", "\n");
}

const args = new Set(process.argv.slice(2));
const generated = renderQrSpecKotlin();

if (args.has("--stdout")) {
  process.stdout.write(generated);
  process.exit(0);
}

const targetPath = resolve(import.meta.dirname, "../..", OUTPUT_PATH);
if (args.has("--check")) {
  if (!existsSync(targetPath)) {
    process.stderr.write(`Missing generated file: ${OUTPUT_PATH}\nRun 'bun scripts/sync/qr-spec.mjs'.\n`);
    process.exit(1);
  }
  const current = normalizeNewlines(readFileSync(targetPath, "utf8"));
  if (current !== generated) {
    process.stderr.write(`Generated file is out of date: ${OUTPUT_PATH}\nRun 'bun scripts/sync/qr-spec.mjs'.\n`);
    process.exit(1);
  }
  process.exit(0);
}

if (!existsSync(targetPath) || normalizeNewlines(readFileSync(targetPath, "utf8")) !== generated) {
  writeFileSync(targetPath, generated, "utf8");
}
