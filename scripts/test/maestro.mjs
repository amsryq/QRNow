import { execFileSync, spawn } from "node:child_process";
import { readdir, mkdir, rm } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import {
  captureScope,
  prepareScreenshot,
  visualRegression,
} from "./visual-regression.mjs";
import {
  assertAutomationFree,
  assertFixtureTarget,
  connectedEmulators,
  selectEmulator,
} from "../android/dev.mjs";
import { startScreenRecord, videoFilename } from "../android/screen-record.mjs";
import sharp from "sharp";

const repoRoot = resolve(import.meta.dirname, "../..");
const resultsRoot = join(repoRoot, "build", "maestro-results");
const videosRoot = join(repoRoot, "build", "maestro-videos");
const latestScreenshots = join(
  repoRoot,
  "build",
  "maestro-screenshots",
  "latest",
);

const flows = (await readdir(join(repoRoot, ".maestro", "flows")))
  .filter((file) => file.endsWith(".yaml"))
  .map((file) => basename(file, ".yaml"));
const rawArgs = process.argv.slice(2);
let deploy = false;
let live = false;
let capture = false;
let baseline = false;
let compare = false;
let record = false;
let help = false;
let device;
const requested = [];
for (let i = 0; i < rawArgs.length; i++) {
  const arg = rawArgs[i];
  if (arg === "--deploy") {
    deploy = true;
  } else if (arg === "--live") {
    live = true;
  } else if (arg === "--capture") {
    capture = true;
  } else if (arg === "--baseline") {
    baseline = true;
  } else if (arg === "--compare") {
    compare = true;
  } else if (arg === "--record") {
    record = true;
  } else if (arg === "--help" || arg === "-h") {
    help = true;
  } else if ((arg === "--device" || arg === "--udid") && rawArgs[i + 1]) {
    device = rawArgs[++i];
  } else if (arg.startsWith("--device=")) {
    device = arg.slice(9);
  } else if (arg.startsWith("--udid=")) {
    device = arg.slice(7);
  } else {
    requested.push(arg);
  }
}
if (
  [baseline, compare, capture].filter(Boolean).length > 1 ||
  (device !== undefined && !/^emulator-\d+$/.test(device)) ||
  help ||
  requested.some((name) => !flows.includes(name))
) {
  process.stdout.write(
    "bun run test:maestro [flow ...] [--deploy] [--live] [--device <serial>] [--capture | --baseline | --compare] [--record]\nFirst install or native edits: bun run test:maestro recent --deploy\nJS edits: keep bun run start:fixture running, then bun run test:maestro recent --live\nRetry installed bundle: bun run test:maestro recent\nOmit flow names for all journeys. Flows: " +
      flows.join(", ") +
      "\n",
  );
  process.exit(help ? 0 : 1);
}
if (!device) {
  device = selectEmulator(
    connectedEmulators((...args) =>
      execFileSync("adb", args, { encoding: "utf8" }).trim(),
    ),
  );
}
process.stdout.write(
  `Maestro on ${device} · ${requested.join(", ") || "all journeys"} · ${deploy ? "deploying" : "installed"} · ${live ? "dev server" : "bundled JS"}\n`,
);
const adb = (...args) =>
  execFileSync("adb", ["-s", device, ...args], { encoding: "utf8" }).trim();
