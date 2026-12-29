import { expect, test } from "bun:test";
import cases from "../../fixtures/qr-cases.json";
import { createPayee } from "../../../src/features/payees/model";
import { createSqliteLibraryRepository } from "../../../src/storage/libraryRepository";
import {
  cardPose,
  cardWidth,
  clamp,
  destination,
  dragDistance,
  stretch,
} from "../../../src/features/qr/deckMotion";
import { createInMemoryConnection } from "../../support/sqlite";

test("deck proposal math preserves the intended card geometry", () => {
  expect(cardWidth).toBe(236);
  expect(dragDistance).toBeCloseTo(236 * 0.62 * Math.PI);
  expect(clamp(-3, -2, 2)).toBe(-2);
  expect(clamp(1, -2, 2)).toBe(1);
  expect(cardPose(0)).toEqual({
    x: 0,
    rotation: 0,
    scale: 1,
    opacity: 1,
    depth: 1000,
    dim: 0,
  });
  expect(cardPose(1).x).toBeCloseTo(22);
  expect(cardPose(-1).rotation).toBeCloseTo(0);
  expect(cardPose(2).opacity).toBe(1);
  expect(cardPose(2.6).scale).toBeCloseTo(0.818);
  expect(cardPose(2.6).opacity).toBe(0);
});

test("deck stretch resists either edge and leaves in-range positions alone", () => {
  expect(stretch(1.25, 3)).toBe(1.25);
  expect(stretch(-10, 3)).toBeCloseTo((-0.3 * 10) / 11);
  expect(stretch(13, 3)).toBeCloseTo(3 + (0.3 * 10) / 11);
  expect(stretch(1, 0)).toBeCloseTo(0.3 / 2);
});

test("deck destination handles threshold movement, flings, and end clamps", () => {
  expect(destination(1, 1, 0, 4)).toBe(1);
  expect(destination(1, 1.13, 0, 4)).toBe(2);
  expect(destination(1, 0.87, 0, 4)).toBe(0);
  expect(destination(1, 1, 1.21, 4)).toBe(2);
  expect(destination(1, 1, -1.21, 4)).toBe(0);
  expect(destination(1, 4, 100, 4)).toBe(2); // one card per release, even for a long fling
  expect(destination(0, 0, -20, 4)).toBe(0);
  expect(destination(4, 4, 20, 4)).toBe(4);
  expect(destination(0, 0, 0, 0)).toBe(0);
});

test("removePayee removes its QR entries and compacts remaining order", async () => {
  const connection = createInMemoryConnection();
  const repo = createSqliteLibraryRepository(connection);
  try {
    const payees = [createPayee("A"), createPayee("B")];
    const sequence = [
      ["a1", "a", cases[0].raw],
      ["b1", "b", cases[1].raw],
      ["a2", "a", cases[2].raw],
      ["b2", "b", cases[3].raw],
    ] as const;
    for (const [id, owner, payload] of sequence) {
      await repo.saveQr({
        id,
        payload,
        qrType: "Personal",
        payee: payees[owner === "a" ? 0 : 1],
      });
    }

    await repo.removePayee(payees[0].id);
    const snapshot = await repo.loadSnapshot();
    expect(snapshot.items.map((item) => [item.id, item.position])).toEqual([
      ["b2", 0],
      ["b1", 1],
    ]);
    expect(snapshot.payees.map((payee) => payee.id)).toEqual([payees[1].id]);
  } finally {
    connection.close?.();
  }
});
