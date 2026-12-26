# Android testing

Follow the [setup instructions](../README.md#getting-started) first. Run commands at the repository root unless a step changes directories.

## Choose a check

| Command | Coverage |
| --- | --- |
| `bun test` | Fast logic, storage, contract and tooling tests |
| `bun run verify` | Lint, three TypeScript projects, Bun, Jest and Android JVM tests |
| `bun run test:maestro` | User journeys on a disposable Android emulator |

Pull requests and release builds use the same device-free verification command. It ignores Git state. For a focused run use `bun run test:ui` for Jest, `bun run verify --js` to skip Gradle or `bun run verify --native` for JVM tests only. The old `--all` flag is equivalent to the default.

Put business logic and repository tests in `tests/*.test.ts`. Use Jest and React Native Testing Library in `tests/ui/*.smoke.tsx` for isolated hooks, components and adapter interactions. Prefer accessible queries and user events. Use Maestro for cross-screen behavior. Keep Android internals in JVM tests and reserve instrumentation for real platform APIs.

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

## Maestro journeys

Install the [Maestro CLI](https://docs.maestro.dev/maestro-cli/how-to-install-maestro-cli) and boot one disposable Android emulator with synthetic data. Stop the regular Metro server first.

1. Close any active T3 Device panel session. Run `bun run test:maestro --deploy` to build and install a standalone debug APK and run all journeys. The [test entry](../tests/MaestroApp.tsx) opens an in-memory SQLite library with two fixture QRs for one payee and empty scan history. Rebuild after edits. Keep Metro stopped so the installed app uses the bundled entry.
2. For repeat runs without rebuilding, run `bun run test:maestro` for all journeys or `bun run test:maestro recent settings` for selected flows. Use `--help` to list flows and `--device emulator-5554` when multiple emulators are connected. A missing fixture marker or multi-QR payee fails the run.
3. The test APK replaces the local debug APK. Rebuild with `bun run android:dev deploy` and resume normal Metro for development. Never distribute the fixture build.

## Optional visual checks

1. Run `bun run test:maestro --capture` and review `build/maestro-screenshots/latest/contact-sheet.png`.
2. Run `bun run test:maestro --baseline` to record approved screens. This replaces the entire baseline unless you specify flow names. Missing optional screens lose their old references in the selected scope.
3. Keep the device size, theme, language, font scale and test data constant. Run `bun run test:maestro qr-details sharing --compare` for those flows or omit the names for the full suite. Add `--device <serial>` to select an emulator.

The runner excludes the status bar when Android reports a visible full-width inset matching the screenshot. Raw captures remain intact. Review and refresh older baselines that include the clock. A new or missing screen, a size change or a single pixel with a channel difference above 8 out of 255 fails comparison. Inspect `latest/comparison.json` and `latest/diff/` under `build/maestro-screenshots/`. An unchanged comparison produces no contact sheet. Raw logs live under `build/maestro-results/`.

For Android automation conflicts and picker issues, see [device troubleshooting](../.agents/skills/qrnow-testing/references/device-troubleshooting.md).