assertAutomationFree(adb);
const server = "http://localhost:8082";
const hostPort = Number(process.env.QRNOW_FIXTURE_PORT || 8082);
if (live) {
  try {
    const response = await fetch(
      `http://localhost:${hostPort}/manifest?platform=android`,
      {
        signal: AbortSignal.timeout(3000),
      },
    );
    if (!(await response.json()).versions?.["client.js"]) {
      throw new Error("Expected a NitroUI manifest");
    }
  } catch {
    throw new Error(
      "Start bun run start:fixture in another terminal, then retry.",
    );
  }
}
if (deploy) {
  execFileSync(
    "node",
    ["scripts/android/dev.mjs", "deploy", "--bundled", "--serial", device],
    {
      cwd: repoRoot,
      env: { ...process.env, QRNOW_MAESTRO: "1" },
      stdio: "inherit",
    },
  );
  assertAutomationFree(adb);
}
assertFixtureTarget(adb);
if (live) {
  if (
    !/^\s*versionName=\S+-live-maestro\s*$/m.test(
      adb("shell", "dumpsys", "package", "dev.amsryq.qrnow"),
    )
  ) {
    throw new Error("Older fixture. Add --deploy once to enable --live.");
  }
  adb("reverse", "tcp:8082", "tcp:" + hostPort);
}
if (adb("shell", "pm", "clear", "dev.amsryq.qrnow") !== "Success") {
  throw new Error("Could not reset the Maestro fixture");
}
// A sleeping emulator returns an empty accessibility tree even when the app starts.
execFileSync("adb", [
  "-s",
  device,
  "shell",
  "input",
  "keyevent",
  "KEYCODE_WAKEUP",
]);
const visual = capture || baseline || compare;
// The review journey records scans. Run it last so focused flows start empty.
const targets = requested.length
  ? requested
      .sort((a, b) => Number(a === "reviews") - Number(b === "reviews"))
      .map((name) => ".maestro/flows/" + name + ".yaml")
  : [".maestro/android-ui-screenshots.yaml"];
await mkdir(resultsRoot, { recursive: true });
const previousRuns = new Set(await readdir(resultsRoot));

const maestroArgs = [
  "test",
  "--test-output-dir=build/maestro-results",
  "--device",
  device,
  "-e",
  visual ? "VISUAL=yes" : "VISUAL=no",
  "-e",
  "FIXTURE_SERVER=" + (live ? server : "bundled"),
  ...targets,
];
const recorder = record
  ? startScreenRecord({
      device,
      outputPath: join(videosRoot, videoFilename(requested)),
      latestPath: join(videosRoot, "latest.mp4"),
    })
  : null;
const maestro = spawn("maestro", maestroArgs, {
  cwd: repoRoot,
  env: process.env,
  shell: process.platform === "win32",
  stdio: ["inherit", "pipe", "pipe"],
});

let logTail = "";
for (const stream of [maestro.stdout, maestro.stderr]) {
  stream.setEncoding("utf8");
  stream.on("data", (chunk) => {
    logTail = (logTail + chunk).slice(-4000);
  });
}
const exitCode = await new Promise((resolveExit, reject) => {
  maestro.once("error", reject);
  maestro.once("close", (code) => resolveExit(code ?? 1));
});

