# Architecture

[AndroidApp](../src/AndroidApp.tsx) connects the Android module and SQLCipher database to [App](../src/App.tsx). Tests can supply their own adapters through the same [ports](../src/domain/ports.ts). Android is the supported target.

## Where to make a change

- Put QR rules and library queries in [domain](../src/domain). Keep React, storage and network calls out of these functions.
- Use the [library engine](../src/app/libraryEngine.ts) to coordinate scans, writes, contact refreshes and bank launches. [Sheet state](../src/app/sheetState.ts) controls what the user sees next.
- Keep transactions in the [SQLite repository](../src/storage/sqliteLibraryRepository.ts). Production uses the [Nitro SQLCipher connection](../src/storage/nitroConnection.ts). Bun tests exercise the repository through [SQLite](../tests/sqliteHelper.ts).
- Define native calls in [LibraryStore](../Modules/LibraryStore/src/LibraryStore.nitro.ts). `bunx nitro-ui prepare` generates the interface for the [Kotlin module](../Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/librarystore/HybridLibraryStore.kt). [Android adapters](../src/platform/androidAdapters.ts) translate its results for the engine.

## Opening the library

[LibraryKeyProvider](../Modules/LibraryStore/android/src/main/java/dev/amsryq/qrnow/LibraryKeyProvider.kt) wraps the random SQLCipher key with the Android Keystore alias `qrnow.sqlcipher.v2`. The wrapped key lives in `noBackupFilesDir/library-key.v2`. The database is `qrnow-library-v2.sqlite`.

If the database exists and the key is missing or unreadable, block writes. Generating another key would leave existing records unreadable. The legacy `library.v1` JSON file and its alias have no migration path. Key provisioning removes them.

## Scan history and saved QRs

A scan records an event. A saved QR belongs to a payee. Compare the complete payload for duplicates. Two codes with the same name or acquirer can carry different references.

[SharedPhotos](../src/ui/sheets/SharedPhotos.tsx) collects QR payloads across all files in an Android share. [QrCodec](../Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/qrtools/QrCodec.kt) scans images and PDF pages. For Office, OpenDocument and ZIP files, it looks for embedded images and PDFs. Page and archive limits mean a scan can miss codes in large files.

For a shared batch or a photo with multiple codes, the engine drops invalid and unsupported payloads and counts distinct remaining strings. Exactly one follows the single-scan path below. Otherwise the engine returns the inbox without recording a scan. The [engine tests](../tests/engine.test.ts) cover both paths.

| Action | Stored result |
| --- | --- |
| Scan a recognized code | Record a new event, even for a repeated, fixed or dynamic code. An unsaved scan starts as `UNHANDLED`. |
| Scan an exact saved payload | Record a `SAVED` event for the existing payee. Preserve the saved entry. |
| Save an eligible scan | Write the entry and mark the event `SAVED` in one transaction. |
| Dismiss an unresolved scan | Mark it `DISMISSED` and keep it in history. Closing the sheet alone leaves it unresolved. |

An unresolved scan can prompt again on a later launch. Returning from a [bank app](bank-apps.md) tells QRNow to clean up its temporary image. It gives no payment result.

## Contact links

Store the Android Contacts `LOOKUP_KEY`. A row ID can change after a merge. Resolve names on load and resume. Fall back to the cached or manual name when access fails.

Request read access for linking and write access separately for optional Contacts sync. Denying write access must leave the local link usable. Sync only linked payees. Unlinking must preserve the original contact and manual name. Test both cold and warm launches through a contact link.
