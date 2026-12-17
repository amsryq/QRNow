---
name: qrnow-testing
description: >-
  Project-specific testing, Android build, and device-troubleshooting runbook for QRNow.
  Use when running automated checks, building or installing Android debug APKs on Windows,
  driving or debugging QRNow on WSA (127.0.0.1:58526) or an Android emulator, running
  Maestro visual flows, or verifying camera, permission, photo picker, and contact picker flows.
---

# QRNow Testing & Blocker Runbook

Follow [AGENTS.md](../../../AGENTS.md) and [docs/05_phase_1.md](../../../docs/05_phase_1.md) for baseline commands and release gates. Use this runbook for environment setup, verified blockers, and recovery steps.

## 1. Automated Suite (JS, UI, Android Unit)

Run from repo root before or after code changes:

```powershell
bun run check
bunx tsc -p tests/tsconfig.json --noEmit
bun test
bun run test:ui
Set-Location android
.\gradlew.bat :app:testDebugUnitTest
Set-Location ..
```

## 2. Android Debug Build Blockers (Windows)

### Four-ABI CMake path-limit failure & slow builds
`android/gradle.properties` enables all four ABIs. On Windows in deep worktree paths, `:react-native-nitro-image:buildCMakeDebug[armeabi-v7a]` can fail on `CMAKE_OBJECT_PATH_MAX` (`build.ninja still dirty after 100 tries`).
- **Fix:** Always scope Gradle to the target ABI:
  - WSA / x86_64 emulator: `.\gradlew.bat :app:assembleDebug -PreactNativeArchitectures=x86_64`
  - Physical ARM64 device: `.\gradlew.bat :app:assembleDebug -PreactNativeArchitectures=arm64-v8a`

### Instant launch crash (`ClassNotFoundException: dev.amsryq.qrnow.MainApplication`)
Incremental `dexBuilderDebug` with `org.gradle.caching=true` can emit a `BUILD SUCCESSFUL` (`UP-TO-DATE`) APK missing app classes from its DEX files while still packaging `BuildConfig` / `PickerSheetsKt`.
- **Diagnose:** Verify `MainApplication` is actually in the APK DEX entries:
  ```powershell
  python -c "import zipfile; z=zipfile.ZipFile('android/app/build/outputs/apk/debug/app-debug.apk'); print([i.filename for i in z.infolist() if i.filename.endswith('.dex') and b'Ldev/amsryq/qrnow/MainApplication;' in z.read(i.filename)])"
  ```
- **Fix (no repo edits):** Delete the gitignored DEX intermediates and rebuild without build cache:
  ```powershell
  Remove-Item -Recurse -Force android\app\build\intermediates\project_dex_archive\debug\dexBuilderDebug, android\app\build\intermediates\dex\debug\mergeProjectDexDebug -ErrorAction SilentlyContinue
  Set-Location android
  .\gradlew.bat :app:assembleDebug -PreactNativeArchitectures=x86_64 --no-build-cache
  Set-Location ..
  ```

## 3. Target Selection, Metro & Data Preservation

- Check `adb devices -l` first. When both WSA (`127.0.0.1:58526`) and an emulator (`emulator-5554`) are attached, pass `-s <serial>` on every `adb` command and `serial` on every `android` MCP call.
- **Preserve SQLCipher library & permissions:** Install updates with `adb -s <serial> install -r android/app/build/outputs/apk/debug/app-debug.apk`. Avoid `pm clear`, uninstalling, or resetting `READ_CONTACTS` unless testing a clean install on a disposable emulator.
- **Verify Metro & reverse port before launch:**
  - `curl -s http://127.0.0.1:8081/status` must return `packager-status:running` (start with `bun start` if stopped).
  - `adb -s <serial> reverse tcp:8081 tcp:8081` must be active.

## 4. Device-Specific Execution & Blockers

