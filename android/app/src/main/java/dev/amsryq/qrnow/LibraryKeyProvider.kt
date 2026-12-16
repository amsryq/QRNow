package dev.amsryq.qrnow

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal object LibraryKeyProvider {
  private const val alias = "qrnow.sqlcipher.v2"
  private const val wrappedKeyFile = "library-key.v2"
  private const val databaseName = "qrnow-library-v2.sqlite"

  @Synchronized fun sqlCipherKey(context: Context): String {
    removeLegacyJsonStore(context)
    val file = AtomicFile(File(context.noBackupFilesDir, wrappedKeyFile))
    val wrapped = file.baseFile
    val database = context.getDatabasePath(databaseName)
    val databaseHasFiles = database.exists() ||
      File(database.path + "-wal").exists() ||
      File(database.path + "-shm").exists()

    val raw = if (wrapped.exists()) {
      decrypt(readWrapped(file), wrappingKey(create = false))
    } else {
      check(!databaseHasFiles) { "storage_key_missing" }
      val created = ByteArray(32).also(SecureRandom()::nextBytes)
      writeWrapped(file, encrypt(created, wrappingKey(create = true)))
      check(decrypt(readWrapped(file), wrappingKey(create = false)).contentEquals(created))
      created
    }
    check(raw.size == 32) { "storage_key_invalid" }
    return raw.joinToString("") { byte -> "%02x".format(byte.toInt() and 0xff) }
  }

  private fun removeLegacyJsonStore(context: Context) {
    // Legacy JSON AtomicFile and its Keystore alias are deleted without migration; this app has not shipped.
    val legacy = File(context.noBackupFilesDir, "library.v1")
    check(!legacy.exists() || legacy.delete()) { "legacy_storage_cleanup_failed" }
    val legacyBackup = File(context.noBackupFilesDir, "library.v1.bak")
    check(!legacyBackup.exists() || legacyBackup.delete()) { "legacy_storage_cleanup_failed" }
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    if (store.containsAlias("qrnow.library.v1")) {
      store.deleteEntry("qrnow.library.v1")
    }
  }

  private fun wrappingKey(create: Boolean): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (store.getKey(alias, null) as? SecretKey)?.let { return it }
    check(create) { "storage_key_unavailable" }
    return KeyGenerator.getInstance("AES", "AndroidKeyStore").apply {
      init(
        KeyGenParameterSpec.Builder(
          alias,
          KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .build(),
      )
    }.generateKey()
  }

  private fun encrypt(raw: ByteArray, key: SecretKey): ByteArray {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, key)
    return cipher.iv + cipher.doFinal(raw)
  }

  private fun decrypt(wrapped: ByteArray, key: SecretKey): ByteArray {
    require(wrapped.size > 12)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, wrapped, 0, 12))
    return cipher.doFinal(wrapped, 12, wrapped.size - 12)
  }

  private fun readWrapped(file: AtomicFile): ByteArray = file.readFully()

  private fun writeWrapped(file: AtomicFile, bytes: ByteArray) {
    val stream = file.startWrite()
    try {
      stream.write(bytes)
      file.finishWrite(stream)
    } catch (error: Exception) {
      file.failWrite(stream)
      throw error
    }
  }
}
