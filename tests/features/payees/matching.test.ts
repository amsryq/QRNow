import { expect, test } from "bun:test";
import { crc16 } from "../../../src/lib/duitnow";
import { findMatchingPayees, scoreQrNameMatch } from "../../../src/features/payees/matching";
import { makePayee, makeQr } from "../../support/factories";

function tlv(id: string, value: string): string {
  return `${id}${value.length.toString().padStart(2, "0")}${value}`;
}

function buildDuitNowPayload(name: string, acquirer = "588734", mcc = "0000"): string {
  const merchant =
    tlv("00", "A0000006150001") +
    tlv("01", acquirer) +
    tlv("02", "EXAMPLEONLY");
  const body =
    tlv("00", "02") +
    tlv("01", "11") +
    tlv("26", merchant) +
    tlv("52", mcc) +
    tlv("53", "458") +
    tlv("58", "MY") +
    tlv("59", name) +
    tlv("60", "BANGI") +
    "6304";
  return body + crc16(body);
}

test("matches identical names across case, spacing, punctuation, and salutations", () => {
  expect(
    scoreQrNameMatch("ENCIK MUHAMMAD ALI BIN ABU", "Muhammad Ali Bin Abu"),
  ).toBeGreaterThanOrEqual(0.95);
  expect(
    scoreQrNameMatch("CIK NURUL AISYAH BINTI HAMID", "Nurul A'isyah Bt. Hamid"),
  ).toBeGreaterThanOrEqual(0.95);
  expect(
    scoreQrNameMatch("DATO' DR. AHMAD FAIZAL", "AHMAD FAIZAL"),
  ).toBeGreaterThanOrEqual(0.95);
  expect(
    scoreQrNameMatch("PUAN SITI AMINAH BTE SALLEH", "SITI AMINAH BINTI SALLEH"),
  ).toBeGreaterThanOrEqual(0.95);
  expect(
    scoreQrNameMatch("KUMAR A/L SUBRAMANIAM", "KUMAR S/O SUBRAMANIAM"),
  ).toBeGreaterThanOrEqual(0.95);
  expect(
    scoreQrNameMatch("LINGGANG ANAK BANTING", "LINGGANG AK BANTING"),
  ).toBeGreaterThanOrEqual(0.95);
  expect(
    scoreQrNameMatch("KOPI KAMPUNG SDN. BHD.", "KOPI KAMPUNG S/B"),
  ).toBeGreaterThanOrEqual(0.95);
  expect(
    scoreQrNameMatch("KOPI KAMPUNG (M) SDN BHD", "KOPI KAMPUNG MALAYSIA SDN BHD"),
  ).toBeGreaterThanOrEqual(0.95);
  expect(
    scoreQrNameMatch("KEDAI BUKU JAYA ENTERPRIS", "KEDAI BUKU JAYA ENTERPRISE"),
  ).toBeGreaterThanOrEqual(0.95);
});

test("matches 25-character truncated Malaysian names including mid-BINTI cuts", () => {
  // CIMB prepends ENCIK and truncates at 25 chars; Maybank omits ENCIK and truncates at 25 chars.
  const cimb = "ENCIK MUHAMMAD AMIRUL HAK"; // 25 chars
  const maybank = "MUHAMMAD AMIRUL HAKIM BIN"; // 25 chars
  const tng = "Muhammad Amirul Hakim Bin Razak"; // 31 chars

  expect(scoreQrNameMatch(cimb, maybank)).toBeGreaterThanOrEqual(0.85);
  expect(scoreQrNameMatch(cimb, tng)).toBeGreaterThanOrEqual(0.85);
  expect(scoreQrNameMatch(maybank, tng)).toBeGreaterThanOrEqual(0.85);

  // Female name truncated mid-BINTI at 23-25 chars must still auto-match full BINTI QR.
  const fullFemale = "NURUL AISYAH SYAFIQAH BINTI ABU";
  expect(scoreQrNameMatch("NURUL AISYAH SYAFIQAH BIN", fullFemale)).toBeGreaterThanOrEqual(0.85);
  expect(scoreQrNameMatch("NURUL AISYAH SYAFIQAH BI", fullFemale)).toBeGreaterThanOrEqual(0.85);
  expect(scoreQrNameMatch("NURUL AISYAH SYAFIQAH B", fullFemale)).toBeGreaterThanOrEqual(0.85);
  expect(scoreQrNameMatch("NURUL AISYAH SYAFIQ BINT", "NURUL AISYAH SYAFIQ BINTI ABU")).toBeGreaterThanOrEqual(0.85);
});

