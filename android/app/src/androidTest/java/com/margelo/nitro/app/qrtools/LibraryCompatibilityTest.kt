package com.margelo.nitro.app.qrtools

import android.content.ContextWrapper
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.junit.Assert.*
import org.junit.Test

class LibraryCompatibilityTest {
  @Test fun readsAndWritesTheOriginalKeystoreEnvelope() {
    val target = InstrumentationRegistry.getInstrumentation().targetContext
    // Use an isolated directory, never the installed library or the handoff ledger.
    val scratch = kotlin.io.path.createTempDirectory(target.cacheDir.toPath(), "library-test").toFile()
    val context = object : ContextWrapper(target) {
      override fun getNoBackupFilesDir(): File = scratch
    }
    val file = scratch.resolve("library.v1")
    try {
      assertEquals("", LibraryStore.read(context))
      assertTrue(LibraryStore.write(context, "{}"))
      val keys = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
      val key = keys.getKey("qrnow.library.v1", null) as SecretKey
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.ENCRYPT_MODE, key)
      val original = """{"saved":[],"theme":"Dark"}"""
      file.writeBytes(cipher.iv + cipher.doFinal(original.toByteArray()))
      assertEquals(original, LibraryStore.read(context))

      val updated = """{"saved":[],"theme":"Light"}"""
      assertTrue(LibraryStore.write(context, updated))
      val bytes = file.readBytes()
      val reader = Cipher.getInstance("AES/GCM/NoPadding")
      reader.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, bytes, 0, 12))
      assertEquals(updated, String(reader.doFinal(bytes, 12, bytes.size - 12), Charsets.UTF_8))

      bytes[bytes.lastIndex] = (bytes.last().toInt() xor 1).toByte()
      file.writeBytes(bytes)
      assertTrue(runCatching { LibraryStore.read(context) }.isFailure)
      assertArrayEquals(bytes, file.readBytes())
    } finally {
      file.delete()
      scratch.delete()
    }
  }
}
