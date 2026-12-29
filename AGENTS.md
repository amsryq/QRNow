# QRNow

QRNow is an Android-first NitroUI app for DuitNow QR codes.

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
Edit [LibraryStore](Modules/LibraryStore/src/LibraryStore.nitro.ts) and the other Nitro specs for native calls. Run `bunx nitro-ui prepare` after changing them.

## Build and verify

- Install dependencies with `bun install --frozen-lockfile`. See the [README](README.md) for prerequisites.
- Run `bun run test:quick` for Git changes and `bun run verify` before PR or release.
- For Android run `bun run test:device <flow>`. Add `--capture` for screenshots. See the testing skill for flow names. The command manages the existing Medium_Phone_API_35, fixture, build and dev server. Never create another AVD or package.
- Load the [qrnow-testing skill](.agents/skills/qrnow-testing/SKILL.md) for build, deploy, emulator, WSA and Maestro workflows. Use only disposable emulators with synthetic data for screenshots. Never authorize a payment.

## Commits and pull requests

- Use plain-language Conventional Commits for both PR titles and direct commits on `master`: `<type>(<scope>): <lowercase summary>` (no trailing period, max 100 chars). Validate with `node scripts/commit-title.mjs "<title>"`.
- Allowed types: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `ci`, `chore`, `build`, `revert`.
- Recommended scopes (omit when cross-cutting): `scan`, `library`, `payees`, `handoff`, `charity`, `import`, `ui`, `l10n`, `storage`, `android`, `ci`, `docs`, `test`.
- PRs squash-merge using the PR title and a blank commit body. Keep one problem per PR and follow [.github/pull_request_template.md](.github/pull_request_template.md).
- List exact verification commands and observed results in PR descriptions. Upload UI screenshots or short recordings to GitHub; never commit PR-only assets.
- For numbered releases with curated highlights, run `node scripts/release-notes.mjs --prepare` and follow [Release checks](docs/release.md).

## Documentation

Before finishing, check whether your change makes a guide, command or example inaccurate. Update the affected page in the same change. Skip documentation edits when the guidance still holds.

Keep setup in the [README](README.md). Use the [contributor guides](docs/README.md) for decisions, constraints and procedures. Link to code and tests for implementation details. Keep test data in [tests/fixtures](tests/fixtures). Leave out session notes, dated status reports and proposed behavior presented as current.

Keep implementation plans out of the repository. When a plan becomes obsolete, move any lasting decisions into the relevant guide and remove the plan.

When you add, rename or remove a guide, update both tables and check links, skills and test references. During review, flag any mismatch between the documented rule and the behavior the tests cover.
