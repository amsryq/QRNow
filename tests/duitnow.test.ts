import { expect, test } from "bun:test";
import cases from "../docs/qr-cases.json";
import variations from "../docs/qr-variations.json";
import { inspect, related } from "../src/domain/duitnow/inspection";
import {
  recognize,
  eligibility,
  handoff,
} from "../src/domain/duitnow/eligibility";
import { crc16, read } from "../src/domain/duitnow/reader";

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
      expect(info.fields && other.fields && related(info, other)).toBe(true);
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
    "61040000",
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
      c.verdict === "review" && (!("amountSen" in c) || c.amountSen === null),
  );
  expect(opened.length).toBe(10);
  expect(opened).toEqual(allowed.map((c) => c.raw));
  expect(
    eligibility(cases.find((c) => c.id === "dynamic-with-amount")!.raw),
  ).toMatchObject({ verdict: "dynamic", amountSen: 1000 });
});
