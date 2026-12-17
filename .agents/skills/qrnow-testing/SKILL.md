---
name: qrnow-testing
description: >-
  QRNow feature verification, fast Android debug build/deploy, and E2E testing workflow.
  Use when running automated checks, building or installing Android debug APKs,
  running Maestro visual regression flows, or testing on an Android emulator or WSA (127.0.0.1:58526).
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
- **Build without installing:** `bun run android:dev build [--abi <abi>] [--full] [--test]`.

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

## 5. Completion gate

1. `bun run verify --all` passes.
2. For UI changes, `bun run test:maestro --device <serial> --compare` (or full capture) passes and you note which optional screens were captured.
3. No personal contacts, media filenames, screenshots, or real QR payloads appear in replies. Never authorize bank payments.

For WSA wake/focus recovery, DEX or CMake blockers, and physical-device notes, read [references/device-troubleshooting.md](references/device-troubleshooting.md).
