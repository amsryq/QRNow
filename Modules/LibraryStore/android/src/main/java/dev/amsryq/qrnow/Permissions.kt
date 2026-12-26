package dev.amsryq.qrnow

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat

internal fun Context.hasPermission(permission: String): Boolean =
  ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

internal fun Context.hasPhotoPermission(): Boolean = when {
  Build.VERSION.SDK_INT >= 34 ->
    hasPermission(Manifest.permission.READ_MEDIA_IMAGES) ||
      hasPermission(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED)
  Build.VERSION.SDK_INT == 33 ->
    hasPermission(Manifest.permission.READ_MEDIA_IMAGES)
  else ->
    hasPermission(Manifest.permission.READ_EXTERNAL_STORAGE)
}
