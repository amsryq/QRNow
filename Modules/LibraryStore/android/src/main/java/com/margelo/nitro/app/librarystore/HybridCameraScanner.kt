package com.margelo.nitro.app.librarystore

import android.annotation.SuppressLint
import android.os.Handler
import android.os.Looper
import android.util.Size
import android.view.View
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.ZoomSuggestionOptions
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callOnUI
import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class HybridCameraScanner private constructor(
  private val previewView: PreviewView,
  override val nativeState: ViewState,
) : HybridCameraScannerSpec(), NativeView, ViewOperations by nativeState {
  override lateinit var onBarcodeScanned: Callback<(String) -> Unit>
  override lateinit var onError: Callback<() -> Unit>

  private val main = Handler(Looper.getMainLooper())
  private val mainExecutor = ContextCompat.getMainExecutor(previewView.context)
  private var provider: ProcessCameraProvider? = null
  private var camera: Camera? = null
  private var analysis: ImageAnalysis? = null
  private var scanner: BarcodeScanner? = null
  private var attached = false
  private var bound = false
  private var binding = false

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
    if (bound || binding) return
    binding = true
    val future = ProcessCameraProvider.getInstance(previewView.context)
    future.addListener({
      binding = false
      try {
        val cameraProvider = future.get()
        provider = cameraProvider
        if (!attached || !active || bound) return@addListener
        val preview = Preview.Builder().build().also {
          it.surfaceProvider = previewView.surfaceProvider
        }
        val resolutionSelector = ResolutionSelector.Builder()
          .setResolutionStrategy(
            ResolutionStrategy(
              TARGET_ANALYSIS_SIZE,
              ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER,
            ),
          )
          .build()
        val imageAnalysis = ImageAnalysis.Builder()
          .setResolutionSelector(resolutionSelector)
          .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
          .build()
        cameraProvider.unbindAll()
        val boundCamera = cameraProvider.bindToLifecycle(
          AndroidHost.activity,
          CameraSelector.DEFAULT_BACK_CAMERA,
          preview,
          imageAnalysis,
        )
        val barcodeScanner = createScanner(boundCamera)
        imageAnalysis.setAnalyzer(analysisExecutor) { image ->
          analyze(image, barcodeScanner)
        }
        camera = boundCamera
        analysis = imageAnalysis
        scanner = barcodeScanner
        bound = true
        previewView.post { focusCenter() }
      } catch (_: Exception) {
        unbindCamera()
        if (attached && active && ::onError.isInitialized) {
          onError.callOnUI()
        }
      }
    }, mainExecutor)
  }

  private fun createScanner(boundCamera: Camera): BarcodeScanner {
    val maxZoom = (boundCamera.cameraInfo.zoomState.value?.maxZoomRatio ?: 1f)
      .coerceAtMost(MAX_AUTO_ZOOM_RATIO)
    val optionsBuilder = BarcodeScannerOptions.Builder()
      .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
    if (maxZoom > 1f) {
      optionsBuilder.setZoomSuggestionOptions(
        ZoomSuggestionOptions.Builder { zoomRatio ->
          val current = camera ?: return@Builder false
          if (!attached || !active) return@Builder false
          val zoomState = current.cameraInfo.zoomState.value ?: return@Builder false
          val clamped = zoomRatio.coerceIn(
            zoomState.minZoomRatio,
            zoomState.maxZoomRatio.coerceAtMost(MAX_AUTO_ZOOM_RATIO),
          )
          current.cameraControl.setZoomRatio(clamped)
          true
        }
          .setMaxSupportedZoomRatio(maxZoom)
          .build(),
      )
    }
    return BarcodeScanning.getClient(optionsBuilder.build())
  }

  private fun focusCenter() {
    val current = camera ?: return
    if (!attached || !active) return
    val width = previewView.width
    val height = previewView.height
    if (width <= 0 || height <= 0) return
    val point = previewView.meteringPointFactory.createPoint(width / 2f, height / 2f)
    val action = FocusMeteringAction.Builder(
      point,
      FocusMeteringAction.FLAG_AF or FocusMeteringAction.FLAG_AE,
    )
      .setAutoCancelDuration(3, TimeUnit.SECONDS)
      .build()
    runCatching { current.cameraControl.startFocusAndMetering(action) }
  }

  private fun unbindCamera() {
    val currentAnalysis = analysis
    val currentScanner = scanner
    analysis = null
    scanner = null
    camera = null
    currentAnalysis?.clearAnalyzer()
    if (bound) {
      bound = false
      runCatching { provider?.unbindAll() }
    }
    if (currentScanner != null) {
      analysisExecutor.execute { runCatching { currentScanner.close() } }
    }
  }

  @SuppressLint("UnsafeOptInUsageError")
  private fun analyze(imageProxy: ImageProxy, barcodeScanner: BarcodeScanner) {
    val mediaImage = imageProxy.image
    if (mediaImage == null) {
      imageProxy.close()
      return
    }
    val inputImage = try {
      InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
    } catch (_: Exception) {
      imageProxy.close()
      return
    }
    try {
      barcodeScanner.process(inputImage)
        .addOnSuccessListener(mainExecutor) { barcodes ->
          // callOnUI invokes Hermes synchronously on the caller's thread, so
          // barcode delivery must stay on the Android main (UI/JS) thread.
          if (!attached || !active || !::onBarcodeScanned.isInitialized) return@addOnSuccessListener
          for (barcode in barcodes) {
            val raw = barcode.rawValue ?: barcode.rawBytes?.toString(Charsets.ISO_8859_1)
            if (!raw.isNullOrEmpty()) {
              onBarcodeScanned.callOnUI(raw)
              if (!attached || !active) break
            }
          }
        }
        .addOnCompleteListener {
          imageProxy.close()
        }
    } catch (_: Exception) {
      imageProxy.close()
    }
  }

  companion object : HybridCameraScannerSpec.Companion {
    private val TARGET_ANALYSIS_SIZE = Size(1280, 720)
    private const val MAX_AUTO_ZOOM_RATIO = 5f
    private val analysisExecutor = Executors.newSingleThreadExecutor()

    override fun constructor(): HybridCameraScanner {
      val view = PreviewView(AndroidHost.context).apply {
        implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        scaleType = PreviewView.ScaleType.FILL_CENTER
      }
      return HybridCameraScanner(view, ViewState(view))
    }
  }
}
