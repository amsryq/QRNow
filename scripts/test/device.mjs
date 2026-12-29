import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import { assertAutomationFree, assertFixtureTarget } from "../android/dev.mjs";

const repoRoot = resolve(import.meta.dirname, "../..");
process.chdir(repoRoot);

const avd = "Medium_Phone_API_35";
const stamp = "build/fixture-install.json";
const run = (command, ...args) =>
  execFileSync(command, args, { encoding: "utf8", timeout: 10_000 }).trim();
const adb = (...args) => run("adb", ...args);
const on =
  (serial) =>
  (...args) =>
    adb("-s", serial, ...args);

export function findDevice(devices, getDevice = on) {
  for (const [, serial] of devices.matchAll(
    /^(emulator-\d+)[ \t]+device\s*$/gm,
  )) {
    if (
      getDevice(serial)("shell", "getprop", "ro.boot.qemu.avd_name") === avd
    ) {
      return serial;
    }
  }
}

async function boot(requested) {
  let started = false;
  for (let i = 0; i < 120; i++) {
    const devices = adb("devices");
    const serial = findDevice(devices);
    if (requested && requested !== serial) {
      throw new Error(
        `Expected ${avd} at ${requested}. Omit --device to start or select it automatically.`,
      );
    }
    if (!serial && !started && !/^emulator-\d+\s+offline/m.test(devices)) {
      if (!run("emulator", "-list-avds").split(/\r?\n/).includes(avd)) {
        throw new Error(
          "Missing " + avd + ". Check emulator -list-avds. No AVD created.",
        );
      }
      process.stdout.write("Booting " + avd + "\n");
      const child = spawn(
        "emulator",
        ["-avd", avd, "-no-window", "-no-audio"],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        },
      );
      await once(child, "spawn");
      child.unref();
      started = true;
    }
    if (
      serial &&
      on(serial)("shell", "getprop", "sys.boot_completed") === "1"
    ) {
      return serial;
    }
    await wait(1000);
  }
  throw new Error(avd + " did not boot. Check adb devices.");
}

function nativeKey() {
  const files = run(
    "git",
    "ls-files",
    "--cached",
    "--others",
    "--exclude-standard",
    "-z",
    "--",
    "android",
    "Modules",
    "patches",
    "bun.lock",
    "package.json",
    "app.json",
  ).split("\0");
  const hash = createHash("sha256");
  for (const file of files.sort()) {
    if (file && existsSync(file)) {
      hash.update(file).update("\0").update(readFileSync(file)).update("\0");
    }
  }
  return hash.digest("hex");
}

export function needsInstall(device, key, previous, prepared) {
  assertAutomationFree(device);
  const install = assertFixtureTarget(device, true);
  return (
    install === "empty" ||
    !prepared ||
    previous.key !== key ||
    !previous.path ||
    previous.path !== device("shell", "pm", "path", "dev.amsryq.qrnow")
  );
}

function ensureFixture(serial, device) {
  const key = nativeKey();
  const installed = () => device("shell", "pm", "path", "dev.amsryq.qrnow");
  const previous = existsSync(stamp)
    ? JSON.parse(readFileSync(stamp, "utf8"))
    : {};
  if (
    !needsInstall(
      device,
      key,
      previous,
      existsSync(".nitro/android/paths.properties"),
    )
  ) {
    process.stdout.write("Reusing installed fixture on " + avd + "\n");
    return;
  }
  process.stdout.write("Preparing and installing fixture on " + avd + "\n");
  execFileSync("bunx", ["nitro-ui", "prepare"], { stdio: "inherit" });
  execFileSync(
    process.execPath,
    ["scripts/android/dev.mjs", "deploy", "--bundled", "--serial", serial],
    { env: { ...process.env, QRNOW_MAESTRO: "1" }, stdio: "inherit" },
  );
  assertFixtureTarget(device);
  writeFileSync(stamp, JSON.stringify({ key, path: installed() }));
}

async function serveAndTest(serial, args) {
  // Use a private host port so another checkout's server cannot supply this run.
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = String(socket.address().port);
  socket.close();
  await once(socket, "close");
  const url = "http://localhost:" + port;
  const device = on(serial);
  const previous = device("reverse", "--list").match(
    /\btcp:8082 (tcp:\d+)\s*$/m,
  )?.[1];
  const fd = openSync("build/fixture-server.log", "w");
  const child = spawn(
    "bun",
    ["node_modules/nitro-ui-cli/src/bin.js", "start"],
    {
      env: { ...process.env, QRNOW_MAESTRO: "1", NITRO_DEV_SERVER_URL: url },
      stdio: ["ignore", fd, fd],
      windowsHide: true,
      detached: process.platform !== "win32",
    },
  );
  closeSync(fd);
  await once(child, "spawn");
  try {
    for (let i = 0; i < 80 && child.exitCode === null; i++) {
      const res = await fetch(url + "/manifest?platform=android", {
        signal: AbortSignal.timeout(1500),
      }).catch(() => null);
      if (res?.ok) {
        const result = spawnSync(
          "bun",
          ["scripts/test/maestro.mjs", "--device", serial, "--live", ...args],
          {
            env: { ...process.env, QRNOW_FIXTURE_PORT: port },
            stdio: "inherit",
          },
        );
        if (result.error) {
          throw result.error;
        }
        process.exitCode = result.status ?? 1;
        return;
      }
      await wait(250);
    }
    throw new Error("Fixture server failed. See build/fixture-server.log");
  } finally {
    if (child.exitCode === null && child.pid) {
      if (process.platform === "win32") {
        spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
          windowsHide: true,
        });
      } else {
        process.kill(-child.pid, "SIGTERM");
      }
    }
    if (device("reverse", "--list").includes("tcp:8082 tcp:" + port)) {
      if (previous) {
        device("reverse", "tcp:8082", previous);
      } else {
        device("reverse", "--remove", "tcp:8082");
      }
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const index = args.indexOf("--device");
  const requested = index < 0 ? undefined : args.splice(index, 2)[1];
  const flows = readdirSync(".maestro/flows")
    .filter((f) => f.endsWith(".yaml"))
    .map((f) => f.slice(0, -5));
  const names = args.filter((arg) => flows.includes(arg));
  const visualFlags = args.filter((arg) =>
    ["--capture", "--compare"].includes(arg),
  );
  const recordFlags = args.filter((arg) => arg === "--record");
  if (
    (index >= 0 && !/^emulator-\d+$/.test(requested ?? "")) ||
    !names.length ||
    args.some(
      (arg) =>
        !flows.includes(arg) &&
        !["--capture", "--compare", "--record"].includes(arg),
    ) ||
    visualFlags.length > 1 ||
    recordFlags.length > 1
  ) {
    process.stdout.write(
      "bun run test:device <flow ...> [--capture | --compare] [--record]\nAutomatically selects Medium_Phone_API_35. Optional --device <serial> must match it.\nFlows: " +
        flows.join(", ") +
        "\n",
    );
    process.exit(args.includes("--help") ? 0 : 1);
  }
  mkdirSync("build", { recursive: true });
  const lock = createServer();
  try {
    lock.listen(18_082, "127.0.0.1");
    await once(lock, "listening");
    const serial = await boot(requested);
    ensureFixture(serial, on(serial));
    await serveAndTest(serial, args);
  } catch (error) {
    process.stderr.write(
      (error.code === "EADDRINUSE"
        ? "Another device run owns port 18082. Wait and retry."
        : error.message) + "\n",
    );
    process.exitCode = 1;
  } finally {
    lock.close();
  }
}
