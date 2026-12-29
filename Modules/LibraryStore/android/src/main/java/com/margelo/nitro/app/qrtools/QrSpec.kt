// Generated from src/features/qr/spec.ts by bun scripts/sync/qr-spec.mjs. Do not edit by hand.
package com.margelo.nitro.app.qrtools

import java.util.Locale

internal object QrSpec {
  internal data class DecorCircle(
    val color: Int,
    val cx: Float,
    val cy: Float,
    val radius: Float,
  )

  // QR encoding and verification parameters
  const val MAX_PAYLOAD_LENGTH: Int = 2048
  const val MIN_PAYLOAD_CHAR: Char = '\u0020'
  const val MAX_PAYLOAD_CHAR: Char = '\u007E'
  const val STANDALONE_SIZE_PX: Int = 1024
  const val CARD_QR_SIZE_PX: Int = 752
  const val MARGIN_MODULES: Int = 4
  const val ERROR_CORRECTION_LEVEL: String = "M"
  const val PNG_QUALITY: Int = 100
  val INK_COLOR: Int = 0xFF000000.toInt()
  val PREVIEW_INK_COLOR: Int = 0xFFED2E67.toInt()
  val BACKGROUND_COLOR: Int = 0xFFFFFFFF.toInt()

  // Handoff card geometry, typography, and colors
  const val CARD_WIDTH_PX: Int = 1152
  const val CARD_HEIGHT_PX: Int = 1152
  val CARD_GRADIENT_START_COLOR: Int = 0xFF3176FF.toInt()
  val CARD_GRADIENT_END_COLOR: Int = 0xFF172C92.toInt()
  const val CARD_GRADIENT_START_X: Float = 0f
  const val CARD_GRADIENT_START_Y: Float = 0f
  const val CARD_GRADIENT_END_X: Float = 1152f
  const val CARD_GRADIENT_END_Y: Float = 1152f
  val CARD_DECOR_CIRCLES: List<DecorCircle> = listOf(
    DecorCircle(0x18FFFFFF.toInt(), -60f, 180f, 420f),
    DecorCircle(0x18FFFFFF.toInt(), 1220f, 950f, 460f),
  )
  const val CARD_BRAND_TEXT: String = "QRNow"
  val CARD_BRAND_COLOR: Int = 0xFFFFFFFF.toInt()
  const val CARD_BRAND_FONT_SIZE: Float = 60f
  const val CARD_BRAND_BOLD: Boolean = true
  const val CARD_BRAND_X: Float = 1092f
  const val CARD_BRAND_BASELINE_Y: Float = 94f
  val CARD_FRAME_COLOR: Int = 0xFFFFFFFF.toInt()
  const val CARD_FRAME_LEFT: Float = 180f
  const val CARD_FRAME_TOP: Float = 144f
  const val CARD_FRAME_RIGHT: Float = 972f
  const val CARD_FRAME_BOTTOM: Float = 936f
  const val CARD_FRAME_CORNER_RADIUS: Float = 60f
  const val CARD_QR_LEFT: Float = 200f
  const val CARD_QR_TOP: Float = 164f
  val CARD_LABEL_COLOR: Int = 0xFFFFFFFF.toInt()
  const val CARD_LABEL_MAX_WIDTH_PX: Int = 1040
  const val CARD_LABEL_MAX_FONT_SIZE: Float = 84f
  const val CARD_LABEL_MIN_FONT_SIZE: Float = 56f
  const val CARD_LABEL_FONT_SIZE_STEP: Float = 2f
  const val CARD_LABEL_MAX_LINES: Int = 2
  const val CARD_LABEL_INCLUDE_PAD: Boolean = false

  // Scan limits
  const val HEADER_SNIFF_BYTES: Int = 1024
  const val MAX_PDF_BYTES: Long = 33554432L
  const val MAX_PDF_PAGES: Int = 25
  const val PDF_TARGET_LONGEST_PX: Int = 2400
  const val MAX_ARCHIVE_ENTRIES: Int = 64
  const val MAX_ARCHIVE_FILES: Int = 32
  const val MAX_ARCHIVE_ENTRY_BYTES: Long = 16777216L
  const val MAX_ARCHIVE_TOTAL_BYTES: Long = 50331648L
  const val MAX_IMAGE_DIMENSION_PX: Int = 32768
  const val TARGET_IMAGE_LONGEST_PX: Int = 3000
  const val MAX_DECODE_PIXELS: Long = 9000000L
  const val STREAM_BUFFER_BYTES: Int = 8192

  // Supported file formats and magic bytes
  const val IMAGE_MIME_PREFIX: String = "image/"
  const val PDF_MIME_TYPE: String = "application/pdf"
  const val WILDCARD_MIME_TYPE: String = "*/*"
  val PDF_EXTENSIONS: Set<String> = setOf(
    "pdf",
  )
  val IMAGE_EXTENSIONS: Set<String> = setOf(
    "png",
    "jpg",
    "jpeg",
    "webp",
    "gif",
    "bmp",
    "heic",
    "heif",
  )
  val SUPPORTED_SHARE_MIME_TYPES: Set<String> = setOf(
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.oasis.opendocument.text",
    "application/vnd.oasis.opendocument.presentation",
    "application/vnd.oasis.opendocument.spreadsheet",
    "application/zip",
    "application/x-zip-compressed",
  )
  val PDF_MAGIC_BYTES: ByteArray = byteArrayOf(0x25.toByte(), 0x50.toByte(), 0x44.toByte(), 0x46.toByte(), 0x2D.toByte())
  val ZIP_MAGIC_BYTES: ByteArray = byteArrayOf(0x50.toByte(), 0x4B.toByte(), 0x03.toByte(), 0x04.toByte())
  val IGNORED_ARCHIVE_DIR_PREFIXES: Set<String> = setOf(
    "__macosx/",
  )
  val IGNORED_ARCHIVE_FILE_PREFIXES: Set<String> = setOf(
    "._",
  )

  internal fun normalizeMimeType(mimeType: String?): String? =
    mimeType?.substringBefore(';')?.trim()?.lowercase(Locale.ROOT)
}
