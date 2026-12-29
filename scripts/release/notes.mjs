import { execFileSync } from "node:child_process";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseCommitTitle } from "../commit-title.mjs";

const MAX_HIGHLIGHTS = 7;
const PR_BODY_LIMIT = 300;
const RELEASE_TAG_RE = /^v0\.\d+\.\d+$/;
const INTERNAL_SCOPES = new Set(["ci", "docs", "test"]);
const SCOPE_LABELS = {
  android: "Android",
  charity: "Charity",
  ci: "CI",
  docs: "Docs",
  handoff: "Bank handoff",
  import: "QR import",
  l10n: "Localization",
  library: "Saved library",
  payees: "Payees",
  scan: "Scanning",
  storage: "Storage",
  test: "Testing",
  ui: "Interface",
};

export const HIGHLIGHT_GUIDELINES = [
  `Write up to ${MAX_HIGHLIGHTS} bullet points for QRNow release notes.`,
  "Give a feature a bullet only when it lets users do something new, removes a real limitation, or meaningfully simplifies a common flow.",
  "Lead with new capabilities. Give a bug fix its own bullet only when it fixes data loss, broken scanning/saving, or a core workflow failure.",
  "Leave routine fixes, polish, refactors, docs, tests, and CI work in the remaining count and full changelog.",
  'Each bullet has a short feature name and one plain-language sentence (<= 20 words) saying what users can do or what now works: `- **Short name.** One sentence.`',
  "Use product names users see in the app (Saved, Recent scans, Charity, DuitNow QR). Leave out internal module names, PR numbers, and em dashes.",
  "Stop when qualifying changes run out (zero bullets is fine for maintenance releases).",
].join("\n");

function plural(count, singular, pluralForm = `${singular}s`) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function sentenceCase(text) {
  const trimmed = text.trim();
  if (!trimmed) {return "";}
  return trimmed[0].toUpperCase() + trimmed.slice(1);
}

function ensurePeriod(text) {
  const trimmed = text.trim();
  if (!trimmed) {return "";}
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function formatScopeLabel(scopes) {
  if (!scopes || scopes.length === 0) {return null;}
  const primary = scopes[0].toLowerCase();
  if (SCOPE_LABELS[primary]) {
    return SCOPE_LABELS[primary];
  }
  return primary
    .split("-")
    .map((word) => sentenceCase(word))
    .join(" ");
}

function remainingKind(types) {
  const hasFix = types.includes("fix");
  const hasPerf = types.includes("perf");
  const count = types.length;
  if (hasFix && hasPerf) {
    return "bug fixes and performance improvements";
  }
  if (hasPerf) {
    return count === 1
      ? "performance improvement"
      : "performance improvements";
  }
  return count === 1 ? "bug fix" : "bug fixes";
}

function isUserFacingParsed(parsed) {
  if (!parsed) {
    return false;
  }
  if (parsed.scopes.length === 0) {
    return true;
  }
  return !parsed.scopes.every((scope) =>
    INTERNAL_SCOPES.has(scope.toLowerCase()),
  );
}

function collectFixPerfTypes(commits, coveredIndices = new Set()) {
  const types = [];
  for (let i = 0; i < commits.length; i += 1) {
    if (coveredIndices.has(i + 1)) {
      continue;
    }
    const parsed = parseCommitTitle(commits[i].subject);
    if (
      isUserFacingParsed(parsed) &&
      (parsed.type === "fix" || parsed.type === "perf")
    ) {
      types.push(parsed.type);
    }
  }
  return types;
}

function parseJsonHighlights(raw) {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }
  const list = Array.isArray(parsed) ? parsed : parsed?.highlights;
  if (!Array.isArray(list)) {
    return null;
  }
  const items = [];
  for (const entry of list.slice(0, MAX_HIGHLIGHTS)) {
    if (!entry || typeof entry !== "object") {continue;}
    const label = String(entry.label ?? "").trim().replace(/\.$/, "");
    const detail = String(entry.detail ?? "").trim();
    if (!label || !detail) {continue;}
    const commits = Array.isArray(entry.commits)
      ? entry.commits.filter((id) => Number.isInteger(id) && id > 0)
      : [];
    items.push({ label, detail: ensurePeriod(detail), commits });
  }
  return items;
}

function normalizeMarkdownHighlights(raw) {
  // Support literal `\n` sequences when pasted into GitHub's single-line dispatch input.
  const normalized = raw.includes("\n") ? raw : raw.replaceAll(String.raw`\n`, "\n");
  const lines = normalized
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const bullets = [];
  let customFooter = null;

  for (const line of lines) {
    if (/^###\s+/.test(line)) {
      customFooter = line;
      continue;
    }
    const stripped = line.replace(/^[-*]\s+/, "").trim();
    if (!stripped) {continue;}
    bullets.push(`- ${stripped}`);
  }

  return {
    bullets: bullets.slice(0, MAX_HIGHLIGHTS),
    customFooter,
  };
}

