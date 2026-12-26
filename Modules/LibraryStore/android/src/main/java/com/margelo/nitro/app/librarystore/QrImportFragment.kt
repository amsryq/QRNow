package com.margelo.nitro.app.librarystore

import android.net.Uri
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.fragment.app.Fragment
import androidx.fragment.app.viewModels
import androidx.lifecycle.ViewModel
import com.margelo.nitro.app.qrtools.QrCodec
import com.margelo.nitro.core.Promise
import java.io.File

class ImportState : ViewModel() {
  var result: Promise<Array<String>?>? = null
  var capture: File? = null

  override fun onCleared() {
    capture?.delete()
    capture = null
    result?.resolve(null)
    result = null
  }
}

class QrImportFragment : Fragment() {
  private val state by viewModels<ImportState>()
  private val photo = registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { finishImport(it) }
  private val camera = registerForActivityResult(ActivityResultContracts.TakePicture()) { success ->
    finishImport(if (success) state.capture?.let(::captureUri) else null)
  }

  private fun captureUri(file: File): Uri {
    val context = requireContext()
    return FileProvider.getUriForFile(context, context.packageName + ".images", file)
  }

  fun launch(useCamera: Boolean, result: Promise<Array<String>?>) {
    state.result = result
    try {
      if (useCamera) {
        val directory = File(requireContext().cacheDir, "capture").also { it.mkdirs() }
        val file = File.createTempFile("capture", ".jpg", directory)
        state.capture = file
        camera.launch(captureUri(file))
      } else {
        photo.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
      }
    } catch (error: Exception) {
      state.capture?.delete()
      state.capture = null
      state.result = null
      result.reject(error)
      detach()
    }
  }

  private fun finishImport(uri: Uri?) {
    val result = state.result
    state.result = null
    val capture = state.capture
    state.capture = null
    val appContext = context?.applicationContext
    if (result != null && uri != null && appContext != null) {
      val resolver = appContext.contentResolver
      Promise.parallel {
        try {
          QrCodec.importPhoto(resolver, uri)
        } finally {
          capture?.delete()
        }
      }.then { result.resolve(it) }.catch { result.reject(it) }
    } else {
      capture?.delete()
      result?.resolve(null)
    }
    detach()
  }

  private fun detach() {
    if (isAdded) {
      parentFragmentManager.beginTransaction().remove(this).commitAllowingStateLoss()
    }
  }
}
