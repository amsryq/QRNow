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

## 2. Use a synthetic library on a disposable emulator

Run `bun run test:maestro --device <serial> --deploy --capture` for a fresh fixture journey. The debug fixture uses `dev.amsryq.qrnow` and seeds the multi-QR payee from [MaestroApp](../../../../tests/MaestroApp.tsx). Use a dedicated emulator without a regular install. The runner resets only builds marked with the `-maestro` version suffix.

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
