import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const repoRoot = resolve(import.meta.dirname, "..");
const args = new Set(process.argv.slice(2));

if (args.has("--help") || args.has("-h")) {
  process.stdout.write(
    [
      "Usage: bun run verify [--js | --native | --all]",
      "  (default)  Run lint, all typechecks, bun test, UI smoke tests,",
      "             plus Android unit tests when android/ or NativeQRTools.ts changed.",
      "  --js       JS/TS/UI checks only (skips Gradle).",
      "  --native   Android JVM unit tests only (:app:testDebugUnitTest, zero CMake).",
      "  --all      Always run both JS/TS/UI and Android unit tests.",
      "",
    ].join("\n"),
  );
  process.exit(0);
}

const knownFlags = new Set(["--js", "--native", "--all"]);
for (const arg of args) {
  if (!knownFlags.has(arg)) {
    process.stderr.write(`Unknown option: ${arg}\nRun 'bun run verify --help'.\n`);
    process.exit(1);
  }
}

const onlyNative = args.has("--native") && !args.has("--js") && !args.has("--all");
const runJs = !onlyNative;
const forceNative = args.has("--native") || args.has("--all");
const skipNative = args.has("--js") && !forceNative;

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

function runCmd(cmd, cmdArgs, options = {}) {
  const started = Date.now();
  return new Promise((resolveRun) => {
    const child = spawn(cmd, cmdArgs, {
      cwd: options.cwd ?? repoRoot,
      env: process.env,
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding("utf8");
      stream.on("data", (chunk) => {
        output += chunk;
      });
    }
    child.once("error", (error) => {
      resolveRun({
        code: 1,
        ms: Date.now() - started,
        output: String(error.message ?? error),
      });
    });
    child.once("close", (code) => {
      resolveRun({
        code: code ?? 1,
        ms: Date.now() - started,
        output,
      });
    });
  });
}

// Redirect Gradle output to a file instead of pipes so a newly spawned Windows
// Gradle daemon cannot hold stdout/stderr pipes open and stall `bun run`.
async function runGradle(androidDir, gradleArgs) {
  const started = Date.now();
  const isWin = process.platform === "win32";
  const gradlewPath = resolve(androidDir, isWin ? "gradlew.bat" : "gradlew");
  const logDir = resolve(androidDir, "build", "tmp");
  mkdirSync(logDir, { recursive: true });
  const logFile = resolve(logDir, `qrnow-verify-${process.pid}.log`);
  const fd = openSync(logFile, "w");
  const code = await new Promise((resolveCode) => {
    const child = spawn(
      isWin ? (process.env.ComSpec ?? "cmd.exe") : gradlewPath,
      isWin ? ["/c", gradlewPath, ...gradleArgs] : gradleArgs,
      {
        cwd: androidDir,
        env: process.env,
        shell: false,
        windowsHide: true,
        stdio: ["ignore", fd, fd],
      },
    );
    child.once("error", () => resolveCode(1));
    child.once("exit", (exitCode) => resolveCode(exitCode ?? 1));
  });
  closeSync(fd);
  const output = await readFile(logFile, "utf8").catch(() => "");
  return { code, ms: Date.now() - started, output };
}

async function hasNativeChanges() {
  const res = await runCmd("git", ["status", "--porcelain"]);
  if (res.code !== 0) {
    return false;
  }
  return res.output
    .split(/\r?\n/)
    .map((line) => line.slice(3).trim())
    .some(
      (file) =>
        file.startsWith("android/") || file === "src/platform/NativeQRTools.ts",
    );
}

function formatSeconds(ms) {
  return `${(ms / 1000).toFixed(1)}s`;
}

function tailLines(text, maxLines = 35) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length <= maxLines) {
    return lines.join("\n");
  }
  return `... (${lines.length - maxLines} lines omitted)\n${lines.slice(-maxLines).join("\n")}`;
}

const totalStart = Date.now();
const failures = [];

if (runJs) {
  const parallelChecks = [
    { name: "lint", cmd: "bun", args: ["run", "lint"] },
    { name: "tsc (app)", cmd: "bun", args: ["run", "typecheck"] },
    {
      name: "tsc (tests)",
      cmd: "bunx",
      args: ["tsc", "-p", "tests/tsconfig.json", "--noEmit"],
    },
    {
      name: "tsc (ui)",
      cmd: "bunx",
      args: ["tsc", "-p", "tests/ui/tsconfig.json", "--noEmit"],
    },
    { name: "bun test", cmd: "bun", args: ["test"] },
  ];

  const [parallelResults, uiResult] = await Promise.all([
    Promise.all(
      parallelChecks.map(async (check) => ({
        ...check,
        result: await runCmd(check.cmd, check.args),
      })),
    ),
    runCmd("bunx", ["jest", "--runInBand"]),
  ]);

  const allJs = [
    ...parallelResults,
    { name: "ui smoke (jest)", result: uiResult },
  ];

  for (const item of allJs) {
    if (item.result.code === 0) {
      process.stdout.write(
        `PASS ${item.name} (${formatSeconds(item.result.ms)})\n`,
      );
    } else {
      process.stdout.write(
        `FAIL ${item.name} (${formatSeconds(item.result.ms)})\n`,
      );
      failures.push({ name: item.name, output: tailLines(item.result.output) });
    }
  }
}

const shouldRunNative =
  !skipNative && (forceNative || (await hasNativeChanges()));

if (shouldRunNative) {
  const androidDir = resolve(repoRoot, "android");
  const res = await runGradle(androidDir, [
    ":app:testDebugUnitTest",
    "--console=plain",
  ]);
  if (res.code === 0) {
    process.stdout.write(
      `PASS android unit tests (${formatSeconds(res.ms)})\n`,
    );
  } else {
    process.stdout.write(
      `FAIL android unit tests (${formatSeconds(res.ms)})\n`,
    );
    failures.push({
      name: "android unit tests",
      output: tailLines(stripGradleNoise(res.output), 45),
    });
  }
} else if (!onlyNative) {
  process.stdout.write(
    "SKIP android unit tests (no android/ changes; pass --all or --native)\n",
  );
}

if (failures.length > 0) {
  for (const failure of failures) {
    process.stderr.write(`\n--- ${failure.name} ---\n${failure.output}\n`);
  }
  process.stderr.write(
    `\nFAILED ${failures.length} check${failures.length === 1 ? "" : "s"} (${formatSeconds(Date.now() - totalStart)})\n`,
  );
  process.exit(1);
}

process.stdout.write(
  `ALL CHECKS PASSED (${formatSeconds(Date.now() - totalStart)})\n`,
);
process.exit(0);
