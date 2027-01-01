# Architecture

[AndroidApp](../src/app/AndroidApp.tsx) connects the Android module and SQLCipher database to [App](../src/app/App.tsx). Tests can supply their own adapters through the same [adapter interfaces](../src/app/adapters.ts). The [web entry point](../web/App.tsx) uses React DOM with [browser adapters](../web/platform.ts). Both clients use the same library engine, repository, eligibility rules, payee matching, search and directory code.

## Where to make a change

Start in [features](../src/features) for a user-facing change. Each feature owns its screens, components and logic. The [Saved tab](../src/features/library/SavedTab.tsx) and [Charity tab](../src/features/discover/DiscoverTab.tsx) share the [library screen](../src/features/library/LibraryScreen.tsx). The [navigator](../src/app/navigation/AppNavigator.tsx) connects the tabs and screens.

Use [UI components](../src/ui/components) for reusable controls, [theme](../src/ui/theme) for shared visual styles and [i18n](../src/i18n) for translations. Use PascalCase for component files, camelCase for TypeScript modules and lowercase hyphenated names for new asset files.

- Keep the [DuitNow parser](../src/lib/duitnow) in `lib/`. Put [QR metadata](../src/features/qr/metadata.ts), [library queries](../src/features/library/queries.ts) and [payee matching](../src/features/payees/matching.ts) with the feature that owns them. Keep React, storage and network calls out of these functions.
- Use the [library engine](../src/app/libraryEngine.ts) to coordinate scans, writes, contact refreshes and bank launches. [Sheet state](../src/app/navigation/sheetState.ts) controls what the user sees next.
- Keep transactions in the [SQLite repository](../src/storage/libraryRepository.ts). Android uses the [Nitro SQLCipher connection](../src/storage/connection.ts). Bun tests exercise the repository through [SQLite](../tests/support/sqlite.ts).
- Define native calls in [LibraryStore](../Modules/LibraryStore/src/LibraryStore.nitro.ts). `bunx nitro-ui prepare` generates the interface for the [Kotlin module](../Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/librarystore/HybridLibraryStore.kt). [Android adapters](../src/native/adapters.ts) translate its results for the engine.

## Opening the library

Android starts the encrypted database on its dedicated executor while Hermes starts. The [startup queries](../src/storage/startupSnapshot.ts) also drive the normal TypeScript repository. After changing them, run `bun scripts/sync/startup-snapshot.mjs`. The [snapshot tests](../tests/storage/startupSnapshot.test.ts) check the generated SQL and the resulting library state. Keep the regular startup path available when preload is late or the schema needs initialization.

[LibraryKeyProvider](../Modules/LibraryStore/android/src/main/java/dev/amsryq/qrnow/LibraryKeyProvider.kt) wraps the random SQLCipher key with the Android Keystore alias `qrnow.sqlcipher.v2`. The wrapped key lives in `noBackupFilesDir/library-key.v2`. The database is `qrnow-library-v2.sqlite`.

If the database exists and the key is missing or unreadable, block writes. Generating another key would leave existing records unreadable. The legacy `library.v1` JSON file and its alias have no migration path. Key provisioning removes them.

## Browser storage and sync boundaries

[Browser storage](../web/storage.ts) runs the same SQLite schema and migrations in memory with sql.js. Each changed transaction exports the database and restores foreign key enforcement. The adapter encrypts the export with AES-GCM and a fresh IV. IndexedDB holds the encrypted snapshot and a non-extractable Web Crypto key in separate stores. The key is available to scripts running on the app origin. This provides no protection from compromised same-origin code or a substitute for Android Keystore isolation.

