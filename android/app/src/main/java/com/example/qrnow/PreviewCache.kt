package com.example.qrnow

import java.io.File
import java.util.UUID

// Access only on qrIO. Only IDs issued in this runtime can name an export.
internal class PreviewCache(cacheDir: File) {
  private val directory = cacheDir.resolve("qr-previews")
  private val files = mutableMapOf<String, File>()

  fun clear() {
    files.clear()
    directory.listFiles()?.forEach { it.delete() }
  }

  fun create(bytes: ByteArray): Pair<String, File> {
    directory.mkdirs()
    val id = UUID.randomUUID().toString()
    val file = directory.resolve("$id.png")
    try {
      file.writeBytes(bytes)
      files[id] = file
      return id to file
    } catch (failure: Exception) {
      file.delete()
      throw failure
    }
  }

  fun read(id: String) = requireNotNull(files[id]).readBytes()
  fun release(id: String) { files.remove(id)?.delete() }
}
