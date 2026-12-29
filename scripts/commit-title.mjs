import { pathToFileURL } from "node:url";

export const ALLOWED_TYPES = [
  "feat",
  "fix",
  "perf",
  "refactor",
  "docs",
  "test",
  "ci",
  "chore",
  "build",
  "revert",
];

export const RECOMMENDED_SCOPES = [
  "scan",
  "library",
  "payees",
  "handoff",
  "charity",
  "import",
  "ui",
  "l10n",
  "storage",
  "android",
  "ci",
  "docs",
  "test",
];

const MAX_TITLE_LENGTH = 100;
const CONVENTIONAL_RE = /^([a-z]+)(?:\(([^)]*)\))?(!)?: (\S.*)$/;
const SCOPE_PART_RE = /^[a-z][a-z0-9-]*$/;
const PR_SUFFIX_RE = /\s+\(#(\d+)\)$/;
const REVERT_RE = /^Revert ".+"$/;

// Reject capitalized generic verbs ("refactor: Polish ...", "chore: Add ...")
// while allowing proper nouns and acronyms ("DuitNow", "Android", "M3E", "QR").
const CAPITALIZED_VERBS = new Set([
  "Add",
  "Allow",
  "Avoid",
  "Bump",
  "Change",
  "Check",
  "Clean",
  "Cleanup",
  "Convert",
  "Create",
  "Delete",
  "Disable",
  "Drop",
  "Enable",
  "Ensure",
  "Extract",
  "Filter",
  "Fix",
  "Handle",
  "Hide",
  "Implement",
  "Improve",
  "Include",
  "Introduce",
  "Keep",
  "Make",
  "Migrate",
  "Move",
  "Optimize",
  "Polish",
  "Prevent",
  "Publish",
  "Refactor",
  "Remove",
  "Rename",
  "Reorganize",
  "Replace",
  "Restore",
  "Revert",
  "Save",
  "Separate",
  "Show",
  "Simplify",
  "Standardize",
  "Streamline",
  "Support",
  "Switch",
  "Update",
  "Upgrade",
  "Use",
]);

export function parseCommitTitle(rawTitle) {
  const trimmed = String(rawTitle ?? "").trim();
  const prMatch = PR_SUFFIX_RE.exec(trimmed);
  const prNumber = prMatch ? Number(prMatch[1]) : null;
  const withoutPr = prMatch ? trimmed.slice(0, prMatch.index) : trimmed;
  const match = CONVENTIONAL_RE.exec(withoutPr);
  if (!match) {
    return null;
  }
  const [, type, rawScope, bang, description] = match;
  const scopes = rawScope === undefined ? [] : rawScope.split(",");
  return {
    type,
    scope: rawScope ?? null,
    scopes,
    breaking: bang === "!",
    description,
    prNumber,
  };
}

export function validateCommitTitle(rawTitle, options = {}) {
  const { allowPrNumber = false, allowRevert = true } = options;
  const title = String(rawTitle ?? "").trim();
  const errors = [];

  if (!title) {
    return { valid: false, errors: ["Title cannot be empty."] };
  }
  if (/[\r\n]/.test(title)) {
    return { valid: false, errors: ["Title must be a single line."] };
  }
  if (allowRevert && REVERT_RE.test(title)) {
    return { valid: true, errors: [], parsed: null };
  }

  const prMatch = PR_SUFFIX_RE.exec(title);
  if (prMatch && !allowPrNumber) {
    errors.push(
      "Do not include a pull request number like (#123) in a PR title; GitHub appends it on squash merge.",
    );
  }

  const subject = prMatch ? title.slice(0, prMatch.index) : title;
  if (subject.length > MAX_TITLE_LENGTH) {
    errors.push(
      `Title is ${subject.length} characters (maximum ${MAX_TITLE_LENGTH}).`,
    );
  }

  const parsed = parseCommitTitle(title);
  if (!parsed) {
    errors.push(
      `Expected "<type>(<scope>): <summary>" or "<type>: <summary>" with one of: ${ALLOWED_TYPES.join(", ")}.`,
    );
    return { valid: false, errors };
  }

  if (!ALLOWED_TYPES.includes(parsed.type)) {
    errors.push(
      `Unknown commit type "${parsed.type}". Use one of: ${ALLOWED_TYPES.join(", ")}.`,
    );
  }

  if (parsed.scope !== null) {
    if (
      parsed.scope.length === 0 ||
      parsed.scopes.some((part) => !SCOPE_PART_RE.test(part))
    ) {
      errors.push(
        `Scope "(${parsed.scope})" must use lowercase kebab-case identifiers separated by commas (recommended: ${RECOMMENDED_SCOPES.join(", ")}).`,
      );
    }
  }

  if (parsed.description.endsWith(".")) {
    errors.push("Do not end the title with a trailing period.");
  }

  const firstWord = parsed.description.split(/\s+/, 1)[0];
  if (CAPITALIZED_VERBS.has(firstWord)) {
    errors.push(
      `Start the summary with a lowercase verb ("${firstWord.toLowerCase()}" instead of "${firstWord}").`,
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    parsed,
  };
}

function main(argv) {
  let allowPrNumber = false;
  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--allow-pr-number") {
      allowPrNumber = true;
    } else if (arg === "--title" && i + 1 < argv.length) {
      positional.push(argv[++i]);
    } else if (arg === "--help" || arg === "-h") {
      process.stdout.write(
        [
          "Usage: node scripts/commit-title.mjs [--allow-pr-number] [<title>]",
          "Reads PR_TITLE from the environment when no title argument is given.",
          "",
          `Types: ${ALLOWED_TYPES.join(", ")}`,
          `Recommended scopes: ${RECOMMENDED_SCOPES.join(", ")}`,
          "",
        ].join("\n"),
      );
      return 0;
    } else {
      positional.push(arg);
    }
  }

  const title = positional.join(" ") || process.env.PR_TITLE || "";
  const result = validateCommitTitle(title, { allowPrNumber });
  if (result.valid) {
    process.stdout.write(`OK: ${title.trim()}\n`);
    return 0;
  }

  process.stderr.write(`Invalid title: ${title || "(empty)"}\n`);
  for (const error of result.errors) {
    process.stderr.write(`- ${error}\n`);
  }
  process.stderr.write(
    'Example: feat(payees): save scanned QRs with automatic payee matching\n',
  );
  return 1;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exit(main(process.argv.slice(2)));
}
