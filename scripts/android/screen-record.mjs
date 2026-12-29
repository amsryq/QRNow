import { execFileSync, spawn } from "node:child_process";
import { copyFile, mkdir, stat } from "node:fs/promises";
import { dirname } from "node:path";

function pad(value) {
  return String(value).padStart(2, "0");
}

export function videoFilename(flows = [], now = new Date()) {
  const stamp =
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const slug =
    flows.length === 0
      ? "all"
      : flows
          .slice(0, 3)
          .map((name) => name.replaceAll(/[^a-zA-Z0-9_-]/g, ""))
          .filter(Boolean)
          .join("-") + (flows.length > 3 ? "-etc" : "");
  return `${stamp}-${slug || "flow"}.mp4`;
}

export function startScreenRecord({
  device,
  outputPath,
  latestPath,
  remotePath = `/sdcard/qrnow-rec-${process.pid}.mp4`,
  timeLimit = 180,
  bitRate = 4_000_000,
  spawnFn = spawn,
  execFn = execFileSync,
  mkdirFn = mkdir,
  statFn = stat,
  copyFileFn = copyFile,
}) {
  const child = spawnFn(
    "adb",
    [
      "-s",
      device,
      "shell",
      "screenrecord",
      "--time-limit",
      String(timeLimit),
      "--bit-rate",
      String(bitRate),
      remotePath,
    ],
    {
      stdio: ["ignore", "ignore", "pipe"],
      windowsHide: true,
    },
  );

  let stderr = "";
  if (child.stderr) {
    child.stderr.setEncoding?.("utf8");
    child.stderr.on("data", (chunk) => {
      stderr = (stderr + chunk).slice(-1000);
    });
  }

  let exited = false;
  const closed = new Promise((resolveClose) => {
    child.once("error", () => {
      exited = true;
      resolveClose();
    });
    child.once("close", () => {
      exited = true;
      resolveClose();
    });
  });

  return {
    remotePath,
    async stop() {
      if (!exited) {
        try {
          execFn("adb", ["-s", device, "shell", "pkill", "-2", "screenrecord"], {
            encoding: "utf8",
            timeout: 5000,
          });
        } catch {
          // screenrecord may have already finished at timeLimit.
        }
        let timer;
        await Promise.race([
          closed,
          new Promise((resolveTimeout) => {
            timer = setTimeout(() => {
              try {
                child.kill();
              } catch {
                // Ignore if already exited.
              }
              resolveTimeout();
            }, 5000);
          }),
        ]);
        clearTimeout(timer);
      }

      try {
        await mkdirFn(dirname(outputPath), { recursive: true });
        execFn("adb", ["-s", device, "pull", remotePath, outputPath], {
          encoding: "utf8",
          timeout: 30_000,
        });
      } finally {
        try {
          execFn("adb", ["-s", device, "shell", "rm", "-f", remotePath], {
            encoding: "utf8",
            timeout: 5000,
          });
        } catch {
          // Best-effort cleanup of temp file on emulator.
        }
      }

      const info = await statFn(outputPath).catch(() => null);
      if (!info || info.size <= 0) {
        throw new Error(
          `Screen recording produced an empty file at ${outputPath}` +
            (stderr.trim() ? `: ${stderr.trim()}` : ""),
        );
      }

      if (latestPath) {
        await mkdirFn(dirname(latestPath), { recursive: true });
        await copyFileFn(outputPath, latestPath);
      }

      return { outputPath, latestPath, bytes: info.size };
    },
  };
}
