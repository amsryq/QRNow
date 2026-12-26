package com.margelo.nitro.app.qrtools

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.MatrixCursor
import android.net.Uri
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowContentResolver

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = android.app.Application::class)
class GalleryTest {
  private class Photos : ContentProvider() {
    var name = "QRNow-test.png"
    var folder = "Pictures/QRNow/"
    var owner = ""
    var failDelete = false
    val deleted = mutableListOf<Uri>()

    override fun onCreate() = true
    override fun getType(uri: Uri) = "image/png"
    override fun insert(uri: Uri, values: ContentValues?) = error("Unexpected insert")
    override fun update(uri: Uri, values: ContentValues?, where: String?, args: Array<out String>?) = 0
    override fun query(uri: Uri, columns: Array<out String>?, where: String?,
                       args: Array<out String>?, order: String?) =
      MatrixCursor(requireNotNull(columns)).apply { addRow(arrayOf<Any>(name, folder, owner, 0)) }

    override fun delete(uri: Uri, where: String?, args: Array<out String>?): Int {
      check(!where.isNullOrEmpty() && args?.toList() == listOf(name, folder, owner))
      if (failDelete) return 0
      deleted.add(uri)
      return 1
    }
  }

  @Test fun onlyTrackedUnchangedCopyCanBeRemoved() {
    val app = RuntimeEnvironment.getApplication()
    val prefs = app.getSharedPreferences("handoff", Context.MODE_PRIVATE)
    val uri = Uri.parse("content://media/external_primary/images/media/101")
    val photos = Photos()
    ShadowContentResolver.registerProviderInternal("media", photos)
    assertTrue(Gallery.remove(app))
    fun track(target: Uri = uri) = prefs.edit().putString("uri", target.toString()).putString("name", "QRNow-test.png")
      .putLong("deadline", Long.MAX_VALUE).commit()
    track()
    photos.owner = app.packageName
    assertFalse(Gallery.expire(app))
    photos.owner = "other.app"
    assertTrue(Gallery.remove(app))
    track()
    photos.owner = app.packageName
    photos.name = "original.png"
    assertTrue(Gallery.remove(app))
    track()
    photos.name = "QRNow-test.png"
    photos.folder = "Pictures/Exports/"
    assertTrue(Gallery.remove(app))
    assertTrue(photos.deleted.isEmpty())
    photos.folder = "Pictures/QRNow/"
    track()
    photos.failDelete = true
    assertFalse(Gallery.remove(app))
    val next = Uri.parse("content://media/external_primary/images/media/102")
    track(next)
    photos.failDelete = false
    assertFalse(Gallery.expire(app))
    assertEquals(listOf(uri), photos.deleted)
    assertTrue(Gallery.remove(app))
    assertTrue(Gallery.remove(app))
    assertEquals(listOf(uri, next), photos.deleted)
    assertTrue(prefs.all.isEmpty())
    track()
    prefs.edit().putLong("deadline", 0).commit()
    assertTrue(Gallery.expire(app))
    assertEquals(listOf(uri, next, uri), photos.deleted)
    assertTrue(prefs.all.isEmpty())
  }
}