let recording = null;
if (recorder) {
  try {
    recording = await recorder.stop();
  } catch (error) {
    process.stderr.write(
      `Screen recording failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    if (exitCode === 0) {
      process.exit(1);
    }
  }
}

if (exitCode !== 0) {
  process.stderr.write(
    logTail
      .trim()
      .split(/\r?\n/)
      .filter((line) => !/^\s+at /.test(line))
      .slice(-18)
      .join("\n") + "\n",
  );
  if (
    /UiAutomationService|AndroidDriverTimeoutException|driver did not start up in time/i.test(
      logTail,
    )
  ) {
    process.stderr.write(
      "Check for another Android automation session. Release your own Device panel session or wait for the other session to finish, then retry on this emulator.\n",
    );
  }
  if (recording) {
    process.stdout.write(
      `Recorded video (failed run)\n${recording.outputPath}\n`,
    );
  }
  process.exit(exitCode);
}

if (!visual) {
  process.stdout.write(
    "PASS Maestro: " + (requested.length ? requested : flows).join(", ") + "\n",
  );
  if (recording) {
    process.stdout.write(`Recorded video\n${recording.outputPath}\n`);
  }
  process.exit(0);
}

const runs = (await readdir(resultsRoot, { withFileTypes: true })).filter(
  (entry) => entry.isDirectory() && !previousRuns.has(entry.name),
);
if (runs.length !== 1) {
  throw new Error(
    `Expected one new Maestro run in ${resultsRoot}, found ${runs.length}`,
  );
}
const latestRun = join(resultsRoot, runs[0].name);

async function findPngs(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory()
        ? findPngs(path)
        : basename(directory) === "takeScreenshot" &&
            entry.isFile() &&
            entry.name.toLowerCase().endsWith(".png")
          ? [path]
          : [];
    }),
  );
  return nested.flat();
}

const screenshots = await findPngs(latestRun);
if (screenshots.length === 0) {
  throw new Error(`Maestro produced no screenshots in ${latestRun}`);
}

const display = execFileSync(
  "adb",
  ["-s", device, "shell", "dumpsys", "window", "displays"],
  { encoding: "utf8" },
);
await rm(latestScreenshots, { recursive: true, force: true });
const paths = [];
for (const sourcePath of screenshots.sort()) {
  const outputPath = join(latestScreenshots, relative(latestRun, sourcePath));
  await mkdir(dirname(outputPath), { recursive: true });
  await prepareScreenshot(sourcePath, outputPath, display);
  paths.push(outputPath);
}

const baselineDir = join(latestScreenshots, "..", "baseline");
let review = paths;
if (baseline || compare) {
  const results = await visualRegression({
    mode: baseline ? "baseline" : "compare",
    paths,
    baseline: baselineDir,
    latest: latestScreenshots,
    scope: await captureScope(repoRoot, requested),
  });
  if (results) {
    const differences = results.filter((r) => r.status !== "unchanged");
    process.stdout.write(
      `Checked ${results.length} · Unchanged ${results.length - differences.length} · Differences ${differences.length}\n`,
    );
    for (const r of differences) {
      const detail =
        r.status === "changed"
          ? " (" + r.percent.toFixed(3) + "%, " + r.pixels + " pixels)"
          : r.status === "resized"
            ? " (" + r.before.join("x") + " -> " + r.after.join("x") + ")"
            : "";
      process.stdout.write(r.status + " " + r.name + detail + "\n");
    }
    if (!differences.length) {
      process.exit(0);
    }
    process.exitCode = 1;
    review = differences.map((r) =>
      r.status === "missing"
        ? join(baselineDir, r.name)
        : paths.find((p) => basename(p) === r.name),
    );
  } else {
    process.stdout.write(
      "Updated baseline in " + relative(repoRoot, baselineDir) + "\n",
    );
  }
}

const columns = Math.min(4, Math.ceil(Math.sqrt(review.length)));
const tiles = [];
for (const [index, outputPath] of review.entries()) {
  const left = (index % columns) * 172 + 6;
  const top = Math.floor(index / columns) * 356 + 6;
  const label =
    (dirname(outputPath) === baselineDir ? "Missing " : "") +
    basename(outputPath, ".png").replaceAll(/[^a-zA-Z0-9 _-]/g, "");
  const thumbnail = await sharp(outputPath)
    .resize(160, 320, { fit: "contain", background: "#252830" })
    .png()
    .toBuffer();
  const caption = Buffer.from(
    `<svg width="160" height="24"><text x="80" y="17" text-anchor="middle" font-family="sans-serif" font-size="12" fill="white">${label}</text></svg>`,
  );
  tiles.push(
    { input: thumbnail, left, top },
    { input: caption, left, top: top + 320 },
  );
}

await sharp({
  create: {
    width: columns * 172,
    height: Math.ceil(review.length / columns) * 356,
    channels: 3,
    background: "#252830",
  },
})
  .composite(tiles)
  .png()
  .toFile(join(latestScreenshots, "contact-sheet.png"));

process.stdout.write(
  `${screenshots.length} screenshot${screenshots.length === 1 ? "" : "s"} in ${relative(repoRoot, latestScreenshots)} (see contact-sheet.png)\n`,
);
if (capture) {
  process.stdout.write(
    "Original PNGs from this run\n" + screenshots.join("\n") + "\n",
  );
}
if (recording) {
  process.stdout.write(`Recorded video\n${recording.outputPath}\n`);
}
