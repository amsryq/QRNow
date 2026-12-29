import { execFileSync } from "node:child_process";
import { gradleEnv } from "./dev.mjs";

if (process.argv.length > 2) {
  throw new Error("Usage: bun run phone");
}
if (process.env.QRNOW_MAESTRO === "1") {
  throw new Error("Unset QRNOW_MAESTRO before building for a phone.");
}

const version = execFileSync(
  "git",
  ["describe", "--tags", "--match", "v[0-9]*", "--long", "--dirty"],
  { encoding: "utf8" },
)
  .trim()
  .slice(1);
if (!/^\d+\.\d+\.\d+-\d+-g[0-9a-f]+(-dirty)?$/.test(version)) {
  throw new Error("Expected a numbered release tag. Run git fetch --tags.");
}

const win = process.platform === "win32";
const args = [
  ":app:assembleRelease",
  "-PnitroUIAbis=arm64-v8a",
  `-Pqrnow.phoneVersion=${version}`,
  "--quiet",
];
execFileSync(
  win ? "cmd.exe" : "./gradlew",
  win ? ["/c", "gradlew.bat", ...args] : args,
  {
    cwd: "android",
    env: gradleEnv(process.env),
    stdio: "inherit",
  },
);

const apk = "android/app/build/outputs/apk/release/app-release.apk";
const stamp = new Date().toISOString().replaceAll(/[-:.]/g, "");
const name = `qrnow-v${version}-${stamp}-arm64.apk`;
const response = execFileSync(
  "curl",
  [
    "-fsS",
    "--max-time",
    "120",
    "-F",
    `file=@${apk};filename=${name}`,
    "https://tmpfiles.org/api/v1/upload",
  ],
  { encoding: "utf8" },
);
const { status, data } = JSON.parse(response);
if (status !== "success" || !data?.url?.startsWith("https://tmpfiles.org/")) {
  throw new Error("Unexpected tmpfiles.org response: " + response);
}
process.stdout.write(data.url + "\n");
