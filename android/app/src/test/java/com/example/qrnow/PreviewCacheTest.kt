package com.example.qrnow

import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class PreviewCacheTest {
  @get:Rule val cache = TemporaryFolder()

  @Test fun releaseInvalidatesOnlyTheSelectedImage() {
    val previews = PreviewCache(cache.root)
    val bytes = byteArrayOf(1, 2, 3)
    val (id, file) = previews.create(bytes)
    val (other, _) = previews.create(bytes)
    assertArrayEquals(file.readBytes(), previews.read(id))
    previews.release(id)
    previews.release(id)
    assertFalse(file.exists())
    assertThrows(IllegalArgumentException::class.java) { previews.read(id) }
    assertArrayEquals(bytes, previews.read(other))
  }

  @Test fun sweepLeavesSharedImagesAlone() {
    val share = cache.newFolder("qrnow").resolve("shared.png")
    share.writeBytes(byteArrayOf(4))
    val (id, file) = PreviewCache(cache.root).create(byteArrayOf(1))
    val fresh = PreviewCache(cache.root)
    fresh.clear()
    assertFalse(file.exists())
    assertThrows(IllegalArgumentException::class.java) { fresh.read(id) }
    assertThrows(IllegalArgumentException::class.java) { fresh.read("../qrnow/shared.png") }
    assertTrue(share.exists())
  }
}
