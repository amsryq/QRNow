# React Native Android architecture and release gates

Updated 15 December 2026

QRNow now uses React Native 0.89.0 with React 19.3.0. Android is the supported target; the legacy iOS project and Swift stub are deferred. This document records the current storage and native boundaries plus the release checks still required. It is not a migration recipe or a claim that device checks have passed.

## Android host

The application ID remains `dev.amsryq.qrnow`. Keep the signing identity, minimum API 26, visibility for the declared bank packages, single-task launch behavior, `${applicationId}.images` provider and fully qualified WorkManager class names stable. React Native Codegen generates the `QRTools` TurboModule from `src/platform/NativeQRTools.ts`; never edit generated files. Kotlin host and module code belongs under `dev.amsryq.qrnow`. Existing gallery and image cleanup helpers retain their package and worker names.

## Local storage

`src/storage/libraryDatabase.ts` owns the SQLCipher schema and transactions for payees, saved QR entries, scan history and settings. `src/state/useLibrary.ts` opens it only after native key provisioning and blocks writes until the database has opened successfully.

Android creates a random 256-bit SQLCipher key, wraps it with an AES-GCM key in Android Keystore, and stores the wrapped key at `noBackupFilesDir/library-key.v2`. The Keystore alias is `qrnow.sqlcipher.v2`; the database is `qrnow-library-v2.sqlite`. A missing key beside an existing database, an unavailable alias or a decrypt/open error must fail closed rather than create a replacement key or overwrite records.

QRNow has not shipped, so there is no migration path from the old encrypted JSON store. On first key provisioning the app deletes `noBackupFilesDir/library.v1`, its AtomicFile backup and Keystore alias `qrnow.library.v1`; it does not read or convert that data. The wrapped SQLCipher key and database remain local and outside backup/restore.

Every valid camera or photo scan writes a distinct `scan_history` event, including repeated payloads and fixed or dynamic codes. A duplicate of a saved payload gets status `SAVED` and points to the existing payee. Other new events start `UNHANDLED`; save changes the event and creates the library entry transactionally, while dismiss sets `DISMISSED`. History is paged and retains resolved events. An unresolved event remains eligible for a prompt after a later app open.

## Contacts and external links

Payees keep a manual name, optional Contacts `LOOKUP_KEY` and cached display name. The app requests READ_CONTACTS when the user links a contact and resolves current names by lookup key on load and resume. If permission or the provider is unavailable, use the cached or manual name. Unlinking clears the lookup key while retaining the manual name.

WRITE_CONTACTS is requested separately for syncing the user's linked payees to Android Contacts. If denied, local linking and cached display remain available; QRNow skips that sync. The native `ConnectedApps` bridge receives only linked payee IDs, lookup keys and display names. `MainActivity` captures validated contact deep links on cold and warm launches; JavaScript consumes the payee ID on startup and app resume.

## Verification before release

Run the checks listed in [Android status](05_phase_1.md) from a clean checkout, including Codegen, TypeScript, unit and instrumented Android checks, and debug and release builds. Verify the merged release manifest and signing configuration. The commands are gates to run; this document records no results.

On disposable devices, confirm that a wrapped key stays stable across restarts, legacy files and aliases are removed, a missing/corrupt key or database does not trigger writes, and reinstall/backup behavior matches the no-migration policy. Exercise READ and WRITE permission grants and denials separately, contact rename/deletion, cached-name fallback, link/unlink, and validated cold/warm contact intents.

Check camera and photo cancellation, repeated scans and duplicate history statuses, sequential handling of multiple unhandled events, fixed/dynamic dismissal, corrupted database behavior, SQLCipher recovery policy, sheet dismissal, and external activity return. Preserve the bank review stop: verify recipient and amount in each bank app under test and back out without authorizing payment. Exercise Gallery and shared-image cleanup without deleting unrelated media.
