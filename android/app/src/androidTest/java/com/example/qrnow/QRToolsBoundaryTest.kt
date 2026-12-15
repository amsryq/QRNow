package com.example.qrnow

import android.content.Context
import android.content.ContextWrapper
import android.net.Uri
import androidx.test.platform.app.InstrumentationRegistry
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.BridgeReactContext
import java.io.File
import java.lang.reflect.Proxy
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class QRToolsBoundaryTest {
  @Test fun packageRendersThroughTheTurboModuleAndReleasesItsOpaqueId() {
    val target = InstrumentationRegistry.getInstrumentation().targetContext
    val scratch = File(target.cacheDir, "qrtools-boundary-${UUID.randomUUID()}").apply {
      check(mkdirs())
    }
    val isolated = object : ContextWrapper(target) {
      override fun getApplicationContext(): Context = this
      override fun getCacheDir(): File = scratch
    }

    try {
      val reactContext = BridgeReactContext(isolated)
      val module = requireNotNull(QRToolsPackage().getModule(NativeQRToolsSpec.NAME, reactContext))
      assertEquals("QRTools", module.name)

      val raw = "QRNOW SYNTHETIC BOUNDARY"
      val rendered = awaitPromise { module.renderCode(raw, "", "", false, false, it) }
      assertTrue(rendered is ReadableMap)
      val image = rendered as ReadableMap
      val id = requireNotNull(image.getString("id"))
      val uri = Uri.parse(requireNotNull(image.getString("uri")))
      assertEquals("file", uri.scheme)
      val file = File(requireNotNull(uri.path))
      assertEquals(scratch.resolve("qr-previews/$id.png").canonicalFile, file.canonicalFile)
      assertTrue(file.isFile)
      assertTrue(file.readBytes().take(8).map { it.toInt() and 0xff } ==
        listOf(137, 80, 78, 71, 13, 10, 26, 10))

      module.releaseImage(id)
      assertEquals(false, awaitPromise { module.exportImage(id, false, it) })
      assertTrue(!file.exists())
    } finally {
      scratch.deleteRecursively()
    }
  }

  private fun awaitPromise(start: (Promise) -> Unit): Any? {
    val settled = CountDownLatch(1)
    val value = AtomicReference<Any?>()
    val failure = AtomicReference<Throwable?>()
    val promise = Proxy.newProxyInstance(
      Promise::class.java.classLoader,
      arrayOf(Promise::class.java),
    ) { _, method, args ->
      when (method.name) {
        "resolve" -> {
          value.set(args?.firstOrNull())
          settled.countDown()
        }
        "reject" -> {
          failure.set(AssertionError("Native promise rejected: ${args?.joinToString()}"))
          settled.countDown()
        }
      }
      null
    } as Promise

    start(promise)
    assertTrue("Native promise did not settle", settled.await(30, TimeUnit.SECONDS))
    failure.get()?.let { throw it }
    return value.get()
  }
}