test("matches Malaysian given-name abbreviations, initials, phonetic variants, and reordering", () => {
  expect(
    scoreQrNameMatch("MOHD HAZIQ B ISMAIL", "MUHAMMAD HAZIQ BIN ISMAIL"),
  ).toBeGreaterThanOrEqual(0.95);
  expect(
    scoreQrNameMatch("ABD RAHMAN BIN OMAR", "ABDUL RAHMAN BIN OMAR"),
  ).toBeGreaterThanOrEqual(0.95);
  expect(
    scoreQrNameMatch("MUHAMMAD AMIRUL HAKIM B R", "MUHAMMAD AMIRUL HAKIM BIN RAZAK"),
  ).toBeGreaterThanOrEqual(0.85);
  expect(
    scoreQrNameMatch("SYAFIQ HAKIM BIN AZMAN", "SHAFIQ HAKIM BIN AZMAN"),
  ).toBeGreaterThanOrEqual(0.85);
  expect(
    scoreQrNameMatch("TAN WEI MING", "WEI MING TAN"),
  ).toBeGreaterThanOrEqual(0.85);
  expect(
    scoreQrNameMatch("AMIRUL HAKIM", "AMIRUL HAKIM BIN RAZAK"),
  ).toBeGreaterThanOrEqual(0.85);
});

test("rejects false positives for non-truncated prefixes, 1-edit siblings, trailing B, CHE, and business conflicts", () => {
  // Non-truncated prefix pairs must NEVER auto-merge
  expect(scoreQrNameMatch("MUHAMMAD ALI", "MUHAMMAD ALIF")).toBeLessThan(0.62);
  expect(scoreQrNameMatch("NURUL AIN", "NURUL AINA")).toBeLessThan(0.62);
  expect(scoreQrNameMatch("MUHAMMAD AMIR", "MUHAMMAD AMIRUL")).toBeLessThan(0.62);
  expect(scoreQrNameMatch("SITI NUR", "SITI NURUL")).toBeLessThan(0.62);
  expect(scoreQrNameMatch("MUHAMMAD SYAFIQ", "MUHAMMAD SYAFIQAH")).toBeLessThan(0.62);
  expect(scoreQrNameMatch("RESTORAN ALI", "RESTORAN ALIF")).toBeLessThan(0.62);

  // 1-edit siblings / near-homographs must NEVER auto-merge
  expect(scoreQrNameMatch("TAN CHEE KEONG", "TAN CHEE LEONG")).toBeLessThan(0.85);
  expect(scoreQrNameMatch("LIM WEI CHENG", "LIM WEI SHENG")).toBeLessThan(0.85);
  expect(scoreQrNameMatch("AHMAD FARIS", "AHMAD FARID")).toBeLessThan(0.85);
  expect(scoreQrNameMatch("NURUL HANIS", "NURUL HANIM")).toBeLessThan(0.85);

  // Trailing non-connector "B" on non-truncated names must NOT be stripped
  expect(scoreQrNameMatch("PLAN B", "PLAN")).toBeLessThan(0.85);
  expect(scoreQrNameMatch("LOT B", "LOT")).toBeLessThan(0.85);

  // Legal name component "CHE" must NOT be stripped
  expect(scoreQrNameMatch("CHE MAT", "MAT")).toBeLessThan(0.85);

  // Bare generic words or conflicting business/personal suffixes must NOT auto-merge
  expect(scoreQrNameMatch("MUHAMMAD", "MOHD")).toBeLessThan(0.85);
  expect(scoreQrNameMatch("RESTORAN", "RESTORAN ENTERPRISE")).toBeLessThan(0.85);
  expect(scoreQrNameMatch("MAJU ENTERPRISE", "MAJU TRADING")).toBeLessThan(0.85);
  expect(scoreQrNameMatch("AMIRUL HAKIM TRADING", "AMIRUL HAKIM BIN RAZAK")).toBeLessThan(0.85);

  // Same father, different person
  expect(
    scoreQrNameMatch("AHMAD BIN RAZAK", "ALI BIN RAZAK"),
  ).toBeLessThan(0.62);
  // Same common given name, different second name
  expect(
    scoreQrNameMatch("MUHAMMAD HAKIM", "MUHAMMAD DANIAL"),
  ).toBeLessThan(0.62);
  // Same surname, different given names
  expect(
    scoreQrNameMatch("LIM WEI JIE", "LIM MEI LING"),
  ).toBeLessThan(0.62);
  // Gender connector clash
  expect(
    scoreQrNameMatch("NURUL AIN BINTI RAZAK", "NURUL AIN BIN RAZAK"),
  ).toBeLessThan(0.5);
  // Generic business words only
  expect(
    scoreQrNameMatch("RESTORAN ALI SDN BHD", "RESTORAN ABU SDN BHD"),
  ).toBeLessThan(0.62);
  // Two different branches
  expect(
    scoreQrNameMatch("KOPI KAMPUNG BANGI", "KOPI KAMPUNG KAJANG"),
  ).toBeLessThan(0.62);
  // Branch vs base name should be possible (not auto)
  const branchScore = scoreQrNameMatch("KOPI KAMPUNG BANGI", "KOPI KAMPUNG SDN BHD");
  expect(branchScore).toBeGreaterThanOrEqual(0.62);
  expect(branchScore).toBeLessThan(0.85);
});