The repository reports success after the IndexedDB write completes. A revision comparison inside the write transaction prevents a stale tab from silently replacing a newer snapshot. A failed write blocks further use until reload. Tabs do not merge changes. A missing key or failed decryption blocks startup. Exporting the full database costs more as history grows. Browser storage can be [evicted](https://webkit.org/blog/14403/updates-to-storage-policy/) even if the app is installed. A persistence request can be denied.

Neither client synchronizes devices. The Android key and the browser key are local to their own installations. Neither database file is a portable backup. A backup needs a versioned logical export, independent key recovery and a validated restore path.

For future sync, use the repository transaction as the boundary for recording mutations. Payees and QR entries have string IDs, but scan IDs are local integers, positions are local ordering, and deletion removes records. The snapshot revision detects competing browser writes only. Reliable sync needs stable cross-device identities, a durable change log with deletion records, idempotent replay and explicit conflict rules for edits, moves and identical payloads saved independently. Keep Android contact lookup keys and permissions local. Decide separately whether scan history should leave the device. Public bookmarks must continue to resolve against the live directory without storing public payment payloads.

## Scan history and saved QRs

Keep card geometry, encoding parameters, supported formats and resource limits in the [QR configuration](../src/features/qr/spec.ts). Run `bun scripts/sync/qr-spec.mjs` after changing it. Keep the Android share intent filters in sync when changing accepted MIME types. Android handles bounded streams, image decoding and final PNG verification off the UI thread. The [Android adapter](../src/native/adapters.ts) supplies preview color selection and the normalized handoff label. Explicit image exports use the rendered card.

A scan records an event. A saved QR belongs to a payee. Compare the complete payload for duplicates. Two codes with the same name or acquirer can carry different references.

The payee owns the Personal or Business category used by Saved. Suggest Personal for DuitNow field `52` equal to `0000` and Business for other eligible categories. Schema version 3 initializes existing payees from their first saved QR, preserving an explicit Business type. Moving a QR to an existing payee keeps the destination’s category. Changing a category leaves the encoded payload and QR type intact.

[SharedPhotos](../src/features/scan/SharedPhotos.tsx) collects QR payloads across all files in an Android share. [QrCodec](../Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/qrtools/QrCodec.kt) scans images and PDF pages. For Office, OpenDocument and ZIP files, it looks for embedded images and PDFs. Page and archive limits mean a scan can miss codes in large files.

For a shared batch or a photo with multiple codes, the engine drops invalid and unsupported payloads and counts distinct remaining strings. Exactly one follows the single-scan path below. Otherwise the engine returns the inbox without recording a scan. The [engine tests](../tests/app/engine.test.ts) cover both paths.

| Action | Stored result |
| --- | --- |
| Scan a recognized code | Record a new event, even for a repeated, fixed or dynamic code. An unsaved scan starts as `UNHANDLED`. |
| Scan an exact saved payload | Record a `SAVED` event for the existing payee. Preserve the saved entry. |
| Save an eligible unresolved scan | Write the entry and mark the event `SAVED` in one transaction. |
| Save a previously dismissed QR from Recent scans | Add the QR to Saved and keep the original dismissal in history. |
| Dismiss an unresolved scan | Mark it `DISMISSED` and keep it in history. Closing the sheet alone leaves it unresolved. |

Unresolved scans stay in Recent scans and the Saved review pill across launches without opening the sheet automatically. Returning from a [bank app](bank-apps.md) tells QRNow to clean up its temporary image. It gives no payment result.

## Contact links

Resolve linked lookup keys in one asynchronous batch. Results keep input order and a missing contact leaves a null slot. TypeScript validates the full desired link set before requesting removal of stale IDs. Android limits those deletions to the QRNow account. An invalid batch must never be treated as an empty one.

Store the Android Contacts `LOOKUP_KEY`. A row ID can change after a merge. Resolve names on load and resume. Fall back to the cached or manual name when access fails.

Edit payee stages contact and label changes until Save. Selecting a contact clears the local override. The field shows the contact name as a placeholder. Store an explicit override in `payee_name_overrides` separately from the cached contact and original manual name. When unlinked, prefill the override or original manual name. An existing contact link on another payee blocks manual reassignment. Contact refresh can still reconcile merged Android contacts.

Request read access for linking and write access separately for optional Contacts sync. Denying write access must leave the local link usable. Sync only linked payees. Unlinking must preserve the original contact and manual name. Test both cold and warm launches through a contact link.
