import { expect, test } from "bun:test";
import cases from "../fixtures/qr-cases.json";
import variations from "../fixtures/qr-variations.json";
import {
  crc16,
  eligibility,
  handoff,
  inspect,
  read,
  recognize,
  related,
} from "../../src/lib/duitnow";

const personal = cases[0].raw;
const append = (extra: string) => {
  const value = personal.slice(0, -8) + extra + "6304";
  return value + crc16(value);
};

for (const fixture of [...cases, ...variations]) {
  test(fixture.id, () => {
    const { raw, verdict } = fixture;
    const code = recognize(raw);
    expect<string>(code.verdict).toBe(verdict);
    const expected =
      "expected" in fixture &&
      typeof fixture.expected === "object" &&
      fixture.expected !== null
        ? fixture.expected
        : {};
    const info = inspect(raw);
    if ("relatedTo" in expected) {
      const other = inspect(
        cases.find((c) => c.id === expected.relatedTo)!.raw,
      );
      if (!info.fields || !other.fields) {
        throw new Error("Expected inspected QR fields");
      }
      expect(related(info, other)).toBe(true);
      expect(raw === other.raw).toBe(
        "exactDuplicate" in expected && expected.exactDuplicate === true,
      );
    } else {
      expect(info).toMatchObject(expected);
    }
    if ("flags" in fixture && fixture.flags) {
      expect(code).toMatchObject({
        qrName: fixture.qrName,
        amountSen: fixture.amountSen,
      });
      if (!("flags" in code)) {
        throw new Error("Expected recognized QR flags");
      }
      expect(code.flags.slice().sort()).toEqual(fixture.flags.slice().sort());
    }
    const mvp = eligibility(raw);
    expect<string>(mvp.verdict).toBe(
      verdict === "review"
        ? [
            "static-with-amount",
            "short-fraction",
            "decimal-point-only-after-integer",
          ].includes(fixture.id)
          ? "fixed"
          : "eligible"
        : verdict,
    );
    if (
      mvp.verdict === "eligible" ||
      mvp.verdict === "dynamic" ||
      mvp.verdict === "fixed"
    ) {
      expect(mvp.raw).toBe(raw);
      for (const field of mvp.fields.values()) {
        expect(raw.slice(field.start, field.end)).toBe(field.value);
      }
    }
    if (verdict === "invalid") {
      expect(mvp).not.toHaveProperty("qrName");
    }
  });
}

test("CRC vector, bad checksum has no fields", () => {
  expect(crc16("123456789")).toBe("29B1");
  expect(inspect(personal.replace("TEST", "FAKE"))).toEqual({
    error: "checksum",
  });
});
test("all truncated prefixes of accepted payloads fail closed", () => {
  for (const { raw } of [...cases, ...variations].filter((c) =>
    ["review", "dynamic"].includes(c.verdict),
  )) {
    for (let i = 0; i < raw.length; i++) {
      expect(read(raw.slice(0, i)).fields).toBeUndefined();
    }
  }
});
test("bounds, controls, duplicate and non-decimal headers", () => {
  for (const input of [
    "0".repeat(2049),
    personal + "\n",
    personal + "\0",
    "\ufffd",
    "0000",
    "0099",
    "00x1a",
  ]) {
    expect(read(input).fields).toBeUndefined();
  }
  expect(
    read(append("8099" + "X".repeat(99))).fields?.get("80")?.value.length,
  ).toBe(99);
  for (const extra of [
    "62100501A0501B",
    "62040500",
    "540100",
    "54030.0",
  ]) {
    expect(eligibility(append(extra)).verdict).toBe("invalid");
  }
  for (const extra of [
    "62070503***",
    "550201",
    "2701A",
    "54011",
    "54139999999999999",
  ]) {
    expect(eligibility(append(extra)).verdict).not.toBe("eligible");
  }
});

test("only eligible sources reach the native boundary, byte for byte", async () => {
  const opened: Array<string> = [];
  const samples = [...cases, ...variations];
  for (const { raw } of samples) {
    await handoff(raw, async (exact) => {
      opened.push(exact);
      return "opened";
    });
  }
  const allowed = samples.filter(
    (c) =>
      c.verdict === "review" &&
      (!("amountSen" in c) || c.amountSen === null || c.amountSen === 0),
  );
  expect(opened.length).toBe(16);
  expect(opened).toEqual(allowed.map((c) => c.raw));
  expect(
    eligibility(cases.find((c) => c.id === "dynamic-with-amount")!.raw),
  ).toMatchObject({ verdict: "dynamic", amountSen: 1000 });
});

test("supports standard optional static tag 62 metadata and 32-hex integrity", () => {
  const validExtras = [
    ["621402100123456789", ["62.02"]], // mobile
    ["62130409LOYAL1234", ["62.04"]], // loyalty number
    ["62130609LABEL1234", ["62.06"]], // customer label (e.g. TNG personal QR)
    ["62100806LUNCH1", []], // transaction purpose (non-prompt)
    ["62141010TAX1234567", ["62.10"]], // merchant tax ID
    ["62071103521", []], // channel
    ["8232" + "a1".repeat(16), []], // 32-hex integrity
  ] as const;
  for (const [extra, expectedSensitive] of validExtras) {
    const raw = append(extra);
    const result = eligibility(raw);
    expect(result.verdict).toBe("eligible");
    if (result.verdict !== "eligible") {
      throw new Error(`Expected eligible for ${extra}`);
    }
    expect(result.raw).toBe(raw);
    expect(result.sensitivePaths).toEqual([...expectedSensitive]);
  }
  for (const invalidExtra of [
    "62300626" + "A".repeat(26), // 62.06 > 25
    "62060602  ", // blank 62.06
    "62201016" + "1".repeat(16), // 62.10 > 15
    "620811045210", // 62.11 > 3
  ]) {
    expect(eligibility(append(invalidExtra)).verdict).toBe("invalid");
  }
  // Unsupported tag 82 length still stays unsupported.
  expect(eligibility(append("8224" + "a".repeat(24)))).toEqual({
    verdict: "unsupported",
    reason: "integrity",
  });
  // Prompt placeholders inside newly allowed tag 62 fields stay unsupported.
  expect(eligibility(append("62070803***"))).toEqual({
    verdict: "unsupported",
    reason: "feature",
  });
});

test("allows real-world bank-accepted variations with compatibility deviations", () => {
  const format01NoAmt = (() => {
    const body = personal.replace(/^000202/, "000201").slice(0, -4);
    return body + crc16(body);
  })();
  expect(eligibility(format01NoAmt)).toMatchObject({
    verdict: "eligible",
    deviations: ["format"],
  });
  expect(eligibility(append("8240" + "ab".repeat(20)))).toMatchObject({
    verdict: "eligible",
    deviations: ["integrityLength"],
  });
  expect(eligibility(append("61040000"))).toMatchObject({
    verdict: "eligible",
    deviations: ["postal"],
  });
  expect(eligibility(append("62120108INVOICE1"))).toMatchObject({
    verdict: "eligible",
    deviations: ["billNumber"],
  });
  // JomPAY remains unsupported.
  expect(eligibility(append("62109006SAMPLE"))).toEqual({
    verdict: "unsupported",
    reason: "bill",
  });
});
