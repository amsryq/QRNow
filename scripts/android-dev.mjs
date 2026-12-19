import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  closeSync,
  createReadStream,
  existsSync,
  mkdirSync,
  openSync,
  statSync,
} from "node:fs";
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { createConnection, createServer as createNetServer } from "node:net";
import { basename, join, resolve } from "node:path";
import { inflateRawSync } from "node:zlib";

const repoRoot = resolve(import.meta.dirname, "..");
const androidDir = join(repoRoot, "android");
const apkPath = join(
  androidDir,
  "app",
  "build",
  "outputs",
  "apk",
  "debug",
  "app-debug.apk",
);
const releaseApkPath = join(
  androidDir,
  "app",
  "build",
  "outputs",
  "apk",
  "release",
  "app-release.apk",
);
const tailnetStageDir = join(repoRoot, "dist", "tailnet-apk");
const tailnetServeStateFile = join(androidDir, "build", "tmp", "tailnet-serve.json");
const nativeHashFile = join(androidDir, "app", "build", ".qrnow-native-hash");
const mergedLibsRoot = join(
  androidDir,
  "app",
  "build",
  "intermediates",
  "merged_native_libs",
  "debug",
  "mergeDebugNativeLibs",
  "out",
  "lib",
);
const MAIN_APP_DESCRIPTOR = Buffer.from("Ldev/amsryq/qrnow/MainApplication;");
const WSA_SERIAL = "127.0.0.1:58526";

const GRADLE_NOISE = [
  /^WARNING: The option setting 'android\.(builtInKotlin|newDsl)=false'/,
  /^The current default is 'true'\.$/,
  /^It will be removed in version 10\.0/,
  /^WARNING: API '(applicationVariants|testVariants|unitTestVariants)' is obsolete/,
  /^The legacy variant API is disabled by default/,
  /^\s*android\.newDsl=false$/,
  /^to this project's gradle\.properties file\.$/,
  /^For more information, see https?:\/\/developer\.android\.com\/build\/r\/new-dsl/,
  /^To determine what is calling (application|test|unitTest)Variants/,
  /^w: Deprecated 'org\.jetbrains\.kotlin\.android' plugin usage/,
  /^The 'org\.jetbrains\.kotlin\.android' plugin in project/,
  /^Solution: Remove both `android\.builtInKotlin=true`/,
  /^See https:\/\/kotl\.in\/gradle\/agp-built-in-kotlin/,
  /^Deprecated Gradle features were used in this build/,
  /^You can use '--warning-mode all'/,
  /^For more on this, please refer to https:\/\/docs\.gradle\.org/,
];

function stripGradleNoise(text) {
  return text
    .split(/\r?\n/)
    .filter((line) => !GRADLE_NOISE.some((re) => re.test(line)))
    .join("\n")
    .replaceAll(/\n{3,}/g, "\n\n")
    .trim();
}

function parseCli(argv) {
  const command = argv[0];
  const flags = {
    abi: undefined,
    serial: undefined,
    full: false,
    bundled: false,
    noBuild: false,
    launch: false,
    test: false,
    serve: false,
    release: false,
    stop: false,
    apk: undefined,
    path: "/qrnow-dev",
    port: undefined,
    help: false,
  };
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      flags.help = true;
    } else if (arg === "--full") {
      flags.full = true;
    } else if (arg === "--bundled") {
      flags.bundled = true;
    } else if (arg === "--no-build") {
      flags.noBuild = true;
    } else if (arg === "--launch") {
      flags.launch = true;
    } else if (arg === "--test") {
      flags.test = true;
    } else if (arg === "--serve" || arg === "--tailnet") {
      flags.serve = true;
    } else if (arg === "--release") {
      flags.release = true;
    } else if (arg === "--stop") {
      flags.stop = true;
    } else if (arg === "--abi" && argv[i + 1]) {
      flags.abi = argv[++i];
    } else if (arg.startsWith("--abi=")) {
      flags.abi = arg.slice(6);
    } else if ((arg === "--serial" || arg === "-s") && argv[i + 1]) {
      flags.serial = argv[++i];
    } else if (arg.startsWith("--serial=")) {
      flags.serial = arg.slice(9);
    } else if (arg === "--apk" && argv[i + 1]) {
      flags.apk = argv[++i];
    } else if (arg.startsWith("--apk=")) {
      flags.apk = arg.slice(6);
    } else if (arg === "--path" && argv[i + 1]) {
      flags.path = argv[++i];
    } else if (arg.startsWith("--path=")) {
      flags.path = arg.slice(7);
    } else if (arg === "--port" && argv[i + 1]) {
      flags.port = Number.parseInt(argv[++i], 10);
    } else if (arg.startsWith("--port=")) {
      flags.port = Number.parseInt(arg.slice(7), 10);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return { command, flags };
}

