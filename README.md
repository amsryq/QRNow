<div align="center">
	<br />
	<picture>
		<source media="(prefers-color-scheme: dark)" srcset="src/assets/branding/wordmark-dark.svg">
		<img width="300" alt="QRNow" src="src/assets/branding/wordmark.svg" />
	</picture>
	<br />
	<p>Save, find, and share DuitNow QR codes on Android.</p>
	<a href="https://github.com/amsryq/QRNow/releases/latest/download/QRNow-arm64-v8a.apk"><img src="docs/download-apk.svg" alt="Download APK" width="186" height="46" /></a>
</div>

## Features

- Scan a DuitNow QR code or import a screenshot. Saved codes stay encrypted on your device.
- Find payees by name, link them to contacts, and mark favorites.
- Share a saved QR as an image without keeping the original screenshot.
- On Android 10 or later, open your bank or wallet app and select the temporary QR image in its gallery scanner.
- Browse, bookmark, and share charity listings from [sedekah.je](https://sedekah.je).

## Getting started

To build from source, install [Bun](https://bun.sh), Node.js, JDK 17, and the [Android build tools](.github/workflows/android-release.yml).

1. Run `bun install --frozen-lockfile`.
2. Check your setup with `bun run android:dev doctor`.
3. Connect an Android device with USB debugging enabled.
4. Start the development server with `bun start`.
5. In another terminal, run `bun run android` to install and open QRNow.

Run `bun run test:quick` to check your changes. For device tests, follow the [Maestro setup](docs/android-testing.md#maestro-journeys) on a disposable emulator.

[Contributor guides](docs/README.md)
