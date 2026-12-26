package com.margelo.nitro.app.librarystore

import android.content.Context
import android.view.View
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callOnUI
import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState

object MaterialFactory {
  lateinit var create: (Context, (String, String) -> Unit) -> View
  lateinit var update: (View, String) -> Unit
}

class HybridMaterialHost private constructor(override val nativeState: ViewState) :
    HybridMaterialHostSpec(), NativeView, ViewOperations by nativeState {
  override lateinit var onAction: Callback<(String, String) -> Unit>
  override var model = ""
    set(value) {
      if (value != field) MaterialFactory.update(nativeState.view, value)
      field = value
    }

  init { nativeState.bind(this) }

  companion object : HybridMaterialHostSpec.Companion {
    override fun constructor(): HybridMaterialHost {
      lateinit var host: HybridMaterialHost
      val view = MaterialFactory.create(AndroidHost.context) { action, key ->
        host.onAction.callOnUI(action, key)
      }
      host = HybridMaterialHost(ViewState(view))
      return host
    }
  }
}
