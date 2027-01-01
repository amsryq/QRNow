# Android testing

Follow the [setup instructions](../README.md#getting-started) first. Run commands at the repository root unless a step changes directories.

## Choose a check

Run `bun run test:quick` during local edits. It reads staged, unstaged and untracked paths relative to HEAD. It runs Bun by default, adds Jest for UI changes and JVM checks for Android, Nitro modules and shared QR fixtures. Web edits add a type check and production build. Run the [browser tests](../README.md#web-app) separately. Edits confined to existing test files can run just those suites. With no edits it runs Bun. This is a shortcut for iteration. Use `bun run verify` for all device-free checks.

For a specific regression, substitute the affected test or flow in these examples.

| What changed | Run first | When to go further |
| --- | --- | --- |
| Logic, storage, contracts or scripts | `bun test tests/app/engine.test.ts` | `bun test` for shared logic |
| React component, hook or adapter | `bun run test:ui:fast Preview.smoke` | Add `-t "shares a card"` for one test. Use `bun run test:ui` for UI types and all Jest suites |
| Kotlin internals | `bun run verify --native` | Rebuild for on-device behavior |
| Navigation, gestures or a cross-screen regression | `bun run test:device recent` | Pass multiple flow names together for related changes |
| Android rendering or temporary gallery files | [Instrumentation](#instrumented-tests) | Physical phone for bank scanner compatibility |
| Visual change | Add `--capture` to one journey | Compare against reviewed baselines with identical device settings |
| Motion, animation or user-flow video | Add `--record` to one journey | Combine with `--capture` if screenshots are also needed |
| Before PR or release | `bun run verify` | Lint, three TypeScript projects, Bun, Jest and Android JVM tests. Follow [release checks](release.md) separately |

Pull requests and release builds use the same device-free verification command. It ignores Git state. For a focused run use `bun run test:ui` for Jest, `bun run verify --js` to skip Gradle or `bun run verify --native` for JVM tests only. The old `--all` flag is equivalent to the default.

Put business logic and repository tests in `tests/**/*.test.ts`. Use Jest and React Test Renderer in `tests/ui/*.smoke.tsx` for isolated hooks, components and adapter interactions. Prefer accessible queries and user events. Use Maestro for cross-screen behavior. Keep Android internals in JVM tests and reserve instrumentation for real platform APIs.

The [Bun parser tests](../tests/lib/duitnow.test.ts) and Android codec tests share [synthetic fixtures](../tests/fixtures). Run both suites after changing those files. Device tests and [release checks](release.md) are separate.

## Build and install

Run `bun run android:dev doctor` to list devices and check the prepared NitroUI configuration and APK. Use `bun start` and `bun run android` for interactive development. Run `bunx nitro-ui prepare` after changing a native spec.

Use `bun run android:dev build --abi x86_64` for an emulator APK or `bun run android:dev deploy --serial <serial>` to build for a connected device and install. Direct Gradle builds support `-PnitroUIAbis=arm64-v8a` or `-PnitroUIAbis=x86_64`.

To avoid cold Hermes C++ rebuilds after clean builds or dependency updates, install `ccache` (or `sccache`) on `PATH`. `bun run android:dev` enables it automatically unless `CMAKE_C_COMPILER_LAUNCHER` or `CMAKE_CXX_COMPILER_LAUNCHER` is already set. For direct `bun run android` or Gradle runs, set `CMAKE_C_COMPILER_LAUNCHER=ccache`, `CMAKE_CXX_COMPILER_LAUNCHER=ccache`, and `CCACHE_COMPILERCHECK=content` in your shell environment.

### Personal phone

Run `bun run phone` to build the arm64 release APK and upload it to [tmpfiles.org](https://tmpfiles.org/api). The phone APK version comes from `git describe` (fetch tags with `git fetch --tags` if needed). The filename adds a UTC timestamp down to milliseconds, for example `qrnow-v0.1.1-12-ga6f4f83-dirty-20261229T050000123Z-arm64.apk`. The `dirty` suffix indicates tracked edits. Each upload gets a new link that anyone can use for one hour.

This local release build uses the debug key. It cannot update a GitHub-signed install. Uninstalling deletes local data. Use [GitHub releases](release.md) for distribution.

## Instrumented tests

Use one disposable Android 10 or later emulator. Gradle can install and remove the app. Match the ABI to the emulator. In PowerShell, run the following for x86_64.

```powershell
Set-Location android
.\gradlew.bat "-PnitroUIAbis=x86_64" :app:connectedDebugAndroidTest
Set-Location ..
```

These tests exercise rendering, a temporary gallery copy and the installed share target's launch mode. Keep `MainActivity` in `singleInstance` mode because NitroUI can attach only one activity per process. Test bank scanner compatibility on a physical phone.

To exercise [incoming shares](../android/app/src/androidTest/java/dev/amsryq/qrnow/WarmShareTest.kt) while QRNow is open, run the instrumented tests with the bundled English fixture on the disposable emulator. The test requests a separate task and checks that the original activity shows the result.

```powershell
$env:QRNOW_MAESTRO = "1"
try {
  .\android\gradlew.bat -p android "-PnitroUIAbis=x86_64" "-Pqrnow.bundled=true" "-Pandroid.testInstrumentationRunnerArguments.class=dev.amsryq.qrnow.WarmShareTest" :app:connectedDebugAndroidTest
} finally {
  Remove-Item Env:QRNOW_MAESTRO
}
```

## Maestro journeys

Run `bun run test:device settings --capture` for a fresh settings screenshot set, or `bun run test:device settings --record` for an MP4 recording (flags can be combined). Omit both for assertions alone. Use `--help` to list flows. Review the contact sheet in `build/maestro-screenshots/latest` and return the original PNG paths printed by the command, or the `.mp4` path printed under `Recorded video` in `build/maestro-videos/` (also copied to `latest.mp4`). Timestamped artifacts survive subsequent runs. Omit `--device` for automatic selection. An explicit serial must match the running test AVD.

The command boots or reuses the existing disposable `Medium_Phone_API_35`. On the first run it prepares NitroUI and deploys the synthetic fixture. Later runs check native files, dependencies, generated configuration and the installed APK path. JS edits use a temporary NitroUI server without rebuilding. The runner restores the device port forwarding when it finishes. Only one automatic run can hold local port 18082 at a time.

Use `bun run android:dev doctor` to inspect the device. Do not create another AVD for a busy device or failed test. Release your own Device panel session or wait for the active session to finish. If server startup fails inspect `build/fixture-server.log`.

### Manual controls

1. **First install or native edits** — `bun run test:maestro recent --deploy` builds for the device ABI, installs the fixture and checks the bundled app. Repeat for Android resources, native dependencies or regenerated specs.
2. **JS or TS edits** — Keep `bun run start:fixture` running in one terminal. In another, repeat `bun run test:maestro recent --live`. This forwards port 8082 and loads current JS without Gradle or installation. For a one-off check without a server use `--deploy`.
3. **YAML edits or retries** — `bun run test:maestro recent` reuses the installed bundle. This skips JS edits since deployment. Keep `--live` if testing those edits. For multiple flows pass names together to share Maestro startup. Omit names for all flows. Use `--help` to list them.

Use `library` for sorting, `payees` for editing, `qr-details` for saved QR actions, `sharing` for sharing, `sources` for photo selection, `reviews` for scan results, `recent` for empty history, `discovery` for Charity and `settings` for language or theme.

The [fixture](../tests/maestro/MaestroApp.tsx) seeds two QRs for one payee and empty scan history. Gallery results and the [directory](../tests/fixtures/directory.ts) are synthetic. Verify real decoding, permission prompts and network behavior separately when affected. Never authorize a payment.

Both modes use one `dev.amsryq.qrnow` install. The runner selects the only connected emulator or the unique marked fixture. Resolve ambiguity with `--device <serial>`. It clears fixture data once per run and refuses to replace or clear a regular install. Live mode requires the `-live-maestro` debug build. Do not run `bun run android` on this AVD because it replaces the fixture with regular QRNow. Maestro installs its own automation helpers. Never distribute the fixture.

## Optional visual checks

1. Run `bun run test:maestro --capture` and review `build/maestro-screenshots/latest/contact-sheet.png`.
2. Run `bun run test:maestro --baseline` to record approved screens. This replaces the entire baseline unless you specify flow names. Missing optional screens lose their old references in the selected scope.
3. Keep the device size, theme, language, font scale and test data constant. Run `bun run test:maestro qr-details sharing --compare` for those flows or omit the names for the full suite. Add `--device <serial>` to select an emulator.

The runner excludes the status bar when Android reports a visible full-width inset matching the screenshot. Raw captures remain intact. Review and refresh older baselines that include the clock. A new or missing screen, a size change or a single pixel with a channel difference above 8 out of 255 fails comparison. Inspect `latest/comparison.json` and `latest/diff/` under `build/maestro-screenshots/`. An unchanged comparison produces no contact sheet. Raw logs live under `build/maestro-results/`.

For Android automation conflicts and picker issues, see [device troubleshooting](../.agents/skills/qrnow-testing/references/device-troubleshooting.md).
