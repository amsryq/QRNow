import { inspect } from "./inspection";
import type { Inspection } from "./inspection";

export type InvalidReason =
  | "input"
  | "structure"
  | "checksum"
  | "missing"
  | "amount"
  | "field";

export type UnsupportedReason =
  | "unrelated"
  | "format"
  | "network"
  | "method"
  | "nameLength"
  | "bill"
  | "cashOut"
  | "feature"
  | "integrity";

export type BankHandoffResult =
  | "opened"
  | "missing_app"
  | "unavailable"
  | "mismatch"
  | "storage"
  | "pending"
  | "launch"
  | "cleanup";

export type HandoffOutcome = BankHandoffResult | "blocked";

const allowed = new Set([
  "00",
  "01",
  "26",
  "26.00",
  "26.01",
  "26.02",
  "26.03",
  "26.04",
  "52",
  "53",
  "54",
  "58",
  "59",
  "60",
  "61",
  "62",
  "62.01",
  "62.02",
  "62.03",
  "62.04",
  "62.05",
  "62.06",
  "62.07",
  "62.08",
  "62.10",
  "62.11",
  "63",
  "82",
]);

function invalid(reason: InvalidReason) {
  return { verdict: "invalid", reason } as const;
}

function unsupported(reason: UnsupportedReason) {
  return { verdict: "unsupported", reason } as const;
}

function profile(info: Inspection) {
  const {
    fields,
    format,
    method,
    acquirer,
    qrId,
    category,
    qrName,
    city,
    amountText,
    amountSen,
  } = info;
  const get = (path: string) => fields.get(path)?.value;
  if (format !== "01" && format !== "02") {
    return unsupported("format");
  }
  if (
    !method ||
    !category ||
    !get("53") ||
    !get("58") ||
    !get("26.00") ||
    !acquirer.trim() ||
    !qrId ||
    !qrName.trim() ||
    !city.trim()
  ) {
    return invalid("missing");
  }
  if (
    get("26.00") !== "A0000006150001" ||
    get("53") !== "458" ||
    get("58") !== "MY"
  ) {
    return unsupported("network");
  }
  if (method !== "11" && method !== "12") {
    return unsupported("method");
  }
  if (amountText && !amountSen && !(format === "01" && amountSen === 0)) {
    return invalid("amount");
  }
  const integrity = get("82");
  if (
    !/^\d{4}$/.test(category) ||
    acquirer.length > 6 ||
    !/^[a-zA-Z0-9]{1,28}$/.test(qrId) ||
    city.length > 15
  ) {
    return invalid("field");
  }
  for (const [path, max] of [
    ["26.03", 20],
    ["26.04", 15],
    ["62.01", 25],
    ["62.02", 25],
    ["62.03", 25],
    ["62.04", 25],
    ["62.05", 25],
    ["62.06", 25],
    ["62.07", 25],
    ["62.08", 25],
    ["62.10", 15],
    ["62.11", 3],
  ] as const) {
    const value = get(path);
    if (value && (!value.trim() || value.length > max)) {
      return invalid("field");
    }
  }
  if (acquirer === "898989" || get("62.90") || get("62.91")) {
    return unsupported("bill");
  }
  if (category === "6010") {
    return unsupported("cashOut");
  }
  if (
    info.promptPaths.length ||
    Array.from(fields.keys()).some((p) => !allowed.has(p))
  ) {
    return unsupported("feature");
  }
  if (
    integrity &&
    !/^(?:[a-fA-F0-9]{16}|[a-fA-F0-9]{32}|[a-fA-F0-9]{40}|[a-fA-F0-9]{64})$/.test(
      integrity,
    )
  ) {
    return unsupported("integrity");
  }
  return {
    verdict: method === "12" ? ("dynamic" as const) : ("review" as const),
    ...info,
  };
}

export function recognize(raw: string) {
  const result = inspect(raw);
  if (!result.fields) {
    return result.error === "unrelated"
      ? unsupported(result.error)
      : invalid(result.error);
  }
  return profile(result);
}

export function eligibility(raw: string) {
  const code = recognize(raw);
  if (code.verdict !== "review") {
    return code;
  }
  return code.amountText !== undefined && code.amountSen !== 0
    ? { ...code, verdict: "fixed" as const }
    : { ...code, verdict: "eligible" as const };
}

export type RecognitionResult = ReturnType<typeof recognize>;
export type QrEligibility = ReturnType<typeof eligibility>;
export type RecognizedQr = Extract<QrEligibility, { raw: string }>;

// Re-read the immutable source immediately before the only native handoff.
export async function handoff(
  raw: string,
  open: (exact: string) => Promise<BankHandoffResult>,
): Promise<HandoffOutcome> {
  const checked = eligibility(raw);
  if (checked.verdict !== "eligible") {
    return "blocked";
  }
  return open(checked.raw);
}

export function formatQrTag(raw: string): string {
  return "QR #" + raw.slice(-4);
}
