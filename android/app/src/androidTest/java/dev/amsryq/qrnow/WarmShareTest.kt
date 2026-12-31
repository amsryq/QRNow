package dev.amsryq.qrnow

import android.content.ComponentName
import android.content.Intent
import android.content.pm.ActivityInfo
import android.os.SystemClock
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

class WarmShareTest {
  private val instrumentation = InstrumentationRegistry.getInstrumentation()
  private val context = instrumentation.targetContext

  @Test fun shareTargetIsUniqueAcrossTasks() {
    val share = Intent(Intent.ACTION_SEND).setType("image/png").setPackage(context.packageName)
    val target = requireNotNull(share.resolveActivity(context.packageManager))
    assertEquals(ComponentName(context, MainActivity::class.java), target)
    val info = context.packageManager.getActivityInfo(target, 0)
    assertEquals(ActivityInfo.LAUNCH_SINGLE_INSTANCE, info.launchMode)
  }

  @Test fun receivesShareWhileAlreadyOpen() {
    assumeTrue(BuildConfig.VERSION_NAME.endsWith("-live-maestro"))
    val activity = instrumentation.startActivitySync(
      Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    )
    try {
      awaitText("Recent scans")
      // An empty stream still reaches the inbox and needs no gallery permissions.
      context.startActivity(Intent(Intent.ACTION_SEND).apply {
        setPackage(context.packageName)
        type = "image/png"
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_MULTIPLE_TASK)
      })
      awaitText("No supported DuitNow QRs found.")
      assertTrue(activity.hasWindowFocus())
    } finally {
      activity.finish()
    }
  }

  private fun awaitText(text: String) {
    val deadline = SystemClock.elapsedRealtime() + 15000
    while (SystemClock.elapsedRealtime() < deadline) {
      val root = instrumentation.uiAutomation.rootInActiveWindow
      if (!root?.findAccessibilityNodeInfosByText(text).isNullOrEmpty()) return
      SystemClock.sleep(100)
    }
    error("Timed out waiting for $text")
  }
}
