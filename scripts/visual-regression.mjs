import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  unlink,
  writeFile,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import sharp from "sharp";

// Keep the raw Maestro artifacts intact. Only exclude a visible, full-width
// Android status bar whose coordinates match the screenshot.
export async function prepareScreenshot(source, destination, display) {
  const image = sharp(source);
  const { width, height } = await image.metadata();
  const frame =
    /type=statusBars frame=\[0,0\]\[(\d+),(\d+)\] visible=true/.exec(display);
  const top = Number(frame?.[2]);
  if (Number(frame?.[1]) === width && top > 0 && top < height) {
    image.extract({ left: 0, top, width, height: height - top });
  }
  await image.png().toFile(destination);
}

// Focused runs capture in the flow itself and its same-named step.
// Shared navigation (such as the payee menu) is outside that scope.
export async function captureScope(root, flows) {
  if (!flows.length) {
    return undefined;
  }
  const names = new Set();
  for (const flow of flows) {
    for (const folder of ["flows", "steps"]) {
      const yaml = await readFile(
        join(root, ".maestro", folder, flow + ".yaml"),
        "utf8",
      );
      for (const match of yaml.matchAll(
        /^\s*- takeScreenshot:\s*([\w-]+)\s*$/gm,
      )) {
        names.add(match[1] + ".png");
      }
    }
  }
  return names;
}

function decode(path) {
  return sharp(path)
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
}

async function comparePixels(before, after, diffPath) {
  const [a, b] = await Promise.all([decode(before), decode(after)]);
  const { width, height } = b.info;
  if (a.info.width !== width || a.info.height !== height) {
    return {
      status: "resized",
      before: [a.info.width, a.info.height],
      after: [width, height],
    };
  }
  let changed = 0;
  const diff = Buffer.alloc(b.data.length);
  for (let i = 0; i < b.data.length; i += 4) {
    const delta = Math.max(
      Math.abs(a.data[i] - b.data[i]),
      Math.abs(a.data[i + 1] - b.data[i + 1]),
      Math.abs(a.data[i + 2] - b.data[i + 2]),
      Math.abs(a.data[i + 3] - b.data[i + 3]),
    );
    if (delta > 8) {
      changed++;
      diff[i] = 255;
      diff[i + 2] = 110;
    } else {
      diff.fill(Math.round(b.data[i + 1] * 0.35), i, i + 3);
    }
    diff[i + 3] = 255;
  }
  if (!changed) {
    return { status: "unchanged" };
  }
  await mkdir(dirname(diffPath), { recursive: true });
  await sharp(diff, { raw: { width, height, channels: 4 } })
    .png()
    .toFile(diffPath);
  return {
    status: "changed",
    pixels: changed,
    percent: (100 * changed) / (width * height),
  };
}

export async function visualRegression({
  mode,
  paths,
  baseline,
  latest,
  scope,
}) {
  const current = new Map(paths.map((path) => [basename(path), path]));
  if (current.size !== paths.length) {
    throw Error("Screenshot names must be unique across flows.");
  }
  if (!current.size) {
    throw Error("No screenshots captured.");
  }
  const references = (
    existsSync(baseline) ? await readdir(baseline) : []
  ).filter((name) => name.endsWith(".png") && (!scope || scope.has(name)));
  const missing = references.filter((name) => !current.has(name));
  if (mode === "baseline") {
    await mkdir(baseline, { recursive: true });
    for (const [name, path] of current) {
      await copyFile(path, join(baseline, name));
    }
    for (const name of missing) {
      await unlink(join(baseline, name));
    }
    return;
  }
  const results = [];
  for (const [name, path] of current) {
    const result = references.includes(name)
      ? await comparePixels(
          join(baseline, name),
          path,
          join(latest, "diff", name),
        )
      : { status: "new" };
    results.push({ name, ...result });
  }
  for (const name of missing) {
    results.push({ name, status: "missing" });
  }
  await writeFile(
    join(latest, "comparison.json"),
    JSON.stringify(results, null, 2) + "\n",
  );
  return results;
}
