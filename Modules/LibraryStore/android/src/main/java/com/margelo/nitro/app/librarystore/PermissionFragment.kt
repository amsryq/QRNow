package com.margelo.nitro.app.librarystore

import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.Fragment
import com.margelo.nitro.core.Promise
import java.util.ArrayDeque
import org.json.JSONObject

internal class PermissionFragment : Fragment() {
  private val queue = ArrayDeque<Pair<Array<String>, Promise<String>>>()
  private var active: Promise<String>? = null

  private val launcher =
    registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
      val result = active
      active = null
      val json = JSONObject()
      grants.forEach { (perm, granted) -> json.put(perm, granted) }
      result?.resolve(json.toString())
      pump()
    }

  fun request(permissions: Array<String>, promise: Promise<String>) {
    if (permissions.isEmpty()) {
      promise.resolve("{}")
      if (active == null && queue.isEmpty()) detach()
      return
    }
    queue.addLast(permissions to promise)
    if (active == null) pump()
  }

  private fun pump() {
    val next = queue.pollFirst()
    if (next == null) {
      detach()
      return
    }
    val (permissions, promise) = next
    active = promise
    try {
      launcher.launch(permissions)
    } catch (error: Exception) {
      active = null
      promise.reject(error)
      pump()
    }
  }

  override fun onDestroy() {
    if (activity?.isChangingConfigurations != true) {
      active?.resolve("{}")
      active = null
      while (queue.isNotEmpty()) {
        queue.removeFirst().second.resolve("{}")
      }
    }
    super.onDestroy()
  }

  private fun detach() {
    if (isAdded) {
      parentFragmentManager.beginTransaction().remove(this).commitAllowingStateLoss()
    }
  }
}
