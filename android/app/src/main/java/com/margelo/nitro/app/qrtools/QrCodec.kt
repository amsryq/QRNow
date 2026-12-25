package com.margelo.nitro.app.qrtools

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ImageDecoder
import android.graphics.Typeface
import android.graphics.pdf.PdfRenderer
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.net.Uri
import android.os.Build
import android.os.ParcelFileDescriptor
import com.google.zxing.*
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
import java.nio.ByteBuffer
import java.util.Locale
import java.util.zip.ZipInputStream
import kotlin.math.sqrt

internal object QrCodec {
  private const val HEADER_SNIFF_BYTES = 1024
  private const val MAX_PDF_BYTES = 32 * 1024 * 1024L
  private const val MAX_PDF_PAGES = 25
  private const val PDF_TARGET_LONGEST_PX = 2400
  private const val MAX_ARCHIVE_ENTRIES = 64
  private const val MAX_ARCHIVE_FILES = 32
  private const val MAX_ARCHIVE_ENTRY_BYTES = 16 * 1024 * 1024L
  private const val MAX_ARCHIVE_TOTAL_BYTES = 48 * 1024 * 1024L
  private val imageExtensions = setOf("png", "jpg", "jpeg", "webp", "gif", "bmp", "heic", "heif")
  private val pdfMagic = byteArrayOf(0x25, 0x50, 0x44, 0x46, 0x2D) // %PDF-