function printHelp() {
  process.stdout.write(
    [
      "Usage: bun run android:dev <command> [options]",
      "",
      "Commands:",
      "  doctor [--serial <id>]               Show devices, Metro, reverse port, APK and build mode.",
      "  build  [--abi <abi>] [--serial <id>] [--full] [--bundled] [--serve] [--path </p>] [--test]",
      "                                       Fast Kotlin-only debug build when native inputs unchanged,",
      "                                       full single-ABI CMake build when needed, plus DEX sanity check.",
      "  deploy [--serial <id>] [--abi <abi>] [--no-build] [--full] [--bundled] [--serve] [--launch]",
      "                                       Build (unless --no-build), install -r (preserves data),",
      "                                       ensure adb reverse tcp:8081, check Metro.",
      "  serve  [--release | --apk <file>] [--path </qrnow-dev>] [--port <n>] [--stop]",
      "                                       Serve the built APK on Tailscale tailnet and print its URL.",
      "  wsa-wake                             Wake WSA, adb connect 127.0.0.1:58526, reverse 8081.",
      "  wsa-focus                            Bring QRNow WSA window to foreground for ui_dump.",
      "",
    ].join("\n"),
  );
}

function runCmd(cmd, args, options = {}) {
  const started = Date.now();
  return new Promise((resolveRun) => {
    let settled = false;
    let exitDrainTimer;
    const child = spawn(cmd, args, {
      cwd: options.cwd ?? repoRoot,
      env: { ...process.env, ...options.env },
      shell: options.shell ?? process.platform === "win32",
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    const finish = (result) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer) {
        clearTimeout(timer);
      }
      if (exitDrainTimer) {
        clearTimeout(exitDrainTimer);
      }
      child.stdout?.destroy();
      child.stderr?.destroy();
      resolveRun(result);
    };
    const timer = options.timeoutMs
      ? setTimeout(() => {
          child.kill();
          finish({
            code: 124,
            ms: Date.now() - started,
            stdout,
            stderr: `Timed out after ${options.timeoutMs}ms`,
            timedOut: true,
          });
        }, options.timeoutMs)
      : undefined;
    child.once("error", (error) => {
      finish({
        code: 1,
        ms: Date.now() - started,
        stdout,
        stderr: String(error.message ?? error),
      });
    });
    // On Windows, background Gradle daemons inherit pipe handles, so 'close'
    // would wait forever after gradlew.bat exits. Settle shortly after 'exit'.
    child.once("exit", (code) => {
      exitDrainTimer = setTimeout(() => {
        finish({
          code: code ?? 1,
          ms: Date.now() - started,
          stdout,
          stderr,
        });
      }, 100);
    });
    child.once("close", (code) => {
      finish({
        code: code ?? 1,
        ms: Date.now() - started,
        stdout,
        stderr,
      });
    });
  });
}

async function listAdbDevices() {
  const res = await runCmd("adb", ["devices", "-l"], {
    shell: false,
    timeoutMs: 4000,
  });
  if (res.code !== 0) {
    return [];
  }
  const devices = [];
  for (const rawLine of res.stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("List of devices") || line.startsWith("*")) {
      continue;
    }
    const parts = line.split(/\s+/);
    const serial = parts[0];
    const state = parts[1];
    if (!serial || !state) {
      continue;
    }
    const modelMatch = line.match(/model:(\S+)/);
    devices.push({
      serial,
      state,
      model: modelMatch ? modelMatch[1] : "unknown",
    });
  }
  return devices;
}

async function getDeviceAbi(serial) {
  const res = await runCmd(
    "adb",
    ["-s", serial, "shell", "getprop", "ro.product.cpu.abi"],
    { shell: false, timeoutMs: 3000 },
  );
  const abi = res.stdout.trim();
  return res.code === 0 && abi ? abi : undefined;
}

async function checkMetro() {
  try {
    const response = await fetch("http://127.0.0.1:8081/status", {
      signal: AbortSignal.timeout(1500),
    });
    const text = (await response.text()).trim();
    return response.ok && text.includes("packager-status:running");
  } catch {
    return false;
  }
}

async function listNativeFiles(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  const entries = await readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await listNativeFiles(full)));
    } else if (
      entry.name === "CMakeLists.txt" ||
      /\.(c|cc|cpp|cxx|h|hpp)$/.test(entry.name)
    ) {
      results.push(full);
    }
  }
  return results;
}

