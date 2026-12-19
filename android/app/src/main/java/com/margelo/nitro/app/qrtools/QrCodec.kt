package com.margelo.nitro.app.qrtools

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import com.google.zxing.*
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.multi.qrcode.QRCodeMultiReader
import com.google.zxing.qrcode.QRCodeReader
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import java.io.ByteArrayOutputStream

internal object QrCodec {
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
      while (longest / options.inSampleSize > 3000) options.inSampleSize *= 2
      requireNotNull(resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) })
    }
    return decode(bitmap)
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

  fun checkedPng(raw: String, preview: Boolean = false): ByteArray {
    require(raw.length in 1..2048 && raw.all { it in ' '..'~' })
    val size = 1024
    val matrix = QRCodeWriter().encode(raw, BarcodeFormat.QR_CODE, size, size, mapOf(
      EncodeHintType.MARGIN to 4, EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M
    ))
    val ink = if (preview) 0xffed2e67.toInt() else -0x1000000
    val pixels = IntArray(size * size) { if (matrix[it % size, it / size]) ink else -1 }
    val qr = Bitmap.createBitmap(pixels, size, size, Bitmap.Config.ARGB_8888)
    return checkedCard(raw, qr)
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
