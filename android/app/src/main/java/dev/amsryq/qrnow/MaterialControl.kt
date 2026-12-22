@file:OptIn(ExperimentalMaterial3ExpressiveApi::class, ExperimentalMaterial3Api::class, ExperimentalComposeUiApi::class)

package dev.amsryq.qrnow

import android.widget.FrameLayout
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.Event

class MaterialControlManager : SimpleViewManager<MaterialControl>() {
  override fun getName() = "QRMaterialControl"
  override fun createViewInstance(context: ThemedReactContext) = MaterialControl(context)

  @ReactProp(name = "model")
  fun setModel(view: MaterialControl, model: ReadableMap?) { view.model = model }

  override fun getExportedCustomDirectEventTypeConstants() =
    mapOf("topAction" to mapOf("registrationName" to "onAction"))
}

private class ActionEvent(surface: Int, tag: Int, val action: String, val key: String) :
  Event<ActionEvent>(surface, tag) {
  override fun getEventName() = "topAction"
  override fun canCoalesce() = false
  override fun getEventData() = Arguments.createMap().apply {
    putString("action", action)
    putString("key", key)
  }
}

private fun ReadableMap.text(name: String) = if (hasKey(name)) getString(name).orEmpty() else ""

class MaterialControl(private val react: ThemedReactContext) : FrameLayout(react) {
  private val content = ComposeView(react)

  init { clipChildren = false }

