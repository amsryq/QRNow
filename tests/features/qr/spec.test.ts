import { expect, test } from "bun:test";
import { resolve } from "node:path";
import {
  QR_FILE_FORMATS,
  QR_HANDOFF_CARD,
  QR_PARAMS,
  QR_SCAN_LIMITS,
} from "../../../src/features/qr/spec";

const repoRoot = resolve(import.meta.dirname, "../../..");
const generatedPath = resolve(
  repoRoot,
  "Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/qrtools/QrSpec.kt",
);
test("checked-in QrSpec.kt matches scripts/sync/qr-spec.mjs", () => {
  const result = Bun.spawnSync(["bun", "scripts/sync/qr-spec.mjs", "--check"], {
    cwd: repoRoot,
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(result.exitCode, result.stderr.toString("utf8")).toBe(0);
});

test("QR spec invariants hold", () => {
  expect(QR_PARAMS.maxPayloadLength).toBe(2048);
  expect(QR_PARAMS.minPayloadCharCode).toBe(0x20);
  expect(QR_PARAMS.maxPayloadCharCode).toBe(0x7e);
  expect(QR_PARAMS.marginModules).toBeGreaterThanOrEqual(4);
  expect(QR_PARAMS.errorCorrection).toBe("M");
  expect(QR_PARAMS.pngQuality).toBe(100);

  const { qrFrame, label, width, height } = QR_HANDOFF_CARD;
  expect(qrFrame.right - qrFrame.left - 2 * qrFrame.qrPadding).toBe(
    QR_PARAMS.cardQrSizePx,
  );
  expect(qrFrame.bottom - qrFrame.top - 2 * qrFrame.qrPadding).toBe(
    QR_PARAMS.cardQrSizePx,
  );
  expect(width - qrFrame.right).toBe(qrFrame.left);
  expect(qrFrame.bottom).toBeLessThan(height);
  expect(label.minFontSize).toBeLessThanOrEqual(label.maxFontSize);
  expect(label.fontSizeStep).toBeGreaterThan(0);
  expect(label.maxWidthPx).toBeLessThanOrEqual(width);

  expect(QR_SCAN_LIMITS.maxArchiveEntryBytes).toBeLessThanOrEqual(
    QR_SCAN_LIMITS.maxArchiveTotalBytes,
  );
  expect(QR_SCAN_LIMITS.targetImageLongestPx).toBeLessThanOrEqual(
    QR_SCAN_LIMITS.maxImageDimensionPx,
  );
  expect(new Set(QR_FILE_FORMATS.imageExtensions).size).toBe(
    QR_FILE_FORMATS.imageExtensions.length,
  );
  expect(new Set(QR_FILE_FORMATS.supportedShareMimeTypes).size).toBe(
    QR_FILE_FORMATS.supportedShareMimeTypes.length,
  );
  expect(QR_FILE_FORMATS.supportedShareMimeTypes).toContain(
    QR_FILE_FORMATS.pdfMimeType,
  );
});

test("generated QrSpec.kt converts #RRGGBB and #RRGGBBAA colors to Android ARGB", async () => {
  const kt = await Bun.file(generatedPath).text();
  expect(kt).toContain("val INK_COLOR: Int = 0xFF000000.toInt()");
  expect(kt).toContain("val PREVIEW_INK_COLOR: Int = 0xFFED2E67.toInt()");
  expect(kt).toContain("val BACKGROUND_COLOR: Int = 0xFFFFFFFF.toInt()");
  expect(kt).toContain(
    "val CARD_GRADIENT_START_COLOR: Int = 0xFF3176FF.toInt()",
  );
  expect(kt).toContain("val CARD_GRADIENT_END_COLOR: Int = 0xFF172C92.toInt()");
  expect(kt).toContain("DecorCircle(0x18FFFFFF.toInt(), -60f, 180f, 420f),");
  expect(kt).toContain("DecorCircle(0x18FFFFFF.toInt(), 1220f, 950f, 460f),");
  expect(kt).toContain("const val CARD_QR_LEFT: Float = 200f");
  expect(kt).toContain("const val CARD_QR_TOP: Float = 164f");
  expect(kt).toContain(String.raw`const val MIN_PAYLOAD_CHAR: Char = '\u0020'`);
  expect(kt).toContain(String.raw`const val MAX_PAYLOAD_CHAR: Char = '\u007E'`);
  expect(kt).toContain("const val MAX_PDF_BYTES: Long = 33554432L");
  expect(kt).toContain("const val MAX_ARCHIVE_ENTRY_BYTES: Long = 16777216L");
  expect(kt).toContain("const val MAX_ARCHIVE_TOTAL_BYTES: Long = 50331648L");
  expect(kt).toContain("const val MAX_DECODE_PIXELS: Long = 9000000L");
});

test("Android accepts the configured file types and mixed batches", async () => {
  const manifest = await Bun.file(
    resolve(repoRoot, "android/app/src/main/AndroidManifest.xml"),
  ).text();
  const filters = [
    ...manifest.matchAll(/<intent-filter>([\s\S]*?)<\/intent-filter>/g),
  ].map((match) => match[1]);
  const types = (action: string) =>
    filters
      .filter((body) => body.includes(`android.intent.action.${action}"`))
      .flatMap((body) =>
        [...body.matchAll(/android:mimeType="([^"]+)"/g)].map(
          (match) => match[1],
        ),
      );
  const accepted = [
    QR_FILE_FORMATS.imageMimePrefix + "*",
    ...QR_FILE_FORMATS.supportedShareMimeTypes,
  ];
  expect(new Set(types("SEND"))).toEqual(new Set(accepted));
  expect(new Set(types("SEND_MULTIPLE"))).toEqual(
    new Set([...accepted, QR_FILE_FORMATS.wildcardMimeType]),
  );
});
