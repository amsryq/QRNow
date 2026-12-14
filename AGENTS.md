# QRNow

Android-first NitroUI app for DuitNow QR codes. **Focus on Android**; iOS (`ios/`, `Modules/QRTools/ios/`) is deferred until later in the project.

## Commands

- Before starting work: `bun run nitro-ui upgrade --json` (read returned guides if migrations are pending; validate native changes before marking complete).
- After changing `Modules/` specs or config: `bun run nitro-ui prepare` (`bun run nitro-ui module <Name>` scaffolds a new module).
- Verify changes: `bun run check`, `bunx tsc -p tests/tsconfig.json --noEmit`, `bun test`.

## Docs (read when relevant)

- Layer boundaries, Bun-testable seams, and Android rendering notes: [docs/00_architecture.md](docs/00_architecture.md)
- Android implementation status and device/Gradle test commands: [docs/05_phase_1.md](docs/05_phase_1.md)
- Fail-closed DuitNow parsing and eligibility contract: [docs/03_duitnow.md](docs/03_duitnow.md)
- `sedekah.je` Discover search privacy and URL allowlist rules: [docs/04_discovery.md](docs/04_discovery.md)
- NitroUI SDK docs, missing APIs, native modules, performance, RN porting: `.agents/skills/nitro-ui*/SKILL.md`
