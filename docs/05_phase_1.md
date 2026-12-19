# Android implementation status · 15 December 2026

This page began as the Phase 1 Android import and MAE experiment. The app has since grown beyond that experiment. It now records the current Android source scope and retains the physical-device checklist; it is not a claim that the release checks have passed.

- **Scan QR:** The in-app camera sheet requests camera access and uses VisionCamera with QR-only barcode detection. Unrelated and unsupported codes are skipped. The first valid DuitNow payload stops the camera and opens review. No captured photo is stored.
- **Choose photo:** The in-app gallery requests image access on Android 13+ (including selected photos on Android 14+) or read storage access on older devices. ZXing decodes the selected image locally without changing it. Crop photos with multiple codes to one QR before importing.
- **Link contact:** The in-app contact search requests read access when linking.
- **Eligibility:** The TypeScript reader checks printable ASCII, bounded TLV fields, CRC and the supported profile. Recognition and reuse eligibility are separate. Dynamic and fixed-amount codes are read-only; only eligible static codes can reach handoff. The partial [PayNet acquirer lookup](https://docs.developer.paynet.my/docs/duitNow-QR/integration/QR-generation-specification/merchant-presented-mode/qr-data-object) falls back to Unknown. The QR provider never chooses which app to open.
- **Saved library and scan history:** Android stores payees, saved QR entries, settings and each valid camera/photo scan event in SQLCipher through OP-SQLite. A scan event is `UNHANDLED`, `SAVED` or `DISMISSED`; repeated scans remain separate history rows. The random SQLCipher key is AES-GCM wrapped by Android Keystore and kept under `noBackupFilesDir`. QRNow is unreleased: the old `library.v1` JSON file and `qrnow.library.v1` alias are removed without migration. A key or database open failure blocks writes.
- **Payees and Contacts:** A payee keeps a manual name, optional Contacts `LOOKUP_KEY` and cached display name. READ_CONTACTS is requested when linking and live names refresh on load/resume; unavailable access uses the cache or manual name. WRITE_CONTACTS is requested separately for syncing linked payees to Android Contacts. Denial leaves local linking usable without sync.
- **Images and bank handoff:** The Android module renders PNGs, decodes them again to check the exact payload, and supports explicit save (`Pictures/QRNow/Saved`) or share (temporary cache file via `FileProvider`). MAE is the only implemented bank handoff. It uses a separate temporary gallery copy with scheduled cleanup.
- **Discover:** The app searches donation listings through sedekah.je and can bookmark and open a source listing. It does not display or export public QR payloads.
- **iOS:** Native QRTools methods are not implemented; picker, storage, rendering, export and handoff currently return an Android-only error. iOS is unsupported.

On Android 8–9, photo import and inspection are available, but temporary gallery handoff requires Android 10 or later. No payment outcome is inferred.

The parser separates recognition from eligibility. Fixture verdicts describe recognition; check the current eligibility contract and run the commands below before relying on expected test results.

On Android 10 and later, tapping MAE checks the package from the [MAE Play listing](https://play.google.com/store/apps/details?id=com.maybank2u.life). QRNow encodes the original string with correction M and a four-module minimum border, then decodes the final PNG. It compares the written bytes before publishing the pending MediaStore row. The launch intent carries no payment data. Gallery order and bank acceptance remain device checks.

QRNow discards the temporary copy on return, QR selection and before another bank launch. Cleanup checks the privately recorded URI, random filename, owner and directory. A mismatch retires the record without deleting the image. Failed deletions remain tracked for retry without blocking a new copy. WorkManager schedules fallback cleanup after five minutes and respects the active copy's deadline. Force-stop, power management and device state can delay deletion. Cloud copies may outlive local cleanup. A process killed during insertion can leave an unpublished pending row for MediaStore to expire.

## Automated checks

Use JDK 17, Android SDK 37, NDK 29.0.14206865 and CMake 3.22.1. The hoisted Bun layout shortens generated paths on Windows.

```powershell
bun install --frozen-lockfile
bun run verify --all
bun run android:dev build
```

Individual commands (`bun run check`, `bun test`, `bun run test:ui`, `bunx tsc -p tests/tsconfig.json --noEmit`, and `.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug` from `android/`) remain available.

### Build performance

`android/settings.gradle` scopes default ABIs by build intent so debug builds compile one ABI (`qrnow.debugArchitectures=x86_64`, overridable in `android/local.properties` or via `-PreactNativeArchitectures=arm64-v8a`), while release tasks (`assembleRelease`, `bundleRelease`) keep all four ABIs (`qrnow.releaseArchitectures`). For a phone-only release build, override per invocation:

```powershell
Set-Location android
.\gradlew.bat "-PreactNativeArchitectures=arm64-v8a" :app:assembleRelease
Set-Location ..
```

For Kotlin-only debug iteration, `bun run android:dev build` (and `deploy`) hashes native inputs (`package.json` dependencies/codegen, `bun.lock`, `NativeQRTools.ts`, Gradle scripts, and C/C++ sources) and passes `-Pqrnow.skipNative=true` when `.so` files for the target ABI already exist, skipping redundant CMake/Ninja tasks. Pass `--full` to force a CMake rebuild.

Gradle enables the build cache, VFS watch, and configuration cache (`org.gradle.configuration-cache.problems=warn`), with `org.gradle.workers.max=4` and `CMAKE_BUILD_PARALLEL_LEVEL=4` (in `android:dev`) to keep CPU load bounded. `:app:dexBuilderDebug` and `:app:mergeProjectDexDebug` bypass the Gradle build cache locally (`<0.5s`) to prevent stale-cache missing-class APKs without ever needing `--no-build-cache`.

Hard links from the Gradle transform cache only work when the Gradle user home is on the same volume as the project. A junctioned `~/.gradle` makes every prefab `.so` copy instead of link, which slows each native module.

With one disposable API 29+ Android emulator connected, run the following. Use the emulator's ABI and serial. The instrumented tests use synthetic render data and a disposable gallery copy; they do not establish SQLCipher recovery, permission flows or bank compatibility. Keep those as separate release checks. Use an isolated emulator because Gradle can install and remove the app during connected tests.

```powershell
Set-Location android
.\gradlew.bat "-PreactNativeArchitectures=x86_64" :app:connectedDebugAndroidTest
Set-Location ..
```

## UI screenshots with Maestro

Maestro exercises the installed React Native app through Android's accessibility layer. The flow at `.maestro/android-ui-screenshots.yaml` uses stable `testID` selectors and captures Saved, Recent scans, Saved filters, Add QR, Discover, Discover filters and Settings. It also captures the startup sheet when present and sort options when saved rows are present. With a payee containing multiple reusable test QRs, it opens the first code, checks horizontal bank scrolling, and captures the payee, QR details, scrolled bank row, editor and share preview. It does not launch a bank or export an image. Maestro adds no app runtime dependency. See the [React Native setup](https://docs.maestro.dev/get-started/supported-platform/react-native), [`takeScreenshot`](https://docs.maestro.dev/reference/commands-available/takescreenshot) and [conditional flow](https://docs.maestro.dev/maestro-flows/flow-control-and-logic/conditions) references.

Install the [Maestro CLI](https://docs.maestro.dev/maestro-cli/how-to-install-maestro-cli) and ensure `maestro` is on `PATH`. Use a disposable Android emulator with no personal QR data. The flow captures the app's current library, so do not run it on a phone or emulator containing personal QR codes or recipient details. Start Metro, install and launch the debug app, then run the screenshot flow in separate terminals:

Terminal 1:

```powershell
bun start
```

Terminal 2:

```powershell
bun run android
```

Terminal 3:

```powershell
bun run test:maestro
```

For a focused run, pass one or more flow names, for example `bun run test:maestro qr-details sharing`. Use `bun run test:maestro --help` to list them. Each focused flow launches independently. The full suite uses the same steps with a single launch. The focused payees, qr-details and sharing flows require an English test library with a multi-code payee. The full suite skips that branch when the row is absent.

Review `build/maestro-screenshots/latest/contact-sheet.png` first. The labeled thumbnails preserve the aspect ratio of each trimmed capture. Full-resolution PNGs are in the flow subdirectories.

### Visual regression checks

Use the same window size, theme, font scale, language and test data across runs. Dynamic content such as timestamps can cause real pixel differences. References and reports stay in the Git-ignored `build/maestro-screenshots/` directory.

```powershell
# Record a known-good full suite once.
bun run test:maestro --baseline
# Compare just the screens you edited.
bun run test:maestro qr-details sharing --compare
# Compare the full suite.
bun run test:maestro --compare
```

Only `--baseline` writes references. It replaces the selected scope under `baseline/`, including removing references for optional screens absent in that capture. Omit flow names to replace the entire set. Review coverage before updating. Use unique screenshot names and keep focused captures in the flow or its same-named step.

`--compare` matches trimmed images by filename. It flags a pixel if any RGBA channel differs by more than 8 out of 255. Even one such pixel, a size change, a new screen or a missing reference screen makes the command exit nonzero. Check `latest/comparison.json` for results and `latest/diff/` for changed pixels marked in pink. The comparison contact sheet shows only differences, using the reference for missing screens. An unchanged run produces no sheet. A failed Maestro flow stops before comparison and leaves references intact.

`bun run test:maestro` stores raw Maestro output and logs under `build/maestro-results/<timestamp>/`, then trims black emulator margins from the latest screenshots and places the easy-to-open copies in `build/maestro-screenshots/latest/`. Both output folders are ignored by Git. The trimmed folder is cleared before each run so an unsuccessful run cannot leave stale screenshots labeled latest.

If Maestro fails to start its Android UI driver with `UiAutomationService ... already registered`, close the active T3 Device panel session for that emulator to release Android UI automation, then rerun the flow.

## Physical MAE check

1. Use a consenting owner’s Android 10+ phone with MAE and their own reusable domestic DuitNow QR without an amount. Never submit repository fixtures to a bank. Explain temporary gallery exposure and possible cloud sync first.
2. In MAE’s gallery scanner, open the original. Compare recipient and amount behavior on screen only. **Stop at recipient review and back out. Never authorize payment.**
3. With USB debugging enabled, check `adb devices`. Run `bun run start` and press `a` with just that device connected. Use a trusted development machine. If MAE blocks the test environment, record that outcome and stop.
4. Choose the same photo in QRNow. Check the encoded name, provider and any reference or sensitive-field warning. Tap MAE. In its scanner choose the new QRNow image, compare with step 2, then stop and back out at review.
5. Verify the original stays unchanged. Return to QRNow and check that the temporary copy disappears immediately. Reopen MAE with the same QR, then switch QRs and repeat. Check the five-minute fallback while QRNow stays in the background. Repeat with manual removal, slow selection, cancellation and process death. Confirm an unrelated photo survives. If cleanup fails, inspect Pictures/QRNow and remove only the test copy.
6. Record device, OS, bank version and outcome only. Never collect QR strings, identifiers, names, screenshots, bank logs or payment details. Check TalkBack, large text and Bahasa Melayu wording before release.
7. Before distribution: configure release signing, remove debug signing from Android release builds, and confirm privacy disclosures. The application ID is `dev.amsryq.qrnow`.
