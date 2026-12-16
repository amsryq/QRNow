# QRNow

Android-first React Native app for DuitNow QR codes. The legacy iOS project and Swift stub are deferred and unsupported.

## Commands

- Install with `bun install --frozen-lockfile`. Use Node 22.13+, 24.3+ or 26+ within a supported React Native engine range.
- Verify with `bun run check`, `bunx tsc -p tests/tsconfig.json --noEmit` `bun test` and `bun run test:ui`.
- Capture Android UI screenshots with `bun run test:maestro` on a disposable emulator; see [docs/05_phase_1.md](docs/05_phase_1.md#ui-screenshots-with-maestro).
- Start Metro with `bun start`. Build from `android/` with `./gradlew.bat :app:assembleDebug :app:testDebugUnitTest`. Gradle runs React Native Codegen for `src/platform/NativeQRTools.ts`. Never edit generated files.
- Keep the existing application ID, signing identity, encrypted library format and WorkManager class names across upgrades.

## UI iteration

- Reuse the running WSA test instance or a disposable emulator with test data. Use the debug app and Metro Fast Refresh for JavaScript edits. Rebuild only when native changes require it.
- Read the affected components and relevant diffs first. Avoid repeated file dumps and show only concise failures from command logs.
- Capture the affected screens before and after changes with `bun run test:maestro <flow ...>`. Choose from `library`, `recent`, `payees`, `qr-details`, `sharing`, `discovery` and `settings`. The payee, QR details and sharing flows need a payee with multiple reusable test QRs.
- Before the first edit, capture a known-good local reference with `bun run test:maestro <flow ...> --baseline` if none exists. Keep the same device size, theme, locale and test data. Reuse existing references. Update them only after reviewing intended changes.
- Run `bun run test:maestro <flow ...> --compare` after edits. Read the summary first. Skip unchanged images. For differences, review `build/maestro-screenshots/latest/contact-sheet.png` and inspect individual PNGs or `latest/diff/` only when needed. A nonzero exit can mean a visual difference or a failed flow. Never refresh references just to make a check pass.
- Keep routine changes in one thread without subagents. Prefer one long wait over repeated polling and summarize passing checks. Start unrelated tasks in fresh threads when practical.
- Run the full checks above and `bun run test:maestro` once at the end of UI work. Check which optional screens were captured before claiming coverage.

## Docs

- [Architecture](docs/00_architecture.md)
- [Android checks](docs/05_phase_1.md)
- [DuitNow eligibility](docs/03_duitnow.md)
- [Discover privacy and URL restrictions](docs/04_discovery.md)
- [Migration and release gates](docs/06_react_native_migration.md)