async function computeNativeHash(abi) {
  const hash = createHash("sha256");
  hash.update(`abi:${abi}\n`);
  const pkgPath = join(repoRoot, "package.json");
  if (existsSync(pkgPath)) {
    const pkg = JSON.parse(await readFile(pkgPath, "utf8"));
    hash.update(
      `pkg:${JSON.stringify({
        dependencies: pkg.dependencies,
        codegenConfig: pkg.codegenConfig,
        opSqlite: pkg["op-sqlite"],
        patchedDependencies: pkg.patchedDependencies,
      })}\n`,
    );
  }
  const fixedInputs = [
    join(repoRoot, "bun.lock"),
    join(repoRoot, "src", "platform", "NativeQRTools.ts"),
    join(androidDir, "gradle.properties"),
    join(androidDir, "settings.gradle"),
    join(androidDir, "build.gradle"),
    join(androidDir, "app", "build.gradle.kts"),
  ];
  const cxxFiles = (
    await listNativeFiles(join(androidDir, "app", "src"))
  ).sort();
  for (const file of [...fixedInputs, ...cxxFiles]) {
    if (!existsSync(file)) {
      continue;
    }
    hash.update(`file:${file}\n`);
    hash.update(await readFile(file));
    hash.update("\n");
  }
  return hash.digest("hex");
}

function hasBuiltNativeForAbi(abi) {
  return existsSync(join(mergedLibsRoot, abi, "libappmodules.so"));
}

async function canSkipNativeBuild(abi) {
  if (!hasBuiltNativeForAbi(abi) || !existsSync(nativeHashFile)) {
    return { skip: false, hash: await computeNativeHash(abi) };
  }
  const [currentHash, savedHash] = await Promise.all([
    computeNativeHash(abi),
    readFile(nativeHashFile, "utf8").then((text) => text.trim()),
  ]);
  return { skip: currentHash === savedHash, hash: currentHash };
}

