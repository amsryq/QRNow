# QRNow Emulator Capture, Seeding & Motion Recipes

Consult when saving ad-hoc full-res PNG artifacts, resetting or seeding a disposable emulator with synthetic QRs, or verifying animation timing and easing.

## 1. Ad-hoc full-res PNG screenshots (`build/<feature>-preview/`)

`build/` is gitignored. Use `build/<feature>-preview/` for PR screenshots or UI states not covered by Maestro flows.

- **With T3 `device_open` (`agent-device`):** Save directly through the bound `agent-device` screenshot command into `build/<feature>-preview/<name>.png`.
- **With `android` MCP (no T3 device tools, or WSA):** MCP `screenshot` only returns downscaled inline base64 (fine for inspection, not PR artifacts). Capture full-resolution PNGs via `cmd /c` so PowerShell's text pipeline and MSYS/fastsh path or binary translation do not corrupt the PNG stream:
  ```powershell
  New-Item -ItemType Directory -Force build/<feature>-preview | Out-Null
  cmd /c "adb -s <serial> exec-out screencap -p > build\<feature>-preview\<name>.png"
  ```
  Wait for modal/sheet transitions to settle (~600ms or an expected `ui_find_element` match) before capturing.

## 2. Reset & seed a synthetic test library (disposable emulator only)

QRNow encrypts its SQLCipher database with an Android Keystore-wrapped key, so seeding goes through photo import rather than pushing a database file. Never clear data on WSA or personal devices.

### Reset app state (disposable emulator only)

```powershell
adb -s <serial> shell pm clear dev.amsryq.qrnow
# Optional (API 33+): pre-grant photo access to skip the runtime permission prompt during seeding
adb -s <serial> shell pm grant dev.amsryq.qrnow android.permission.READ_MEDIA_IMAGES
```

### Seed synthetic QRs (including a multi-QR payee for Maestro)

Maestro's `payees`, `qr-details`, and `sharing` flows expect an English library containing a `multi-qr-payee` row (one payee with 2+ reusable QRs).

1. Render 2+ eligible static payloads from [tests/fixtures/qr-cases.json](../../../../tests/fixtures/qr-cases.json) — for example `personal` and `merchant-reference` (both have `qrName: "TEST ONLY"` and no fixed amount; optionally add `merchant-embedded-crc-marker` for a second payee) — into PNG files locally under `build/seed-qrs/`.
2. Push the PNGs to the emulator and register them with MediaStore (run from PowerShell or prefix `MSYS_NO_PATHCONV=1` in Git Bash/MSYS so `/sdcard/...` is not rewritten):
   ```powershell
   adb -s <serial> shell mkdir -p /sdcard/Pictures/QRNow-Test
   adb -s <serial> push build/seed-qrs/. /sdcard/Pictures/QRNow-Test/
   adb -s <serial> shell content call --uri content://media/ --method scan_file --arg /sdcard/Pictures/QRNow-Test
   ```
   (On older API < 30 emulators where `content call` is unsupported, broadcast `am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/QRNow-Test/<file>.png` per file.)
3. In QRNow, import each synthetic PNG via **Add QR -> Choose photo -> Save to library**.
4. Saving two scans creates two separate `TEST ONLY` payees by default. To create a `multi-qr-payee` row, open the second saved QR -> **Edit details**, select the first `TEST ONLY` payee from the payee name suggestions, and tap **Save changes**.

## 3. Animation timing & easing verification (motion clips + frame sampling)

Static screenshots cannot verify animation curves, scale/fade synchronization, or dropped frames. Capture a short (3–5s) clip and sample frames locally with `ffmpeg`:

1. **Record the transition:**
   - **With T3 `device_open` (`agent-device`):** Use the bound `agent-device` recording command and save to `build/<feature>-preview/<name>.mp4`.
   - **With `android` MCP:** Call `screen_record_start` (`duration: 5`, `serial: "<serial>"`), trigger the UI transition, then call `screen_record_stop` (`pullToHost: true`, `localPath: "build/<feature>-preview/<name>.mp4"`, `serial: "<serial>"`).
   - **Direct `adb` fallback (when neither T3 `device_open` nor MCP recording is used):**
     ```powershell
     adb -s <serial> shell screenrecord --time-limit 5 /data/local/tmp/<name>.mp4
     adb -s <serial> pull /data/local/tmp/<name>.mp4 build/<feature>-preview/<name>.mp4
     ```
2. **Sample frames or build a contact strip with `ffmpeg`:**
   ```powershell
   New-Item -ItemType Directory -Force build/<feature>-preview/frames | Out-Null
   # Individual frames at 15 fps for start/mid/end inspection
   ffmpeg -y -i build/<feature>-preview/<name>.mp4 -vf fps=15 build/<feature>-preview/frames/f-%03d.png
   # Single-image contact strip (adjust fps/tile to fit clip length)
   ffmpeg -y -i build/<feature>-preview/<name>.mp4 -vf "fps=10,scale=270:-1,tile=6x3" build/<feature>-preview/<name>-strip.png
   ```