### Android Emulator (AVD) & Maestro
- Use T3 `device_list` -> `device_open` -> `agent-device` for interactive emulator control so the Device panel stays synced.
- **Maestro `UiAutomationService ... already registered`:** Close the active T3 Device panel session (`device_close`) before running `bun run test:maestro`.
- Run Maestro only on a disposable emulator with synthetic test data (see [docs/05_phase_1.md](../../../docs/05_phase_1.md#ui-screenshots-with-maestro)).

### Windows Subsystem for Android (WSA `127.0.0.1:58526`)
- **T3 `device_open` does not support WSA:** `device_list` only lists AVDs (`Medium_Phone_API_35`) and `device_open` rejects `127.0.0.1:58526`. When the user explicitly requests WSA testing, target `127.0.0.1:58526` directly via `android` MCP (`serial: "127.0.0.1:58526"`), `adb -s 127.0.0.1:58526`, and the native `QRNow - Windows Subsystem for Android™` Windows window.
- **WSA goes idle (`10061` connection refused on `127.0.0.1:58526`):**
  1. Wake WSA without touching app data:
     ```powershell
     Start-Process "wsa://com.android.settings"
     ```
     (Or launch `D:\WSA-Next\WsaClient\WsaClient.exe /launch wsa://com.android.settings`.)
  2. Wait ~10s, then run `adb connect 127.0.0.1:58526` and re-apply `adb -s 127.0.0.1:58526 reverse tcp:8081 tcp:8081`.
- **`ui_dump` / `uiautomator dump` returns empty `rotation=0`:**
  - WSA's `com.microsoft.windows.homeapp` (`PlaceholderActivity` or `Home`) steals `Window #3` focus whenever Windows focus leaves the `QRNow` window, leaving `uiautomator` dumping an empty `com.microsoft.windows.homeapp` frame.
  - **Diagnose:** `adb -s 127.0.0.1:58526 shell dumpsys window windows | rg -n "Window #|mCurrentFocus"`
  - **Fix:** Focus the `dev.amsryq.qrnow` Windows window (`SetForegroundWindow`) and click its Windows title bar (`top + 15px`), then run `ui_dump` in the following step (never in parallel with focus restoration):
    ```powershell
    Add-Type @"
    using System; using System.Runtime.InteropServices;
    public class WinClick {
      [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
      [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
      [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint cButtons, UIntPtr dwExtraInfo);
    }
    "@
    Add-Type -AssemblyName UIAutomationClient
    $root = [System.Windows.Automation.AutomationElement]::RootElement
    $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ClassNameProperty, 'dev.amsryq.qrnow')
    $w = $root.FindFirst([System.Windows.Automation.TreeScope]::Children, $cond)
    $r = $w.Current.BoundingRectangle
    [WinClick]::SetForegroundWindow([IntPtr]$w.Current.NativeWindowHandle) | Out-Null
    Start-Sleep -Milliseconds 150
    [WinClick]::SetCursorPos([int]($r.Left + 150), [int]($r.Top + 15))
    [WinClick]::mouse_event(0x02, 0, 0, 0, [UIntPtr]::Zero)
    [WinClick]::mouse_event(0x04, 0, 0, 0, [UIntPtr]::Zero)
    ```

## 5. Feature Test Checklist & Safety Rules

- **Privacy & data hygiene:** Never expose personal contacts, personal media filenames, screenshots, or real QR payloads/identifiers in replies. Never tap or authorize bank payments. Use synthetic payees/QRs (e.g., payloads from [docs/qr-cases.json](../../../docs/qr-cases.json)) when testing pickers and payees.
- **Permissions (only test deny -> retry -> grant when initially `granted=false` in `dumpsys package dev.amsryq.qrnow`):**
  - Camera (`CAMERA`): **Add QR -> Scan QR** triggers `GrantPermissionsActivity`; denying shows fallback action (`Allow camera access to scan`); retrying re-prompts; granting starts `LiveScanner`.
  - Photos (`READ_MEDIA_IMAGES`, `READ_MEDIA_VISUAL_USER_SELECTED`): **Add QR -> Choose photo** triggers `GrantPermissionsActivity`; denying stays on **Add QR** with notice (`Allow photo access to choose a QR image.`); retrying re-prompts; granting opens `PhotoPickerSheet`.
- **Camera scanner (`ScannerSheet`):** Confirm CameraX/CXCP `OPEN` (`error=null`), `PreviewView started!`, `libbarhopper_v3.so` + TFLite initialization, and clean teardown (`stopStreaming` / `onClosed`) on **Back**. On WSA, `HostCameraDevice` binds the host Windows webcam directly, so synthetic QR frame injection is infeasible without a virtual camera.
- **In-app pickers (`PhotoPickerSheet`, `ContactPickerSheet`):**
  - Photo grid: verify 3-column `GridView` load and clean cancellation via both header **Close** and Android **BACK**.
  - Contact search: open from an unlinked synthetic payee (**View payee -> Edit payee -> Link phone contact**); test a non-matching query (`No contacts found` + **Clear search**), **Clear search** reset, a matching synthetic query, and cancellation via both **Close** and Android **BACK** (leaving the payee unlinked).
