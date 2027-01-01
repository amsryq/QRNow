<div align="center">
	<br />
	<picture>
		<source media="(prefers-color-scheme: dark)" srcset="src/assets/branding/wordmark-dark.svg">
		<img width="300" alt="QRNow" src="src/assets/branding/wordmark.svg" />
	</picture>
	<br />
	<p>Save, find, and share DuitNow QR codes on Android and the web.</p>
	<p>
		<a href="https://github.com/amsryq/QRNow/releases/latest/download/QRNow-arm64-v8a.apk"><img src="docs/download-apk.svg" alt="Download APK" width="186" height="46" /></a>
	</p>
	<p>
		<a href="https://qrnow-app.amsryq.dev"><strong>Open Web App (Beta)</strong></a> · <a href="https://qrnow.amsryq.dev">Website</a>
	</p>
</div>

## Features

- Scan a DuitNow QR code or import a screenshot. Saved codes stay encrypted on your device.
- Find payees by name, link them to contacts on Android, and mark favorites.
- Share a saved QR as an image without keeping the original screenshot.
- On Android 10 or later, open your bank or wallet app and select the temporary QR image in its gallery scanner.
- Browse, bookmark, and share charity listings from [sedekah.je](https://sedekah.je).

## Getting started

### Web app

Use the hosted PWA at [qrnow-app.amsryq.dev](https://qrnow-app.amsryq.dev) (or visit [qrnow.amsryq.dev](https://qrnow.amsryq.dev)). On iPhone, open it in Safari and choose Share → Add to Home Screen; on Android or desktop browsers, install it from the browser prompt or Settings.

To run locally, install [Bun](https://bun.sh) and Node.js. Run `bun install --frozen-lockfile`, then `bun run web` and open [localhost:4173](http://localhost:4173). Restart the command after source edits. The server builds the PWA and forwards public Charity requests. For a phone, serve that loopback server through HTTPS at the root of a dedicated origin. Keep the origin stable so the browser can reopen its local library.

The private library works offline after the first online load finishes caching. Scan with the camera or choose a photo (including photos with multiple QR codes). Download the QR card or share it through the browser. Charity needs a connection to refresh listings. Android contacts, bank shortcuts, temporary gallery copies and document imports are Android-only. Clearing site data can delete the library. There is no account, backup or device sync.

- `bun run web:build` creates the static files in `build/web`. Static hosting also needs the same-origin [Charity endpoint](docs/charity.md#web-requests).
- `bun run web:deploy` builds and deploys the landing page and PWA to Cloudflare Workers (`wrangler.jsonc`); pushes to `master` deploy automatically via [web-deploy.yml](.github/workflows/web-deploy.yml).
- `bun run web:check` checks TypeScript. For browser tests run `bunx playwright install chromium webkit` once and then `bun run web:test`. The tests use synthetic data and a separate loopback port.

### Android

To build from source, install [Bun](https://bun.sh), Node.js, JDK 17, and the [Android build tools](.github/workflows/android-release.yml).

1. Run `bun install --frozen-lockfile`.
2. Check your setup with `bun run android:dev doctor`.
3. Connect an Android device with USB debugging enabled.
4. Start the development server with `bun start`.
5. In another terminal, run `bun run android` to install and open QRNow.

Run `bun run test:quick` to check your changes. For device tests, follow the [Maestro setup](docs/android-testing.md#maestro-journeys) on a disposable emulator.

[Contributor guides](docs/README.md)
