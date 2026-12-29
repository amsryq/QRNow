<div align="center">
	<br />
	<picture>
		<source media="(prefers-color-scheme: dark)" srcset="src/assets/branding/wordmark-dark.svg">
		<img width="300" alt="QRNow" src="src/assets/branding/wordmark.svg" />
	</picture>
	<br />
	<p align="center">An Android app for saving, organizing, and sharing DuitNow QR codes.</p>

[![Code Size](https://img.shields.io/github/languages/code-size/amsryq/QRNow?color=blue)](https://github.com/amsryq/QRNow)

</div>

---

**QRNow** keeps the DuitNow QR codes you use regularly in one place.

Save a friend's QR code once and find it by name the next time you need to pay them, without scrolling through old chats or screenshots.

## Features

- **Scan & Import**\
  Scan a DuitNow QR code with your camera or pick a screenshot from your gallery.

- **Saved QRs**\
  Organize QR codes by payee, link payees to your contacts, and mark favorites for quick access.

- **Share QR**\
  Share a saved QR code as an image without having to keep the original screenshot.

- **Bank & E-Wallet Apps**\
  Open your preferred app and pick the temporary QR image from its gallery scanner on Android 10 or later.

- **Charity**\
  Browse listings from [sedekah.je](https://sedekah.je), bookmark them for later, or share a listing with others.

- **Local Storage**\
  Keep your saved QR codes in an encrypted database on your device.

## Getting Started

You'll need [Bun](https://bun.sh), Node.js (22.13+, 24.3+, or 26+), JDK 17, Android SDK platforms 36 and 37, NDK 29.0.14206865, CMake 3.22.1, Ninja and Python 3.

1. Install dependencies with `bun install --frozen-lockfile`.
2. For [synthetic Android testing](docs/android-testing.md#maestro-journeys), reuse `Medium_Phone_API_35` and follow that guide instead of steps 3–4. For regular development, connect a device with USB debugging enabled.
3. Start the NitroUI development server with `bun start`.
4. In another terminal, run `bun run android` to build, install, and open QRNow.

## Development

- `bun run android:dev doctor` checks your Android development setup.
- `bun run android:dev build` builds the debug APK.
- `bun run test:quick` chooses local checks for changed files.
- `bun run test:ui:fast Preview.smoke` runs a single React suite without type checking.
- `bun run verify` runs all device-free checks, including Android JVM tests.
- Install the [Maestro CLI](https://docs.maestro.dev/maestro-cli/how-to-install-maestro-cli) for device journeys. Run `bun run test:device recent` with a disposable x86_64 AVD named `Medium_Phone_API_35` and no regular QRNow install. See [Maestro setup](docs/android-testing.md#maestro-journeys) for faster retries.

See the [contributor guides](./docs/README.md) for QR rules, Android testing and release checks.
