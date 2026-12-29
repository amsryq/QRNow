import { inspectQrPayload } from "../qr/metadata";
import type { LibraryItem, Payee } from "../../types/models";

export type PayeeMatchConfidence = "auto" | "possible";

export type PayeeMatchCandidate = {
  readonly payee: Payee;
  readonly matchedQrId: string;
  readonly matchedQrName: string;
  readonly score: number;
  readonly confidence: PayeeMatchConfidence;
};

export type PayeeMatchResult = {
  readonly best: PayeeMatchCandidate | null;
  readonly candidates: ReadonlyArray<PayeeMatchCandidate>;
};

const AUTO_THRESHOLD = 0.85;
const POSSIBLE_THRESHOLD = 0.62;
const AMBIGUITY_MARGIN = 0.06;
const TRUNCATION_RAW_LENGTH = 23;

const MULTI_WORD_SALUTATIONS: ReadonlyArray<ReadonlyArray<string>> = [
  ["TAN", "SRI"],
  ["PUAN", "SRI"],
  ["TOH", "PUAN"],
  ["DATO", "SRI"],
  ["DATO", "SERI"],
  ["DATUK", "SRI"],
  ["DATUK", "SERI"],
  ["YANG", "BERHORMAT"],
  ["YANG", "MULIA"],
];

// Only strip bank-injected salutations/titles; keep legal IC names like CHE, WAN, NIK.
const SINGLE_WORD_SALUTATIONS = new Set([
  "ENCIK",
  "EN",
  "CIK",
  "PUAN",
  "PN",
  "TUAN",
  "TN",
  "MR",
  "MRS",
  "MS",
  "MISS",
  "MDM",
  "MADAM",
  "SIR",
  "DR",
  "PROF",
  "IR",
  "TS",
  "AR",
  "SR",
  "HJ",
  "HAJI",
  "HJH",
  "HAJAH",
  "DATO",
  "DATUK",
  "DATIN",
  "TUN",
  "YB",
  "YBM",
  "USTAZ",
  "USTAZAH",
]);

type BusinessKind = "sdn_bhd" | "enterprise" | "trading" | "other";

const MULTI_WORD_BUSINESS_SUFFIXES: ReadonlyArray<{
  readonly words: ReadonlyArray<string>;
  readonly kind: BusinessKind;
}> = [
  { words: ["SENDIRIAN", "BERHAD"], kind: "sdn_bhd" },
  { words: ["SDN", "BHD"], kind: "sdn_bhd" },
  { words: ["SDN", "BH"], kind: "sdn_bhd" },
  { words: ["SDN", "B"], kind: "sdn_bhd" },
];

const SINGLE_WORD_BUSINESS_SUFFIXES = new Map<string, BusinessKind>([
  ["SDN", "sdn_bhd"],
  ["BHD", "sdn_bhd"],
  ["BERHAD", "sdn_bhd"],
  ["SENDIRIAN", "sdn_bhd"],
  ["ENTERPRISE", "enterprise"],
  ["ENT", "enterprise"],
  ["TRADING", "trading"],
  ["TRDG", "trading"],
  ["PLT", "other"],
  ["LLP", "other"],
  ["MALAYSIA", "other"],
  ["CO", "other"],
  ["CORP", "other"],
  ["CORPORATION", "other"],
  ["INC", "other"],
  ["LTD", "other"],
  ["LIMITED", "other"],
]);

const TRUNCATED_BUSINESS_PREFIXES: ReadonlyArray<{
  readonly full: string;
  readonly kind: BusinessKind;
}> = [
  { full: "SENDIRIAN", kind: "sdn_bhd" },
  { full: "BERHAD", kind: "sdn_bhd" },
  { full: "ENTERPRISE", kind: "enterprise" },
  { full: "TRADING", kind: "trading" },
  { full: "MALAYSIA", kind: "other" },
];