  fun importPhoto(resolver: ContentResolver, uri: Uri): Array<String> {
    require(uri.scheme == "content")
    val bitmap = if (Build.VERSION.SDK_INT >= 28) {
      ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, uri)) { decoder, info, _ ->
        val size = info.size
        val longest = maxOf(size.width, size.height)
        require(longest in 1..32768)
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        if (longest > 3000) decoder.setTargetSampleSize((longest + 2999) / 3000)
      }
    } else {
      val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
      val longest = maxOf(options.outWidth, options.outHeight)
      require(longest in 1..32768)
      options.inJustDecodeBounds = false
      options.inSampleSize = 1
      while (longest / options.inSampleSize > 3000) options.inSampleSize *= 2
      requireNotNull(resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) })
    }
    return decode(bitmap)
  }

  fun importSharedFile(resolver: ContentResolver, uri: Uri, cacheDir: File): Array<String> {
    require(uri.scheme == "content")
    val mimeType = resolver.getType(uri)?.substringBefore(';')?.trim()?.lowercase(Locale.ROOT)
    if (mimeType?.startsWith("image/") == true) {
      return importPhoto(resolver, uri)
    }
    val rawStream = requireNotNull(resolver.openInputStream(uri))
    BufferedInputStream(rawStream, HEADER_SNIFF_BYTES * 2).use { buffered ->
      buffered.mark(HEADER_SNIFF_BYTES)
      val header = ByteArray(HEADER_SNIFF_BYTES)
      var read = 0
      while (read < header.size) {
        val count = buffered.read(header, read, header.size - read)
        if (count <= 0) break
        read += count
      }
      buffered.reset()

      return when {
        isPdfHeader(header, read) || mimeType == "application/pdf" ->
          decodePdfStream(buffered, cacheDir)
        isZipHeader(header, read) ->
          decodeArchive(buffered, cacheDir)
        else -> {
          val bytes = requireNotNull(readBoundedBytes(buffered, MAX_ARCHIVE_ENTRY_BYTES).bytes)
          decode(decodeImageBytes(bytes))
        }
      }
    }
  }

  private fun isPdfHeader(bytes: ByteArray, length: Int): Boolean {
    if (length < pdfMagic.size) return false
    outer@ for (i in 0..(length - pdfMagic.size)) {
      for (j in pdfMagic.indices) {
        if (bytes[i + j] != pdfMagic[j]) continue@outer
      }
      return true
    }
    return false
  }

  private fun isZipHeader(bytes: ByteArray, length: Int): Boolean =
    length >= 4 &&
      bytes[0] == 0x50.toByte() &&
      bytes[1] == 0x4B.toByte() &&
      bytes[2] == 0x03.toByte() &&
      bytes[3] == 0x04.toByte()

  private fun decodePdfStream(stream: InputStream, cacheDir: File): Array<String> {
    cacheDir.mkdirs()
    val temp = File.createTempFile("qrnow-share-", ".pdf", cacheDir)
    try {
      require(copyBoundedToFile(stream, temp, MAX_PDF_BYTES).first)
      return decodePdfFile(temp)
    } finally {
      temp.delete()
    }
  }

  internal var pdfPageRenderer: (File, Int, (Bitmap) -> Unit) -> Unit = ::renderPdfPagesWithAndroid

  private fun decodePdfFile(file: File): Array<String> {
    val found = LinkedHashSet<String>()
    pdfPageRenderer(file, MAX_PDF_PAGES) { bitmap ->
      try {
        for (value in decode(bitmap)) {
          if (value.isNotEmpty()) found.add(value)
        }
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
            val maxAreaScale = sqrt(9_000_000.0 / (pw.toDouble() * ph.toDouble()))
            val scale = minOf(PDF_TARGET_LONGEST_PX / longest, maxAreaScale)
            val width = (pw * scale).toInt().coerceAtLeast(1)
            val height = (ph * scale).toInt().coerceAtLeast(1)
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            try {
              bitmap.eraseColor(Color.WHITE)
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

  private fun decodeArchive(stream: InputStream, cacheDir: File): Array<String> {
    val found = LinkedHashSet<String>()
    var entriesSeen = 0
    var filesDecoded = 0
    var totalBytes = 0L
    ZipInputStream(stream).use { zip ->
      while (entriesSeen < MAX_ARCHIVE_ENTRIES &&
        filesDecoded < MAX_ARCHIVE_FILES &&
        totalBytes < MAX_ARCHIVE_TOTAL_BYTES
      ) {
        val entry = zip.nextEntry ?: break
        entriesSeen++
        try {
          if (entry.isDirectory) continue
          val normalized = entry.name.replace('\\', '/').lowercase(Locale.ROOT)
          val fileName = normalized.substringAfterLast('/')
          if (normalized.startsWith("__macosx/") || fileName.startsWith("._")) continue
          val ext = fileName.substringAfterLast('.', "")
          val remaining = minOf(MAX_ARCHIVE_ENTRY_BYTES, MAX_ARCHIVE_TOTAL_BYTES - totalBytes)
          if (remaining <= 0L) break
          when {
            ext == "pdf" -> {
              cacheDir.mkdirs()
              val temp = File.createTempFile("qrnow-share-", ".pdf", cacheDir)
              try {
                val (ok, consumed) = copyBoundedToFile(zip, temp, remaining)
                totalBytes += consumed
                if (!ok || consumed == 0L) continue
                filesDecoded++
                runCatching {
                  decodePdfFile(temp)
                }.getOrNull()?.forEach { if (it.isNotEmpty()) found.add(it) }
              } finally {
                temp.delete()
              }
            }
            ext in imageExtensions -> {
              val result = readBoundedBytes(zip, remaining)
              totalBytes += result.consumed
              val bytes = result.bytes ?: continue
              if (bytes.isEmpty()) continue
              filesDecoded++
              runCatching {
                decode(decodeImageBytes(bytes))
              }.getOrNull()?.forEach { if (it.isNotEmpty()) found.add(it) }
            }
          }
        } finally {
          zip.closeEntry()
        }
      }
    }
    return found.toTypedArray()
  }

  private fun decodeImageBytes(bytes: ByteArray): Bitmap =
    if (Build.VERSION.SDK_INT >= 28) {
      ImageDecoder.decodeBitmap(ImageDecoder.createSource(ByteBuffer.wrap(bytes))) { decoder, info, _ ->
        val size = info.size
        val longest = maxOf(size.width, size.height)
        require(longest in 1..32768)
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        if (longest > 3000) decoder.setTargetSampleSize((longest + 2999) / 3000)
      }
    } else {
      val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
      val longest = maxOf(options.outWidth, options.outHeight)
      require(longest in 1..32768)
      options.inJustDecodeBounds = false
      options.inSampleSize = 1
      while (longest / options.inSampleSize > 3000) options.inSampleSize *= 2
      requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options))
    }

  private fun copyBoundedToFile(stream: InputStream, dest: File, maxBytes: Long): Pair<Boolean, Long> {
    var total = 0L
    val buffer = ByteArray(8192)
    FileOutputStream(dest).use { out ->
      while (true) {
        val count = stream.read(buffer)
        if (count <= 0) break
        total += count
        if (total > maxBytes) return false to total
        out.write(buffer, 0, count)
      }
    }
    return (total > 0L) to total
  }

  private fun readBoundedBytes(stream: InputStream, maxBytes: Long): BoundedRead {
    var total = 0L
    val buffer = ByteArray(8192)
    val out = ByteArrayOutputStream()
    while (true) {
      val count = stream.read(buffer)
      if (count <= 0) break
      total += count
      if (total > maxBytes) return BoundedRead(null, total)
      out.write(buffer, 0, count)
    }
    return BoundedRead(out.toByteArray(), total)
  }

  private fun decode(bitmap: Bitmap): Array<String> {
    val w = bitmap.width
    val h = bitmap.height
    val pixels = try {
      require(w.toLong() * h <= 9_000_000)
      IntArray(w * h).also { bitmap.getPixels(it, 0, w, 0, 0, w, h) }
    } finally { bitmap.recycle() }
    val image = BinaryBitmap(HybridBinarizer(RGBLuminanceSource(w, h, pixels)))
    val results = try {
      QRCodeMultiReader().decodeMultiple(image)
    } catch (_: NotFoundException) {
      arrayOf(QRCodeReader().decode(image))
    }
    return results.map { result ->
      result.text.orEmpty().takeIf { text ->
        text.length <= 2048 && text.all { it in ' '..'~' }
      } ?: if (results.size > 1) "" else error("Invalid QR text")
    }.toTypedArray()
  }

  fun checkedPng(raw: String, preview: Boolean = false, handoffName: String? = null): ByteArray {
    require(raw.length in 1..2048 && raw.all { it in ' '..'~' })
    val size = if (handoffName == null) 1024 else 752
    val matrix = QRCodeWriter().encode(raw, BarcodeFormat.QR_CODE, size, size, mapOf(
      EncodeHintType.MARGIN to 4, EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M
    ))
    val ink = if (preview) 0xffed2e67.toInt() else -0x1000000
    val pixels = IntArray(size * size) { if (matrix[it % size, it / size]) ink else -1 }
    val qr = Bitmap.createBitmap(pixels, size, size, Bitmap.Config.ARGB_8888)
    if (handoffName == null) return checkedCard(raw, qr)

    // Keep the entire QR and quiet zone intact in square gallery thumbnails.
    val card = Bitmap.createBitmap(1152, 1152, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(card)
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG)
    paint.shader = LinearGradient(
      0f, 0f, 1152f, 1152f, 0xff3176ff.toInt(), 0xff172c92.toInt(), Shader.TileMode.CLAMP
    )
    canvas.drawPaint(paint)
    paint.shader = null
    paint.color = 0x18ffffff
    canvas.drawCircle(-60f, 180f, 420f, paint)
    canvas.drawCircle(1220f, 950f, 460f, paint)
    paint.color = -1
    paint.typeface = Typeface.DEFAULT_BOLD
    paint.textSize = 60f
    paint.textAlign = Paint.Align.RIGHT
    canvas.drawText("QRNow", 1092f, 94f, paint)

    canvas.drawRoundRect(180f, 144f, 972f, 936f, 60f, 60f, paint)
    canvas.drawBitmap(qr, 200f, 164f, null)
    qr.recycle()

    paint.textAlign = Paint.Align.LEFT
    paint.textSize = 84f
    val name = handoffName.replace(Regex("\\s+"), " ").trim().ifEmpty { "DuitNow QR" }
    val width = 1040
    while (paint.textSize > 56f && paint.measureText(name) > width) {
      paint.textSize -= 2f
    }
    val label = StaticLayout.Builder.obtain(name, 0, name.length, paint, width)
      .setAlignment(Layout.Alignment.ALIGN_CENTER)
      .setBreakStrategy(Layout.BREAK_STRATEGY_BALANCED)
      .setIncludePad(false)
      .setMaxLines(2)
      .setEllipsize(TextUtils.TruncateAt.END)
      .build()
    // Center the entire label in the space below the white frame.
    canvas.translate((card.width - width) / 2f, 936f + (card.height - 936f - label.height) / 2f)
    label.draw(canvas)
    return checkedCard(raw, card)
  }

  fun readPreview(bytes: ByteArray): String =
    decode(BitmapFactory.decodeByteArray(bytes, 0, bytes.size)).single()

  fun checkedCard(raw: String, bitmap: Bitmap): ByteArray {
    val bytes = try {
      ByteArrayOutputStream().use {
        check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it))
        it.toByteArray()
      }
    } finally { bitmap.recycle() }
    check(readPreview(bytes) == raw)
    return bytes
  }
}