export function formatReleaseHeader({ version, channel, shortSha, changes, since }) {
  const cleanVersion = version.replace(/^v/, "");
  const countText = plural(changes, "change");
  if (channel === "nightly") {
    const shaPart = shortSha ? ` (\`${shortSha}\`)` : "";
    const sincePart = since ? ` since ${since}` : "";
    return `**${cleanVersion}**${shaPart} · ${countText}${sincePart}`;
  }
  return `**v${cleanVersion}** · ${countText}`;
}

export function formatReleaseSummary(commits, rawHighlights = "") {
  const trimmed = String(rawHighlights ?? "").trim();

  if (trimmed) {
    const jsonItems = parseJsonHighlights(trimmed);
    if (jsonItems !== null) {
      const covered = new Set(jsonItems.flatMap((item) => item.commits));
      const bullets = jsonItems.map(
        ({ label, detail }) => `- **${label}.** ${detail}`,
      );
      const remaining = collectFixPerfTypes(commits, covered);
      if (remaining.length === 0) {
        return bullets.join("\n") || "Maintenance and internal improvements.";
      }
      const kind = remainingKind(remaining);
      return bullets.length > 0
        ? `${bullets.join("\n")}\n\n### Plus ${remaining.length} more ${kind}.`
        : `**${remaining.length} ${kind}.**`;
    }

    const { bullets, customFooter } = normalizeMarkdownHighlights(trimmed);
    const fixPerf = collectFixPerfTypes(commits);
    const parts = [];
    if (bullets.length > 0) {
      parts.push(bullets.join("\n"));
    }
    if (customFooter) {
      parts.push(customFooter);
    } else if (fixPerf.length > 0) {
      const kind = remainingKind(fixPerf);
      parts.push(
        bullets.length > 0
          ? `### Includes ${fixPerf.length} ${kind}.`
          : `**${fixPerf.length} ${kind}.**`,
      );
    }
    return parts.join("\n\n") || "Maintenance and internal improvements.";
  }

  // Automatic deterministic summary (nightly builds or zero-AI dispatch fallback).
  const featureBullets = [];
  const covered = new Set();
  for (let i = 0; i < commits.length; i += 1) {
    const parsed = parseCommitTitle(commits[i].subject);
    if (!isUserFacingParsed(parsed) || parsed.type !== "feat") {
      continue;
    }
    if (featureBullets.length >= MAX_HIGHLIGHTS) {
      break;
    }
    covered.add(i + 1);
    const scopeLabel = formatScopeLabel(parsed.scopes);
    const detail = ensurePeriod(sentenceCase(parsed.description));
    featureBullets.push(
      scopeLabel ? `- **${scopeLabel}.** ${detail}` : `- ${detail}`,
    );
  }

  const remaining = collectFixPerfTypes(commits, covered);
  if (featureBullets.length === 0 && remaining.length === 0) {
    return "Maintenance and internal improvements.";
  }
  if (remaining.length === 0) {
    return featureBullets.join("\n");
  }
  const kind = remainingKind(remaining);
  return featureBullets.length > 0
    ? `${featureBullets.join("\n")}\n\n### Plus ${remaining.length} more ${kind}.`
    : `**${remaining.length} ${kind}.**`;
}

