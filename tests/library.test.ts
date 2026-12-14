import { expect, test } from "bun:test";
import {
  empty,
  extractCategories,
  findByPayload,
  matches,
  recordUse,
  removeEntry,
  saveEntry,
  toggleRecent,
  restore,
} from "../src/domain/library";
import type { Entry } from "../src/domain/library";
import { resolveOpenMode } from "../src/state/useLibrary";

const first: Entry = { id: "a", name: "First", payload: "a", tags: "Food, Drinks" };
const second: Entry = { id: "b", name: "Second", payload: "b", tags: "Family", fav: true };
const listing: Entry = {
  id: "c",
  name: "Masjid Damai",
  payload: "",
  tags: "Selangor",
  kind: "Masjid",
  city: "Shah Alam",
};

test("saving a recent scan promotes only that entry and keeps the original snapshot", () => {
  const db = { ...empty, saved: [first], queue: [second, first] };
  const { next, updated } = saveEntry(db, second);
  expect(updated).toBe(false);
  expect(next.saved).toEqual([second, first]);
  expect(next.queue).toEqual([first]);
  expect(db.queue).toEqual([second, first]);
  expect(restore(JSON.stringify(next))).toEqual(next);
});

test("editing a saved entry preserves its position and other entries", () => {
  const edited = { ...second, fav: true };
  const { next, updated } = saveEntry(
    { ...empty, saved: [first, second] },
    edited,
  );
  expect(updated).toBe(true);
  expect(next.saved).toEqual([first, edited]);
});

test("using a saved QR records usage without adding a recent scan", () => {
  const db = { ...empty, saved: [first, second] };
  expect(recordUse(db, second, 123)).toEqual({
    ...db,
    saved: [first, { ...second, used: 123 }],
  });
});

test("repeated bank handoffs queue an unsaved QR once and it can be discarded", () => {
  const queued = recordUse(recordUse(empty, first, 123), first, 456);
  expect(queued.queue).toEqual([first]);
  expect(toggleRecent(queued, first)).toEqual(empty);
  expect(toggleRecent(empty, first)).toEqual(queued);
});

test("removes saved entries, extracts unique categories, and matches filters", () => {
  const db = { ...empty, saved: [first, second, listing] };
  expect(removeEntry(db, second).saved).toEqual([first, listing]);
  expect(extractCategories(db.saved)).toEqual(["Food", "Drinks", "Family", "Selangor"]);
  expect(findByPayload(db, "b")).toEqual(second);
  expect(matches(first, "first", "Personal", "Drinks")).toBe(true);
  expect(matches(second, "", "Favorites", "")).toBe(true);
  expect(matches(listing, "shah", "Bookmarks", "Selangor")).toBe(true);
  expect(matches(listing, "", "Personal", "")).toBe(false);
});

test("resolves the sheet mode from library membership and scan origin", () => {
  const db = { ...empty, saved: [first], queue: [second] };
  expect(resolveOpenMode(db, first, false)).toBe("details");
  expect(resolveOpenMode(db, first, true)).toBe("duplicate");
  expect(resolveOpenMode(db, listing, false)).toBe("listing");
  expect(resolveOpenMode(db, second, true)).toBe("scan");
  expect(
    resolveOpenMode(db, { id: "new", name: "New", payload: "x", tags: "" }, true),
  ).toBe("scanned");
});
