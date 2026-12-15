import { it, expect } from "bun:test";
import cases from "../docs/qr-cases.json";
import variations from "../docs/qr-variations.json";
import { eligibility, recognize } from "../src/domain/duitnow/eligibility";

it("checks all recognition and MVP verdicts across all fixtures", () => {
  let eligible = 0;
  const all = [...cases, ...variations];
  for (const sample of all) {
    const result = recognize(sample.raw);
    const decision = eligibility(sample.raw);
    const expected =
      sample.verdict !== "review"
        ? sample.verdict
        : "amountSen" in sample &&
            sample.amountSen !== null &&
            sample.amountSen !== undefined
          ? "fixed"
          : "eligible";
    if (result.verdict !== sample.verdict || decision.verdict !== expected) {
      throw new Error("Unexpected decision for synthetic fixture " + sample.id);
    }
    if (decision.verdict === "eligible") {
      if (decision.raw !== sample.raw) {
        throw new Error("Payload changed");
      }
      eligible++;
    }
  }
  expect(eligible).toBe(10);
});