const GIVEN_NAME_ALIASES = new Map<string, string>([
  ["MUHAMMAD", "@MUHAMMAD"],
  ["MOHAMMAD", "@MUHAMMAD"],
  ["MOHAMAD", "@MUHAMMAD"],
  ["MUHAMAD", "@MUHAMMAD"],
  ["MOHAMMED", "@MUHAMMAD"],
  ["MUHAMMED", "@MUHAMMAD"],
  ["MOHD", "@MUHAMMAD"],
  ["MUHD", "@MUHAMMAD"],
  ["MHD", "@MUHAMMAD"],
  ["MD", "@MUHAMMAD"],
  ["ABDUL", "@ABDUL"],
  ["ABD", "@ABDUL"],
  ["SYED", "@SYED"],
  ["SY", "@SYED"],
  ["TENGKU", "@TENGKU"],
  ["TKU", "@TENGKU"],
  ["TG", "@TENGKU"],
  ["SHARIFAH", "@SHARIFAH"],
  ["SH", "@SHARIFAH"],
  ["SITI", "@SITI"],
  ["ST", "@SITI"],
]);

const LOW_INFO_TOKENS = new Set([
  "@MUHAMMAD",
  "@ABDUL",
  "@SITI",
  "NUR",
  "NOOR",
  "NOR",
  "NURUL",
  "AHMAD",
  "NIK",
  "WAN",
  "TAN",
  "LIM",
  "LEE",
  "WONG",
  "NG",
  "ONG",
  "CHAN",
  "CHONG",
  "GOH",
  "LOW",
  "KUMAR",
  "DEVI",
  "KEDAI",
  "RESTORAN",
  "WARUNG",
  "GERAI",
  "KAFE",
  "CAFE",
  "PASAR",
  "KLINIK",
  "FARMASI",
  "SYARIKAT",
  "PERNIAGAAN",
  "MASJID",
  "SURAU",
  "MART",
  "STORE",
  "SHOP",
  "RESOURCES",
  "SOLUTIONS",
  "SERVICES",
  "HOLDINGS",
  "GROUP",
  "AND",
  "DAN",
  "THE",
  "OF",
]);

type ConnectorKind = "male" | "female" | "neutral";

type ParsedToken = {
  readonly raw: string;
  readonly canonical: string;
  readonly connector: ConnectorKind | null;
  readonly weight: number;
};

type NormalizedQrName = {
  readonly raw: string;
  readonly likelyTruncated: boolean;
  readonly businessKind: BusinessKind | null;
  readonly allTokens: ReadonlyArray<ParsedToken>;
  readonly coreTokens: ReadonlyArray<ParsedToken>;
  readonly connectorKinds: ReadonlySet<ConnectorKind>;
  readonly coreJoined: string;
  readonly coreCompact: string;
};

function isConnector(
  token: string,
  index: number,
  total: number,
  likelyTruncated: boolean,
): ConnectorKind | null {
  if (token === "@AL") {
    return "male";
  }
  if (token === "@AP") {
    return "female";
  }
  // Patronymic connectors never appear as the very first token of a name.
  if (index === 0) {
    return null;
  }
  const isTrailing = index === total - 1;
  // When a 25-char name is cut off mid-BINTI ("... B", "... BI", "... BIN", "... BINT"),
  // B/BI/BIN could belong to either BIN or BINTI (neutral), while BINT is female.
  if (isTrailing && likelyTruncated) {
    if (token === "B" || token === "BI" || token === "BIN") {
      return "neutral";
    }
    if (token === "BINT" || token === "BINTI" || token === "BTE" || token === "BT") {
      return "female";
    }
    if (token === "ANAK" || token === "AK") {
      return "neutral";
    }
    return null;
  }
  if (token === "BIN" || token === "IBN" || token === "IBNI") {
    return "male";
  }
  // Single-letter "B" is only a connector between words (never trailing like "PLAN B").
  if (token === "B" && !isTrailing) {
    return "male";
  }
  if (token === "BINTI" || token === "BTE" || token === "BT") {
    return "female";
  }
  if (token === "ANAK" || token === "AK") {
    return "neutral";
  }
  return null;
}

