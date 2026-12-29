import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "../..");
const android = resolve(root, "android");
const apk = resolve(android, "app/build/outputs/apk/debug/app-debug.apk");

function printLine(...parts) {
  process.stdout.write(parts.join(" ") + "\n");
}

export function qrnowInstall(adb) {
  const id = "dev.amsryq.qrnow";
  const packages = adb("shell", "pm", "list", "packages", id).split(/\r?\n/);
  if (!packages.includes("package:" + id)) {
    if (packages.some((line) => line && !line.startsWith("package:"))) {
      throw new Error("Could not inspect installed packages.");
    }
    return "empty";
  }
  return /^\s*versionName=\S+-maestro\s*$/m.test(
    adb("shell", "dumpsys", "package", id),
  )
    ? "fixture"
    : "regular";
}

export function assertFixtureTarget(adb, allowMissing = false) {
  const install = qrnowInstall(adb);
  if (install === "regular") {
    throw new Error(
      "Regular QRNow is protected. Reuse the existing Maestro emulator.",
    );
  }
  if (install === "empty" && !allowMissing) {
    throw new Error(
      "Missing fixture. Run again with --deploy on a disposable emulator.",
    );
  }
  return install;
}

export function connectedEmulators(adb) {
  return Array.from(
    adb("devices").matchAll(/^(emulator-\d+)[ \t]+device\s*$/gm),
    ([, serial]) => ({
      serial,
      install: qrnowInstall((...args) => adb("-s", serial, ...args)),
    }),
  );
}

export function selectEmulator(devices) {
  if (devices.length === 1) {
    return devices[0].serial;
  }
  const fixtures = devices.filter((device) => device.install === "fixture");
  if (fixtures.length === 1) {
    return fixtures[0].serial;
  }
  throw new Error(
    "Start the existing disposable AVD or select one with --device emulator-<port>. Check bun run android:dev doctor.",
  );
}

export function assertAutomationFree(adb) {
  if (/^\s*Ui Automation\[/m.test(adb("shell", "dumpsys", "accessibility"))) {
    throw new Error(
      "Android UI automation is busy. Release your Device panel session or wait for the active test, then retry on this emulator.",
    );
  }
}

export function selectAbi(abis) {
  const abi = abis
    .split(",")
    .map((item) => item.trim())
    .find((item) => item === "arm64-v8a" || item === "x86_64");
  if (!abi) {
    throw new Error("QRNow requires an arm64-v8a or x86_64 device");
  }
  return abi;
}

export function detectCompilerLauncher(
  env = process.env,
  platform = process.platform,
  hasFile = existsSync,
) {
  const pathValue = env.PATH ?? env.Path ?? "";
  if (!pathValue) {
    return null;
  }
  const dirs = pathValue.split(delimiter).filter(Boolean);
  const exts =
    platform === "win32"
      ? (env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";").filter(Boolean)
      : [""];
  for (const tool of ["ccache", "sccache"]) {
    for (const dir of dirs) {
      for (const ext of exts) {
        const candidate = join(dir, tool + ext);
        if (hasFile(candidate)) {
          return tool;
        }
      }
    }
  }
  return null;
}

export function gradleEnv(
  env = process.env,
  platform = process.platform,
  hasFile = existsSync,
) {
  if (
    "CMAKE_C_COMPILER_LAUNCHER" in env ||
    "CMAKE_CXX_COMPILER_LAUNCHER" in env
  ) {
    return env;
  }
  const launcher = detectCompilerLauncher(env, platform, hasFile);
  if (!launcher) {
    return env;
  }
  const next = {
    ...env,
    CMAKE_C_COMPILER_LAUNCHER: launcher,
    CMAKE_CXX_COMPILER_LAUNCHER: launcher,
  };
  if (launcher === "ccache" && !("CCACHE_COMPILERCHECK" in env)) {
    next.CCACHE_COMPILERCHECK = "content";
  }
  return next;
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      serial: { type: "string" },
      abi: { type: "string" },
      launch: { type: "boolean" },
      bundled: { type: "boolean" },
      "no-build": { type: "boolean" },
    },
  });
  const [action] = positionals;
  const device = values.serial ? ["-s", values.serial] : [];
  const adb = (...args) =>
    execFileSync("adb", [...device, ...args], { encoding: "utf8" }).trim();
  if (action === "doctor") {
    printLine(adb("devices", "-l"));
    for (const { serial, install } of connectedEmulators(adb)) {
      const name = adb("-s", serial, "emu", "avd", "name").split(/[\r\n]/)[0];
      printLine(serial, name, "QRNow:", install);
    }
    printLine(
      "NitroUI prepared:",
      existsSync(resolve(root, ".nitro/android/paths.properties")),
    );
    printLine("Debug APK:", existsSync(apk) ? apk : "not built");
    return;
  }
  if (!["build", "deploy"].includes(action)) {
    throw new Error("Expected doctor, build or deploy");
  }
  const fixture = process.env.QRNOW_MAESTRO === "1";
  if (fixture && !/^emulator-\d+$/.test(values.serial ?? "")) {
    throw new Error("Fixture builds require a disposable emulator serial");
  }
  if (fixture && action === "deploy") {
    assertFixtureTarget(adb, true);
  }
  if (!values["no-build"]) {
    const abi =
      values.abi ||
      (action === "deploy"
        ? adb("shell", "getprop", "ro.product.cpu.abilist")
        : "");
    const args = [
      ":app:assembleDebug",
      ...(fixture ? ["--quiet"] : []),
      ...(values.bundled ? ["-Pqrnow.bundled=true"] : []),
      ...(abi ? ["-PnitroUIAbis=" + selectAbi(abi)] : []),
    ];
    const win = process.platform === "win32";
    execFileSync(
      win ? "cmd.exe" : "./gradlew",
      win ? ["/c", "gradlew.bat", ...args] : args,
      {
        cwd: android,
        env: gradleEnv(process.env),
        stdio: "inherit",
      },
    );
  }
  if (action === "deploy") {
    if (values["no-build"]) {
      const metadata = JSON.parse(
        readFileSync(resolve(apk, "../output-metadata.json"), "utf8"),
      );
      const marked = metadata.elements[0].versionName.endsWith("-maestro");
      if (fixture !== marked || metadata.applicationId !== "dev.amsryq.qrnow") {
        throw new Error(
          "Cached APK does not match this deployment. Rebuild first.",
        );
      }
    }
    if (fixture) {
      assertFixtureTarget(adb, true);
    }
    printLine(adb("install", "-r", apk));
    if (values.launch) {
      const id = "dev.amsryq.qrnow";
      printLine(
        adb(
          "shell",
          "am",
          "start",
          "-n",
          id + "/dev.amsryq.qrnow.MainActivity",
        ),
      );
    }
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
