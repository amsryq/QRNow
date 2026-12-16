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
    if (results.size > 1) return arrayOf("", "")
    val result = results.single()
    require(result.text.length <= 2048 && result.text.all { it in ' '..'~' })
    return arrayOf(result.text)
  }

  fun checkedPng(raw: String, name: String = ""): ByteArray {
    require(raw.length in 1..2048 && raw.all { it in ' '..'~' })
    val size = 1024
    val matrix = QRCodeWriter().encode(raw, BarcodeFormat.QR_CODE, size, size, mapOf(
      EncodeHintType.MARGIN to 4, EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M
    ))
    val pixels = IntArray(size * size) { if (matrix[it % size, it / size]) -0x1000000 else -1 }
    val qr = Bitmap.createBitmap(pixels, size, size, Bitmap.Config.ARGB_8888)
    val bitmap = if (name.isEmpty()) qr else {
      val width = 1160
      val pink = 0xffc50058.toInt()
      Bitmap.createBitmap(width, 1380, Bitmap.Config.ARGB_8888).also {
        val canvas = android.graphics.Canvas(it)
        canvas.drawColor(-1)
        val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
          color = pink
          textAlign = android.graphics.Paint.Align.CENTER
          typeface = android.graphics.Typeface.DEFAULT_BOLD
          textSize = 64f
        }
        canvas.drawRect(0f, 0f, width.toFloat(), 144f, paint)
        paint.color = -1
        canvas.drawText("DuitNow QR", width / 2f, 94f, paint)
        canvas.drawBitmap(qr, (width - size) / 2f, 168f, null)
        qr.recycle()
        val label = name.filterNot { c -> c.isISOControl() }.trim()
        paint.color = 0xff14213d.toInt()
        val measured = paint.measureText(label)
        if (measured > width - 96) paint.textSize *= (width - 96) / measured
        canvas.drawText(label, width / 2f, 1292f, paint)
      }
    }
    val bytes = try {
      ByteArrayOutputStream().use {
        check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it))
        it.toByteArray()
      }
    } finally { bitmap.recycle() }
    check(decode(BitmapFactory.decodeByteArray(bytes, 0, bytes.size)).single() == raw)
    return bytes
  }
}
