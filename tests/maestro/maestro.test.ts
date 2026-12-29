import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

test("every focused Maestro journey runs unconditionally in the full suite", async () => {
  const root = join(import.meta.dirname, "../..", ".maestro");
  const commands = async (file: string) => {
    const documents: unknown = Bun.YAML.parse(
      await readFile(join(root, file), "utf8"),
    );
    if (!Array.isArray(documents) || !Array.isArray(documents[1])) {
      throw new Error("Missing Maestro commands in " + file);
    }
    return documents[1] as Array<unknown>;
  };
  const suite = await commands("android-ui-screenshots.yaml");
  const flows = (await readdir(join(root, "flows"))).filter((file) =>
    file.endsWith(".yaml"),
  );
  expect(flows.length).toBeGreaterThan(0);
  for (const file of flows) {
    expect(suite).toContainEqual({ runFlow: "steps/" + file });
    const focused = await commands("flows/" + file);
    expect(focused[0]).toEqual({ runFlow: "../steps/launch.yaml" });
    expect(focused).toContainEqual({ runFlow: "../steps/" + file });
  }
});

test("journeys use QRNow and leave data resets to the guarded runner", async () => {
  const root = join(import.meta.dirname, "../..", ".maestro");
  for await (const file of new Bun.Glob("**/*.yaml").scan(root)) {
    const yaml = await readFile(join(root, file), "utf8");
    expect(yaml).toMatch(/^appId: dev\.amsryq\.qrnow\r?\n/);
    expect(yaml).not.toContain("clearState");
    const launches = yaml.match(/^\s*- launchApp\b/gm) ?? [];
    const servers = yaml.match(/NitroUIDevServerURL: \$\{FIXTURE_SERVER\}/g) ?? [];
    expect(servers.length).toBe(launches.length);
  }
});