  // Fabric measures sheet children before TrueSheet attaches them to its window.
  // Wait for a window lifecycle before Compose asks for its recomposer.
  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    content.setContent { Content() }
    addView(content, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    // Child attachment runs after the parent callback. Fabric can already have
    // assigned the final bounds and may skip a second layout pass.
    post {
      if (content.isAttachedToWindow && width > 0 && height > 0) {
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

  var model by mutableStateOf<ReadableMap?>(null)
  private fun send(action: String, key: String = "") {
    UIManagerHelper.getEventDispatcherForReactTag(react, id)
      ?.dispatchEvent(ActionEvent(UIManagerHelper.getSurfaceId(this), id, action, key))
  }

  @Composable
  private fun Overflow(data: ReadableMap) {
    val items = data.getArray("items") ?: return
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
        containerColor = if (segmented && !expanded) colors.primary else colors.primaryContainer,
        contentColor = if (segmented && !expanded) colors.onPrimary else colors.onPrimaryContainer,
      ),
    ) {
      Icon(painterResource(R.drawable.ic_overflow), data.text("label"), Modifier.size(24.dp))
    }
    DropdownMenuPopup(expanded = expanded, onDismissRequest = { expanded = false }) {
      DropdownMenuGroup(shapes = MenuDefaults.groupShapes(), modifier = Modifier.widthIn(min = 208.dp)) {
        for (index in 0 until items.size()) {
          val item = items.getMap(index) ?: continue
          DropdownMenuItem(
            onClick = {
              expanded = false
              send("select", index.toString())
            },
            shape = MenuDefaults.itemShape(index, items.size()).shape,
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
    val scheme = if (dark) darkColorScheme() else lightColorScheme()
    MaterialExpressiveTheme(colorScheme = scheme.copy(
      primary = Color(if (dark) 0xFF345FD4 else 0xFF2156D8),
      onPrimary = Color.White,
      primaryContainer = Color(if (dark) 0xFF233356 else 0xFFD8E4FF),
      onPrimaryContainer = Color(if (dark) 0xFFB6CDFF else 0xFF123F9D),
      surface = Color(if (dark) 0xFF1C1E24 else 0xFFFFFFFF),
      onSurface = Color(if (dark) 0xFFF1F6FF else 0xFF14213D),
      onSurfaceVariant = Color(if (dark) 0xFFB3C2D9 else 0xFF56657C),
    )) {
      Box(Modifier.fillMaxSize().semantics { testTagsAsResourceId = true }) {
        when (data.text("kind")) {
          "dock" -> Dock(data)
          "list" -> Library(data)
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

  @Composable
  private fun Dock(data: ReadableMap) {
    val expanded = data.getBoolean("expanded")
    val colors = MaterialTheme.colorScheme
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.BottomCenter) {
      if (expanded) {
        Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.25f))
          .clickable(interactionSource = null, indication = null) { send("close") })
      }
      Box(Modifier.padding(bottom = data.getDouble("bottom").toFloat().dp)
        .padding(horizontal = 16.dp).width(288.dp),
        contentAlignment = Alignment.BottomEnd) {
        val dockColor = colors.surfaceContainerHigh
        val selection by animateFloatAsState(
          data.getInt("index").toFloat(), tween(260), label = "Selected tab",
        )
        val rotation by animateFloatAsState(
          if (expanded) 45f else 0f, tween(200), label = "Add menu rotation",
        )
        Surface(
          modifier = Modifier.padding(end = 64.dp).fillMaxWidth(),
          shape = CircleShape, color = dockColor, shadowElevation = 5.dp,
        ) {
          Row(Modifier.padding(6.dp).selectableGroup().drawBehind {
            val width = size.width / 2
            val position = if (layoutDirection == LayoutDirection.Rtl) 1f - selection else selection
            drawRoundRect(
              colors.primaryContainer, Offset(width * position, 2.dp.toPx()),
              Size(width, size.height - 4.dp.toPx()), CornerRadius(size.height / 2),
            )
          }) {
            listOf("saved", "discover").forEachIndexed { index, tab ->
              val active = data.getInt("index") == index
              val progress = if (index == 0) 1f - selection else selection
              val tint = androidx.compose.ui.graphics.lerp(
                colors.onSurfaceVariant, colors.onPrimaryContainer, progress,
              )
              Row(
                modifier = Modifier.weight(1f).height(44.dp).clip(CircleShape)
                  .selectable(
                    selected = active,
                    interactionSource = null,
                    indication = null,
                    role = Role.Tab,
                  ) { send(tab) },
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Box(Modifier.width(24.dp * progress), contentAlignment = Alignment.CenterStart) {
                  Icon(
                    painterResource(if (index == 0) R.drawable.ic_bookmark else R.drawable.ic_compass),
                    null, Modifier.requiredSize(18.dp).graphicsLayer {
                      alpha = progress
                      scaleX = progress
                      scaleY = progress
                    }, tint = tint,
                  )
                }
                Text(
                  data.text(tab), style = MaterialTheme.typography.labelLarge,
                  color = tint,
                  maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
              }
            }
          }
        }
        // Material keeps the item column measured until its last exit animation ends.
        val collapsedHeight = with(LocalDensity.current) { 56.dp.roundToPx() + 16.dp.roundToPx() }
        var menuHeight by remember { mutableIntStateOf(0) }
        val closing = data.getBoolean("closing")
        LaunchedEffect(closing, menuHeight) {
          if (closing && menuHeight <= collapsedHeight) send("collapsed")
        }
        FloatingActionButtonMenu(
          expanded = expanded,
          // Align the circle with the pill despite the menu's built-in edge spacing.
          modifier = Modifier.offset(x = 16.dp, y = 16.dp)
            .onSizeChanged { menuHeight = it.height },
          button = {
            FloatingActionButton(
              onClick = { send(if (expanded) "close" else "expand") },
              modifier = Modifier.size(56.dp).testTag("add-qr"),
              shape = CircleShape,
              containerColor = if (expanded) colors.primaryContainer else dockColor,
            ) {
              Icon(painterResource(R.drawable.ic_plus), data.text(if (expanded) "close" else "add"),
                Modifier.rotate(rotation),
                tint = if (expanded) colors.onPrimaryContainer else colors.onSurface)
            }
          },
        ) {
          FloatingActionButtonMenuItem(
            onClick = { send("photo") },
            icon = { Icon(painterResource(R.drawable.ic_image), null) },
            text = { Text(data.text("photo")) },
          )
          FloatingActionButtonMenuItem(
            onClick = { send("camera") },
            icon = { Icon(painterResource(R.drawable.ic_camera), null) },
            text = { Text(data.text("camera")) },
          )
        }
      }
    }
  }

  @Composable
  private fun Library(data: ReadableMap) {
    val rows = data.getArray("rows")!!
    val favorites = data.getArray("favorites")!!
    val colors = MaterialTheme.colorScheme
    LazyColumn(
      contentPadding = PaddingValues(bottom = data.getDouble("bottom").toInt().dp),
      verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
      if (favorites.size() > 0) {
        item {
          Text(data.text("favoritesTitle"), color = colors.onSurface, style = MaterialTheme.typography.titleLargeEmphasized)
          LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp),
            contentPadding = PaddingValues(vertical = 10.dp)) {
            items(favorites.size(), key = { favorites.getMap(it)!!.text("key") }) { index ->
              val tile = favorites.getMap(index)!!
              FilledTonalButton(
                modifier = Modifier.width(180.dp).heightIn(min = 100.dp).animateItem(),
                shapes = ButtonDefaults.shapes(shape = RoundedCornerShape(22.dp)),
                colors = ButtonDefaults.filledTonalButtonColors(
                  containerColor = colors.primaryContainer, contentColor = colors.onPrimaryContainer),
                onClick = { send("favorite", tile.text("key")) },
                contentPadding = PaddingValues(16.dp),
              ) {
                Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                  Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(tile.text("initials"), Modifier.weight(1f))
                    if (tile.text("badge").isEmpty()) Icon(painterResource(R.drawable.ic_star), null)
                    else Text(tile.text("badge"))
                  }
                  Text(tile.text("title"), maxLines = 2, overflow = TextOverflow.Ellipsis,
                    style = MaterialTheme.typography.titleMedium)
                }
              }
            }
          }
        }
      }
      item {
        Row(Modifier.heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
          Text(data.text("heading"), Modifier.weight(1f), color = colors.onSurface, style = MaterialTheme.typography.titleLargeEmphasized)
          if (data.text("sort").isNotEmpty()) {
            TextButton(onClick = { send("sort") }, modifier = Modifier.testTag("open-sort")) {
              Icon(painterResource(R.drawable.ic_arrowdownup), null, Modifier.size(16.dp))
              Spacer(Modifier.width(6.dp))
              Text(data.text("sort"), color = colors.onSurfaceVariant)
            }
          }
        }
      }
      items(rows.size(), key = { "row:" + rows.getMap(it)!!.text("key") }) { index ->
        val row = rows.getMap(index)!!
        val key = row.text("key")
        var menu by remember { mutableStateOf(false) }
        Box(Modifier.animateItem()) {
          ListItem(
            onClick = { send("open", key) },
            onLongClick = { menu = true },
            modifier = Modifier.testTag(row.text("testID")),
            shapes = ListItemDefaults.segmentedShapes(index, rows.size()),
            colors = ListItemDefaults.colors(containerColor = colors.surface),
            leadingContent = {
              Surface(shape = CircleShape, color = colors.primaryContainer) {
                Box(Modifier.size(42.dp), contentAlignment = Alignment.Center) {
                  if (row.text("initials").isEmpty()) Icon(painterResource(R.drawable.ic_bookmark), null)
                  else Text(row.text("initials"), style = MaterialTheme.typography.titleMedium)
                }
              }
            },
            supportingContent = if (row.text("subtitle").isEmpty()) null else {
              { Text(row.text("subtitle")) }
            },
            trailingContent = {
              Icon(painterResource(if (row.getBoolean("star")) R.drawable.ic_star else R.drawable.ic_chevronright),
                null, Modifier.size(19.dp), tint = if (row.getBoolean("star")) colors.onPrimaryContainer else colors.onSurfaceVariant)
            },
          ) { Text(row.text("title"), style = MaterialTheme.typography.titleMedium) }
          DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
            val actions = row.getArray("actions")!!
            repeat(actions.size()) { i ->
              DropdownMenuItem(text = { Text(actions.getString(i).orEmpty()) }, onClick = {
                menu = false
                send("action:$i", key)
              })
            }
          }
        }
      }
    }
  }
}
