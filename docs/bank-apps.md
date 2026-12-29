# Bank apps

The acquirer in a QR identifies the recipient's provider. A user can pay with a different app. Keep provider recognition independent of the list of apps QRNow can launch.

## Adding a shortcut

1. Check the Malaysian Play listing for the package name and confirm that the app supports scanning the intended codes. For example, [Fave limits its scanner to FavePay](https://help.myfave.com/hc/en-us/articles/900005177566-How-do-I-FavePay-using-FavePay-DuitNow-QR). Keep its provider metadata separate.
2. Update the [bank catalog](../src/features/banks/catalog.ts). Use `additionalApps` for a standalone app without a distinct acquirer. Register its [bundled icon](../src/assets/banks/app-icons) in [icon registry](../src/features/banks/icons.ts).
3. Run `bun scripts/sync/bank-apps.mjs` to update the manifest queries and Kotlin allowlist. Run `bun run verify --all` to check both lists against `BANK_OPTIONS`.
4. Run the [physical bank check](release.md#physical-bank-check) before claiming gallery support. A launch intent establishes only that Android can open the app.

## Temporary gallery copies

On Android 10 or later, QRNow checks for available apps when the picker opens and when QRNow returns to the foreground. Recheck availability before publishing an image. A package name alone cannot verify the signing certificate.

For an [eligible QR](duitnow.md), render the exact string with error correction M and a white border of at least four modules. Decode the final PNG and require an exact match. [Gallery](../Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/qrtools/Gallery.kt) records the pending MediaStore row, schedules cleanup and checks the written bytes before publication.

QRNow opens the selected app without sending payment data in the launch intent. The user chooses the temporary image in the bank's gallery scanner. The bank controls picker order and recipient review. A photo service may sync the image before local deletion.

## Cleanup

Remove the temporary copy on return, when switching QRs and before another launch. Check the stored URI, filename, owner and directory before deletion. Leave unrelated images alone. Retain failed deletions for retry.

WorkManager schedules fallback cleanup after five minutes. Android can delay the job. Local deletion cannot recall a cloud copy. Explicit exports and [shared images](../Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/qrtools/Images.kt) have separate lifetimes.
