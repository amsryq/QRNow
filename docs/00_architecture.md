# Architecture

QRNow separates pure UI primitives, domain rules, platform adapters, and React state hooks so business logic stays testable in Bun and UI components remain domain-free.

## Layers (`src/`)

- **`src/theme/`** — Design tokens (`tokens.ts`), English/BM localization catalog (`copy.tsx`), and bundled icon map (`icons.ts`).
- **`src/domain/`** — Pure business types and rules (`library.ts`, `banks.ts`, `duitnow/`). Zero React, Nitro, or network imports.
- **`src/platform/`** — External I/O and native boundaries (`qrPlatform.tsx`, `directory.ts`, `tools.ts`). UI components and state hooks consume `QRPlatform` and `DirectoryService` rather than calling `tools`, `Linking`, or `fetch` directly.
- **`src/state/`** — React controllers and typed sheet state (`useLibrary.ts`, `useSearch.ts`, `useSheet.ts`).
- **`src/ui/primitives/`** — Domain-free UI building blocks (`kit.tsx`, `Collection.tsx`, `IconStrip.tsx`, `BottomSheet.tsx`, `sheetPhysics.ts`, `StatusNotice.tsx`). Never reference `Entry`, hardcoded prose, hex colors, or `Platform`/tab branches here.
- **`src/ui/presenters/`** — Pure mappers from `Entry` to primitive row/tile props (`entry.ts`).
- **`src/ui/screens/` & `src/ui/sheets/`** — Screen layouts (`LibraryScreen.tsx`) and modal sheet views (`AppSheet.tsx`, `EntrySheet.tsx`, `Editor.tsx`, `Preview.tsx`).

## Runtime & Test Boundaries

- **Bun unit tests vs. Hermes**: `src/domain/`, `src/ui/presenters/`, `src/state/`, and `src/ui/primitives/sheetPhysics.ts` must not runtime-import `nitro-ui-renderer` or `nitro-core` (use `import type` for UI types), otherwise `bun test` fails outside Hermes.
- **Native projects**: `ios/` and `android/` are user-owned; local Nitro modules live in `Modules/`. Never edit generated files in `.nitro/` or `nitrogen/generated/`.
- **Android image visibility**: `Glyph` (`src/ui/primitives/kit.tsx`) eagerly decodes local vector icons, and `BottomSheet` measures its resting layout before off-screen translation so Android does not drop images during sheet transforms.
- **Platform status**: Focus on Android. iOS (`ios/` and `Modules/QRTools/ios/`) is unimplemented and deferred until later in the project.
