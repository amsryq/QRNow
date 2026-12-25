# QRNow Device & Build Troubleshooting

Consult only when a specific blocker below occurs.

## Windows Subsystem for Android (`127.0.0.1:58526`)

- **WSA idle / `10061` connection refused:**
  ```powershell
  bun run android:dev wsa-wake
  ```
  Launches WSA settings without clearing app data, connects `127.0.0.1:58526`, and restores `adb reverse tcp:8081 tcp:8081`.
- **`ui_dump` / `uiautomator dump` returns empty (`rotation=0`):**
  WSA's `com.microsoft.windows.homeapp` steals `Window #3` focus when Windows focus leaves QRNow. Restore focus, then run `ui_dump` in the **next** step (never in parallel):
  ```powershell
  bun run android:dev wsa-focus
  ```
- **Data preservation:** Always install updates with `bun run android:dev deploy --serial 127.0.0.1:58526` (uses `adb install -r`). Avoid `pm clear` or uninstalling unless testing clean install on a disposable emulator.

## Android Emulator & Maestro

- **Maestro `UiAutomationService ... already registered`:** Close the active T3 Device panel session (`device_close`) and rerun `bun run test:maestro ... --device <serial>`.
- **Unresponsive emulator:** `bun run android:dev doctor` flags hung emulators as `unresponsive` within 3s instead of hanging. Pass `--serial <id>` / `--device <id>` to target the healthy device explicitly.
- **Multi-QR flows (`payees`, `qr-details`, `sharing`):** Require an English synthetic test library containing a payee with multiple reusable test QRs (see [emulator-recipes.md](emulator-recipes.md) for the reset and seeding recipe using [tests/fixtures/qr-cases.json](../../../../tests/fixtures/qr-cases.json)).

## Android Build & Cache Mechanics

- **Debug vs Release ABIs:** `android/settings.gradle` defaults debug builds to a single ABI (`qrnow.debugArchitectures=x86_64`, overridable in `android/local.properties` or via `-PreactNativeArchitectures=arm64-v8a`) and release tasks (`assembleRelease`, `bundleRelease`) to all four ABIs (`qrnow.releaseArchitectures`).
- **Fast Kotlin-only rebuilds:** `bun run android:dev build` hashes native inputs (`package.json` deps/codegen, `bun.lock`, `NativeQRTools.ts`, Gradle scripts, C/C++ files) and passes `-Pqrnow.skipNative=true` when `.so` files for the active ABI already exist. Pass `--full` to force a CMake rebuild.
- **CPU throttling:** `android/gradle.properties` sets `org.gradle.workers.max=4` and `android:dev build` defaults `CMAKE_BUILD_PARALLEL_LEVEL=4` so CMake/Ninja and Gradle do not peg every CPU core.
- **Windows path limit (`CMAKE_OBJECT_PATH_MAX`):** `android/build.gradle` automatically relocates CMake `buildStagingDirectory` into `android/.cxx/<hash>` on Windows for library subprojects in deep worktree paths.
- **DEX `ClassNotFoundException: MainApplication`:** Fixed at the root in `android/app/build.gradle.kts` (`outputs.cacheIf { false }` on `dexBuilderDebug` and `mergeProjectDexDebug`) and automatically verified/re-dexed by `bun run android:dev build`. Never pass `--no-build-cache` globally.
