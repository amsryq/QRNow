# QRNow Device & Build Troubleshooting

Consult only when a specific blocker below occurs.

## Device selection

Use `bun run android:dev doctor` to inspect the configuration. Select a connected device explicitly with `bun run android:dev deploy --bundled --serial <serial>`. Preserve app data during updates.

## Android Emulator & Maestro

Use a disposable emulator with the [seeded fixture](emulator-recipes.md). Maestro needs exclusive access to Android UI automation. If another session owns it, wait for that session to finish. Reuse Medium_Phone_API_35. Do not create another emulator.

## Android builds

Use `bun run android:dev build --abi x86_64` for a single emulator ABI. Gradle and Ninja track native changes. Regenerate Nitro bindings after editing a spec with `bunx nitro-ui prepare`.
