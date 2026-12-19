package com.margelo.nitro.app.qrtools

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.BitmapFactory
import java.io.ByteArrayOutputStream
import android.graphics.Color
import android.net.Uri
import org.json.JSONArray
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.Shadows.shadowOf
import java.io.ByteArrayInputStream

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = android.app.Application::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class QrCodecTest {
  @Test fun previewInkScansAndExportRejectsDifferentPayload() {
    val png = QrCodec.checkedPng("TEST-CARD", preview = true)
    val card = BitmapFactory.decodeByteArray(png, 0, png.size)
    assertThrows(IllegalStateException::class.java) { QrCodec.checkedCard("OTHER", card) }
  }

  @Test fun multipleCodesKeepBothPayloads() {
    val sheet = Bitmap.createBitmap(2048, 1024, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(sheet)
    for ((i, text) in listOf("TEST-ONE", "TEST-TWO").withIndex()) {
      val png = QrCodec.checkedPng(text)
      val qr = BitmapFactory.decodeByteArray(png, 0, png.size)
      canvas.drawBitmap(qr, 1024f * i, 0f, null)
      qr.recycle()
    }
    val data = ByteArrayOutputStream().use {
      sheet.compress(Bitmap.CompressFormat.PNG, 100, it)
      it.toByteArray()
    }
    sheet.recycle()
    val resolver = RuntimeEnvironment.getApplication().contentResolver
    val uri = Uri.parse("content://test/photo/multiple")
    shadowOf(resolver).registerInputStreamSupplier(uri) { ByteArrayInputStream(data) }
    assertEquals(setOf("TEST-ONE", "TEST-TWO"), QrCodec.importPhoto(resolver, uri).toSet())
  }
  @Test fun checkedImagesReopenWithoutChangingContent() {
    val app = RuntimeEnvironment.getApplication()
    var count = 0
    for (file in listOf("qr-cases.json", "qr-variations.json")) {
      val cases = JSONArray(javaClass.getResourceAsStream("/$file")!!.bufferedReader().use { it.readText() })
      for (index in 0 until cases.length()) {
        val item = cases.getJSONObject(index)
        if (item.getString("verdict") != "review" || !item.isNull("amountSen")) continue
        val raw = item.getString("raw")
        val bytes = QrCodec.checkedPng(raw)
        val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        assertEquals(1024, bitmap.width)
        assertEquals(Color.WHITE, bitmap.getPixel(0, 0))
        bitmap.recycle()
        val uri = Uri.parse("content://test/photo/$count")
        shadowOf(app.contentResolver).registerInputStreamSupplier(uri) { ByteArrayInputStream(bytes) }
        assertTrue(QrCodec.importPhoto(app.contentResolver, uri).single() == raw)
        count++
      }
    }
    assertEquals(16, count)
  }
}


