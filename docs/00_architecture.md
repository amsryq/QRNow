# Architecture

QRNow separates pure UI primitives, domain rules, platform adapters, and React state hooks so business logic stays testable in Bun and UI components remain domain-free.

## Layers (`src/`)

- **`src/theme/`** — Design tokens (`tokens.ts`), English/BM localization catalog (`copy.tsx`), and bundled icon map (`icons.ts`).
- **`src/domain/`** — Pure business types and rules (`library.ts`, `banks.ts`, `duitnow/`). Zero React, React Native, or network imports.
- **`src/storage/`** — SQLCipher database contract and queries (`libraryDatabase.ts`) for payees, saved QR entries, scan events and settings.
- **`src/platform/`** — External I/O and native boundaries (`qrPlatform.tsx`, `directory.ts`, `tools.ts`). UI components and state hooks consume `QRPlatform` and `DirectoryService` rather than calling `tools`, `Linking`, or `fetch` directly.
- **`src/state/`** — React controllers for SQLCipher state, scan history, payees and typed sheet state (`useLibrary.ts`, `useSearch.ts`, `useSheet.ts`).
- **`src/ui/primitives/`** — Domain-free UI building blocks (`kit.tsx`, `Collection.tsx`, `IconStrip.tsx`, `BottomSheet.tsx`, `StatusNotice.tsx`). `BottomSheet.tsx` wraps `@lodev09/react-native-true-sheet` so the native sheet owns dragging, scrolling, backdrop and dismissal. Never reference `Entry`, hardcoded prose, hex colors, or `Platform`/tab branches here.
- **`src/ui/presenters/`** — Pure mappers from `Entry` to primitive row/tile props (`entry.ts`).
- **`src/ui/screens/` & `src/ui/sheets/`** — Screen layouts (`LibraryScreen.tsx`) and modal sheet views (`AppSheet.tsx`, `EntrySheet.tsx`, `Editor.tsx`, `Preview.tsx`).

## Runtime and test boundaries

- Keep domain logic, presenters and state runnable in Bun. Import UI types with `import type`. The directory parser lives in `src/platform/directoryResponse.ts` independently of network calls.
- Metro transforms SVG icons into React components. Bank artwork is keyed in the domain and resolved to bundled images by the theme layer.
- React Navigation owns the Saved and Discover tabs behind a floating Material 3 pill bar, with the Add QR action as a squircle FAB beside it. TrueSheet presents every sheet and handles Android Back while one is open. Keep native calls behind `QRPlatform`.
- Gradle generates the QRTools TurboModule interface from `src/platform/NativeQRTools.ts`. The host and module live in `android/app/src/main/java/dev/amsryq/qrnow/`. Kotlin helpers retain their original package for WorkManager compatibility. Preview IDs refer to private cached files and are released when superseded or unmounted.
- Android obtains a random SQLCipher key from `LibraryKeyProvider`. The provider wraps it with an Android Keystore AES-GCM key and stores the wrapped key in `noBackupFilesDir`; it removes the pre-release JSON file and alias without migration. A failed key or database open blocks library writes.
- Contact linking uses `ContactsContract` lookup keys. READ and WRITE Contacts permissions are separate; cached or manual payee names remain usable if live lookup or Contacts sync is unavailable.
- Android is the only supported target. The iOS project and Swift stub remain on the legacy stack.
