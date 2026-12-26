package com.margelo.nitro.app.librarystore

import android.os.Handler
import android.os.Looper
import android.view.View
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callOnUI
import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState
import java.util.concurrent.Executors

class HybridCameraScanner private constructor(
  private val previewView: PreviewView,
  override val nativeState: ViewState,
) : HybridCameraScannerSpec(), NativeView, ViewOperations by nativeState {
  override lateinit var onBarcodeScanned: Callback<(String) -> Unit>
  override lateinit var onError: Callback<() -> Unit>

  private val main = Handler(Looper.getMainLooper())
  private val analysisExecutor = Executors.newSingleThreadExecutor()
  private val reader = QRCodeReader()
  private val hints = mapOf(DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE))
  private var provider: ProcessCameraProvider? = null
  private var attached = false
  private var bound = false

  override var active: Boolean = false
    set(value) {
      if (field != value) {
        field = value
        main.post { syncCamera() }
      }
    }

  init {
    nativeState.bind(this)
    previewView.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
      override fun onViewAttachedToWindow(v: View) {
        attached = true
        syncCamera()
      }

      override fun onViewDetachedFromWindow(v: View) {
        attached = false
        unbindCamera()
      }
    })
  }

  private fun syncCamera() {
    if (!attached || !active) {
      unbindCamera()
      return
    }
    if (bound) return
    val future = ProcessCameraProvider.getInstance(previewView.context)
    future.addListener({
      try {
        val cameraProvider = future.get()
        provider = cameraProvider
        if (!attached || !active) return@addListener
        val preview = Preview.Builder().build().also {
          it.surfaceProvider = previewView.surfaceProvider
        }
        val analysis = ImageAnalysis.Builder()
          .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
          .build()
        analysis.setAnalyzer(analysisExecutor) { image ->
          analyze(image)
        }
        cameraProvider.unbindAll()
        cameraProvider.bindToLifecycle(
          AndroidHost.activity,
          CameraSelector.DEFAULT_BACK_CAMERA,
          preview,
          analysis,
        )
        bound = true
      } catch (_: Exception) {
        bound = false
        if (::onError.isInitialized) {
          onError.callOnUI()
        }
      }
    }, ContextCompat.getMainExecutor(previewView.context))
  }

  private fun unbindCamera() {
    if (!bound) return
    bound = false
    runCatching { provider?.unbindAll() }
  }

  private fun analyze(image: ImageProxy) {
    try {
      val plane = image.planes.firstOrNull() ?: return
      val buffer = plane.buffer
      val data = ByteArray(buffer.remaining())
      buffer.get(data)
      val source = PlanarYUVLuminanceSource(
        data,
        plane.rowStride,
        image.height,
        0,
        0,
        image.width,
        image.height,
        false,
      )
      val result = try {
        reader.decode(BinaryBitmap(HybridBinarizer(source)), hints)
      } catch (_: Exception) {
        null
      } finally {
        reader.reset()
      }
      val text = result?.text
      if (!text.isNullOrEmpty() && ::onBarcodeScanned.isInitialized) {
        onBarcodeScanned.callOnUI(text)
      }
    } finally {
      image.close()
    }
  }

  companion object : HybridCameraScannerSpec.Companion {
    override fun constructor(): HybridCameraScanner {
      val view = PreviewView(AndroidHost.context).apply {
        implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        scaleType = PreviewView.ScaleType.FILL_CENTER
      }
      return HybridCameraScanner(view, ViewState(view))
    }
  }
}
