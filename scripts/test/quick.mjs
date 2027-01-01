import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

function focusedSuite(file) {
  if (file.startsWith("tests/ui/") && file.endsWith(".smoke.tsx")) {
    return file;
  }
  if (!/^src\/(features|ui\/pickers)\/.*\.tsx$/.test(file)) {
    return null;
  }
  const name = basename(file, ".tsx");
  const suite =
    {
      BankPickerSheet: "QrEditor",
      ContactPickerSheet: "Pickers",
      PhotoPickerSheet: "Pickers",
      ScannerSheet: "Scanner",
    }[name] ?? name;
  return "tests/ui/" + suite + ".smoke.tsx";
}

function isUiTest(file) {
  return file.startsWith("tests/ui/") && !file.endsWith(".test.ts");
}

export function quickChecks(files) {
  const changed = files.filter((file) => !/\.md$/.test(file));
  const onlyUI = changed.length && changed.every(isUiTest);
  const tests = changed.filter(
    (file) => /^tests\/.+\.test\.[mt]?[jt]s$/.test(file) && existsSync(file),
  );
  const checks = [];
  if (!onlyUI) {
    checks.push(["test", ...(tests.length === changed.length ? tests : [])]);
  }
  const ui = changed.filter((file) =>
    isUiTest(file) || /^(src\/|jest\.|package\.json|bun\.lock)/.test(file),
  );
  if (ui.length) {
    const suites = ui.map(focusedSuite);
    checks.push([
      "run",
      "test:ui:fast",
      ...(suites.every((file) => file && existsSync(file))
        ? ["--runTestsByPath", ...new Set(suites)]
        : []),
    ]);
  }
  if (
    changed.some((file) =>
      /^(android\/|Modules\/|patches\/|tests\/fixtures\/qr-.*\.json|bun\.lock)/.test(
        file,
      ),
    )
  ) {
    checks.push(["run", "verify", "--native"]);
  }
  if (changed.some((file) => file.startsWith("web/"))) {
    checks.push(["run", "web:check"], ["run", "web:build"]);
  }
  return checks;
}

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8" }).split("\0").filter(Boolean);
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = [
    ...git("diff", "--name-only", "-z", "HEAD"),
    ...git("ls-files", "--others", "--exclude-standard", "-z"),
  ];
  for (const args of quickChecks(files)) {
    if (args[0] === "test") {
      args.push("--dots");
    }
    process.stdout.write("bun " + args.join(" ") + "\n");

    const run = spawnSync("bun", args, { stdio: "inherit" });
    if (run.error) {
      throw run.error;
    }
    if (run.status !== 0) {
      process.exit(run.status ?? 1);
    }
  }
}
