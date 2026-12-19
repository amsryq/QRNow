package com.margelo.nitro.app.qrtools

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.provider.MediaStore.Images.Media
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.util.UUID

class GalleryDeviceTest {
  @Test fun publishesAndRemovesOnlyTheTemporaryRow() {
    assumeTrue(Build.VERSION.SDK_INT >= 29)
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val resolver = context.contentResolver
    val ledger = context.getSharedPreferences("handoff", Context.MODE_PRIVATE)
    check(!ledger.contains("uri"))
    // Synthetic data only. No bank intent or access to the user's photos.
    val raw = "QRNOW LOCAL ROUND TRIP"
    val bytes = QrCodec.checkedPng(raw)
    val original = requireNotNull(resolver.insert(Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY),
      ContentValues().apply {
        put(Media.DISPLAY_NAME, "QRNow-test-${UUID.randomUUID()}.png")
        put(Media.RELATIVE_PATH, "Pictures/QRNow/")
        put(Media.MIME_TYPE, "image/png")
      }))
    try {
      requireNotNull(resolver.openOutputStream(original)).use { it.write(bytes) }
      assertTrue(QrCodec.importPhoto(resolver, original).single() == raw)
      assertEquals("ready", Gallery.publish(context, bytes))
      val copy = Uri.parse(requireNotNull(ledger.getString("uri", null)))
      assertNotEquals(original, copy)
      assertTrue(QrCodec.importPhoto(resolver, copy).single() == raw)
      assertFalse(Gallery.expire(context))
      var previous = copy
      for (payload in listOf(raw, "QRNOW SECOND QR")) {
        assertEquals("ready", Gallery.publish(context, QrCodec.checkedPng(payload)))
        val current = Uri.parse(requireNotNull(ledger.getString("uri", null)))
        assertEquals(0, resolver.query(previous, arrayOf(Media._ID), null, null, null)?.use { it.count })
        assertEquals(payload, QrCodec.importPhoto(resolver, current).single())
        previous = current
      }
      assertTrue(Gallery.remove(context))
      assertTrue(Gallery.remove(context))
      assertEquals(0, resolver.query(previous, arrayOf(Media._ID), null, null, null)?.use { it.count })
      assertTrue(resolver.openInputStream(original)?.use { it.readBytes().contentEquals(bytes) } == true)
    } finally {
      Gallery.remove(context)
      resolver.delete(original, null, null)
    }
  }
}