test("findMatchingPayees matches strictly on encoded QR names, not custom or contact names", () => {
  const ali = makePayee("p-ali", "Custom Nickname", {
    nameOverride: "Bro",
    lookupKey: "k1",
    cachedName: "Contact Amirul",
  });
  const other = makePayee("p-other", "MUHAMMAD AMIRUL HAKIM BIN RAZAK");

  const items = [
    // Payee `ali` actually owns the Amirul QR (even though display name is "Bro").
    makeQr("q1", ali.id, buildDuitNowPayload("MUHAMMAD AMIRUL HAKIM BIN", "588734"), {
      qrNameOverride: "Completely Unrelated Label",
    }),
    // Payee `other` has Amirul as its manualName, but its saved QR belongs to someone else.
    makeQr("q2", other.id, buildDuitNowPayload("KEDAI BUKU JAYA SDN BHD", "588735", "5999")),
  ];

  const result = findMatchingPayees("ENCIK MUHAMMAD AMIRUL HAK", [ali, other], items);
  expect(result.best?.payee.id).toBe(ali.id);
  expect(result.best?.matchedQrName).toBe("MUHAMMAD AMIRUL HAKIM BIN");
  expect(result.best?.confidence).toBe("auto");
  expect(result.candidates).toHaveLength(1);
});

test("downgrades ambiguous ties between two payees to possible instead of auto-selecting", () => {
  const first = makePayee("p1", "Amirul Personal");
  const second = makePayee("p2", "Amirul Side Hustle");
  const items = [
    makeQr("q1", first.id, buildDuitNowPayload("MUHAMMAD AMIRUL HAKIM", "588734")),
    makeQr("q2", second.id, buildDuitNowPayload("MUHAMMAD AMIRUL HAKIM", "588735")),
  ];

  const result = findMatchingPayees("ENCIK MUHAMMAD AMIRUL HAKIM", [first, second], items);
  expect(result.best).toBeNull();
  expect(result.candidates).toHaveLength(2);
  expect(result.candidates.every((c) => c.confidence === "possible")).toBe(true);
});
