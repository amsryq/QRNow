@file:OptIn(ExperimentalMaterial3ExpressiveApi::class, ExperimentalMaterial3Api::class, ExperimentalComposeUiApi::class)

package dev.amsryq.qrnow

import android.content.Context
import android.widget.FrameLayout
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.unit.dp
import org.json.JSONObject

private fun JSONObject.text(name: String) = if (isNull(name)) "" else optString(name)

private val LightColorScheme = lightColorScheme().copy(
  primary = Color(0xFF2156D8),
  onPrimary = Color.White,
  primaryContainer = Color(0xFFD8E4FF),
  onPrimaryContainer = Color(0xFF123F9D),
  surface = Color(0xFFFFFFFF),
  onSurface = Color(0xFF14213D),
  onSurfaceVariant = Color(0xFF56657C),
)

private val DarkColorScheme = darkColorScheme().copy(
  primary = Color(0xFF345FD4),
  onPrimary = Color.White,
  primaryContainer = Color(0xFF233356),
  onPrimaryContainer = Color(0xFFB6CDFF),
  surface = Color(0xFF1C1E24),
  onSurface = Color(0xFFF1F6FF),
  onSurfaceVariant = Color(0xFFB3C2D9),
)

class MaterialControl(context: Context) : FrameLayout(context) {
  private val content = ComposeView(context)
  private var contentSet = false
  var onAction: (String, String) -> Unit = { _, _ -> }

  init {
    clipChildren = false
    content.setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed)
  }

  // Wait for a window lifecycle before Compose asks for its recomposer.
  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (!contentSet) {
      contentSet = true
      content.setContent { Content() }
    }
    if (content.parent == null) {
      addView(content, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    }
    // Child attachment runs after the parent callback. NitroUI can already have
    // assigned the final bounds and may skip a second layout pass.
    post {
      if (content.isAttachedToWindow && width > 0 && height > 0 &&
        (content.width != width || content.height != height)
      ) {
        content.measure(MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
          MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY))
        content.layout(0, 0, width, height)
      }
    }
  }

  override fun onDetachedFromWindow() {
    removeView(content)
    super.onDetachedFromWindow()
  }

  var model by mutableStateOf<JSONObject?>(null)
  private fun send(action: String, key: String = "") {
    onAction(action, key)
  }

  @Composable
  private fun Overflow(data: JSONObject) {
    val items = data.optJSONArray("items") ?: return
    val segmented = data.getBoolean("segmented")
    var expanded by remember { mutableStateOf(false) }
    val colors = MaterialTheme.colorScheme
    FilledTonalIconButton(
      onClick = { expanded = true },
      modifier = Modifier.fillMaxSize(),
      shape = if (segmented && !expanded) RoundedCornerShape(
        topStart = 10.dp, bottomStart = 10.dp, topEnd = 24.dp, bottomEnd = 24.dp,
      ) else CircleShape,
      colors = IconButtonDefaults.filledTonalIconButtonColors(
        containerColor = colors.surface,
        contentColor = colors.onSurface,
      ),
    ) {
      Icon(painterResource(R.drawable.ic_overflow), data.text("label"), Modifier.size(24.dp))
    }
    DropdownMenuPopup(expanded = expanded, onDismissRequest = { expanded = false }) {
      DropdownMenuGroup(shapes = MenuDefaults.groupShapes(), modifier = Modifier.widthIn(min = 208.dp)) {
        for (index in 0 until items.length()) {
          val item = items.optJSONObject(index) ?: continue
          DropdownMenuItem(
            onClick = {
              expanded = false
              send("select", index.toString())
            },
            shape = MenuDefaults.itemShape(index, items.length()).shape,
            text = { Text(item.text("label")) },
            trailingContent = if (item.text("icon") == "X") {
              { Icon(painterResource(R.drawable.ic_close), null, Modifier.size(MenuDefaults.TrailingIconSize)) }
            } else null,
          )
        }
      }
    }
  }

  @Composable
  private fun Content() {
    val data = model ?: return
    val dark = data.getBoolean("dark")
    MaterialExpressiveTheme(colorScheme = if (dark) DarkColorScheme else LightColorScheme) {
      Box(Modifier.fillMaxSize().semantics { testTagsAsResourceId = true }) {
        when (data.text("kind")) {
          "progress" -> {
            val color = Color(android.graphics.Color.parseColor(data.text("color")))
            if (data.optBoolean("reduced")) {
              androidx.compose.material3.CircularProgressIndicator(
                progress = { 0.75f }, modifier = Modifier.fillMaxSize(), color = color, strokeWidth = 2.dp)
            } else {
              androidx.compose.material3.CircularProgressIndicator(
                modifier = Modifier.fillMaxSize(), color = color, strokeWidth = 2.dp)
            }
          }
          "overflow" -> Overflow(data)
          "button" -> {
            val danger = data.getBoolean("danger")
            Button(
              onClick = { send("press") },
              modifier = Modifier.fillMaxSize(),
              shapes = ButtonDefaults.shapes(),
              colors = if (danger) ButtonDefaults.buttonColors(
                containerColor = MaterialTheme.colorScheme.error,
                contentColor = MaterialTheme.colorScheme.onError,
              ) else ButtonDefaults.buttonColors(),
              contentPadding = PaddingValues(horizontal = 12.dp),
            ) {
              val icon = when (data.text("icon")) {
                "Camera" -> R.drawable.ic_camera
                "Image" -> R.drawable.ic_image
                "Share2" -> R.drawable.ic_share2
                "Bookmark" -> R.drawable.ic_bookmark
                else -> null
              }
              if (icon != null) {
                Icon(painterResource(icon), null, Modifier.size(20.dp))
                Spacer(Modifier.width(8.dp))
              }
              Text(data.text("label"), style = MaterialTheme.typography.titleMedium)
            }
          }
        }
      }
    }
  }
}