function formatChangelogItem(commit, repo) {
  const prMatch = /\s+\(#(\d+)\)$/.exec(commit.subject);
  const shortSha = commit.sha.slice(0, 7);
  if (prMatch) {
    const title = commit.subject.slice(0, prMatch.index);
    const prNumber = prMatch[1];
    const ref = repo
      ? `[#${prNumber}](https://github.com/${repo}/pull/${prNumber})`
      : `#${prNumber}`;
    return `- ${title} (${ref})`;
  }
  const ref = repo
    ? `[\`${shortSha}\`](https://github.com/${repo}/commit/${commit.sha})`
    : `\`${shortSha}\``;
  return `- ${commit.subject} (${ref})`;
}

export function formatFullChangelog({ commits, repo, since, compareTarget }) {
  const features = [];
  const fixes = [];
  const other = [];

  for (const commit of commits) {
    const parsed = parseCommitTitle(commit.subject);
    const line = formatChangelogItem(commit, repo);
    if (parsed?.type === "feat") {
      features.push(line);
    } else if (parsed && (parsed.type === "fix" || parsed.type === "perf")) {
      fixes.push(line);
    } else {
      other.push(line);
    }
  }

  const sections = [];
  if (features.length > 0) {
    sections.push(`### Features\n\n${features.join("\n")}`);
  }
  if (fixes.length > 0) {
    sections.push(`### Fixes & Performance\n\n${fixes.join("\n")}`);
  }
  if (other.length > 0) {
    sections.push(`### Other Changes\n\n${other.join("\n")}`);
  }

  if (repo && compareTarget) {
    const link = since
      ? `https://github.com/${repo}/compare/${since}...${compareTarget}`
      : `https://github.com/${repo}/commits/${compareTarget}`;
    sections.push(`**Full Changelog**: ${link}`);
  }

  const body = sections.join("\n\n");
  return `<details>\n<summary>Full changelog</summary>\n\n${body}\n\n</details>\n`;
}

export function assembleReleaseNotes({
  version,
  channel = "release",
  shortSha = "",
  since = "",
  compareTarget = "",
  repo = "",
  commits,
  highlights = "",
}) {
  const header = formatReleaseHeader({
    version,
    channel,
    shortSha,
    changes: commits.length,
    since,
  });
  const summary = formatReleaseSummary(commits, highlights);
  const changelog = formatFullChangelog({
    commits,
    repo,
    since,
    compareTarget:
      compareTarget ||
      (channel === "nightly" ? shortSha : `v${version.replace(/^v/, "")}`),
  });
  return [header, summary, changelog].filter(Boolean).join("\n\n");
}

export function trimPullRequestBody(body, limit = PR_BODY_LIMIT) {
  const [prose = ""] = String(body ?? "").split(
    /\n#+\s*(?:Verification|Test|Testing|Screenshots|Not in this change)\b/i,
  );
  const text = prose
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "" && !/^\s*[!|#<]/.test(line))
    .join(" ")
    .replaceAll(/\s+/g, " ")
    .trim();
  if (text.length <= limit) {return text;}
  return `${text.slice(0, limit).replace(/[\uD800-\uDBFF]$/, "")}...`;
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

export function detectRepoFromGit() {
  if (process.env.GITHUB_REPOSITORY) {
    return process.env.GITHUB_REPOSITORY;
  }
  try {
    const url = git(["remote", "get-url", "origin"]);
    const match = /github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/.exec(url);
    return match ? match[1] : "";
  } catch {
    return "";
  }
}

export function findLatestReleaseTag(excludeTag = "") {
  try {
    const tags = git(["tag", "--list", "v0.*", "--sort=-v:refname"])
      .split(/\r?\n/)
      .map((tag) => tag.trim())
      .filter((tag) => RELEASE_TAG_RE.test(tag) && tag !== excludeTag);
    return tags[0] ?? "";
  } catch {
    return "";
  }
}

export function computeNextVersion(latestTag, bump = "patch") {
  if (!latestTag) {return "0.1.0";}
  const [, minorStr, patchStr] = /^v0\.(\d+)\.(\d+)$/.exec(latestTag) ?? [];
  if (minorStr === undefined) {return "0.1.0";}
  const minor = Number(minorStr);
  const patch = Number(patchStr);
  return bump === "minor" ? `0.${minor + 1}.0` : `0.${minor}.${patch + 1}`;
}

export function readCommits(since, ref = "HEAD") {
  const range = since ? `${since}..${ref}` : ref;
  const output = git([
    "log",
    "--reverse",
    "--no-merges",
    "--format=%H%x1f%s%x1f%an",
    range,
  ]);
  if (!output) {return [];}
  return output
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [sha = "", subject = "", authorName = ""] = line.split("\u001f");
      return { sha, subject, authorName };
    });
}

function fetchPullRequestBodies(repo, numbers) {
  const bodies = new Map();
  if (!repo || numbers.length === 0) {return bodies;}
  const [owner, name] = repo.split("/");
  if (!owner || !name) {return bodies;}

  const fields = numbers
    .map((num) => `pr${num}: pullRequest(number: ${num}) { body }`)
    .join(" ");
  const query = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { ${fields} } }`;
  try {
    const stdout = execFileSync(
      "gh",
      [
        "api",
        "graphql",
        "-f",
        `query=${query}`,
        "-f",
        `owner=${owner}`,
        "-f",
        `name=${name}`,
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    const data = JSON.parse(stdout)?.data?.repository ?? {};
    for (const [alias, pr] of Object.entries(data)) {
      if (pr?.body) {
        bodies.set(Number(alias.slice(2)), trimPullRequestBody(pr.body));
      }
    }
  } catch {
    // Offline or gh unavailable; commit subjects alone are enough.
  }
  return bodies;
}

function runPrepare({ since, ref, bump, repo }) {
  const previousTag = since ?? findLatestReleaseTag();
  const nextVersion = computeNextVersion(previousTag, bump);
  const commits = readCommits(previousTag, ref);
  if (commits.length === 0) {
    process.stderr.write(
      `No commits found${previousTag ? ` since ${previousTag}` : ""}.\n`,
    );
    return 1;
  }

  const prNumbers = [
    ...new Set(
      commits
        .map((commit) => parseCommitTitle(commit.subject)?.prNumber)
        .filter((num) => Number.isInteger(num)),
    ),
  ];
  const prBodies = fetchPullRequestBodies(repo, prNumbers);

  const lines = [
    `Next version: v${nextVersion} (bump=${bump}, ${plural(commits.length, "change")}${previousTag ? ` since ${previousTag}` : ""})`,
    "",
    "Commits:",
  ];

  for (let i = 0; i < commits.length; i += 1) {
    const commit = commits[i];
    const prNumber = parseCommitTitle(commit.subject)?.prNumber;
    lines.push(`[${i + 1}] ${commit.subject}`);
    const body = prNumber ? prBodies.get(prNumber) : "";
    if (body) {
      lines.push(`  > ${body}`);
    }
  }

  lines.push(
    "",
    "Highlight guidelines:",
    HIGHLIGHT_GUIDELINES,
    "",
    "Return either Markdown bullets or JSON with commit indices:",
    '  [{"label":"Short name","detail":"One plain-language sentence.","commits":[1,2]}]',
    "",
    "Dispatch with curated highlights (no AI in CI):",
    `  gh workflow run android-release.yml -f bump=${bump} -f highlights='<json-or-bullets>'`,
    "Or dispatch with automatic deterministic notes:",
    `  gh workflow run android-release.yml -f bump=${bump}`,
    "",
  );

  process.stdout.write(lines.join("\n"));
  return 0;
}

function parseArgs(argv) {
  const opts = {
    prepare: false,
    bump: "patch",
    channel: "release",
    ref: "HEAD",
    since: undefined,
    version: "",
    compareTarget: "",
    repo: "",
    highlights: undefined,
    highlightsFile: "",
    output: "",
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case "--prepare":
        opts.prepare = true;
        break;
      case "--bump":
        opts.bump = argv[++i] ?? "patch";
        break;
      case "--channel":
        opts.channel = argv[++i] ?? "release";
        break;
      case "--ref":
        opts.ref = argv[++i] ?? "HEAD";
        break;
      case "--since":
        opts.since = argv[++i] ?? "";
        break;
      case "--version":
        opts.version = argv[++i] ?? "";
        break;
      case "--compare-target":
        opts.compareTarget = argv[++i] ?? "";
        break;
      case "--repo":
        opts.repo = argv[++i] ?? "";
        break;
      case "--highlights":
        opts.highlights = argv[++i] ?? "";
        break;
      case "--highlights-file":
        opts.highlightsFile = argv[++i] ?? "";
        break;
      case "--output":
        opts.output = argv[++i] ?? "";
        break;
      case "--help":
      case "-h":
        opts.help = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }
  return opts;
}

function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    return 1;
  }

  if (opts.help) {
    process.stdout.write(
      [
        "Usage:",
        "  node scripts/release/notes.mjs --prepare [--since <tag>] [--bump patch|minor]",
        "  node scripts/release/notes.mjs --version <ver> [--channel release|nightly] [--since <tag>] [--ref <sha>] [--highlights <text> | --highlights-file <path>] [--output <path>]",
        "",
      ].join("\n"),
    );
    return 0;
  }

  const repo = opts.repo || detectRepoFromGit();
  if (opts.prepare) {
    return runPrepare({
      since: opts.since,
      ref: opts.ref,
      bump: opts.bump,
      repo,
    });
  }

  if (!opts.version) {
    process.stderr.write("Missing required --version <version>.\n");
    return 1;
  }

  const currentTag =
    opts.channel === "nightly" ? "nightly" : `v${opts.version.replace(/^v/, "")}`;
  const since =
    opts.since !== undefined ? opts.since : findLatestReleaseTag(currentTag);
  const shortSha = git(["rev-parse", "--short=7", opts.ref]);
  const commits = readCommits(since, opts.ref);

  let highlights =
    opts.highlights !== undefined
      ? opts.highlights
      : (process.env.RELEASE_HIGHLIGHTS ?? "");
  if (opts.highlightsFile) {
    highlights = readFileSync(opts.highlightsFile, "utf8");
  }

  const notes = assembleReleaseNotes({
    version: opts.version,
    channel: opts.channel,
    shortSha,
    since,
    compareTarget: opts.compareTarget,
    repo,
    commits,
    highlights,
  });

  if (opts.output) {
    const tmp = `${opts.output}.tmp`;
    writeFileSync(tmp, notes, "utf8");
    renameSync(tmp, opts.output);
  } else {
    process.stdout.write(notes);
  }
  return 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exit(main(process.argv.slice(2)));
}