async function findMainApplicationDex(filePath) {
  if (!existsSync(filePath)) {
    return { exists: false, dexes: [] };
  }
  const buf = await readFile(filePath);
  const minEocd = Math.max(0, buf.length - 65_557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minEocd; i--) {
    if (buf.readUInt32LE(i) === 0x06_05_4b_50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    return { exists: true, dexes: [] };
  }
  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  let offset = buf.readUInt32LE(eocdOffset + 16);
  const matchingDexes = [];

  for (let i = 0; i < totalEntries; i++) {
    if (buf.readUInt32LE(offset) !== 0x02_01_4b_50) {
      break;
    }
    const method = buf.readUInt16LE(offset + 10);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localHeaderOffset = buf.readUInt32LE(offset + 42);
    const name = buf.toString("utf8", offset + 46, offset + 46 + nameLen);
    offset += 46 + nameLen + extraLen + commentLen;

    if (!name.endsWith(".dex") || name.includes("/")) {
      continue;
    }
    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = buf.subarray(dataStart, dataStart + compressedSize);
    const content =
      method === 0
        ? rawSlice
        : method === 8
          ? inflateRawSync(rawSlice)
          : undefined;
    if (content && content.includes(MAIN_APP_DESCRIPTOR)) {
      matchingDexes.push(name);
    }
  }
  return { exists: true, dexes: matchingDexes };
}

async function resolveTargetDevice(requestedSerial) {
  const devices = await listAdbDevices();
  const online = devices.filter((d) => d.state === "device");

  if (requestedSerial) {
    const match = online.find((d) => d.serial === requestedSerial);
    if (match) {
      return match;
    }
    if (requestedSerial === WSA_SERIAL) {
      await wakeWsa();
      const refreshed = (await listAdbDevices()).find(
        (d) => d.serial === WSA_SERIAL && d.state === "device",
      );
      if (refreshed) {
        return refreshed;
      }
    }
    const summary = devices.length
      ? devices.map((d) => `${d.serial} (${d.state})`).join(", ")
      : "none";
    throw new Error(
      `Device '${requestedSerial}' is not online. Connected: ${summary}`,
    );
  }

  if (online.length === 1) {
    return online[0];
  }
  if (online.length === 0) {
    throw new Error(
      "No online Android device found. Start an emulator or run 'bun run android:dev wsa-wake'.",
    );
  }
  throw new Error(
    `Multiple devices attached (${online.map((d) => `${d.serial} [${d.model}]`).join(", ")}). Pass --serial <id>.`,
  );
}

async function runGradleBuild({ abi, skipNative, runTests, bundled }) {
  const started = Date.now();
  const isWin = process.platform === "win32";
  const gradlewPath = join(androidDir, isWin ? "gradlew.bat" : "gradlew");
  const tasks = [":app:assembleDebug"];
  if (runTests) {
    tasks.push(":app:testDebugUnitTest");
  }
  const gradleArgs = [
    ...tasks,
    `-PreactNativeArchitectures=${abi}`,
    "--console=plain",
  ];
  if (skipNative) {
    gradleArgs.push("-Pqrnow.skipNative=true");
  }
  if (bundled) {
    gradleArgs.push("-Pqrnow.bundleDebug=true");
  }
  const env = process.env.CMAKE_BUILD_PARALLEL_LEVEL
    ? process.env
    : { ...process.env, CMAKE_BUILD_PARALLEL_LEVEL: "4" };

  // Redirect Gradle output to a file so a spawned Windows Gradle daemon never
  // inherits pipe handles and stalls `bun run`.
  const logDir = join(androidDir, "build", "tmp");
  mkdirSync(logDir, { recursive: true });
  const logFile = join(logDir, `qrnow-build-${process.pid}.log`);
  const fd = openSync(logFile, "w");
  const code = await new Promise((resolveCode) => {
    const child = spawn(
      isWin ? (process.env.ComSpec ?? "cmd.exe") : gradlewPath,
      isWin ? ["/c", gradlewPath, ...gradleArgs] : gradleArgs,
      {
        cwd: androidDir,
        env,
        shell: false,
        windowsHide: true,
        stdio: ["ignore", fd, fd],
      },
    );
    child.once("error", () => resolveCode(1));
    child.once("exit", (exitCode) => resolveCode(exitCode ?? 1));
  });
  closeSync(fd);
  const stdout = await readFile(logFile, "utf8").catch(() => "");
  return { code, ms: Date.now() - started, stdout, stderr: "" };
}

async function cmdBuild(flags) {
  let abi = flags.abi;
  if (!abi && flags.serial) {
    abi = await getDeviceAbi(flags.serial);
  }
  if (!abi) {
    const online = (await listAdbDevices()).filter((d) => d.state === "device");
    if (online.length === 1) {
      abi = await getDeviceAbi(online[0].serial);
    }
  }
  abi ??= "x86_64";

  const nativeCheck = flags.full
    ? { skip: false, hash: await computeNativeHash(abi) }
    : await canSkipNativeBuild(abi);
  const mode = nativeCheck.skip ? "fast-kotlin" : "full-native";

  let res = await runGradleBuild({
    abi,
    skipNative: nativeCheck.skip,
    runTests: flags.test,
    bundled: flags.bundled,
  });
  if (res.code !== 0) {
    const cleanErr = stripGradleNoise(`${res.stdout}\n${res.stderr}`);
    const tail = cleanErr.split(/\r?\n/).slice(-45).join("\n");
    process.stderr.write(`BUILD FAILED (${mode}, ${abi})\n${tail}\n`);
    process.exit(res.code);
  }

  let dexCheck = await findMainApplicationDex(apkPath);
  if (dexCheck.dexes.length === 0) {
    process.stdout.write(
      "WARN MainApplication missing from APK DEX; clearing dex intermediates and re-dexing...\n",
    );
    await Promise.all([
      rm(
        join(
          androidDir,
          "app",
          "build",
          "intermediates",
          "project_dex_archive",
          "debug",
          "dexBuilderDebug",
        ),
        { recursive: true, force: true },
      ),
      rm(
        join(
          androidDir,
          "app",
          "build",
          "intermediates",
          "dex",
          "debug",
          "mergeProjectDexDebug",
        ),
        { recursive: true, force: true },
      ),
    ]);
    res = await runGradleBuild({
      abi,
      skipNative: true,
      runTests: false,
      bundled: flags.bundled,
    });
    if (res.code !== 0) {
      process.stderr.write(
        `${stripGradleNoise(`${res.stdout}\n${res.stderr}`)}\n`,
      );
      process.exit(res.code);
    }
    dexCheck = await findMainApplicationDex(apkPath);
    if (dexCheck.dexes.length === 0) {
      throw new Error(
        "APK still missing dev.amsryq.qrnow.MainApplication after re-dexing.",
      );
    }
  }

  if (!nativeCheck.skip) {
    await mkdir(join(androidDir, "app", "build"), { recursive: true });
    await writeFile(nativeHashFile, `${nativeCheck.hash}\n`, "utf8");
  }

  const apkStat = await stat(apkPath);
  const sizeMb = (apkStat.size / (1024 * 1024)).toFixed(1);
  const modeLabel = flags.bundled ? `${mode}, bundled` : mode;
  process.stdout.write(
    `OK build (${modeLabel}, abi=${abi}, ${(res.ms / 1000).toFixed(1)}s, ${sizeMb}MB, dex=${dexCheck.dexes.join(",")})\n`,
  );
  if (flags.serve) {
    await cmdServe(flags);
  }
  return { abi };
}

async function ensureReverse(serial) {
  const res = await runCmd(
    "adb",
    ["-s", serial, "reverse", "tcp:8081", "tcp:8081"],
    { shell: false },
  );
  if (res.code !== 0) {
    throw new Error(
      `adb reverse failed on ${serial}: ${res.stderr.trim() || res.stdout.trim()}`,
    );
  }
}

async function cmdDeploy(flags) {
  const device = await resolveTargetDevice(flags.serial);
  const deviceAbi = flags.abi ?? (await getDeviceAbi(device.serial)) ?? "x86_64";

  if (!flags.noBuild) {
    await cmdBuild({ ...flags, abi: deviceAbi, serial: device.serial });
  } else if (!existsSync(apkPath)) {
    throw new Error(
      `No APK at ${apkPath}. Run without --no-build to build first.`,
    );
  }

  const install = await runCmd(
    "adb",
    ["-s", device.serial, "install", "-r", apkPath],
    { shell: false },
  );
  if (install.code !== 0) {
    throw new Error(
      `adb install -r failed: ${install.stderr.trim() || install.stdout.trim()}`,
    );
  }

  await ensureReverse(device.serial);
  const metroRunning = await checkMetro();

  if (flags.launch) {
    await runCmd(
      "adb",
      [
        "-s",
        device.serial,
        "shell",
        "am",
        "start",
        "-n",
        "dev.amsryq.qrnow/.MainActivity",
      ],
      { shell: false },
    );
  }

  process.stdout.write(
    `OK deploy -> ${device.serial} (${device.model}, ${deviceAbi}) | reverse:8081=ok | metro=${metroRunning ? "running" : "stopped (run 'bun start')"}\n`,
  );
  if (flags.serve && flags.noBuild) {
    await cmdServe(flags);
  }
}

async function wakeWsa() {
  if (process.platform !== "win32") {
    throw new Error("wsa-wake is only supported on Windows.");
  }
  await runCmd("pwsh", [
    "-NoProfile",
    "-Command",
    String.raw`if (Test-Path 'D:\WSA-Next\WsaClient\WsaClient.exe') { Start-Process 'D:\WSA-Next\WsaClient\WsaClient.exe' -ArgumentList '/launch wsa://com.android.settings' } else { Start-Process 'wsa://com.android.settings' }`,
  ]);

  for (let attempt = 0; attempt < 10; attempt++) {
    const conn = await runCmd("adb", ["connect", WSA_SERIAL], {
      shell: false,
      timeoutMs: 4000,
    });
    if (
      conn.code === 0 &&
      /connected to/i.test(conn.stdout) &&
      !/cannot connect/i.test(conn.stdout)
    ) {
      await ensureReverse(WSA_SERIAL);
      process.stdout.write(`OK wsa-wake (${WSA_SERIAL}, reverse:8081=ok)\n`);
      return;
    }
    await new Promise((r) => {
      setTimeout(r, 2000);
    });
  }
  throw new Error(
    `Timed out waiting for WSA at ${WSA_SERIAL}. Open WSA manually and retry.`,
  );
}

async function focusWsa() {
  if (process.platform !== "win32") {
    throw new Error("wsa-focus is only supported on Windows.");
  }
  const psScript = [
    'Add-Type @"',
    "using System; using System.Runtime.InteropServices;",
    "public class QrNowWinFocus {",
    '  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);',
    '  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);',
    '  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint cButtons, UIntPtr dwExtraInfo);',
    "}",
    '"@',
    "Add-Type -AssemblyName UIAutomationClient",
    "$root = [System.Windows.Automation.AutomationElement]::RootElement",
    "$cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ClassNameProperty, 'dev.amsryq.qrnow')",
    "$w = $root.FindFirst([System.Windows.Automation.TreeScope]::Children, $cond)",
    "if ($null -eq $w) { Write-Error 'QRNow WSA window not found. Launch dev.amsryq.qrnow first.'; exit 1 }",
    "$r = $w.Current.BoundingRectangle",
    "[QrNowWinFocus]::SetForegroundWindow([IntPtr]$w.Current.NativeWindowHandle) | Out-Null",
    "Start-Sleep -Milliseconds 150",
    "[QrNowWinFocus]::SetCursorPos([int]($r.Left + 150), [int]($r.Top + 15)) | Out-Null",
    "[QrNowWinFocus]::mouse_event(0x02, 0, 0, 0, [UIntPtr]::Zero)",
    "[QrNowWinFocus]::mouse_event(0x04, 0, 0, 0, [UIntPtr]::Zero)",
  ].join("\n");
  const res = await runCmd("pwsh", ["-NoProfile", "-Command", psScript], {
    shell: false,
  });
  if (res.code !== 0) {
    throw new Error(res.stderr.trim() || "Failed to focus QRNow WSA window.");
  }
  process.stdout.write("OK wsa-focus (QRNow window foregrounded)\n");
}

const NATIVE_GRADLE_FILES = new Set([
  "android/gradle.properties",
  "android/settings.gradle",
  "android/build.gradle",
  "android/app/build.gradle.kts",
]);

function normalizeGitStatusPath(line) {
  const raw = line.slice(3).trim();
  if (!raw) {
    return "";
  }
  const target = raw.includes(" -> ") ? raw.split(" -> ").at(-1) : raw;
  return target.replace(/^"(.*)"$/, "$1");
}

export function classifyChangedFiles(changed) {
  if (changed.length === 0) {
    return { kind: "clean", label: "clean" };
  }
  const nativeConfig = changed.some(
    (f) =>
      f === "package.json" ||
      f === "bun.lock" ||
      f === "src/platform/NativeQRTools.ts" ||
      NATIVE_GRADLE_FILES.has(f) ||
      f.endsWith("CMakeLists.txt") ||
      /\.(c|cc|cpp|cxx|h|hpp)$/.test(f),
  );
  if (nativeConfig) {
    return { kind: "native", label: "native-deps/codegen (needs full build)" };
  }
  const androidOnly = changed.some((f) => f.startsWith("android/"));
  if (androidOnly) {
    return { kind: "android", label: "kotlin/android" };
  }
  const appJs = changed.some(
    (f) =>
      f.startsWith("src/") ||
      /^(index|App|babel\.config|metro\.config)\./.test(f),
  );
  if (appJs) {
    return {
      kind: "js",
      label: "js-only (Metro Fast Refresh; no APK rebuild needed)",
    };
  }
  return { kind: "non-app", label: "non-app (no APK rebuild needed)" };
}

export function formatDoctorBuildLine({
  abi,
  skipNative,
  changeKind,
  metroRunning,
}) {
  const buildMode = skipNative
    ? "fast-kotlin (CMake skipped)"
    : "full-native (CMake runs)";
  if (changeKind === "js") {
    const jsHint = metroRunning ? "Metro Fast Refresh" : "start Metro";
    return `abi=${abi}, next=none (${jsHint}; if rebuilt: ${buildMode})`;
  }
  if (changeKind === "clean" || changeKind === "non-app") {
    return `abi=${abi}, next=none (if rebuilt: ${buildMode})`;
  }
  return `abi=${abi}, next=${buildMode}`;
}

async function classifyGitChanges() {
  const res = await runCmd("git", ["status", "--porcelain"], { shell: false });
  if (res.code !== 0) {
    return { kind: "unknown", label: "unknown" };
  }
  const changed = res.stdout
    .split(/\r?\n/)
    .map(normalizeGitStatusPath)
    .filter(Boolean);
  return classifyChangedFiles(changed);
}

async function cmdDoctor(flags) {
  const [devices, metroRunning, changeScope] = await Promise.all([
    listAdbDevices(),
    checkMetro(),
    classifyGitChanges(),
  ]);

  const enriched = await Promise.all(
    devices.map(async (d) => {
      if (d.state !== "device") {
        return `${d.serial} (${d.state})`;
      }
      const [abi, rev] = await Promise.all([
        getDeviceAbi(d.serial),
        runCmd("adb", ["-s", d.serial, "reverse", "--list"], {
          shell: false,
          timeoutMs: 3000,
        }),
      ]);
      if (!abi && rev.timedOut) {
        return `${d.serial} [${d.model}, unresponsive]`;
      }
      const has8081 = rev.code === 0 && rev.stdout.includes("tcp:8081");
      return `${d.serial} [${d.model}, ${abi ?? "unresponsive"}, reverse:8081=${has8081 ? "ok" : "missing"}]`;
    }),
  );

  const primarySerial =
    flags.serial ??
    (devices.filter((d) => d.state === "device").length === 1
      ? devices.find((d) => d.state === "device").serial
      : undefined);
  const abi =
    flags.abi ??
    (primarySerial ? await getDeviceAbi(primarySerial) : undefined) ??
    "x86_64";
  const [nativeState, dexCheck] = await Promise.all([
    canSkipNativeBuild(abi),
    findMainApplicationDex(apkPath),
  ]);

  let apkLine = "missing";
  if (dexCheck.exists) {
    const info = await stat(apkPath);
    const mb = (info.size / (1024 * 1024)).toFixed(1);
    apkLine = `${mb}MB (MainApplication=${dexCheck.dexes.length ? dexCheck.dexes.join(",") : "MISSING"})`;
  }

  process.stdout.write(
    [
      `Devices: ${enriched.length ? enriched.join(" | ") : "none"}`,
      `Metro:   ${metroRunning ? "running (127.0.0.1:8081)" : "stopped (run 'bun start')"}`,
      `APK:     ${apkLine}`,
      `Build:   ${formatDoctorBuildLine({
        abi,
        skipNative: nativeState.skip,
        changeKind: changeScope.kind,
        metroRunning,
      })}`,
      `Changes: ${changeScope.label}`,
      "",
    ].join("\n"),
  );
}

function runServeWorker(serveDir, port) {
  const logDir = join(androidDir, "build", "tmp");
  const logFile = join(logDir, "tailnet-serve.log");
  const log = (message) => {
    try {
      mkdirSync(logDir, { recursive: true });
      appendFileSync(logFile, `${new Date().toISOString()} ${message}\n`);
    } catch {
      // Logging must never take down the worker.
    }
  };

  log(`worker start pid=${process.pid} port=${port} dir=${serveDir}`);
  process.on("uncaughtException", (error) => {
    log(`uncaughtException ${error?.stack ?? error}`);
    process.exit(1);
  });
  process.on("unhandledRejection", (reason) => {
    log(`unhandledRejection ${reason?.stack ?? reason}`);
  });

  const server = createHttpServer((req, res) => {
    const remote = req.socket.remoteAddress ?? "?";
    log(
      `req ${remote} ${req.method} ${req.url} range=${req.headers.range ?? "-"} ua=${req.headers["user-agent"] ?? "-"}`,
    );
    res.on("finish", () => log(`res ${remote} ${res.statusCode}`));
    // A dropped mobile connection must never take down the worker.
    res.on("error", (error) => log(`res error ${remote} ${error?.message ?? error}`));
    req.on("error", (error) => log(`req error ${remote} ${error?.message ?? error}`));

    let reqPath;
    try {
      reqPath = decodeURIComponent((req.url ?? "/").split("?")[0]);
    } catch {
      log(`bad path ${remote} ${req.url}`);
      res.writeHead(400);
      res.end("Bad request");
      return;
    }
    const rel = reqPath.replace(/^\/+/, "");
    if (!rel || rel.includes("..") || rel.includes("/") || rel.includes("\\")) {
      log(`reject ${remote} ${reqPath}`);
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const target = join(serveDir, rel);
    let info;
    try {
      info = statSync(target);
    } catch {
      log(`missing ${remote} ${rel}`);
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    if (!info.isFile()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" });
      res.end("Method not allowed");
      return;
    }

    const headers = {
      "Content-Length": String(info.size),
      "Content-Type": rel.endsWith(".apk")
        ? "application/vnd.android.package-archive"
        : "application/octet-stream",
      "Content-Disposition": `attachment; filename="${rel.replaceAll(/["\\]/g, "_")}"`,
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-store",
    };

    const rangeHeader =
      typeof req.headers.range === "string" ? req.headers.range.trim() : "";
    const rangeMatch = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
    if (rangeMatch && (rangeMatch[1] || rangeMatch[2])) {
      let start;
      let end;
      if (rangeMatch[1]) {
        start = Number.parseInt(rangeMatch[1], 10);
        end = rangeMatch[2]
          ? Number.parseInt(rangeMatch[2], 10)
          : info.size - 1;
      } else {
        const suffix = Number.parseInt(rangeMatch[2], 10);
        start = Math.max(0, info.size - suffix);
        end = info.size - 1;
      }
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end >= info.size ||
        start > end
      ) {
        res.writeHead(416, { "Content-Range": `bytes */${info.size}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        ...headers,
        "Content-Length": String(end - start + 1),
        "Content-Range": `bytes ${start}-${end}/${info.size}`,
      });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      const stream = createReadStream(target, { start, end });
      stream.on("error", () => res.destroy());
      res.on("close", () => stream.destroy());
      stream.pipe(res);
      return;
    }

    res.writeHead(200, headers);
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    const stream = createReadStream(target);
    stream.on("error", () => res.destroy());
    res.on("close", () => stream.destroy());
    stream.pipe(res);
  });
  server.on("clientError", (_error, socket) => {
    if (socket.writable) {
      socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
    } else {
      socket.destroy();
    }
  });
  server.listen(port, "127.0.0.1");
}

function findFreePort() {
  return new Promise((resolvePort, rejectPort) => {
    const srv = createNetServer();
    srv.unref();
    srv.once("error", rejectPort);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 18_210;
      srv.close(() => resolvePort(port));
    });
  });
}

async function waitForLocalPort(port, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ready = await new Promise((resolveReady) => {
      const sock = createConnection({ host: "127.0.0.1", port });
      sock.once("connect", () => {
        sock.destroy();
        resolveReady(true);
      });
      sock.once("error", () => {
        sock.destroy();
        resolveReady(false);
      });
    });
    if (ready) {
      return;
    }
    await new Promise((r) => {
      setTimeout(r, 50);
    });
  }
  throw new Error(`Local APK server did not listen on 127.0.0.1:${port} in time.`);
}

async function stopTrackedServeWorker() {
  try {
    const raw = await readFile(tailnetServeStateFile, "utf8");
    const prev = JSON.parse(raw);
    if (typeof prev.pid === "number") {
      try {
        process.kill(prev.pid);
      } catch {
        // Process already exited.
      }
    }
    await rm(tailnetServeStateFile, { force: true });
    return prev;
  } catch {
    return null;
  }
}

async function getTailscaleDnsName() {
  const res = await runCmd("tailscale", ["status", "--json"], {
    shell: false,
    timeoutMs: 5000,
  });
  if (res.code !== 0) {
    throw new Error(
      `tailscale status failed: ${res.stderr.trim() || res.stdout.trim() || "is Tailscale running?"}`,
    );
  }
  const parsed = JSON.parse(res.stdout);
  const dnsName = parsed?.Self?.DNSName?.replace(/\.$/, "");
  if (!dnsName) {
    throw new Error("Could not determine Tailscale DNSName from tailscale status.");
  }
  return dnsName;
}

async function cmdServe(flags) {
  if (flags.stop) {
    const prev = await stopTrackedServeWorker();
    process.stdout.write(
      prev
        ? `OK serve stopped (pid=${prev.pid}, port=${prev.port})\n`
        : "OK serve stopped (no active worker)\n",
    );
    return;
  }

  const sourceApk = flags.apk
    ? resolve(flags.apk)
    : flags.release
      ? releaseApkPath
      : apkPath;
  if (!existsSync(sourceApk)) {
    throw new Error(`APK not found at ${sourceApk}. Build it first.`);
  }

  const mountPath = flags.path.startsWith("/") ? flags.path : `/${flags.path}`;
  const cleanMount = mountPath.replace(/\/+$/, "") || "/qrnow-dev";
  const outName = flags.apk
    ? basename(sourceApk)
    : flags.release
      ? "QRNow-release.apk"
      : "QRNow-debug.apk";

  await mkdir(tailnetStageDir, { recursive: true });
  const stagedApk = join(tailnetStageDir, outName);
  await copyFile(sourceApk, stagedApk);

  await stopTrackedServeWorker();
  const port =
    Number.isInteger(flags.port) && flags.port > 0
      ? flags.port
      : await findFreePort();

  const child = spawn(
    process.execPath,
    [
      import.meta.filename,
      "--serve-worker",
      tailnetStageDir,
      String(port),
    ],
    {
      cwd: repoRoot,
      detached: true,
      windowsHide: true,
      stdio: "ignore",
    },
  );
  child.unref();
  await waitForLocalPort(port);

  await mkdir(join(androidDir, "build", "tmp"), { recursive: true });
  await writeFile(
    tailnetServeStateFile,
    JSON.stringify({ pid: child.pid, port, path: cleanMount, file: outName }),
    "utf8",
  );

  const tsRes = await runCmd(
    "tailscale",
    [
      "serve",
      "--bg",
      "--yes",
      "--set-path",
      cleanMount,
      `http://127.0.0.1:${port}`,
    ],
    { shell: false, timeoutMs: 10_000 },
  );
  if (tsRes.code !== 0) {
    throw new Error(
      `tailscale serve failed: ${tsRes.stderr.trim() || tsRes.stdout.trim()}`,
    );
  }

  const dnsName = await getTailscaleDnsName();
  const info = await stat(stagedApk);
  const sizeMb = (info.size / (1024 * 1024)).toFixed(1);
  const url = `https://${dnsName}${cleanMount}/${outName}`;
  process.stdout.write(
    `OK serve -> ${url} (${sizeMb}MB, local=127.0.0.1:${port})\n`,
  );
}

const isMain =
  Boolean(process.argv[1]) &&
  resolve(process.argv[1]) === resolve(import.meta.filename);

if (isMain && process.argv[2] === "--serve-worker") {
  runServeWorker(process.argv[3], Number.parseInt(process.argv[4], 10));
} else if (isMain) {
  try {
    const { command, flags } = parseCli(process.argv.slice(2));
    if (!command || flags.help || command === "--help" || command === "-h") {
      printHelp();
      process.exit(0);
    }
    switch (command) {
      case "doctor":
        await cmdDoctor(flags);
        break;
      case "build":
        await cmdBuild(flags);
        break;
      case "deploy":
        await cmdDeploy(flags);
        break;
      case "serve":
        await cmdServe(flags);
        break;
      case "wsa-wake":
        await wakeWsa();
        break;
      case "wsa-focus":
        await focusWsa();
        break;
      default:
        process.stderr.write(
          `Unknown command: ${command}\nRun 'bun run android:dev --help'.\n`,
        );
        process.exit(1);
    }
    process.exit(0);
  } catch (error) {
    process.stderr.write(`ERROR: ${error.message ?? error}\n`);
    process.exit(1);
  }
}
