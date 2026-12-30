package com.margelo.nitro.app.qrtools

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.ImageDecoder
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.ParcelFileDescriptor
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.EncodeHintType
import com.google.zxing.NotFoundException
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.multi.qrcode.QRCodeMultiReader
import com.google.zxing.qrcode.QRCodeReader
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.nio.ByteBuffer
import java.util.Locale
import java.util.concurrent.TimeUnit
import java.util.zip.ZipInputStream
import kotlin.math.sqrt

object QrCodec {
  internal data class ScanLimits(
    val maxPdfBytes: Long = QrSpec.MAX_PDF_BYTES,
    val maxPdfPages: Int = QrSpec.MAX_PDF_PAGES,
    val maxArchiveEntries: Int = QrSpec.MAX_ARCHIVE_ENTRIES,
    val maxArchiveFiles: Int = QrSpec.MAX_ARCHIVE_FILES,
  )

  internal val defaultScanLimits = ScanLimits()

  private val errorCorrectionLevel = ErrorCorrectionLevel.valueOf(QrSpec.ERROR_CORRECTION_LEVEL)

  fun importPhoto(resolver: ContentResolver, uri: Uri): Array<String> {
    require(uri.scheme == "content")
    val bitmap = if (Build.VERSION.SDK_INT >= 28) {
      ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, uri)) { decoder, info, _ ->
        configureImageDecoder(decoder, info)
      }
    } else {
      decodeSampledBitmap(
        decodeBounds = { options ->
          resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
        },
        decodeFull = { options ->
          resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
        },
      )
    }
    return decode(bitmap)
  }

  internal fun importSharedFile(
    resolver: ContentResolver,
    uri: Uri,
    cacheDir: File,
    limits: ScanLimits = defaultScanLimits,
  ): Array<String> {
    require(uri.scheme == "content")
    val mimeType = QrSpec.normalizeMimeType(resolver.getType(uri))
    if (mimeType?.startsWith(QrSpec.IMAGE_MIME_PREFIX) == true) {
      return importPhoto(resolver, uri)
    }
    val rawStream = requireNotNull(resolver.openInputStream(uri))
    BufferedInputStream(rawStream, QrSpec.HEADER_SNIFF_BYTES * 2).use { buffered ->
      buffered.mark(QrSpec.HEADER_SNIFF_BYTES)
      val header = ByteArray(QrSpec.HEADER_SNIFF_BYTES)
      var read = 0
      while (read < header.size) {
        val count = buffered.read(header, read, header.size - read)
        if (count <= 0) break
        read += count
      }
      buffered.reset()

      return when {
        isPdfHeader(header, read) || mimeType == QrSpec.PDF_MIME_TYPE ->
          decodePdfStream(buffered, cacheDir, limits)
        isZipHeader(header, read) ->
          decodeArchive(buffered, cacheDir, limits)
        else -> {
          val bytes = requireNotNull(readBoundedBytes(buffered, QrSpec.MAX_ARCHIVE_ENTRY_BYTES).bytes)
          decode(decodeImageBytes(bytes))
        }
      }
    }
  }

  private fun matchesAt(bytes: ByteArray, offset: Int, magic: ByteArray): Boolean {
    for (i in magic.indices) {
      if (bytes[offset + i] != magic[i]) return false
    }
    return true
  }

  private fun isPdfHeader(bytes: ByteArray, length: Int): Boolean {
    val magic = QrSpec.PDF_MAGIC_BYTES
    if (length < magic.size) return false
    for (i in 0..(length - magic.size)) {
      if (matchesAt(bytes, i, magic)) return true
    }
    return false
  }

  private fun isZipHeader(bytes: ByteArray, length: Int): Boolean {
    val magic = QrSpec.ZIP_MAGIC_BYTES
    return length >= magic.size && matchesAt(bytes, 0, magic)
  }

  private inline fun <T> withBoundedTempPdf(
    stream: InputStream,
    cacheDir: File,
    maxBytes: Long,
    block: (temp: File, ok: Boolean, consumed: Long) -> T,
  ): T {
    cacheDir.mkdirs()
    val temp = File.createTempFile("qrnow-share-", ".pdf", cacheDir)
    try {
      val (ok, consumed) = copyBoundedToFile(stream, temp, maxBytes)
      return block(temp, ok, consumed)
    } finally {
      temp.delete()
    }
  }

  private fun decodePdfStream(stream: InputStream, cacheDir: File, limits: ScanLimits): Array<String> =
    withBoundedTempPdf(stream, cacheDir, limits.maxPdfBytes) { temp, ok, _ ->
      require(ok)
      decodePdfFile(temp, limits)
    }

  internal var pdfPageRenderer: (File, Int, (Bitmap) -> Unit) -> Unit = ::renderPdfPagesWithAndroid

  private fun decodePdfFile(file: File, limits: ScanLimits): Array<String> {
    val found = LinkedHashSet<String>()
    pdfPageRenderer(file, limits.maxPdfPages) { bitmap ->
      try {
        addNonEmpty(found, decode(bitmap))
      } catch (_: Exception) {
        // No QR code on this page; continue scanning remaining pages.
      }
    }
    return found.toTypedArray()
  }

  private fun renderPdfPagesWithAndroid(file: File, maxPages: Int, onPage: (Bitmap) -> Unit) {
    ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
      PdfRenderer(pfd).use { renderer ->
        val pageCount = minOf(renderer.pageCount, maxPages)
        for (i in 0 until pageCount) {
          renderer.openPage(i).use { page ->
            val pw = page.width
            val ph = page.height
            if (pw <= 0 || ph <= 0) return@use
            val longest = maxOf(pw, ph).toDouble()
            val maxAreaScale = sqrt(QrSpec.MAX_DECODE_PIXELS.toDouble() / (pw.toDouble() * ph.toDouble()))
            val scale = minOf(QrSpec.PDF_TARGET_LONGEST_PX / longest, maxAreaScale)
            val width = (pw * scale).toInt().coerceAtLeast(1)
            val height = (ph * scale).toInt().coerceAtLeast(1)
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            try {
              bitmap.eraseColor(QrSpec.BACKGROUND_COLOR)
              page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
              onPage(bitmap)
            } finally {
              if (!bitmap.isRecycled) bitmap.recycle()
            }
          }
        }
      }
    }
  }

  private class BoundedRead(val bytes: ByteArray?, val consumed: Long)

  private fun decodeArchive(stream: InputStream, cacheDir: File, limits: ScanLimits): Array<String> {
    val found = LinkedHashSet<String>()
    var entriesSeen = 0
    var filesDecoded = 0
    var totalBytes = 0L
    ZipInputStream(stream).use { zip ->
      while (entriesSeen < limits.maxArchiveEntries &&
        filesDecoded < limits.maxArchiveFiles &&
        totalBytes < QrSpec.MAX_ARCHIVE_TOTAL_BYTES
      ) {
        val entry = zip.nextEntry ?: break
        entriesSeen++
        try {
          if (entry.isDirectory) continue
          val normalized = entry.name.replace('\\', '/').lowercase(Locale.ROOT)
          val fileName = normalized.substringAfterLast('/')
          if (
            QrSpec.IGNORED_ARCHIVE_DIR_PREFIXES.any { normalized.startsWith(it) } ||
            QrSpec.IGNORED_ARCHIVE_FILE_PREFIXES.any { fileName.startsWith(it) }
          ) continue
          val ext = fileName.substringAfterLast('.', "")
          val remaining = minOf(QrSpec.MAX_ARCHIVE_ENTRY_BYTES, QrSpec.MAX_ARCHIVE_TOTAL_BYTES - totalBytes)
          if (remaining <= 0L) break
          when {
            ext in QrSpec.PDF_EXTENSIONS -> {
              withBoundedTempPdf(zip, cacheDir, remaining) { temp, ok, consumed ->
                totalBytes += consumed
                if (!ok || consumed == 0L) return@withBoundedTempPdf
                filesDecoded++
                runCatching { decodePdfFile(temp, limits) }.getOrNull()?.let { addNonEmpty(found, it) }
              }
            }
            ext in QrSpec.IMAGE_EXTENSIONS -> {
              val result = readBoundedBytes(zip, remaining)
              totalBytes += result.consumed
              val bytes = result.bytes ?: continue
              if (bytes.isEmpty()) continue
              filesDecoded++
              runCatching { decode(decodeImageBytes(bytes)) }
                .getOrNull()?.let { addNonEmpty(found, it) }
            }
          }
        } finally {
          zip.closeEntry()
        }
      }
    }
    return found.toTypedArray()
  }

  private fun configureImageDecoder(
    decoder: ImageDecoder,
    info: ImageDecoder.ImageInfo,
  ) {
    val size = info.size
    val longest = maxOf(size.width, size.height)
    require(longest in 1..QrSpec.MAX_IMAGE_DIMENSION_PX)
    decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
    if (longest > QrSpec.TARGET_IMAGE_LONGEST_PX) {
      decoder.setTargetSampleSize(
        (longest + QrSpec.TARGET_IMAGE_LONGEST_PX - 1) / QrSpec.TARGET_IMAGE_LONGEST_PX,
      )
    }
  }

  private fun decodeSampledBitmap(
    decodeBounds: (BitmapFactory.Options) -> Unit,
    decodeFull: (BitmapFactory.Options) -> Bitmap?,
  ): Bitmap {
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    decodeBounds(options)
    val longest = maxOf(options.outWidth, options.outHeight)
    require(longest in 1..QrSpec.MAX_IMAGE_DIMENSION_PX)
    options.inJustDecodeBounds = false
    options.inSampleSize = 1
    while (longest / options.inSampleSize > QrSpec.TARGET_IMAGE_LONGEST_PX) {
      options.inSampleSize *= 2
    }
    return requireNotNull(decodeFull(options))
  }

  private fun decodeImageBytes(bytes: ByteArray): Bitmap =
    if (Build.VERSION.SDK_INT >= 28) {
      ImageDecoder.decodeBitmap(ImageDecoder.createSource(ByteBuffer.wrap(bytes))) { decoder, info, _ ->
        configureImageDecoder(decoder, info)
      }
    } else {
      decodeSampledBitmap(
        decodeBounds = { options -> BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options) },
        decodeFull = { options -> BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options) },
      )
    }

  private fun copyBounded(
    stream: InputStream,
    out: OutputStream,
    maxBytes: Long,
  ): Pair<Boolean, Long> {
    var total = 0L
    val buffer = ByteArray(QrSpec.STREAM_BUFFER_BYTES)
    while (true) {
      val count = stream.read(buffer)
      if (count <= 0) break
      total += count
      if (total > maxBytes) return false to total
      out.write(buffer, 0, count)
    }
    return true to total
  }

  private fun copyBoundedToFile(
    stream: InputStream,
    dest: File,
    maxBytes: Long,
  ): Pair<Boolean, Long> {
    val (ok, total) = FileOutputStream(dest).use { copyBounded(stream, it, maxBytes) }
    return (ok && total > 0L) to total
  }

  private fun readBoundedBytes(stream: InputStream, maxBytes: Long): BoundedRead {
    val out = ByteArrayOutputStream()
    val (ok, total) = copyBounded(stream, out, maxBytes)
    return BoundedRead(if (ok) out.toByteArray() else null, total)
  }

  private fun addNonEmpty(target: MutableSet<String>, values: Array<String>) {
    for (value in values) {
      if (value.isNotEmpty()) target.add(value)
    }
  }

  private fun isValidQrText(text: String): Boolean =
    text.length <= QrSpec.MAX_PAYLOAD_LENGTH &&
      text.all { it in QrSpec.MIN_PAYLOAD_CHAR..QrSpec.MAX_PAYLOAD_CHAR }

  private const val MLKIT_DECODE_TIMEOUT_SECONDS = 5L
  private val zxingDecodeHints = mapOf(
    DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE),
    DecodeHintType.TRY_HARDER to true,
    DecodeHintType.ALSO_INVERTED to true,
  )

  private fun decode(bitmap: Bitmap, allowMlKit: Boolean = true): Array<String> {
    try {
      require(bitmap.width.toLong() * bitmap.height <= QrSpec.MAX_DECODE_PIXELS)
      if (allowMlKit) {
        val mlKitResults = decodeWithMlKit(bitmap)
        if (!mlKitResults.isNullOrEmpty()) return mlKitResults
      }
      return decodeWithZxing(bitmap)
    } finally {
      bitmap.recycle()
    }
  }

  private fun decodeWithMlKit(bitmap: Bitmap): Array<String>? =
    try {
      val options = BarcodeScannerOptions.Builder()
        .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
        .build()
      BarcodeScanning.getClient(options).use { scanner ->
        val barcodes = Tasks.await(
          scanner.process(InputImage.fromBitmap(bitmap, 0)),
          MLKIT_DECODE_TIMEOUT_SECONDS,
          TimeUnit.SECONDS,
        )
        val texts = barcodes.mapNotNull { barcode ->
          (barcode.rawValue ?: barcode.rawBytes?.toString(Charsets.ISO_8859_1))
            ?.takeIf { it.isNotEmpty() }
        }
        if (texts.isEmpty()) {
          null
        } else {
          texts.map { text ->
            text.takeIf(::isValidQrText)
              ?: if (texts.size > 1) "" else error("Invalid QR text")
          }.toTypedArray()
        }
      }
    } catch (_: Throwable) {
      // Fall back to ZXing on JVM/Robolectric unit tests or if ML Kit fails.
      null
    }

  private fun decodeWithZxing(bitmap: Bitmap): Array<String> {
    val w = bitmap.width
    val h = bitmap.height
    val pixels = IntArray(w * h).also { bitmap.getPixels(it, 0, w, 0, 0, w, h) }
    val image = BinaryBitmap(HybridBinarizer(RGBLuminanceSource(w, h, pixels)))
    val results = try {
      QRCodeMultiReader().decodeMultiple(image, zxingDecodeHints)
    } catch (_: NotFoundException) {
      arrayOf(QRCodeReader().decode(image, zxingDecodeHints))
    }
    return results.map { result ->
      result.text.orEmpty().takeIf(::isValidQrText)
        ?: if (results.size > 1) "" else error("Invalid QR text")
    }.toTypedArray()
  }

  // Callers pass an already normalized handoffName when rendering a handoff card.
  fun checkedPng(raw: String, preview: Boolean = false, handoffName: String? = null): ByteArray {
    require(raw.isNotEmpty() && isValidQrText(raw))
    val size = if (handoffName == null) QrSpec.STANDALONE_SIZE_PX else QrSpec.CARD_QR_SIZE_PX
    val matrix = QRCodeWriter().encode(
      raw,
      BarcodeFormat.QR_CODE,
      size,
      size,
      mapOf(
        EncodeHintType.MARGIN to QrSpec.MARGIN_MODULES,
        EncodeHintType.ERROR_CORRECTION to errorCorrectionLevel,
      ),
    )
    val ink = if (preview) QrSpec.PREVIEW_INK_COLOR else QrSpec.INK_COLOR
    val pixels = IntArray(size * size) {
      if (matrix[it % size, it / size]) ink else QrSpec.BACKGROUND_COLOR
    }
    val qr = Bitmap.createBitmap(pixels, size, size, Bitmap.Config.ARGB_8888)
    if (handoffName == null) return checkedCard(raw, qr)

    // Keep the entire QR and quiet zone intact in square gallery thumbnails.
    val card = Bitmap.createBitmap(QrSpec.CARD_WIDTH_PX, QrSpec.CARD_HEIGHT_PX, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(card)
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG)
    paint.shader = LinearGradient(
      QrSpec.CARD_GRADIENT_START_X,
      QrSpec.CARD_GRADIENT_START_Y,
      QrSpec.CARD_GRADIENT_END_X,
      QrSpec.CARD_GRADIENT_END_Y,
      QrSpec.CARD_GRADIENT_START_COLOR,
      QrSpec.CARD_GRADIENT_END_COLOR,
      Shader.TileMode.CLAMP,
    )
    canvas.drawPaint(paint)
    paint.shader = null
    for (circle in QrSpec.CARD_DECOR_CIRCLES) {
      paint.color = circle.color
      canvas.drawCircle(circle.cx, circle.cy, circle.radius, paint)
    }
    paint.color = QrSpec.CARD_BRAND_COLOR
    paint.typeface = if (QrSpec.CARD_BRAND_BOLD) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
    paint.textSize = QrSpec.CARD_BRAND_FONT_SIZE
    paint.textAlign = Paint.Align.RIGHT
    canvas.drawText(QrSpec.CARD_BRAND_TEXT, QrSpec.CARD_BRAND_X, QrSpec.CARD_BRAND_BASELINE_Y, paint)

    paint.color = QrSpec.CARD_FRAME_COLOR
    canvas.drawRoundRect(
      QrSpec.CARD_FRAME_LEFT,
      QrSpec.CARD_FRAME_TOP,
      QrSpec.CARD_FRAME_RIGHT,
      QrSpec.CARD_FRAME_BOTTOM,
      QrSpec.CARD_FRAME_CORNER_RADIUS,
      QrSpec.CARD_FRAME_CORNER_RADIUS,
      paint,
    )
    canvas.drawBitmap(qr, QrSpec.CARD_QR_LEFT, QrSpec.CARD_QR_TOP, null)
    qr.recycle()

    paint.color = QrSpec.CARD_LABEL_COLOR
    paint.textAlign = Paint.Align.LEFT
    paint.textSize = QrSpec.CARD_LABEL_MAX_FONT_SIZE
    val width = QrSpec.CARD_LABEL_MAX_WIDTH_PX
    while (paint.textSize > QrSpec.CARD_LABEL_MIN_FONT_SIZE && paint.measureText(handoffName) > width) {
      paint.textSize -= QrSpec.CARD_LABEL_FONT_SIZE_STEP
    }
    val label = StaticLayout.Builder.obtain(handoffName, 0, handoffName.length, paint, width)
      .setAlignment(Layout.Alignment.ALIGN_CENTER)
      .setBreakStrategy(Layout.BREAK_STRATEGY_BALANCED)
      .setIncludePad(QrSpec.CARD_LABEL_INCLUDE_PAD)
      .setMaxLines(QrSpec.CARD_LABEL_MAX_LINES)
      .setEllipsize(TextUtils.TruncateAt.END)
      .build()
    // Center the entire label in the space below the white frame.
    canvas.translate(
      (card.width - width) / 2f,
      QrSpec.CARD_FRAME_BOTTOM + (card.height - QrSpec.CARD_FRAME_BOTTOM - label.height) / 2f,
    )
    label.draw(canvas)
    return checkedCard(raw, card)
  }

  fun readPreview(bytes: ByteArray): String =
    decode(BitmapFactory.decodeByteArray(bytes, 0, bytes.size), allowMlKit = false).single()

  fun checkedCard(raw: String, bitmap: Bitmap): ByteArray {
    val bytes = try {
      ByteArrayOutputStream().use {
        check(bitmap.compress(Bitmap.CompressFormat.PNG, QrSpec.PNG_QUALITY, it))
        it.toByteArray()
      }
    } finally {
      bitmap.recycle()
    }
    check(readPreview(bytes) == raw)
    return bytes
  }
}
