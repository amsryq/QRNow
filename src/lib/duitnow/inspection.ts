import { findProviderByAcquirerId } from "../../features/banks/catalog";
import { read } from "./reader";

type Deviation =
  | "format"
  | "zeroAmount"
  | "nameLength"
  | "postal"
  | "billNumber"
  | "integrityLength";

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
  const postal = get("61");
  const integrity = get("82");
  const deviations: Array<Deviation> = [];
  if (format !== "02") {
    deviations.push("format");
  }
  if (amountSen === 0) {
    deviations.push("zeroAmount");
  }
  if (qrName.length > 25) {
    deviations.push("nameLength");
  }
  if (postal && !/^\d{5}$/.test(postal)) {
    deviations.push("postal");
  }
  if (get("62.01")) {
    deviations.push("billNumber");
  }
  if (integrity && /^[a-fA-F0-9]{40}$/.test(integrity)) {
    deviations.push("integrityLength");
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
  const matchedProvider = findProviderByAcquirerId(acquirer);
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
    providerId: matchedProvider?.id ?? null,
    provider: matchedProvider?.name ?? null,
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
