# QRNow migration to React Native

Proposed Android plan · 15 December 2026

Target **React Native 0.89.0** with React 19.3.0. The [React Native versions page](https://reactnative.dev/versions) lists 0.89 as stable and [npm latest](https://registry.npmjs.org/react-native/latest) resolved to 0.89.0. Recheck `npm view react-native@latest version peerDependencies engines` before starting and pin React Native in the lockfile and record the matching template version. Keep Bun for dependency management and pure tests. Use a supported Node version for Metro and Codegen.

Use the [Community CLI Android template](https://reactnative.dev/docs/getting-started-without-a-framework) and a local [Kotlin TurboModule](https://reactnative.dev/docs/turbo-native-modules-introduction). QRNow already owns a custom activity, manifest, background workers and encrypted storage. Keeping those under direct Gradle control lets us test an app update before committing to the UI port. Leave iOS deferred. Keep the last working NitroUI revision buildable for comparison throughout the migration.

## 1. Establish a baseline

- Record the baseline commit, lockfile, signing certificate fingerprint, installed version code and Android test results. Use the [existing Android checks](05_phase_1.md), including Kotlin and instrumented gallery tests. Capture light and dark screens, English and Malay, sheet gestures, keyboard and system Back behavior using synthetic data.
- Seed an installation with saved entries, favorites, recent scans, a pending item, settings and a Discover bookmark. Schedule a temporary MAE copy and a shared image cleanup. Record expected contents and deadlines without logging payment payloads.
- Run `bun run check`, `bunx tsc -p tests/tsconfig.json --noEmit` and `bun test`. Keep these checks throughout the port. Add fixtures for any uncovered storage errors and eligibility decisions before replacing adapters.

**Exit** — Reproduce the baseline from a clean checkout and retain a signed fixture build for update tests.

## 2. Prove the Android host and upgrade path

- On a migration branch generate the matching Community template in a scratch directory. Bring over the Android host, Gradle plugin and wrapper, Metro, Babel, TypeScript configuration and app registration. Use the template toolchain versions together. Build a minimal screen in debug and offline release mode.
- Preserve `com.example.qrnow`, signing identity, minimum API 26, backup exclusion, MAE package visibility, single-task launch behavior and the private ${applicationId}.images provider with its path rules. Increment the installed version code. Check the merged release manifest for added permissions.
- Move the existing Kotlin helpers and their tests into the new Android build. Expose library read/write through Codegen first. Keep `noBackupFilesDir/library.v1`, Keystore alias `qrnow.library.v1`, encryption format and JSON schema unchanged. A read or decryption failure must prevent automatic writes.
- Preserve the `handoff` preferences, startup sweep and fully qualified names of `RemoveCopyWorker` and `ClearSharedImage` for queued work. Verify release shrinking preserves worker lookup.

**Exit** — Install over the seeded build without clearing data. Read the expected records, edit one, restart and verify persistence. Exercise failed reads. Confirm pre-update workers clean only their intended files and leave unrelated photos intact. Block further rollout if any check fails.

## 3. Replace the NitroUI boundary

Keep `QRPlatform` and `DirectoryService` injectable. Replace `HybridQRTools` and its generated bindings with a typed spec and Android implementation. Keep file I/O and ZXing work off the UI thread.

| Existing path                       | Proposed replacement                                                                                                                                                      | Acceptance test                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Camera, photo and contact pickers   | Register Android activity results with the host and settle each request once                                                                                              | Cancel, background, recreate activity, repeat tap, no code and multiple codes                                   |
| PNG preview and export              | Replace the JS ArrayBuffer round trip with an opaque render ID and private cache URI. Export the same verified PNG by ID. Release stale renders and sweep abandoned files | Decode preview, saved and shared output to the original payload. Reject expired IDs and stale preview results   |
| MAE and removal                     | Reuse Gallery, MediaStore ownership checks, WorkManager and the launch intent without payment data                                                                        | Missing MAE, one outstanding copy, early removal, overdue cleanup, mismatched owner and API 26–28 restrictions  |
| Locale, links, theme and sheet Back | Keep native locale lookup, adapt Linking and Appearance, handle Back at the active sheet or modal                                                                         | Auto theme follows system changes. Back dismisses the top sheet once and otherwise returns to normal navigation |

**Exit** — Exercise these calls through a small React Native test screen on Android. Verify cancellation, error handling and cache cleanup before wiring production screens. Keep temporary preview files separate from shared files and MAE gallery rows.

## 4. Port the interface in usable slices

1. Keep domain rules, controllers, presenters, localization and tokens. Replace the renderer image type in `src/domain/banks.ts` with an asset key. Resolve SVGs in the UI through a Metro-compatible asset pipeline. Keep native runtime imports out of Bun-tested modules.
2. Port primitives to View, Text, Pressable, TextInput and FlatList. Verify stable keys, focus, safe areas, keyboard resizing and icons in release builds. Use React Navigation bottom tabs for Saved and Discover after checking package compatibility with the pinned version.
3. Restore Saved and Recent, search, filters, sorting, favorites and settings. Then port the sheet host, editor, contact linking, import, preview, save, share and MAE. Present sheets through `@lodev09/react-native-true-sheet` so Android owns drag, scroll, backdrop and Back. Check dragging, interrupted animations and Back on a physical device.
4. Restore Discover and bookmarks. Keep saved searches local, send only explicit directory searches, reject stale results and enforce the [listing URL rules](04_discovery.md). Public listings remain link-only. Repeat the [DuitNow eligibility tests](03_duitnow.md) so dynamic, fixed-amount and unsupported codes cannot reach handoff.

**Exit** — Compare each slice with the baseline on small and large screens, with larger text, both languages and both themes. Check that tab switching and returning from external activities preserve state.

## 5. Cut over and rehearse recovery

- Remove Android NitroUI build hooks, obsolete bindings, renderer and navigation patches, harness dependencies and prepare scripts after parity. Leave deferred iOS sources untouched and document their unsupported build status. Update root commands, architecture notes, contributor instructions and Gradle test paths. Never edit generated bindings.
- From a clean install run the three Bun checks, Codegen, Android unit and instrumented tests, and debug and release builds. Verify a fresh install and an in-place update on API 26–28, API 29 and a current Android device. Complete the physical MAE checklist without initiating a payment.
- Rehearse recovery on test data by building the baseline with the same signature and a higher version code, installing it over the migrated app and verifying new records and queued cleanup. Keep storage backward compatible through rollout. Never use uninstall as recovery.

**Release gate** — Stop rollout for unreadable data, payload mismatch, eligibility bypass, disclosure of private search data or incorrect cleanup. Resume only after reproducing and fixing the failure and repeating the affected upgrade and recovery tests.