function tokenWeight(canonical: string): number {
  if (LOW_INFO_TOKENS.has(canonical)) {
    return 0.35;
  }
  if (canonical.length <= 2) {
    return 0.55;
  }
  return 1;
}

function stripLeadingSalutations(tokens: Array<string>): Array<string> {
  const result = [...tokens];
  let changed = true;
  while (changed && result.length > 1) {
    changed = false;
    for (const phrase of MULTI_WORD_SALUTATIONS) {
      if (
        result.length > phrase.length &&
        phrase.every((word, idx) => result[idx] === word)
      ) {
        result.splice(0, phrase.length);
        changed = true;
        break;
      }
    }
    if (!changed && result.length > 1 && SINGLE_WORD_SALUTATIONS.has(result[0])) {
      result.shift();
      changed = true;
    }
  }
  return result;
}

function stripTrailingBusinessSuffixes(
  tokens: Array<string>,
  likelyTruncated: boolean,
): { readonly tokens: Array<string>; readonly businessKind: BusinessKind | null } {
  const result = [...tokens];
  let businessKind: BusinessKind | null = null;
  let changed = true;
  while (changed && result.length > 1) {
    changed = false;
    for (const suffix of MULTI_WORD_BUSINESS_SUFFIXES) {
      if (
        result.length > suffix.words.length &&
        suffix.words.every(
          (word, idx) => result[result.length - suffix.words.length + idx] === word,
        )
      ) {
        result.splice(result.length - suffix.words.length, suffix.words.length);
        businessKind ??= suffix.kind;
        changed = true;
        break;
      }
    }
    if (changed) {
      continue;
    }
    const last = result.at(-1);
    if (!last) {
      break;
    }
    const singleKind = SINGLE_WORD_BUSINESS_SUFFIXES.get(last);
    if (singleKind) {
      result.pop();
      businessKind ??= singleKind;
      changed = true;
      continue;
    }
    if (likelyTruncated && last.length >= 3) {
      const truncatedMatch = TRUNCATED_BUSINESS_PREFIXES.find(
        (entry) => entry.full.startsWith(last) && entry.full !== last,
      );
      if (truncatedMatch) {
        result.pop();
        businessKind ??= truncatedMatch.kind;
        changed = true;
      }
    }
  }
  return { tokens: result, businessKind };
}

