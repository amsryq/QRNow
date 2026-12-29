import { spawnSync } from "node:child_process";
import { expect, test } from "bun:test";
import {
  parseCommitTitle,
  validateCommitTitle,
} from "../../scripts/commit-title.mjs";
import {
  assembleReleaseNotes,
  computeNextVersion,
  formatReleaseHeader,
  formatReleaseSummary,
  trimPullRequestBody,
} from "../../scripts/release/notes.mjs";

test("commit title validator accepts plain-language conventional titles and proper nouns", () => {
  for (const title of [
    "feat(payees): save scanned QRs with automatic payee matching",
    "fix(ui): dragging a scrollable sheet now dismisses cleanly",
    "perf(test,ci): automate focused checks on one reusable fixture",
    "feat: DuitNow static QR codes show compatibility badges",
    "fix(android): Android 15 photo picker opens when gallery access is denied",
    "refactor!: replace legacy bridge with NitroUI modules",
    'Revert "feat(ui): add experimental banner"',
  ]) {
    expect(validateCommitTitle(title).valid).toBe(true);
  }
});

test("commit title validator rejects missing types, bad casing, PR numbers, and periods", () => {
  const cases = [
    ["Filter saved payees by number of QR codes", /Expected "<type>/],
    ["refactor: Polish Charity interface layout", /lowercase verb/],
    ["chore: Add README", /lowercase verb/],
    ["feat(Payees): lowercase scope only", /lowercase kebab-case/],
    ["feat(): empty scope", /Expected "<type>|lowercase kebab-case/],
    ["feat: trailing period.", /trailing period/],
    ["feat: include PR suffix (#32)", /Do not include a pull request number/],
    [`feat: ${"a".repeat(100)}`, /maximum 100/],
    ["unknown: bad type", /Unknown commit type/],
  ];

  for (const [title, pattern] of cases) {
    const result = validateCommitTitle(title);
    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toMatch(pattern);
  }

  expect(
    validateCommitTitle("feat(payees): add payee categories (#32)", {
      allowPrNumber: true,
    }).valid,
  ).toBe(true);
});

test("parseCommitTitle extracts type, scopes, breaking flag, and PR number", () => {
  expect(
    parseCommitTitle("fix(scan,l10n)!: keep DuitNow names readable (#42)"),
  ).toEqual({
    type: "fix",
    scope: "scan,l10n",
    scopes: ["scan", "l10n"],
    breaking: true,
    description: "keep DuitNow names readable",
    prNumber: 42,
  });
});

test("commit-title CLI reads PR_TITLE and returns non-zero on invalid titles", () => {
  const pass = spawnSync("node", ["scripts/commit-title.mjs"], {
    env: { ...process.env, PR_TITLE: "fix(handoff): clear temporary QR copy" },
    encoding: "utf8",
  });
  expect(pass.status).toBe(0);

  const fail = spawnSync("node", ["scripts/commit-title.mjs", "Bad title"], {
    encoding: "utf8",
  });
  expect(fail.status).toBe(1);
  expect(fail.stderr).toContain("Invalid title");
});

test("computeNextVersion bumps 0.x versions cleanly", () => {
  expect(computeNextVersion("", "patch")).toBe("0.1.0");
  expect(computeNextVersion("v0.1.1", "patch")).toBe("0.1.2");
  expect(computeNextVersion("v0.1.1", "minor")).toBe("0.2.0");
});

test("release notes assemble deterministic highlights, remaining counts, and folded changelog", () => {
  const commits = [
    {
      sha: "aaaaaaa1111111",
      subject: "feat(payees): add payee categories and save scanned QRs (#32)",
      authorName: "amsryq",
    },
    {
      sha: "bbbbbbb2222222",
      subject: "feat: add 1-tap scan saving with smart payee matching",
      authorName: "amsryq",
    },
    {
      sha: "ccccccc3333333",
      subject: "fix(ui): support drag-to-dismiss from scrollable sheets (#29)",
      authorName: "amsryq",
    },
    {
      sha: "ddddddd4444444",
      subject: "perf(storage): preload saved QR library at startup",
      authorName: "amsryq",
    },
    {
      sha: "fffffff6666666",
      subject: "feat(test): record Maestro flows with test:device --record",
      authorName: "amsryq",
    },
    {
      sha: "eeeeeee5555555",
      subject: "refactor(l10n): refine EN and BM localization consistency",
      authorName: "amsryq",
    },
  ];

  const nightly = assembleReleaseNotes({
    version: "0.1.2-nightly.58",
    channel: "nightly",
    shortSha: "eeeeeee",
    since: "v0.1.1",
    repo: "amsryq/QRNow",
    commits,
  });

  expect(nightly).toContain(
    "**0.1.2-nightly.58** (`eeeeeee`) · 6 changes since v0.1.1",
  );
  expect(nightly).toContain(
    "- **Payees.** Add payee categories and save scanned QRs.",
  );
  expect(nightly).toContain(
    "- Add 1-tap scan saving with smart payee matching.",
  );
  expect(nightly).not.toContain("- **Testing.**");
  expect(nightly).toContain(
    "### Plus 2 more bug fixes and performance improvements.",
  );
  expect(nightly).toContain("<summary>Full changelog</summary>");
  expect(nightly).toContain(
    "feat(test): record Maestro flows with test:device --record",
  );
  expect(nightly).toContain(
    "[#32](https://github.com/amsryq/QRNow/pull/32)",
  );
  expect(nightly).toContain(
    "[`bbbbbbb`](https://github.com/amsryq/QRNow/commit/bbbbbbb2222222)",
  );
  expect(nightly).toContain(
    "**Full Changelog**: https://github.com/amsryq/QRNow/compare/v0.1.1...eeeeeee",
  );
});

test("curated JSON highlights compute exact uncovered fix/perf count", () => {
  const commits = [
    { sha: "1111111", subject: "feat(payees): payee pages", authorName: "a" },
    { sha: "2222222", subject: "fix(scan): recover lost scan", authorName: "a" },
    { sha: "3333333", subject: "fix(ui): minor alignment fix", authorName: "a" },
  ];

  const jsonHighlights = JSON.stringify([
    {
      label: "Payee QR decks",
      detail: "Browse and manage every QR code for a payee on one page",
      commits: [1],
    },
    {
      label: "Reliable scan recovery",
      detail: "Scans interrupted during review stay available when you return.",
      commits: [2],
    },
  ]);

  const summary = formatReleaseSummary(commits, jsonHighlights);
  expect(summary).toBe(
    [
      "- **Payee QR decks.** Browse and manage every QR code for a payee on one page.",
      "- **Reliable scan recovery.** Scans interrupted during review stay available when you return.",
      "",
      "### Plus 1 more bug fix.",
    ].join("\n"),
  );
});

test("curated Markdown highlights support single-line escaped newlines and custom footers", () => {
  const commits = [
    { sha: "1111111", subject: "feat(payees): payee pages", authorName: "a" },
    { sha: "2222222", subject: "fix(ui): sheet dismissal", authorName: "a" },
  ];

  const singleLine =
    String.raw`- **Payee decks.** View all saved codes per payee.\n- **Faster saving.** Save scans in one tap.`;
  expect(formatReleaseSummary(commits, singleLine)).toBe(
    [
      "- **Payee decks.** View all saved codes per payee.",
      "- **Faster saving.** Save scans in one tap.",
      "",
      "### Includes 1 bug fix.",
    ].join("\n"),
  );

  expect(
    formatReleaseHeader({
      version: "0.1.2",
      channel: "release",
      changes: 1,
    }),
  ).toBe("**v0.1.2** · 1 change");
});

test("trimPullRequestBody keeps summary prose and drops verification and images", () => {
  const body = [
    "## Summary",
    "",
    "- Add Personal and Business categories to payees.",
    "![screenshot](https://example.com/a.png)",
    "",
    "## Verification",
    "",
    "- bun run verify passed",
  ].join("\n");

  expect(trimPullRequestBody(body)).toBe(
    "- Add Personal and Business categories to payees.",
  );
});
