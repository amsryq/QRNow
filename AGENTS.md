# QRNow

Android-first React Native app for DuitNow QR codes.

## Workflow & Commands

- Install: `bun install --frozen-lockfile` (Node 22.13+, 24.3+ or 26+).
- Verify (compact output): `bun run verify` (lint, all 3 tsconfigs, `bun test`, UI smoke tests, plus Android unit tests when `android/` changed). Use `--js`, `--native`, or `--all`.
- Android dev & deploy: `bun run android:dev doctor|build|deploy` — defaults debug builds to one ABI (`x86_64` or device ABI), skips CMake/Ninja automatically on Kotlin-only edits, verifies APK DEX integrity, and installs with `-r` (preserving SQLCipher data). Start Metro with `bun start`.
- Direct Gradle: debug builds in `android/` auto-scope to `qrnow.debugArchitectures` (override with `-PreactNativeArchitectures=<abi>` or `android/local.properties`); release tasks keep all release ABIs. Gradle runs React Native Codegen for `src/platform/NativeQRTools.ts` — never edit generated files.
- Maestro UI screenshots (disposable emulator only): `bun run test:maestro [flow ...] [--device <serial>] [--baseline | --compare]`.
- For step-by-step build, deploy, emulator, WSA, and Maestro E2E workflows, load the `qrnow-testing` skill ([.agents/skills/qrnow-testing/SKILL.md](.agents/skills/qrnow-testing/SKILL.md)).

## Guardrails

- Keep the existing application ID (`dev.amsryq.qrnow`), signing identity, encrypted SQLCipher library format, and WorkManager class names across upgrades.
- Reuse Metro Fast Refresh for JS/TS edits; rebuild the APK only for Kotlin, Android resource, or native dependency changes.
- Keep routine changes in one thread without subagents; read affected files first and avoid noisy full-log dumps.

## Docs

- [Architecture](docs/00_architecture.md)
- [Android checks & Maestro setup](docs/05_phase_1.md)
- [DuitNow eligibility](docs/03_duitnow.md)
- [Discover privacy and URL restrictions](docs/04_discovery.md)
- [Migration and release gates](docs/06_react_native_migration.md)