function normalizeQrName(rawInput: string): NormalizedQrName {
  const trimmed = rawInput.trim();
  const likelyTruncated = trimmed.length >= TRUNCATION_RAW_LENGTH;

  let text = trimmed
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036f]/g, "")
    .toUpperCase();

  // Remove parenthesized "(M)" / "(MALAYSIA)" markers often added to business names.
  text = text.replaceAll(/\(\s*(?:M|MY|MALAYSIA)\s*\)/g, " ");

  // Protect slash-separated Malaysian connectors and suffixes before splitting.
  text = text
    .replaceAll(/\bA\s*\/\s*L\b/g, " @AL ")
    .replaceAll(/\bS\s*\/\s*O\b/g, " @AL ")
    .replaceAll(/\bA\s*\/\s*P\b/g, " @AP ")
    .replaceAll(/\bD\s*\/\s*O\b/g, " @AP ")
    .replaceAll(/\bS\s*\/\s*B\b/g, " SDN BHD ");

  // Join intra-word apostrophes (A'ISYAH -> AISYAH, O'CONNOR -> OCONNOR).
  text = text.replaceAll(/['’`]/g, "");
  text = text.replaceAll("&", " AND ");
  text = text.replaceAll(/[^A-Z0-9@]+/g, " ");

  let rawTokens = text.split(/\s+/).filter(Boolean);
  rawTokens = stripLeadingSalutations(rawTokens);
  const strippedBusiness = stripTrailingBusinessSuffixes(rawTokens, likelyTruncated);
  rawTokens = strippedBusiness.tokens;

  const allTokens: Array<ParsedToken> = rawTokens.map((tok, index) => {
    const connector = isConnector(tok, index, rawTokens.length, likelyTruncated);
    if (connector) {
      return {
        raw: tok,
        canonical:
          connector === "male"
            ? "@M_CONN"
            : connector === "female"
              ? "@F_CONN"
              : "@N_CONN",
        connector,
        weight: 0,
      };
    }
    const canonical = GIVEN_NAME_ALIASES.get(tok) ?? tok;
    return {
      raw: tok,
      canonical,
      connector: null,
      weight: tokenWeight(canonical),
    };
  });

  const coreTokens = allTokens.filter((token) => token.connector === null);
  const connectorKinds = new Set<ConnectorKind>(
    allTokens.flatMap((token) => (token.connector ? [token.connector] : [])),
  );

  return {
    raw: trimmed,
    likelyTruncated,
    businessKind: strippedBusiness.businessKind,
    allTokens,
    coreTokens,
    connectorKinds,
    coreJoined: coreTokens.map((t) => t.canonical).join(" "),
    coreCompact: coreTokens.map((t) => t.raw).join(""),
  };
}

function hasGenderConflict(a: NormalizedQrName, b: NormalizedQrName): boolean {
  return (
    (a.connectorKinds.has("male") && b.connectorKinds.has("female")) ||
    (a.connectorKinds.has("female") && b.connectorKinds.has("male"))
  );
}

function editDistance(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) {
    return 3;
  }
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let curr = new Array<number>(n + 1);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function phoneticKey(token: string): string {
  return token
    .replace(/^@/, "")
    .replaceAll("SY", "SH")
    .replaceAll("OO", "U")
    .replaceAll("EE", "I")
    .replaceAll("PH", "F")
    .replaceAll("KH", "K")
    .replaceAll(/([A-Z])\1+/g, "$1");
}

type TokenSim = {
  readonly score: number;
  readonly editFuzzy: boolean;
};

const NO_SIM: TokenSim = { score: 0, editFuzzy: false };

function tokenSimilarity(
  a: ParsedToken,
  b: ParsedToken,
  allowPrefixFromA: boolean,
  allowPrefixFromB: boolean,
): TokenSim {
  if (a.canonical === b.canonical) {
    return { score: 1, editFuzzy: false };
  }
  // Never fuzzy-match two different canonicalized titles/given names (e.g. @MUHAMMAD vs @ABDUL).
  if (a.canonical.startsWith("@") || b.canonical.startsWith("@")) {
    // Allow prefix match when a truncated name cuts off e.g. "MUHAM" of "MUHAMMAD".
    if (allowPrefixFromA && a.raw.length >= 3 && b.raw.startsWith(a.raw)) {
      return { score: 0.94, editFuzzy: false };
    }
    if (allowPrefixFromB && b.raw.length >= 3 && a.raw.startsWith(b.raw)) {
      return { score: 0.94, editFuzzy: false };
    }
    return NO_SIM;
  }
  if (allowPrefixFromA && a.raw.length >= 2 && b.raw.startsWith(a.raw)) {
    return { score: a.raw.length >= 3 ? 0.94 : 0.84, editFuzzy: false };
  }
  if (allowPrefixFromB && b.raw.length >= 2 && a.raw.startsWith(b.raw)) {
    return { score: b.raw.length >= 3 ? 0.94 : 0.84, editFuzzy: false };
  }
  // Single-letter initial match (e.g. "R" vs "RAZAK").
  if (
    (a.raw.length === 1 && b.raw.length >= 3 && b.raw.startsWith(a.raw)) ||
    (b.raw.length === 1 && a.raw.length >= 3 && a.raw.startsWith(b.raw))
  ) {
    return { score: 0.8, editFuzzy: false };
  }
  // Phonetic match for common Malaysian spelling variants (SYAFIQ/SHAFIQ, NOOR/NUR, AISYAH/AISHAH).
  if (a.raw.length >= 3 && b.raw.length >= 3 && phoneticKey(a.raw) === phoneticKey(b.raw)) {
    return { score: 0.92, editFuzzy: false };
  }
  // Non-phonetic typo match: only on longer tokens sharing the same initial letter
  // (avoids siblings like KEONG/LEONG, CHENG/SHENG, FARIS/FARID, HANIS/HANIM),
  // and flagged as editFuzzy so typo-only pairs surface as "possible" rather than auto-merging.
  const minLen = Math.min(a.raw.length, b.raw.length);
  if (minLen >= 6 && a.raw[0] === b.raw[0]) {
    const dist = editDistance(a.raw, b.raw);
    if (dist === 1) {
      return { score: 0.8, editFuzzy: true };
    }
    if (dist === 2 && minLen >= 9) {
      return { score: 0.76, editFuzzy: true };
    }
  }
  return NO_SIM;
}

function hasConnectorAfterPrefix(
  longer: NormalizedQrName,
  matchedCoreCount: number,
): boolean {
  let seenCore = 0;
  for (const token of longer.allTokens) {
    if (token.connector !== null) {
      if (seenCore === matchedCoreCount) {
        return true;
      }
      continue;
    }
    seenCore++;
    if (seenCore > matchedCoreCount) {
      break;
    }
  }
  return false;
}

function hasBusinessVsPersonalConflict(
  a: NormalizedQrName,
  b: NormalizedQrName,
): boolean {
  const aPersonal = a.connectorKinds.size > 0;
  const bPersonal = b.connectorKinds.size > 0;
  return (
    (a.businessKind !== null && bPersonal) ||
    (b.businessKind !== null && aPersonal)
  );
}

function hasConflictingBusinessKinds(
  a: NormalizedQrName,
  b: NormalizedQrName,
): boolean {
  return (
    a.businessKind !== null &&
    b.businessKind !== null &&
    a.businessKind !== b.businessKind &&
    a.businessKind !== "other" &&
    b.businessKind !== "other"
  );
}

function scoreOrderedPrefix(
  shorter: NormalizedQrName,
  longer: NormalizedQrName,
): number {
  const sTokens = shorter.coreTokens;
  const lTokens = longer.coreTokens;
  if (sTokens.length === 0 || sTokens.length > lTokens.length) {
    return 0;
  }

  let matchedWeight = 0;
  let totalShortWeight = 0;
  let distinctiveMatched = 0;
  let usedEditFuzzy = false;

  for (let i = 0; i < sTokens.length; i++) {
    const s = sTokens[i];
    const l = lTokens[i];
    const isLast = i === sTokens.length - 1;
    // Strictly gate token prefix matching on actual 25-char truncation so distinct names
    // like "MUHAMMAD ALI" vs "MUHAMMAD ALIF" or "NURUL AIN" vs "NURUL AINA" never match.
    const allowPrefixFromShort = isLast && shorter.likelyTruncated;
    const sim = tokenSimilarity(s, l, allowPrefixFromShort, false);
    if (sim.score < 0.75) {
      return 0;
    }
    if (sim.editFuzzy) {
      usedEditFuzzy = true;
    }
    totalShortWeight += s.weight;
    matchedWeight += s.weight * sim.score;
    if (s.weight >= 1 && sim.score >= 0.85) {
      distinctiveMatched++;
    }
  }

  if (totalShortWeight === 0) {
    return 0;
  }

  const weightedAvg = matchedWeight / totalShortWeight;
  const cap = usedEditFuzzy ? 0.79 : 0.99;

  // Same number of core tokens and every position matched cleanly.
  if (sTokens.length === lTokens.length) {
    if (distinctiveMatched === 0) {
      return sTokens.length === 1 ? 0.55 : Math.min(0.79, weightedAvg);
    }
    return Math.min(cap, weightedAvg);
  }

  // Shorter name was truncated at/near the 25-char PayNet limit.
  if (shorter.likelyTruncated) {
    if (distinctiveMatched >= 1 && matchedWeight >= 1.2) {
      return Math.min(cap, 0.88 + 0.07 * weightedAvg);
    }
    if (sTokens.length >= 2 && matchedWeight >= 0.85) {
      return Math.min(cap, 0.86);
    }
    return 0.72;
  }

  // Shorter name is not near 25 chars: check if the remaining tail on `longer`
  // starts with a patronymic connector (e.g. "AMIRUL HAKIM" vs "AMIRUL HAKIM BIN RAZAK").
  const patronymicTail =
    !hasBusinessVsPersonalConflict(shorter, longer) &&
    hasConnectorAfterPrefix(longer, sTokens.length);
  if (patronymicTail) {
    if (distinctiveMatched >= 2 || (distinctiveMatched >= 1 && matchedWeight >= 1.3)) {
      return Math.min(cap, 0.86 + 0.06 * weightedAvg);
    }
    if (distinctiveMatched >= 1 && matchedWeight >= 0.9) {
      return 0.76;
    }
    return 0.55;
  }

  // Non-patronymic extra trailing tokens (e.g. "KOPI KAMPUNG" vs "KOPI KAMPUNG BANGI"):
  // surface as a possible match rather than forcing an auto-merge across branches.
  if (distinctiveMatched >= 2) {
    return 0.76;
  }
  if (distinctiveMatched >= 1 && totalShortWeight >= 1.2) {
    return 0.68;
  }
  return 0.45;
}

function scoreCompactPrefix(
  shorter: NormalizedQrName,
  longer: NormalizedQrName,
): number {
  const s = shorter.coreCompact;
  const l = longer.coreCompact;
  if (s.length === 0 || l.length === 0 || s.length > l.length) {
    return 0;
  }
  if (s === l) {
    const hasDistinctive = shorter.coreTokens.some((t) => t.weight >= 1);
    return hasDistinctive || shorter.coreTokens.length >= 2 ? 0.97 : 0.65;
  }
  if (shorter.likelyTruncated && l.startsWith(s) && s.length >= 10) {
    const distinctive = shorter.coreTokens.filter((t) => t.weight >= 1).length;
    if (distinctive >= 1) {
      return 0.93;
    }
  }
  return 0;
}

function scoreTokenSet(a: NormalizedQrName, b: NormalizedQrName): number {
  const aTokens = a.coreTokens;
  const bTokens = b.coreTokens;
  if (aTokens.length === 0 || bTokens.length === 0) {
    return 0;
  }

  const usedB = new Set<number>();
  let matchedWeightA = 0;
  let matchedWeightB = 0;
  let distinctiveMatched = 0;
  let unmatchedDistinctiveA = 0;
  let usedEditFuzzy = false;

  for (let i = 0; i < aTokens.length; i++) {
    const tokA = aTokens[i];
    let bestIdx = -1;
    let bestSim: TokenSim = NO_SIM;
    for (let j = 0; j < bTokens.length; j++) {
      if (usedB.has(j)) {
        continue;
      }
      const allowPrefixA = i === aTokens.length - 1 && a.likelyTruncated;
      const allowPrefixB = j === bTokens.length - 1 && b.likelyTruncated;
      const sim = tokenSimilarity(tokA, bTokens[j], allowPrefixA, allowPrefixB);
      if (sim.score > bestSim.score) {
        bestSim = sim;
        bestIdx = j;
      }
    }
    if (bestIdx >= 0 && bestSim.score >= 0.76) {
      usedB.add(bestIdx);
      if (bestSim.editFuzzy) {
        usedEditFuzzy = true;
      }
      matchedWeightA += tokA.weight * bestSim.score;
      matchedWeightB += bTokens[bestIdx].weight * bestSim.score;
      if (tokA.weight >= 1 && bTokens[bestIdx].weight >= 1 && bestSim.score >= 0.85) {
        distinctiveMatched++;
      }
    } else if (tokA.weight >= 1) {
      unmatchedDistinctiveA++;
    }
  }

  let unmatchedDistinctiveB = 0;
  for (let j = 0; j < bTokens.length; j++) {
    if (!usedB.has(j) && bTokens[j].weight >= 1) {
      unmatchedDistinctiveB++;
    }
  }

  if (distinctiveMatched === 0 && !usedEditFuzzy) {
    return 0;
  }

  const totalWeightA = aTokens.reduce((sum, t) => sum + t.weight, 0);
  const totalWeightB = bTokens.reduce((sum, t) => sum + t.weight, 0);
  if (totalWeightA === 0 || totalWeightB === 0) {
    return 0;
  }

  const precision = matchedWeightA / totalWeightA;
  const recall = matchedWeightB / totalWeightB;
  if (precision + recall === 0) {
    return 0;
  }
  const f1 = (2 * precision * recall) / (precision + recall);

  // Contradiction guardrail: both names have distinctive unmatched tokens
  // (e.g. "AHMAD BIN RAZAK" vs "ALI BIN RAZAK", "LIM WEI JIE" vs "LIM MEI LING",
  // or "KOPI KAMPUNG BANGI" vs "KOPI KAMPUNG KAJANG").
  if (unmatchedDistinctiveA > 0 && unmatchedDistinctiveB > 0) {
    return Math.min(0.55, f1 * 0.65);
  }

  const cap = usedEditFuzzy ? 0.79 : 0.94;

  // Exact same token set in a different order (e.g. "TAN WEI MING" vs "WEI MING TAN").
  if (
    unmatchedDistinctiveA === 0 &&
    unmatchedDistinctiveB === 0 &&
    usedB.size === aTokens.length &&
    usedB.size === bTokens.length
  ) {
    return Math.min(cap, distinctiveMatched >= 2 ? f1 : Math.min(0.88, f1));
  }

  // Subset match (one side has extra token(s), e.g. English name added: "DAVID TAN WEI MING").
  if (
    (unmatchedDistinctiveA === 0 || unmatchedDistinctiveB === 0) &&
    distinctiveMatched >= 2
  ) {
    return Math.min(usedEditFuzzy ? 0.76 : 0.88, f1 * 0.96);
  }

  return Math.min(0.75, f1 * 0.9);
}

function scoreNormalizedQrNames(a: NormalizedQrName, b: NormalizedQrName): number {
  if (a.coreTokens.length === 0 || b.coreTokens.length === 0) {
    return 0;
  }

  if (hasGenderConflict(a, b)) {
    return 0.25;
  }

  const businessPersonalConflict = hasBusinessVsPersonalConflict(a, b);
  const conflictingBusiness = hasConflictingBusinessKinds(a, b);

  if (a.coreJoined === b.coreJoined) {
    const hasDistinctive = a.coreTokens.some((t) => t.weight >= 1);
    // Avoid auto-matching bare generic/low-info single words like "MUHAMMAD" vs "MOHD"
    // or "RESTORAN" vs "RESTORAN ENTERPRISE" unless the raw text itself matches.
    if (!hasDistinctive && a.coreTokens.length === 1) {
      return a.raw.toUpperCase() === b.raw.toUpperCase() ? 1 : 0.55;
    }
    if (conflictingBusiness && a.coreTokens.length <= 1) {
      return 0.74;
    }
    if (businessPersonalConflict) {
      return 0.78;
    }
    return 1;
  }

  const [shorter, longer] =
    a.coreTokens.length <= b.coreTokens.length ? [a, b] : [b, a];

  const orderedScore = scoreOrderedPrefix(shorter, longer);
  const compactScore = scoreCompactPrefix(
    a.coreCompact.length <= b.coreCompact.length ? a : b,
    a.coreCompact.length <= b.coreCompact.length ? b : a,
  );
  const setScore = scoreTokenSet(a, b);

  let best = Math.max(orderedScore, compactScore, setScore);
  if (businessPersonalConflict || (conflictingBusiness && shorter.coreTokens.length <= 1)) {
    best = Math.min(best, 0.78);
  }
  return best;
}

export function scoreQrNameMatch(
  incomingQrName: string,
  savedQrName: string,
): number {
  return scoreNormalizedQrNames(
    normalizeQrName(incomingQrName),
    normalizeQrName(savedQrName),
  );
}

type IndexedSavedQr = {
  readonly payee: Payee;
  readonly qrId: string;
  readonly qrName: string;
  readonly normalized: NormalizedQrName;
};

export type PayeeMatchIndex = ReadonlyArray<IndexedSavedQr>;

export function indexSavedPayeeQrs(
  payees: ReadonlyArray<Payee>,
  items: ReadonlyArray<LibraryItem>,
): PayeeMatchIndex {
  if (payees.length === 0) {
    return [];
  }
  const payeesById = new Map(payees.map((payee) => [payee.id, payee]));
  const indexed: Array<IndexedSavedQr> = [];
  for (const item of items) {
    if (item.kind !== "qr") {
      continue;
    }
    const payee = payeesById.get(item.payeeId);
    if (!payee) {
      continue;
    }
    // Strictly index the encoded QR name (field 59), never display/contact names.
    const qrName = inspectQrPayload(item.payload).code?.qrName.trim();
    if (!qrName) {
      continue;
    }
    indexed.push({
      payee,
      qrId: item.id,
      qrName,
      normalized: normalizeQrName(qrName),
    });
  }
  return indexed;
}

export function findMatchingPayeesFromIndex(
  incomingQrName: string,
  index: PayeeMatchIndex,
): PayeeMatchResult {
  if (!incomingQrName.trim() || index.length === 0) {
    return { best: null, candidates: [] };
  }

  const incoming = normalizeQrName(incomingQrName);
  const bestPerPayee = new Map<
    string,
    {
      readonly payee: Payee;
      readonly qrId: string;
      readonly qrName: string;
      readonly score: number;
    }
  >();

  for (const entry of index) {
    const score = scoreNormalizedQrNames(incoming, entry.normalized);
    if (score < POSSIBLE_THRESHOLD) {
      continue;
    }
    const current = bestPerPayee.get(entry.payee.id);
    if (!current || score > current.score) {
      bestPerPayee.set(entry.payee.id, {
        payee: entry.payee,
        qrId: entry.qrId,
        qrName: entry.qrName,
        score,
      });
    }
  }

  const rawCandidates = [...bestPerPayee.values()]
    .map((hit) => ({
      payee: hit.payee,
      matchedQrId: hit.qrId,
      matchedQrName: hit.qrName,
      score: hit.score,
    }))
    .sort((left, right) => right.score - left.score);

  const ambiguousTop =
    rawCandidates.length >= 2 &&
    rawCandidates[0].score >= AUTO_THRESHOLD &&
    rawCandidates[0].score - rawCandidates[1].score < AMBIGUITY_MARGIN;

  const candidates: Array<PayeeMatchCandidate> = rawCandidates.map(
    (candidate, position) => ({
      ...candidate,
      confidence:
        position === 0 && !ambiguousTop && candidate.score >= AUTO_THRESHOLD
          ? "auto"
          : "possible",
    }),
  );

  const best = candidates[0]?.confidence === "auto" ? candidates[0] : null;
  return { best, candidates };
}

export function findMatchingPayees(
  incomingQrName: string,
  payees: ReadonlyArray<Payee>,
  items: ReadonlyArray<LibraryItem>,
): PayeeMatchResult {
  if (!incomingQrName.trim() || payees.length === 0) {
    return { best: null, candidates: [] };
  }
  return findMatchingPayeesFromIndex(
    incomingQrName,
    indexSavedPayeeQrs(payees, items),
  );
}
