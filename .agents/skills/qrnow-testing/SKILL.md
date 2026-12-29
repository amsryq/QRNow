---
name: qrnow-testing
description: Pick the smallest QRNow check or capture a synthetic Android journey.
---

# QRNow testing

1. For local edits run `bun run test:quick`. It chooses device-free checks from Git changes. Before a PR or release run `bun run verify`.
2. For Android run `bun run test:device recent`. Replace `recent` with one or more matching flows below. This starts the existing Medium_Phone_API_35 if needed, prepares and installs the fixture when necessary and serves current JS. Never create another AVD, install regular QRNow over the fixture or start a second automation session. Wait for busy sessions.
3. For screenshots run e.g. `bun run test:device settings --capture`. No device flag needed. Open the original PNG paths printed by the command and return the requested images with what they show. These survive later runs. Use the saved captures because the temporary server disconnects after the test. Use `--compare` only for approved baselines.
4. For video recordings run e.g. `bun run test:device settings --record` (can be combined with `--capture`). No device flag needed. Return the `.mp4` path printed under `Recorded video` (also copied to `build/maestro-videos/latest.mp4`). Timestamped recordings survive later runs.
5. Report failures or coverage gaps. Only synthetic data. Never authorize payments.

| Flow | What it covers |
| --- | --- |
| settings | Bahasa Melayu, English, dark and light themes |
| discovery | Charity directory, filters, nearby, details and QR preview |
| recent | Empty history and add QR sheet |
| reviews | Scans, saved and unsaved results |
| library | Library sorting and filters |
| payees | Payee editing |
| qr-details | QR info, bank selection, move and delete confirmation |
| sharing | Sharing and how it works |
| sources | Synthetic photo selection |

See [Android testing](../../../docs/android-testing.md) for manual commands, platform checks and troubleshooting.
