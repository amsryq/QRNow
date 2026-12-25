# Android testing

Follow the [setup instructions](../README.md#getting-started) first. Run commands at the repository root unless a step changes directories.

## Choose a check

| Command | Coverage |
| --- | --- |
| `bun run verify` | Lint, three TypeScript projects, Bun tests and UI smoke tests. Adds Android unit tests when files under `android/` or `NativeQRTools.ts` change. |
| `bun run verify --js` | JavaScript, TypeScript and UI checks without Gradle |
| `bun run verify --native` | Android JVM unit tests |
| `bun run verify --all` | Both suites regardless of changed files |

The [Bun parser tests](../tests/duitnow.test.ts) and Android codec tests share [synthetic fixtures](../tests/fixtures). Run both suites after changing those files. Device tests and [release checks](release.md) are separate.

## Build and install

Run `bun run android:dev doctor` to check the device, Metro, APK and rebuild requirements. Use Metro Fast Refresh for JavaScript and TypeScript edits. For native changes, start `bun start` in one terminal and run `bun run android:dev deploy --launch` in another. Add `--serial <serial>` if multiple devices are connected.

Use `bun run android:dev build` to build without installing. The [development script](../scripts/android-dev.mjs) targets one debug ABI and can skip CMake for Kotlin edits when native inputs match. Pass `--full` to force a native rebuild. Use `--bundled` for a standalone debug APK.

Direct Gradle debug builds use `qrnow.debugArchitectures`. Override it in `android/local.properties` or pass `-PreactNativeArchitectures=<abi>` for one invocation. Release builds use the configured release ABIs unless overridden.

## Instrumented tests

Use one disposable Android 10 or later emulator. Gradle can install and remove the app. Match the ABI to the emulator. In PowerShell, run the following for x86_64.

```powershell
Set-Location android
.\gradlew.bat "-PreactNativeArchitectures=x86_64" :app:connectedDebugAndroidTest
Set-Location ..
```

These tests exercise rendering and a temporary gallery copy. Test bank scanner compatibility on a physical phone.

## Maestro screenshots

Install the [Maestro CLI](https://docs.maestro.dev/maestro-cli/how-to-install-maestro-cli) and launch the debug app on a disposable emulator. Screenshots capture the current library. Use synthetic data only.

Run `bun run test:maestro --help` to list flows. The focused `payees`, `qr-details` and `sharing` flows need an English library with multiple QRs for one payee. Follow the [emulator recipe](../.agents/skills/qrnow-testing/references/emulator-recipes.md) to prepare it. The full suite can skip those screens if the row is absent.

1. Run `bun run test:maestro` and review `build/maestro-screenshots/latest/contact-sheet.png`.
2. Run `bun run test:maestro --baseline` to record approved screens. This replaces the entire baseline unless you specify flow names. Missing optional screens lose their old references in the selected scope.
3. Keep the device size, theme, language, font scale and test data constant. Run `bun run test:maestro qr-details sharing --compare` for those flows or omit the names for the full suite. Add `--device <serial>` to select an emulator.

A new or missing screen, a size change or a single pixel with a channel difference above 8 out of 255 fails comparison. Inspect `latest/comparison.json` and `latest/diff/` under `build/maestro-screenshots/`. An unchanged comparison produces no contact sheet. Raw logs live under `build/maestro-results/`.

For Android automation conflicts and picker issues, see [device troubleshooting](../.agents/skills/qrnow-testing/references/device-troubleshooting.md).
