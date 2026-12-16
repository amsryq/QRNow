# Android implementation status · 15 December 2026

This page began as the Phase 1 Android import and MAE experiment. The app has since grown beyond that experiment. It now records the current Android source scope and retains the physical-device checklist; it is not a claim that the release checks have passed.

- **Import:** Choose a photo or capture one with the camera. ZXing reads the image locally; QRNow does not request broad photo-library access or modify the source. Only one detected QR is accepted. Multiple codes need a closer crop and currently cannot be selected in-app.
- **Eligibility:** The TypeScript reader checks printable ASCII, bounded TLV fields, CRC and the supported profile. Recognition and reuse eligibility are separate. Dynamic and fixed-amount codes are read-only; only eligible static codes can reach handoff. The partial [PayNet acquirer lookup](https://docs.developer.paynet.my/docs/duitNow-QR/integration/QR-generation-specification/merchant-presented-mode/qr-data-object) falls back to Unknown. The QR provider never chooses which app to open.
- **Saved library and scan history:** Android stores payees, saved QR entries, settings and each valid camera/photo scan event in SQLCipher through OP-SQLite. A scan event is `UNHANDLED`, `SAVED` or `DISMISSED`; repeated scans remain separate history rows. The random SQLCipher key is AES-GCM wrapped by Android Keystore and kept under `noBackupFilesDir`. QRNow is unreleased: the old `library.v1` JSON file and `qrnow.library.v1` alias are removed without migration. A key or database open failure blocks writes.
- **Payees and Contacts:** A payee keeps a manual name, optional Contacts `LOOKUP_KEY` and cached display name. READ_CONTACTS is requested when linking and live names refresh on load/resume; unavailable access uses the cache or manual name. WRITE_CONTACTS is requested separately for syncing linked payees to Android Contacts. Denial leaves local linking usable without sync.
- **Images and bank handoff:** The Android module renders PNGs, decodes them again to check the exact payload, and supports explicit save (`Pictures/QRNow/Saved`) or share (temporary cache file via `FileProvider`). MAE is the only implemented bank handoff. It uses a separate temporary gallery copy with scheduled cleanup.
- **Discover:** The app searches donation listings through sedekah.je and can bookmark and open a source listing. It does not display or export public QR payloads.
- **iOS:** Native QRTools methods are not implemented; picker, storage, rendering, export and handoff currently return an Android-only error. iOS is unsupported.

On Android 8–9, photo import and inspection are available, but temporary gallery handoff requires Android 10 or later. No payment outcome is inferred.

The parser separates recognition from eligibility. Fixture verdicts describe recognition; check the current eligibility contract and run the commands below before relying on expected test results.

On Android 10 and later, tapping MAE checks the package from the [MAE Play listing](https://play.google.com/store/apps/details?id=com.maybank2u.life). QRNow encodes the original string with correction M and a four-module minimum border, then decodes the final PNG. It compares the written bytes before publishing the pending MediaStore row. The launch intent carries no payment data. Gallery order and bank acceptance remain device checks.

Only one temporary row can be outstanding. QRNow records its URI, random filename and deadline privately, with backup disabled. Cleanup checks the exact row, owner, directory and filename. A mismatch blocks deletion. WorkManager schedules a first attempt after five minutes, with retry and an overdue sweep on activity creation. The user can remove the copy earlier. Force-stop, power management and device state can delay deletion. Cloud copies may outlive local cleanup. A process killed during insertion can leave an unpublished pending row for MediaStore to expire.

## Automated checks

Use JDK 17, Android SDK 37, NDK 29.0.14206865 and CMake 3.22.1. The hoisted Bun layout shortens generated paths on Windows.

```powershell
bun install --frozen-lockfile
bun run check
bun test
bun run test:ui
bunx tsc -p tests/tsconfig.json --noEmit
Set-Location android
.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug
Set-Location ..
```

With one disposable API 29+ Android emulator connected, run the following. Use the emulator's ABI and serial. The instrumented tests use synthetic render data and a disposable gallery copy; they do not establish SQLCipher recovery, permission flows or bank compatibility. Keep those as separate release checks. Use an isolated emulator because Gradle can install and remove the app during connected tests.

```powershell
Set-Location android
.\gradlew.bat "-PreactNativeArchitectures=x86_64" :app:connectedDebugAndroidTest
Set-Location ..
```

## Physical MAE check

1. Use a consenting owner’s Android 10+ phone with MAE and their own reusable domestic DuitNow QR without an amount. Never submit repository fixtures to a bank. Explain temporary gallery exposure and possible cloud sync first.
2. In MAE’s gallery scanner, open the original. Compare recipient and amount behavior on screen only. **Stop at recipient review and back out. Never authorize payment.**
3. With USB debugging enabled, check `adb devices`. Run `bun run start` and press `a` with just that device connected. Use a trusted development machine. If MAE blocks the test environment, record that outcome and stop.
4. Choose the same photo in QRNow. Check the encoded name, provider and any reference or sensitive-field warning. Tap MAE. In its scanner choose the new QRNow image, compare with step 2, then stop and back out at review.
5. Verify the original stays unchanged. Check automatic cleanup after five minutes and again after reopening QRNow. Repeat with manual removal, slow selection, cancellation, process death and the app left in the background. Confirm an unrelated photo survives. If cleanup fails, inspect Pictures/QRNow and remove only the test copy.
6. Record device, OS, bank version and outcome only. Never collect QR strings, identifiers, names, screenshots, bank logs or payment details. Check TalkBack, large text and Bahasa Melayu wording before release.
7. Before distribution: configure release signing, remove debug signing from Android release builds, and confirm privacy disclosures. The application ID is `dev.amsryq.qrnow`.
