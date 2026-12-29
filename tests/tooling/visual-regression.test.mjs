import { expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import {
  captureScope,
  prepareScreenshot,
  visualRegression,
} from "../../scripts/test/visual-regression.mjs";

async function fixture(run) {
  const root = await mkdtemp(join(tmpdir(), "qrnow-visual-"));
  const latest = join(root, "latest");
  const baseline = join(root, "baseline");
  await mkdir(latest);
  async function picture(name, value = 0, width = 2) {
    const path = join(latest, name + ".png");
    const data = Buffer.alloc(width * 2 * 3);
    data[0] = value;
    await sharp(data, { raw: { width, height: 2, channels: 3 } })
      .png()
      .toFile(path);
    return path;
  }
  try {
    await run({
      picture,
      baseline,
      latest,
      check: (mode, paths, scope) =>
        visualRegression({ mode, paths, scope, baseline, latest }),
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("visual comparison tolerates channel noise, detects one changed pixel and leaves the baseline intact", async () => {
  await fixture(async ({ picture, check, baseline, latest }) => {
    const path = await picture("settings");
    await check("baseline", [path]);
    const reference = await readFile(join(baseline, "settings.png"));
    await picture("settings", 8);
    expect(await check("compare", [path])).toEqual([
      { name: "settings.png", status: "unchanged" },
    ]);
    await picture("settings", 9);
    expect(await check("compare", [path])).toEqual([
      { name: "settings.png", status: "changed", pixels: 1, percent: 25 },
    ]);
    const pixels = await sharp(join(latest, "diff", "settings.png"))
      .raw()
      .toBuffer();
    expect([...pixels.subarray(0, 4)]).toEqual([255, 0, 110, 255]);
    expect(await readFile(join(baseline, "settings.png"))).toEqual(reference);
  });
});

test("focused comparisons detect missing, resized and new screens within the selected flows", async () => {
  await fixture(async ({ picture, check, baseline }) => {
    const library = await picture("saved-library");
    const sort = await picture("sort-options");
    const settings = await picture("settings");
    const startup = await picture("startup-sheet");
    await check("baseline", [library, sort, settings, startup]);
    const scope = await captureScope(join(import.meta.dirname, "../.."), [
      "library",
      "recent",
    ]);
    await picture("saved-library", 0, 3);
    const recent = await picture("recent-scans");
    expect(await check("compare", [library, recent], scope)).toEqual([
      {
        name: "saved-library.png",
        status: "resized",
        before: [2, 2],
        after: [3, 2],
      },
      { name: "recent-scans.png", status: "new" },
      { name: "sort-options.png", status: "missing" },
    ]);
    await check("baseline", [library, recent], scope);
    expect((await readdir(baseline)).sort()).toEqual([
      "recent-scans.png",
      "saved-library.png",
      "settings.png",
      "startup-sheet.png",
    ]);
  });
});

test("uninitialized comparisons report new screens and reject ambiguous capture names", async () => {
  await fixture(async ({ picture, check }) => {
    const path = await picture("payee");
    expect(await check("compare", [path])).toEqual([
      { name: "payee.png", status: "new" },
    ]);
    await expect(check("baseline", [path, path])).rejects.toThrow("unique");
    await expect(check("baseline", [])).rejects.toThrow("No screenshots");
  });
});

test("visual captures exclude only a matching visible Android status bar", async () => {
  await fixture(async ({ picture, latest }) => {
    const source = await picture("raw", 255);
    const target = join(latest, "prepared.png");
    for (const [frame, height] of [
      ["type=statusBars frame=[0,0][2,1] visible=true", 1],
      ["type=statusBars frame=[0,0][2,1] visible=false", 2],
      ["type=statusBars frame=[0,0][3,1] visible=true", 2],
      ["", 2],
    ]) {
      await prepareScreenshot(source, target, frame);
      expect((await sharp(target).metadata()).height).toBe(height);
    }
    expect((await sharp(source).metadata()).height).toBe(2);
  });
});
