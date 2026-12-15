# QRNow

Android-first React Native app for DuitNow QR codes. The legacy iOS project and Swift stub are deferred and unsupported.

## Commands

- Install with `bun install --frozen-lockfile`. Use Node 22.13+, 24.3+ or 26+ within a supported React Native engine range.
- Verify with `bun run check`, `bunx tsc -p tests/tsconfig.json --noEmit` `bun test` and `bun run test:ui`.
- Start Metro with `bun start`. Build from `android/` with `./gradlew.bat :app:assembleDebug :app:testDebugUnitTest`. Gradle runs React Native Codegen for `src/platform/NativeQRTools.ts`. Never edit generated files.
- Keep the existing application ID, signing identity, encrypted library format and WorkManager class names across upgrades.

## Docs

- [Architecture](docs/00_architecture.md)
- [Android checks](docs/05_phase_1.md)
- [DuitNow eligibility](docs/03_duitnow.md)
- [Discover privacy and URL restrictions](docs/04_discovery.md)
- [Migration and release gates](docs/06_react_native_migration.md)
