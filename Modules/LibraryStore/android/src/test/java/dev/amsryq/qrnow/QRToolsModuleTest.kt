package dev.amsryq.qrnow

import android.Manifest
import android.content.ClipData
import android.content.ContentProvider
import android.content.ContentResolver
import android.content.ContentValues
import android.content.Intent
import android.database.MatrixCursor
import android.net.Uri
import android.os.Bundle
import android.os.CancellationSignal
import android.provider.ContactsContract.Contacts
import android.provider.MediaStore
import com.margelo.nitro.app.librarystore.availableBanks
import com.margelo.nitro.app.librarystore.queryContacts
import com.margelo.nitro.app.librarystore.queryPhotos
import com.margelo.nitro.app.qrtools.QrCodec
import java.io.ByteArrayInputStream
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowContentResolver

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = android.app.Application::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class QRToolsModuleTest {
  @Test fun discoverySkipsUnavailableAppsAndNeverQueriesOtherPackages() {
    val queried = mutableListOf<String>()
    val available = availableBanks { name ->
      queried.add(name)
      if (name == "com.maybank2u.life") throw SecurityException()
      name in setOf("com.cimb.cimbocto", "my.com.tngdigital.ewallet", "other.app")
    }
    assertEquals(listOf("com.cimb.cimbocto", "my.com.tngdigital.ewallet"), available)
    assertFalse("other.app" in queried)
    assertTrue(availableBanks { false }.isEmpty())
  }

  @Config(sdk = [28])
  @Test fun olderAndroidSkipsDiscovery() {
    assertTrue(availableBanks { true }.isEmpty())
  }

  private class FakeContactsProvider : ContentProvider() {
    var lastProjection: Array<out String>? = null
    val rows = listOf(
      "k1" to "Aina",
      "k2" to "Bala",
      "" to "MissingKey",
      "k4" to "  ",
      "k1" to "DuplicateKey",
      "k6" to "Chong",
    )

    override fun onCreate() = true
    override fun getType(uri: Uri) = null
    override fun insert(uri: Uri, values: ContentValues?) = null
    override fun update(uri: Uri, values: ContentValues?, where: String?, args: Array<out String>?) = 0
    override fun delete(uri: Uri, where: String?, args: Array<out String>?) = 0

    override fun query(
      uri: Uri,
      projection: Array<out String>?,
      selection: String?,
      selectionArgs: Array<out String>?,
      sortOrder: String?,
    ): MatrixCursor {
      lastProjection = projection
      val cols = projection ?: arrayOf(Contacts.LOOKUP_KEY, Contacts.DISPLAY_NAME)
      val filter = if (uri.toString().startsWith(Contacts.CONTENT_FILTER_URI.toString())) {
        Uri.decode(uri.lastPathSegment.orEmpty()).lowercase()
      } else {
        ""
      }
      val cursor = MatrixCursor(cols)
      for ((key, name) in rows) {
        if (filter.isNotEmpty() && !name.lowercase().contains(filter)) continue
        cursor.addRow(arrayOf<Any?>(key, name))
      }
      return cursor
    }
  }

  private class FakeMediaProvider(private val ids: List<Long>) : ContentProvider() {
    var lastQueryArgs: Bundle? = null

    override fun onCreate() = true
    override fun getType(uri: Uri) = "image/png"
    override fun insert(uri: Uri, values: ContentValues?) = null
    override fun update(uri: Uri, values: ContentValues?, where: String?, args: Array<out String>?) = 0
    override fun delete(uri: Uri, where: String?, args: Array<out String>?) = 0

    override fun query(
      uri: Uri,
      projection: Array<out String>?,
      selection: String?,
      selectionArgs: Array<out String>?,
      sortOrder: String?,
    ): MatrixCursor {
      val cursor = MatrixCursor(projection ?: arrayOf(MediaStore.Images.Media._ID))
      for (id in ids) {
        cursor.addRow(arrayOf<Any>(id))
      }
      return cursor
    }

    override fun query(
      uri: Uri,
      projection: Array<out String>?,
      queryArgs: Bundle?,
      cancellationSignal: CancellationSignal?,
    ): MatrixCursor {
      lastQueryArgs = queryArgs
      val limit = queryArgs?.getInt(ContentResolver.QUERY_ARG_LIMIT, ids.size) ?: ids.size
      val offset = queryArgs?.getInt(ContentResolver.QUERY_ARG_OFFSET, 0) ?: 0
      val slice = ids.drop(offset).take(limit)
      val cursor = MatrixCursor(projection ?: arrayOf(MediaStore.Images.Media._ID))
      for (id in slice) {
        cursor.addRow(arrayOf<Any>(id))
      }
      return cursor
    }
  }

  @Test fun queryContactsRequestsMinimalColumnsAndDropsInvalidOrDuplicateKeys() {
    val app = RuntimeEnvironment.getApplication()
    val provider = FakeContactsProvider()
    ShadowContentResolver.registerProviderInternal("com.android.contacts", provider)

    val all = app.contentResolver.queryContacts("")
    assertEquals(listOf(Contacts.LOOKUP_KEY, Contacts.DISPLAY_NAME), provider.lastProjection?.toList())
    assertEquals(listOf("k1" to "Aina", "k2" to "Bala", "k6" to "Chong"), all)

    val filtered = app.contentResolver.queryContacts("  ch ")
    assertEquals(listOf("k6" to "Chong"), filtered)
  }

  @Test fun queryPhotosPagesResultsOnApi34() {
    val app = RuntimeEnvironment.getApplication()
    val provider = FakeMediaProvider(listOf(30L, 20L, 10L))
    ShadowContentResolver.registerProviderInternal(MediaStore.AUTHORITY, provider)

    val first = app.contentResolver.queryPhotos(limit = 2, offset = 0)
    assertEquals(3, provider.lastQueryArgs?.getInt(ContentResolver.QUERY_ARG_LIMIT))
    assertEquals(0, provider.lastQueryArgs?.getInt(ContentResolver.QUERY_ARG_OFFSET))
    assertTrue(first.getBoolean("hasMore"))
    assertEquals("2", first.getString("nextCursor"))
    val firstItems = first.getJSONArray("items")
    assertEquals(2, firstItems.length())
    assertEquals("30", firstItems.getJSONObject(0).getString("id"))
    assertEquals("content://media/external/images/media/30", firstItems.getJSONObject(0).getString("uri"))

    val second = app.contentResolver.queryPhotos(limit = 2, offset = 2)
    assertFalse(second.getBoolean("hasMore"))
    assertFalse(second.has("nextCursor"))
    assertEquals(1, second.getJSONArray("items").length())
    assertEquals("10", second.getJSONArray("items").getJSONObject(0).getString("id"))
  }

  @Config(sdk = [29])
  @Test fun queryPhotosPagesResultsViaCursorFallbackBeforeApi30() {
    val app = RuntimeEnvironment.getApplication()
    ShadowContentResolver.registerProviderInternal(MediaStore.AUTHORITY, FakeMediaProvider(listOf(30L, 20L, 10L)))

    val first = app.contentResolver.queryPhotos(limit = 2, offset = 0)
    assertTrue(first.getBoolean("hasMore"))
    assertEquals("2", first.getString("nextCursor"))
    assertEquals(2, first.getJSONArray("items").length())

    val second = app.contentResolver.queryPhotos(limit = 2, offset = 2)
    assertFalse(second.getBoolean("hasMore"))
    assertEquals("10", second.getJSONArray("items").getJSONObject(0).getString("id"))
  }

  @Test fun photoPermissionSupportsFullAndUserSelectedAccessOnApi34() {
    val app = RuntimeEnvironment.getApplication()
    assertFalse(app.hasPhotoPermission())

    shadowOf(app).grantPermissions(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED)
    assertTrue(app.hasPhotoPermission())

    shadowOf(app).denyPermissions(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED)
    shadowOf(app).grantPermissions(Manifest.permission.READ_MEDIA_IMAGES)
    assertTrue(app.hasPhotoPermission())
  }

  @Config(sdk = [33])
  @Test fun photoPermissionChecksReadMediaImagesOnApi33() {
    val app = RuntimeEnvironment.getApplication()
    assertFalse(app.hasPhotoPermission())
    shadowOf(app).grantPermissions(Manifest.permission.READ_MEDIA_IMAGES)
    assertTrue(app.hasPhotoPermission())
  }

  @Config(sdk = [32])
  @Test fun photoPermissionChecksLegacyStorageBeforeApi33() {
    val app = RuntimeEnvironment.getApplication()
    assertFalse(app.hasPhotoPermission())
    shadowOf(app).grantPermissions(Manifest.permission.READ_EXTERNAL_STORAGE)
    assertTrue(app.hasPhotoPermission())
  }

  @After fun clearShares() = SharedPhotos.clear()

  @Test fun finishingPreviousActivityDoesNotClearNewShare() {
    val previous = Any()
    val current = Any()
    SharedPhotos.attach(previous, restoring = false)
    SharedPhotos.attach(current, restoring = false)
    val uri = Uri.parse("content://gallery/new")
    SharedPhotos.capture(Intent(Intent.ACTION_SEND).apply {
      type = "image/png"
      putExtra(Intent.EXTRA_STREAM, uri)
    })
    SharedPhotos.detach(previous)
    assertEquals(listOf(uri), SharedPhotos.current()?.photos)
    SharedPhotos.detach(current)
    assertEquals(null, SharedPhotos.current())
  }

  @Test fun sharedImagesStayInSeparateBatchesAndIgnoreMirroredClipData() {
    val one = Uri.parse("content://gallery/1")
    val two = Uri.parse("content://gallery/2")
    val single = Intent(Intent.ACTION_SEND).apply {
      type = "image/png"
      putExtra(Intent.EXTRA_STREAM, one)
      clipData = ClipData.newRawUri("photo", one)
    }
    assertFalse(SharedPhotos.capture(Intent(single).setType("text/plain")))
    assertFalse(SharedPhotos.capture(Intent(single).addFlags(Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY)))
    assertTrue(SharedPhotos.capture(single))
    assertTrue(SharedPhotos.capture(Intent(Intent.ACTION_SEND_MULTIPLE).apply {
      type = "image/*"
      putParcelableArrayListExtra(Intent.EXTRA_STREAM, arrayListOf(Uri.parse("file:///private"), two))
    }))
    assertTrue(SharedPhotos.capture(Intent(Intent.ACTION_SEND).apply {
      type = "image/jpeg"
      clipData = ClipData.newRawUri("photo", two)
    }))
    val first = requireNotNull(SharedPhotos.current())
    assertEquals(listOf(one), first.photos)
    SharedPhotos.finish(first.id)
    val second = requireNotNull(SharedPhotos.current())
    assertEquals(listOf(null, two), second.photos)
    SharedPhotos.finish(first.id)
    assertEquals(second, SharedPhotos.current())
    SharedPhotos.finish(second.id)
    assertEquals(listOf(two), SharedPhotos.current()?.photos)
  }

  @Test fun sharedDocumentsAndMixedBatchesAreCapturedWhileUnsupportedTypesAreRejected() {
    val pdf = Uri.parse("content://docs/invoice.pdf")
    val docx = Uri.parse("content://docs/poster.docx")
    val zip = Uri.parse("content://docs/qrs.zip")
    val img = Uri.parse("content://gallery/qr.png")

    assertFalse(SharedPhotos.capture(Intent(Intent.ACTION_SEND).apply {
      type = "*/*"
      putExtra(Intent.EXTRA_STREAM, pdf)
    }))
    assertFalse(SharedPhotos.capture(Intent(Intent.ACTION_SEND).apply {
      type = "video/mp4"
      putExtra(Intent.EXTRA_STREAM, pdf)
    }))
    assertFalse(SharedPhotos.capture(Intent(Intent.ACTION_SEND).apply {
      type = "application/octet-stream"
      putExtra(Intent.EXTRA_STREAM, pdf)
    }))

    assertTrue(SharedPhotos.capture(Intent(Intent.ACTION_SEND).apply {
      type = "application/pdf; charset=binary"
      putExtra(Intent.EXTRA_STREAM, pdf)
    }))
    assertTrue(SharedPhotos.capture(Intent(Intent.ACTION_SEND).apply {
      type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      putExtra(Intent.EXTRA_STREAM, docx)
    }))
    assertTrue(SharedPhotos.capture(Intent(Intent.ACTION_SEND).apply {
      type = "application/zip"
      putExtra(Intent.EXTRA_STREAM, zip)
    }))
    assertTrue(SharedPhotos.capture(Intent(Intent.ACTION_SEND_MULTIPLE).apply {
      type = "*/*"
      clipData = ClipData.newRawUri("mixed", img).apply {
        addItem(ClipData.Item(pdf))
      }
    }))

    val first = requireNotNull(SharedPhotos.current())
    assertEquals(listOf(pdf), first.photos)
    SharedPhotos.finish(first.id)

    val second = requireNotNull(SharedPhotos.current())
    assertEquals(listOf(docx), second.photos)
    SharedPhotos.finish(second.id)

    val third = requireNotNull(SharedPhotos.current())
    assertEquals(listOf(zip), third.photos)
    SharedPhotos.finish(third.id)

    val fourth = requireNotNull(SharedPhotos.current())
    assertEquals(listOf(img, pdf), fourth.photos)
  }

  @Test fun importPhotoDecodesContentUriAndRejectsFileUri() {
    val app = RuntimeEnvironment.getApplication()
    val png = QrCodec.checkedPng("QRNOW SYNTHETIC TEST")
    val contentUri = Uri.parse("content://dev.amsryq.qrnow.testphotos/1")
    shadowOf(app.contentResolver).registerInputStreamSupplier(contentUri) { ByteArrayInputStream(png) }

    var rejected = false
    try {
      QrCodec.importPhoto(app.contentResolver, Uri.parse("file:///tmp/test.png"))
    } catch (_: IllegalArgumentException) {
      rejected = true
    }
    assertTrue(rejected)

    val decoded = QrCodec.importPhoto(app.contentResolver, contentUri)
    assertArrayEquals(arrayOf("QRNOW SYNTHETIC TEST"), decoded)
  }
}
