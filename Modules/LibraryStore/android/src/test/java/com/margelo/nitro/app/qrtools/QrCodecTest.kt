package com.margelo.nitro.app.qrtools

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import org.json.JSONArray
import org.junit.After
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = android.app.Application::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class QrCodecTest {
  private val defaultPdfRenderer = QrCodec.pdfPageRenderer
  private val defaultScanLimits = QrCodec.defaultScanLimits

  @After fun restoreDefaults() {
    QrCodec.pdfPageRenderer = defaultPdfRenderer
  }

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

  @Test fun sharedMultiPagePdfExtractsCodesAcrossPagesAndCleansTempFile() {
    val app = RuntimeEnvironment.getApplication()
    installStubPdfRenderer()
    val pdfBytes = "%PDF-1.4\nPAGES:PDF-PAGE-1,,PDF-PAGE-3\n%%EOF".toByteArray()
    val uri = Uri.parse("content://test/docs/invoice.pdf")
    shadowOf(app.contentResolver).registerInputStreamSupplier(uri) { ByteArrayInputStream(pdfBytes) }
    val before = app.cacheDir.listFiles()?.size ?: 0
    val decoded = QrCodec.importSharedFile(app.contentResolver, uri, app.cacheDir)
    assertEquals(listOf("PDF-PAGE-1", "PDF-PAGE-3"), decoded.toList())
    assertEquals(before, app.cacheDir.listFiles()?.size ?: 0)
  }

  @Test fun sharedOfficeAndZipArchivesExtractImagesAndPdfs() {
    val app = RuntimeEnvironment.getApplication()
    installStubPdfRenderer()
    val pngOne = QrCodec.checkedPng("ARCHIVE-IMAGE-1")
    val pngTwo = QrCodec.checkedPng("ARCHIVE-IMAGE-2")
    val embeddedPdf = "%PDF-1.4\nPAGES:ARCHIVE-PDF-1\n%%EOF".toByteArray()
    val archiveBytes = ByteArrayOutputStream().use { out ->
      ZipOutputStream(out).use { zip ->
        zip.putNextEntry(ZipEntry("word/document.xml"))
        zip.write("<document/>".toByteArray())
        zip.closeEntry()

        zip.putNextEntry(ZipEntry("__MACOSX/._ignored.png"))
        zip.write(pngOne)
        zip.closeEntry()

        zip.putNextEntry(ZipEntry("word/media/qr1.png"))
        zip.write(pngOne)
        zip.closeEntry()

        zip.putNextEntry(ZipEntry("word/media/qr2.png"))
        zip.write(pngTwo)
        zip.closeEntry()

        zip.putNextEntry(ZipEntry("attachments/bill.pdf"))
        zip.write(embeddedPdf)
        zip.closeEntry()
      }
      out.toByteArray()
    }
    val uri = Uri.parse("content://test/docs/bundle.zip")
    shadowOf(app.contentResolver).registerInputStreamSupplier(uri) { ByteArrayInputStream(archiveBytes) }
    val decoded = QrCodec.importSharedFile(app.contentResolver, uri, app.cacheDir)
    assertEquals(
      setOf("ARCHIVE-IMAGE-1", "ARCHIVE-IMAGE-2", "ARCHIVE-PDF-1"),
      decoded.toSet(),
    )
  }

  @Test fun sharedPdfCleansUpTempFileOnDecodeFailureAndRejectsEmpty() {
    val app = RuntimeEnvironment.getApplication()
    QrCodec.pdfPageRenderer = { _, _, _ -> error("corrupt pdf") }
    val corruptUri = Uri.parse("content://test/docs/corrupt.pdf")
    shadowOf(app.contentResolver).registerInputStreamSupplier(corruptUri) {
      ByteArrayInputStream("%PDF-1.4\nbroken".toByteArray())
    }
    val before = app.cacheDir.listFiles()?.size ?: 0
    assertThrows(IllegalStateException::class.java) {
      QrCodec.importSharedFile(app.contentResolver, corruptUri, app.cacheDir)
    }
    assertEquals(before, app.cacheDir.listFiles()?.size ?: 0)

    val emptyUri = Uri.parse("content://test/docs/empty.pdf")
    shadowOf(app.contentResolver).registerInputStreamSupplier(emptyUri) {
      ByteArrayInputStream(ByteArray(0))
    }
    assertThrows(Exception::class.java) {
      QrCodec.importSharedFile(app.contentResolver, emptyUri, app.cacheDir)
    }
    assertEquals(before, app.cacheDir.listFiles()?.size ?: 0)
  }

  @Test fun sharedFileFallsBackToImageWithoutReopeningStream() {
    val app = RuntimeEnvironment.getApplication()
    val png = QrCodec.checkedPng("FALLBACK-IMAGE")
    val uri = Uri.parse("content://test/docs/unknown")
    var opens = 0
    shadowOf(app.contentResolver).registerInputStreamSupplier(uri) {
      opens++
      ByteArrayInputStream(png)
    }
    val decoded = QrCodec.importSharedFile(app.contentResolver, uri, app.cacheDir)
    assertEquals(listOf("FALLBACK-IMAGE"), decoded.toList())
    assertEquals(1, opens)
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

  @Test fun handoffCardUsesSpecGeometryAndVerifiesPayload() {
    val png = QrCodec.checkedPng("TEST-HANDOFF", preview = false, handoffName = "Kedai Kopi")
    val bitmap = BitmapFactory.decodeByteArray(png, 0, png.size)
    try {
      assertEquals(QrSpec.CARD_WIDTH_PX, bitmap.width)
      assertEquals(QrSpec.CARD_HEIGHT_PX, bitmap.height)
      assertNotEquals(Color.WHITE, bitmap.getPixel(0, 0))
      assertEquals(
        Color.WHITE,
        bitmap.getPixel(QrSpec.CARD_FRAME_LEFT.toInt() + 100, QrSpec.CARD_FRAME_TOP.toInt() + 10),
      )
    } finally {
      bitmap.recycle()
    }
    assertEquals("TEST-HANDOFF", QrCodec.readPreview(png))
  }

  @Test fun configurableScanLimitsAreEnforced() {
    val app = RuntimeEnvironment.getApplication()
    installStubPdfRenderer()

    val twoPagePdf = "%PDF-1.4\nPAGES:PAGE-1,PAGE-2\n%%EOF".toByteArray()
    val pdfUri = Uri.parse("content://test/docs/limited.pdf")
    shadowOf(app.contentResolver).registerInputStreamSupplier(pdfUri) {
      ByteArrayInputStream(twoPagePdf)
    }
    assertEquals(
      listOf("PAGE-1"),
      QrCodec.importSharedFile(app.contentResolver, pdfUri, app.cacheDir, defaultScanLimits.copy(maxPdfPages = 1)).toList(),
    )

    val before = app.cacheDir.listFiles()?.size ?: 0
    assertThrows(IllegalArgumentException::class.java) {
      QrCodec.importSharedFile(app.contentResolver, pdfUri, app.cacheDir, defaultScanLimits.copy(maxPdfBytes = 10L))
    }
    assertEquals(before, app.cacheDir.listFiles()?.size ?: 0)

    val pngOne = QrCodec.checkedPng("ZIP-LIMIT-1")
    val pngTwo = QrCodec.checkedPng("ZIP-LIMIT-2")
    val archiveBytes = ByteArrayOutputStream().use { out ->
      ZipOutputStream(out).use { zip ->
        zip.putNextEntry(ZipEntry("meta.txt"))
        zip.write("info".toByteArray())
        zip.closeEntry()

        zip.putNextEntry(ZipEntry("a.png"))
        zip.write(pngOne)
        zip.closeEntry()

        zip.putNextEntry(ZipEntry("b.png"))
        zip.write(pngTwo)
        zip.closeEntry()
      }
      out.toByteArray()
    }
    val zipUri = Uri.parse("content://test/docs/limited.zip")
    shadowOf(app.contentResolver).registerInputStreamSupplier(zipUri) {
      ByteArrayInputStream(archiveBytes)
    }

    assertEquals(
      listOf("ZIP-LIMIT-1"),
      QrCodec.importSharedFile(app.contentResolver, zipUri, app.cacheDir, defaultScanLimits.copy(maxArchiveEntries = 2)).toList(),
    )

    assertEquals(
      listOf("ZIP-LIMIT-1"),
      QrCodec.importSharedFile(app.contentResolver, zipUri, app.cacheDir, defaultScanLimits.copy(maxArchiveFiles = 1)).toList(),
    )
  }

  private fun installStubPdfRenderer() {
    QrCodec.pdfPageRenderer = { file, maxPages, onPage ->
      val content = file.readText()
      val marker = content.lineSequence().first { it.startsWith("PAGES:") }.removePrefix("PAGES:")
      for (payload in marker.split(',').take(maxPages)) {
        val bitmap = if (payload.isEmpty()) {
          Bitmap.createBitmap(200, 200, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.WHITE) }
        } else {
          val png = QrCodec.checkedPng(payload)
          BitmapFactory.decodeByteArray(png, 0, png.size)
        }
        onPage(bitmap)
      }
    }
  }
}


