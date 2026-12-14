import { read } from "./reader";

// PayNet merchant-presented QR acquirer table, 2026-12-14. Partial offline list.
const providers = new Map(
  Object.entries({
    "501664": "Affin Bank",
    "603346": "Bank Islam",
    "501854": "CIMB Bank",
    "588734": "Maybank",
    "564162": "Public Bank",
    "564160": "RHB Bank",
  }),
);

function sen(text: string | undefined) {
  if (!text || text.length > 13 || !/^\d+(?:\.\d{0,2})?$/.test(text)) {
    return null;
  }
  const [ringgit, fraction = ""] = text.split(".");
  return Number(ringgit + fraction.padEnd(2, "0"));
}

export function inspect(raw: string) {
  const result = read(raw);
  if (!result.fields) {
    return result;
  }
  const { fields } = result;
  const get = (path: string) => fields.get(path)?.value;
  const format = get("00"),
    method = get("01"),
    amountText = get("54");
  const amountSen = sen(amountText);
  const qrName = get("59") ?? "",
    city = get("60") ?? "";
  const acquirer = get("26.01") ?? "",
    qrId = get("26.02") ?? "";
  const deviations = [];
  if (format !== "02") {
    deviations.push("format");
  }
  if (amountSen === 0) {
    deviations.push("zeroAmount");
  }
  if (qrName.length > 25) {
    deviations.push("nameLength");
  }
  const flags = [];
  if (amountText) {
    flags.push("amount");
  }
  if (get("62.05")) {
    flags.push("reference");
  }
  if (get("82")) {
    flags.push("integrityPresent");
  }
  const channel = get("62.11");
  return {
    raw,
    fields,
    format,
    method,
    qrName,
    nameLength: qrName.length,
    city,
    cityHint: city.trim() === "MY" ? null : city.trim(),
    category: get("52"),
    acquirer,
    qrId,
    provider: providers.get(acquirer) ?? "Unknown",
    amountText,
    amountSen,
    deviations,
    flags,
    descriptor: get("26.03"),
    reference: get("62.05"),
    integrityLength: get("82")?.length,
    sensitivePaths: [
      "26.04",
      "62.02",
      "62.04",
      "62.06",
      "62.10",
      "62.92",
    ].filter((p) => fields.has(p)),
    promptPaths: Array.from(fields.values())
      .filter((f) => f.value.trim() === "***")
      .map((f) => f.path),
    requests: Array.from(
      get("62.09") ?? "",
      (c) => ({ A: "address", M: "mobile", E: "email" })[c] ?? "unknown",
    ),
    media: channel?.[0] === "5" ? "website" : undefined,
    location: channel?.[1] === "2" ? "remote" : undefined,
    presence: channel?.[2] === "1" ? "unattended" : undefined,
    feePercentText: get("57"),
    alternateName: get("64.01"),
    language: get("64.00"),
  };
}
export type Inspection = Extract<ReturnType<typeof inspect>, { raw: string }>;
export function related(a: Inspection, b: Inspection) {
  return (
    !!a.acquirer && !!a.qrId && a.acquirer === b.acquirer && a.qrId === b.qrId
  );
}
