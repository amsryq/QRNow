package com.margelo.nitro.app.librarystore

import android.graphics.Color
import android.view.ContextThemeWrapper
import com.google.android.material.progressindicator.CircularProgressIndicator
import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState
import kotlin.math.roundToInt

class HybridProgressRing private constructor(
  private val ring: CircularProgressIndicator,
  override val nativeState: ViewState,
) : HybridProgressRingSpec(), NativeView, ViewOperations by nativeState {
  private val density = ring.resources.displayMetrics.density
  override var diameter = 0.0
    set(value) {
      field = value
      ring.indicatorSize = (value * density).roundToInt()
    }
  override var tint = ""
    set(value) {
      field = value
      ring.setIndicatorColor(Color.parseColor(value))
    }
  override var reduced = false
    set(value) {
      field = value
      ring.isIndeterminate = !value
      if (value) ring.progress = 75
    }

  init {
    nativeState.bind(this)
    ring.indicatorInset = 0
    ring.trackThickness = (2 * density).roundToInt()
    ring.trackCornerRadius = ring.trackThickness / 2
    ring.trackColor = Color.TRANSPARENT
    ring.indeterminateAnimationType = CircularProgressIndicator.INDETERMINATE_ANIMATION_TYPE_RETREAT
    ring.isIndeterminate = true
  }

  companion object : HybridProgressRingSpec.Companion {
    override fun constructor(): HybridProgressRing {
      val context = ContextThemeWrapper(AndroidHost.context, com.google.android.material.R.style.Theme_Material3_DayNight)
      val view = CircularProgressIndicator(context)
      return HybridProgressRing(view, ViewState(view))
    }
  }
}
