# QRNow

QRNow is an Android-first React Native app for DuitNow QR codes.

## Before editing

Read the affected files and the guide for your task. Follow each relevant row when a change crosses areas.

| If you change | Read |
| --- | --- |
| App state, storage, scan history, contacts or native adapters | [Architecture](docs/architecture.md) |
| Screens, sheets, accessibility or translations | [Interface](docs/interface.md) |
| QR parsing, recognition, saving or sharing | [DuitNow eligibility](docs/duitnow.md) and [PayNet fields](docs/paynet-fields.md) |
| Bank shortcuts, wallet apps or temporary images | [Bank apps](docs/bank-apps.md) |
| Charity, directory requests, location or bookmarks | [Charity](docs/charity.md) |
| Build scripts, device tests or screenshots | [Android testing](docs/android-testing.md) |
| Signing, upgrades or distribution | [Release checks](docs/release.md) |

Keep routine changes in one thread without subagents. Keep command output short.
Preserve the application ID `dev.amsryq.qrnow`, signing identity, SQLCipher format and WorkManager class names across upgrades.
Edit [NativeQRTools.ts](src/platform/NativeQRTools.ts) for Codegen changes. Gradle generates the Android interface.

## Build and verify

- Install dependencies with `bun install --frozen-lockfile`. See the [README](README.md) for prerequisites.
- Run `bun test` during development and `bun run verify` for all device-free checks. Use Jest with React Native Testing Library for isolated React tests and `bun run test:maestro` for user journeys. See [Android testing](docs/android-testing.md) for setup.
- Use Metro Fast Refresh for JavaScript and TypeScript edits. Rebuild for native code, Codegen, Android resources or native dependencies.
- Load the [qrnow-testing skill](.agents/skills/qrnow-testing/SKILL.md) for build, deploy, emulator, WSA and Maestro workflows. Use only disposable emulators with synthetic data for screenshots. Never authorize a payment.

## Documentation

Before finishing, check whether your change makes a guide, command or example inaccurate. Update the affected page in the same change. Skip documentation edits when the guidance still holds.

Keep setup in the [README](README.md). Use the [contributor guides](docs/README.md) for decisions, constraints and procedures. Link to code and tests for implementation details. Keep test data in [tests/fixtures](tests/fixtures). Leave out session notes, dated status reports and proposed behavior presented as current.

Keep implementation plans out of the repository. When a plan becomes obsolete, move any lasting decisions into the relevant guide and remove the plan.

When you add, rename or remove a guide, update both tables and check links, skills and test references. During review, flag any mismatch between the documented rule and the behavior the tests cover.
