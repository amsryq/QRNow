# Architecture

[AndroidApp](../src/AndroidApp.tsx) connects the Android module and SQLCipher database to [App](../src/App.tsx). Tests can supply their own adapters through the same [ports](../src/domain/ports.ts). Android is the supported target.

## Where to make a change

- Put QR rules and library queries in [domain](../src/domain). Keep React, storage and network calls out of these functions.
- Use the [library engine](../src/app/libraryEngine.ts) to coordinate scans, writes, contact refreshes and bank launches. [Sheet state](../src/app/sheetState.ts) controls what the user sees next.
- Keep transactions in the [SQLite repository](../src/storage/sqliteLibraryRepository.ts). Production uses the [Nitro SQLCipher connection](../src/storage/nitroConnection.ts). Bun tests exercise the repository through [SQLite](../tests/sqliteHelper.ts).
- Define native calls in [LibraryStore](../Modules/LibraryStore/src/LibraryStore.nitro.ts). `bunx nitro-ui prepare` generates the interface for the [Kotlin module](../Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/librarystore/HybridLibraryStore.kt). [Android adapters](../src/platform/androidAdapters.ts) translate its results for the engine.

## Opening the library

Android starts the encrypted database on its dedicated executor while Hermes starts. The [startup queries](../src/storage/startupSnapshot.ts) also drive the normal TypeScript repository. After changing them, run `bun scripts/sync-startup-snapshot.mjs`. The [snapshot tests](../tests/startupSnapshot.test.ts) check the generated SQL and the resulting library state. Keep the regular startup path available when preload is late or the schema needs initialization.

[LibraryKeyProvider](../Modules/LibraryStore/android/src/main/java/dev/amsryq/qrnow/LibraryKeyProvider.kt) wraps the random SQLCipher key with the Android Keystore alias `qrnow.sqlcipher.v2`. The wrapped key lives in `noBackupFilesDir/library-key.v2`. The database is `qrnow-library-v2.sqlite`.

If the database exists and the key is missing or unreadable, block writes. Generating another key would leave existing records unreadable. The legacy `library.v1` JSON file and its alias have no migration path. Key provisioning removes them.

## Scan history and saved QRs

Keep card geometry, encoding parameters, supported formats and resource limits in the [QR configuration](../src/domain/qrSpec.ts). Run `bun scripts/sync-qr-spec.mjs` after changing it. Keep the Android share intent filters in sync when changing accepted MIME types. Android handles bounded streams, image decoding and final PNG verification off the UI thread. The [Android adapter](../src/platform/androidAdapters.ts) supplies preview color selection and the normalized handoff label. Explicit image exports use the rendered card.

A scan records an event. A saved QR belongs to a payee. Compare the complete payload for duplicates. Two codes with the same name or acquirer can carry different references.

The payee owns the Personal or Business category used by Saved. Suggest Personal for DuitNow field `52` equal to `0000` and Business for other eligible categories. Schema version 3 initializes existing payees from their first saved QR, preserving an explicit Business type. Moving a QR to an existing payee keeps the destination’s category. Changing a category leaves the encoded payload and QR type intact.

[SharedPhotos](../src/ui/sheets/SharedPhotos.tsx) collects QR payloads across all files in an Android share. [QrCodec](../Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/qrtools/QrCodec.kt) scans images and PDF pages. For Office, OpenDocument and ZIP files, it looks for embedded images and PDFs. Page and archive limits mean a scan can miss codes in large files.

For a shared batch or a photo with multiple codes, the engine drops invalid and unsupported payloads and counts distinct remaining strings. Exactly one follows the single-scan path below. Otherwise the engine returns the inbox without recording a scan. The [engine tests](../tests/engine.test.ts) cover both paths.

| Action | Stored result |
| --- | --- |
| Scan a recognized code | Record a new event, even for a repeated, fixed or dynamic code. An unsaved scan starts as `UNHANDLED`. |
| Scan an exact saved payload | Record a `SAVED` event for the existing payee. Preserve the saved entry. |
| Save an eligible unresolved scan | Write the entry and mark the event `SAVED` in one transaction. |
| Save a previously dismissed QR from Recent scans | Add the QR to Saved and keep the original dismissal in history. |
| Dismiss an unresolved scan | Mark it `DISMISSED` and keep it in history. Closing the sheet alone leaves it unresolved. |

An unresolved scan can prompt again on a later launch. Returning from a [bank app](bank-apps.md) tells QRNow to clean up its temporary image. It gives no payment result.

## Contact links

Resolve linked lookup keys in one asynchronous batch. Results keep input order and a missing contact leaves a null slot. TypeScript validates the full desired link set before requesting removal of stale IDs. Android limits those deletions to the QRNow account. An invalid batch must never be treated as an empty one.

Store the Android Contacts `LOOKUP_KEY`. A row ID can change after a merge. Resolve names on load and resume. Fall back to the cached or manual name when access fails.

Edit payee stages contact and label changes until Save. Selecting a contact clears the local override. The field shows the contact name as a placeholder. Store an explicit override in `payee_name_overrides` separately from the cached contact and original manual name. When unlinked, prefill the override or original manual name. An existing contact link on another payee blocks manual reassignment. Contact refresh can still reconcile merged Android contacts.

Request read access for linking and write access separately for optional Contacts sync. Denying write access must leave the local link usable. Sync only linked payees. Unlinking must preserve the original contact and manual name. Test both cold and warm launches through a contact link.
