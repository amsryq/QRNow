# Architecture

QRNow separates pure domain policy, storage and platform adapters, Bun-runnable application state, pure UI primitives, and React views behind narrow typed ports so business rules stay testable in Bun and UI modules remain free of native/storage details.

## Layers (`src/`)

- **`src/domain/`** — Pure domain entities (`model.ts`), DuitNow TLV/eligibility facade (`duitnow/index.ts`, `reader.ts`, `inspection.ts`, `eligibility.ts`), bank catalog (`banks.ts`), library query/filter rules (`library.ts`), and inward capability ports (`ports.ts`). Zero React, React Native, SQLite, or network imports.
- **`src/storage/`** — SQLite repository (`sqliteLibraryRepository.ts`) written against an injected `SqlConnection` seam (`sqlExecutor.ts`), plus the production SQLCipher adapter (`opSqliteConnection.ts`) for payees, saved QR entries, bookmarked listings, scan events, and settings.
- **`src/platform/`** — External I/O and Android native boundaries: React Native Codegen spec (`NativeQRTools.ts`), typed Android adapters (`androidAdapters.ts` bridging permissions, QR capture/rendering, bank handoff, Contacts/Connected Apps, and system state to `AppAdapters`), and `sedekah.je` directory client (`directory.ts`, `directoryResponse.ts`).
- **`src/app/`** — Pure orchestration engine (`libraryEngine.ts`), sheet state machine (`sheetState.ts`), search state hooks (`search.ts`), async QR preview lifecycle (`useRenderedQr.ts`), and thin React context slice hooks (`AppProvider.tsx`).
- **`src/theme/`** — Design tokens (`tokens.ts`), theme context (`ThemeProvider.tsx`), typed English/BM catalog and exhaustive notice resolver (`messages.ts`), localization provider (`Localization.tsx`), and bundled icon maps (`icons.ts`, `bankIcons.ts`).
- **`src/ui/`** — Pure view-model presenters (`presenters/libraryView.ts`), domain-free UI primitives (`primitives/kit.tsx`, `Collection.tsx`, `IconStrip.tsx`, `BottomSheet.tsx`, `TextField.tsx`, `StatusNotice.tsx`), screen layouts (`screens/LibraryScreen.tsx`, `SettingsScreen.tsx`), and focused modal sheet views (`sheets/AppSheet.tsx`, `QrSheet.tsx`, `ScanReviewSheet.tsx`, `ListingSheet.tsx`, `QrSummary.tsx`, `Editor.tsx`, `Preview.tsx`, `PayeeSheet.tsx`, `RecentScans.tsx`).
- **`src/App.tsx` & `src/AndroidApp.tsx`** — `App` accepts an injected `AppAdapters` bundle for clean testability; `AndroidApp` (registered by `index.js`) binds the live `NativeQRTools` and SQLCipher adapters at the edge.

## Runtime and test boundaries

- Domain logic (`src/domain/`), presenters (`src/ui/presenters/`), SQLite repository (`src/storage/sqliteLibraryRepository.ts` with `bun:sqlite`), sheet state (`src/app/sheetState.ts`), and application engine (`src/app/libraryEngine.ts`) all run directly in Bun without React Native or Jest mocks. The directory parser lives in `src/platform/directoryResponse.ts` independently of network calls.
- Metro transforms SVG icons into React components. Bank artwork is keyed in the domain (`BankId`) and resolved to bundled images by the theme layer (`bankIcons.ts`).
- React Navigation owns the Saved and Charity tabs (internal route `Discover`) behind a floating Material 3 pill bar, with the Add QR action as a squircle FAB beside it. `BottomSheet.tsx` wraps `@lodev09/react-native-true-sheet` so the native sheet owns dragging, scrolling, backdrop, and dismissal. Keep native calls behind `AppAdapters`.
- Gradle generates the QRTools TurboModule interface from `src/platform/NativeQRTools.ts`. The host and module live in `android/app/src/main/java/dev/amsryq/qrnow/`. Kotlin helpers retain their original package for WorkManager compatibility. Preview IDs refer to private cached files and are released via `RenderedQr.release()` when superseded or unmounted.
- Android obtains a random SQLCipher key from `LibraryKeyProvider`. The provider wraps it with an Android Keystore AES-GCM key and stores the wrapped key in `noBackupFilesDir`; it removes the pre-release JSON file and alias without migration. A failed key or database open blocks library writes.
- React Native owns the photo grid and contact search sheets. Request access when the user chooses a source. Keep the editor mounted while choosing a contact so cancellation preserves unsaved changes. Only send the selected image to ZXing for decoding.
- Contact linking uses `ContactsContract` lookup keys. A contact row ID can change when Android merges contacts, so never persist it as a lookup key. Cached or manual payee names remain usable if live lookup or Contacts sync is unavailable.
- Android is the only supported target. The iOS project and Swift stub remain on the legacy stack.
