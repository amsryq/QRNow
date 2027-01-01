# Android release checks

Local [Gradle builds](../android/app/build.gradle.kts) use the debug key. Distribute only the signed arm64 APK from [GitHub Releases](https://github.com/amsryq/QRNow/releases). Moving from a debug-signed installation requires uninstalling it first, which deletes local data.

The [Android release workflow](../.github/workflows/android-release.yml) updates the rolling `nightly` prerelease (`QRNow Nightly <version> (<sha>)`) after successful code pushes to `master`, generating automatic notes for all changes since the latest `v0.x.y` tag via [scripts/release/notes.mjs](../scripts/release/notes.mjs).

GitHub Releases is QRNow’s primary distribution channel. Each numbered release (`v0.x.y`, titled `QRNow v<version>`) becomes **Latest** when published. Keep the filename `QRNow-arm64-v8a.apk` so the README download link continues to work.

CI never calls external AI APIs. Cut releases with curated highlights from a local agent, or run without highlights for automatic deterministic notes:

1. Inspect changes since the previous tag: `node scripts/release/notes.mjs --prepare --bump patch` (use `minor` for a feature release; the first tag is `v0.1.0`).
2. Write up to 7 plain-language user-facing highlights (JSON with 1-based commit indices or `- **Short name.** One sentence.` Markdown bullets) and preview with `node scripts/release/notes.mjs --version <version> --highlights '<highlights>'`.
3. Dispatch on `master`: `gh workflow run android-release.yml -f bump=patch -f highlights='<highlights>'` (or leave `highlights` blank in **Actions → Android release APK → Run workflow** for deterministic notes). CI uploads the APK and `.sha256` to a draft release before publishing it.

CI assigns the workflow run number plus three as the Android version code. Preserve the counter when replacing the workflow. The [packaging script](../scripts/release/ci-apk.sh) stamps the NitroUI APK before signing with the `qrnow` alias. Store the base64 PKCS12 file in `QRNOW_KEYSTORE` and its password in `QRNOW_PASSWORD` as Actions secrets. Keep a separate recoverable backup. Verify the certificate fingerprint against the script before distributing.

Increase the Android `versionCode` across both nightly and numbered releases so either can update the other in place.

## Build and upgrade

- Run `bun run verify --all`, `bun run android:dev build` and the [instrumented tests](android-testing.md#instrumented-tests). Run `.\gradlew.bat :app:assembleRelease` in `android/`. Check the merged release manifest, packaged ABIs and embedded JavaScript bundle.
- Verify the application ID `dev.amsryq.qrnow`, minimum API 26, single-task launch mode, bank package queries and `${applicationId}.images` provider. Keep the fully qualified WorkManager class names so queued cleanup jobs survive upgrades.
- On a disposable device, install an update over an existing library. Check saved QRs, bookmarks, history and settings after restart. Verify that a missing key, unavailable Keystore alias or corrupt database blocks writes. Check [legacy key removal and storage behavior](architecture.md#opening-the-library) separately.
- In airplane mode, import a synthetic QR, save it, remove the source photo and restart. Search for the payee and share the image. Decode it and compare the original payload. Check that private notes and contact details stay out of the image.
- Send a synthetic QR through a chat app and decode the received image on the target phone. Confirm that the payload survives compression and that sharing alone creates no scan event.
- Test camera and picker cancellation and duplicate scans. Close QRNow during review and reopen it. Check that unresolved scans stay available from the review pill without opening the sheet on launch, and dismissed scans remain in history without a badge or pill.
- Deny contact read and write access separately. Check rename, deletion, unlinking and contact launches with the app both running and closed.
- Check English and Bahasa Melayu with large text and TalkBack. Confirm that spoken labels identify the recipient, amount and actions without reading the payload.

## Physical bank check

Use a consenting owner's Android 10 or later phone and their own reusable QR without a fixed amount. Explain temporary gallery exposure and possible cloud sync. Never submit synthetic fixtures to a bank. Stop at recipient review every time. Never authorize a payment.

1. Open the original image in the bank's gallery scanner. Check the recipient and amount behavior on screen and back out. If the bank blocks the test environment, stop.
2. Import the same image in QRNow. Check the encoded name, provider and warnings. Open the bank through QRNow and select the [temporary copy](bank-apps.md). Compare the recipient and amount behavior with the original and back out.
3. Return to QRNow and check that the copy disappears. Repeat with a different QR, a cancelled launch, slow selection, manual removal and process death. Leave QRNow in the background to check the five-minute fallback. Record delays.
4. Check that the original photo, unrelated media and explicit exports survive. If cleanup fails, remove only the test copy in `Pictures/QRNow`.

Repeat for each bank and version you intend to support. Record only the device, Android version, bank app version and outcome. Exclude names, payloads, screenshots and bank logs.

## Public donation codes

The [Charity implementation](charity.md) can display public codes. Before distributing that capability, confirm permission to republish, attribution requirements and how sedekah.je communicates corrections. Assign an incident owner. Require a way to disable a listing or all public previews without an app update. If these checks are incomplete, limit distribution to source links for public results.

Test a listing that changes while its QR is open. Then simulate a stale response after withdrawal. Confirm that a block suppresses the old preview and prevents further handoff, even after backgrounding or network loss. Verify that private search still works. Test local hiding and manual reporting without attaching personal details.

Keep sharing limited to the listing URL. Decide separately whether to allow public image export. QRNow cannot recall exported copies after a correction.
