package com.example.qrnow

import android.content.Intent
import android.os.Bundle
import com.margelo.nitro.app.qrtools.HybridQRTools
import com.margelo.nitroui.runtime.NitroActivity

class MainActivity : NitroActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    HybridQRTools.attach(this)
    val back = object : androidx.activity.OnBackPressedCallback(false) {
      override fun handleOnBackPressed() = HybridQRTools.dismissSheet()
    }
    onBackPressedDispatcher.addCallback(this, back)
    HybridQRTools.backEnabled = { back.isEnabled = it }
  }

  // NitroActivity intentionally discards the saved ActivityResultRegistry state.
  @Deprecated("Use a stable request code across NitroActivity recreation")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode == HybridQRTools.PICK) {
      HybridQRTools.receive(this, resultCode == RESULT_OK, data?.data)
    } else super.onActivityResult(requestCode, resultCode, data)
  }

  override fun onDestroy() {
    HybridQRTools.detach(this)
    super.onDestroy()
  }
}
