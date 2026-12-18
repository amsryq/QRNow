---
name: qrnow-testing
description: >-
  QRNow feature verification, fast Android debug build/deploy, and E2E testing workflow.
  Use when running automated checks, building or installing Android debug APKs,
  running Maestro visual regression flows, or verifying camera, permission, photo picker,
  contact picker, emulator, or WSA (127.0.0.1:58526) flows.
---

# QRNow Build & E2E Testing Workflow

Run steps in order. Prefer the single-command scripts below over ad-hoc Gradle, ADB, or PowerShell commands to keep output short and avoid redundant native rebuilds.

## 1. Orient (1 command)

```powershell
bun run android:dev doctor
```

Reads connected devices (with ABIs and `reverse:8081` status), Metro health, APK DEX integrity, next build mode (`fast-kotlin` vs `full-native`), and git change scope (`js-only`, `kotlin/android`, or `native-deps/codegen`).

Done when you know the target device serial (if deploying/testing) and whether a native rebuild is needed.

## 2. Verify code (`verify`)

```powershell
bun run verify          # JS/TS/UI checks + Android unit tests if android/ changed
bun run verify --js     # Fast JS/TS/UI-only pass (skips Gradle)
bun run verify --native # Android JVM unit tests only (:app:testDebugUnitTest, zero CMake)
bun run verify --all    # Full gate before finishing
```

Done when output ends with `ALL CHECKS PASSED`. Fix every failure before moving to device/E2E testing.

## 3. Deliver changes to device (skip unnecessary rebuilds)

Choose the cheapest path matching your edits:

- **JS / TS / UI only:** Use Metro Fast Refresh on the already-installed debug app — skip APK rebuild. If `doctor` shows Metro stopped, start `bun start`. If `reverse:8081=missing`, run `bun run android:dev deploy --no-build --serial <id>`.
- **Kotlin / Android resources only:**
  ```powershell
  bun run android:dev deploy --serial <id>
  ```
  Automatically targets the device's single ABI, skips CMake/Ninja (`-Pqrnow.skipNative=true`) when native inputs are unchanged, verifies `MainApplication` is in the APK DEX, installs with `install -r` (preserving SQLCipher DB and permissions), and restores `adb reverse tcp:8081 tcp:8081`.
- **Native deps / `NativeQRTools.ts` / CMake / Gradle config:** Pass `--full` (also auto-detected by native hash):
  ```powershell
  bun run android:dev deploy --full --serial <id>
  ```
- **Build without installing:** `bun run android:dev build [--abi <abi>] [--full] [--bundled] [--serve] [--test]`.
- **Standalone debug APK (no Metro required):** Pass `--bundled` (`-Pqrnow.bundleDebug=true`) to `build` or `deploy` to embed `index.android.bundle` into `app-debug.apk` without R8 minification. If Metro is running, it still connects to Metro; if Metro is stopped, it falls back to the embedded bundle.
- **Share APK over Tailscale tailnet:** Pass `--serve` to `build`/`deploy`, or run `bun run android:dev serve [--release | --apk <file>] [--path </qrnow-dev>] [--port <n>] [--stop]` to host the APK on `127.0.0.1` via `tailscale serve` and print its `https://<tailnet-dns>/...` URL.

Never pass `--no-build-cache` to Gradle — `:app:dexBuilderDebug` and `:app:mergeProjectDexDebug` already bypass build cache locally (`<0.5s`) while keeping cache enabled for all expensive tasks.

Done when `deploy` prints `OK deploy -> <serial> ... | reverse:8081=ok | metro=running`.

## 4. Run E2E & visual checks

### Maestro visual regression (disposable emulator with synthetic data only)

Available flows: `library`, `recent`, `payees`, `qr-details`, `sharing`, `discovery`, `settings` (or omit flow names for the full suite). Pass `--device <serial>` whenever multiple devices are attached.

1. Record a local baseline once before UI edits if none exists:
   ```powershell
   bun run test:maestro <flow ...> --device <serial> --baseline
   ```
2. Compare after edits:
   ```powershell
   bun run test:maestro <flow ...> --device <serial> --compare
   ```
3. Read the printed summary first. Skip unchanged images. On differences, inspect `build/maestro-screenshots/latest/contact-sheet.png` first, then individual PNGs or `latest/diff/` only if needed. Update baselines only after verifying intended visual changes.

### Interactive device testing

- **Android Emulator:** Use T3 `device_list` -> `device_open` -> `agent-device` (and `device_close` before running Maestro so Android releases `UiAutomationService`).
- **WSA (`127.0.0.1:58526`):** Only when explicitly requested. T3 `device_open` does not support WSA; target `127.0.0.1:58526` directly via `android` MCP (`serial: "127.0.0.1:58526"`).

### Feature checklist (permissions, scanner, pickers)

- **Privacy & data hygiene:** Never expose personal contacts, personal media filenames, screenshots, or real QR payloads/identifiers in replies. Never tap or authorize bank payments. Use synthetic payees/QRs (e.g., payloads from [docs/qr-cases.json](../../../docs/qr-cases.json)) when testing pickers and payees.
- **Permissions (only test deny -> retry -> grant when initially `granted=false` in `dumpsys package dev.amsryq.qrnow`):**
  - Camera (`CAMERA`): **Add QR -> Scan QR** triggers `GrantPermissionsActivity`; denying shows fallback action (`Allow camera access to scan`); retrying re-prompts; granting starts `LiveScanner`.
  - Photos (`READ_MEDIA_IMAGES`, `READ_MEDIA_VISUAL_USER_SELECTED`): **Add QR -> Choose photo** triggers `GrantPermissionsActivity`; denying shows notice (`Allow photo access to choose a QR image.`); retrying re-prompts; granting opens `PhotoPickerSheet`.
- **Camera scanner (`ScannerSheet`):** Confirm CameraX/CXCP `OPEN` (`error=null`), `PreviewView started!`, `libbarhopper_v3.so` + TFLite initialization, and clean teardown (`stopStreaming` / `onClosed`) on **Back** or **Close**. On WSA, `HostCameraDevice` binds the host Windows webcam directly, so synthetic QR frame injection is infeasible without a virtual camera.
- **In-app pickers (`PhotoPickerSheet`, `ContactPickerSheet`):**
  - Photo grid: verify 3-column `GridView` load and clean cancellation via both header **Close** and Android **BACK**.
  - Contact search: open from an unlinked synthetic payee (**View payee -> Edit payee -> Link phone contact**); test a non-matching query (`No contacts found` + **Clear search**), **Clear search** reset, a matching synthetic query, and cancellation via both **Close** and Android **BACK** (leaving the payee unlinked).

## 5. Completion gate

1. `bun run verify --all` passes.
2. For UI changes, `bun run test:maestro --device <serial> --compare` (or full capture) passes and you note which optional screens were captured.
3. No personal contacts, media filenames, screenshots, or real QR payloads appear in replies. Never authorize bank payments.

For WSA wake/focus recovery, DEX or CMake blockers, and physical-device notes, read [references/device-troubleshooting.md](references/device-troubleshooting.md).
