---
name: qrnow-testing
description: Build and verify QRNow's NitroUI Android app, run Maestro journeys and inspect emulator screenshots.
---

# QRNow Android checks

Read [Android testing](../../../docs/android-testing.md) for setup and coverage.

1. Run `bun run android:dev doctor` to check the device, prepared NitroUI configuration and debug APK. Run `bun install --frozen-lockfile` on a fresh checkout. Regenerate bindings with `bunx nitro-ui prepare` after native spec changes.
2. Run `bun run verify` for device-free checks. Use `--js` or `--native` for a focused run. Native JVM tests run in the runtime module that compiles the Kotlin implementations.
3. For interactive changes use `bun start` and `bun run android`. For a standalone build use `bun run android:dev build --abi x86_64 --bundled` or `bun run android:dev deploy --bundled --serial <serial>`. Rebuild after Android resource, dependency or native code changes.
4. Use only disposable emulators with synthetic data for screenshots and Maestro. Never authorize a payment. See [release checks](../../../docs/release.md) for upgrade and physical device checks.
5. Use `bun run test:maestro --device <serial> --deploy --compare` for journeys with a baseline. Use `--capture` when no approved baseline exists. Review the PNGs in `build/maestro-screenshots/latest`. Never replace a baseline without reviewing the changes.
6. Check scanner denial, retry and camera teardown, partial photo access, gallery paging, contact cancellation with unsaved edits, sheet dismissal, predictive back cancellation and reduced motion. Report which checks ran. Keep personal data out of reports and screenshots.
