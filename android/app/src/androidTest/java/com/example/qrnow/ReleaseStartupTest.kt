package com.example.qrnow

import android.app.Application
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

// Room loads the generated database by name. A minified APK requires a matching test runner.
class ReleaseStartupTest {
  @Test fun applicationStartsAndWorkDatabaseRemainsConstructible() {
    val target = InstrumentationRegistry.getInstrumentation().targetContext
    assertEquals("com.example.qrnow", target.packageName)
    assertTrue(target.applicationContext is Application)
    val database = target.classLoader.loadClass("androidx.work.impl.WorkDatabase_Impl")
    assertTrue(database.getConstructor().newInstance().javaClass == database)
  }
}
