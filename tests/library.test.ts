import { expect, test } from "bun:test";
import {
  details,
  extractCategories,
  isValidListingUrl,
  matches,
  resolveOpenMode,
} from "../src/domain/library";
import type { Entry } from "../src/domain/library";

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

test("matches saved and directory entries using local fields", () => {
  const saved = [first, second, listing];
  expect(extractCategories(saved)).toEqual([
    "Food",
    "Drinks",
    "Family",
    "Selangor",
  ]);
  expect(matches(first, "first", "Personal", "Drinks")).toBe(true);
  expect(matches(second, "", "Favorites", "")).toBe(true);
  expect(matches(listing, "shah", "Bookmarks", "Selangor")).toBe(true);
  expect(matches(listing, "", "Personal", "")).toBe(false);
  expect(isValidListingUrl(listing.url ?? "")).toBe(true);
  expect(isValidListingUrl("https://example.com/qr")).toBe(false);
  expect(details(first).code).toBeNull();
});

test("resolves the sheet mode from saved and unhandled scan membership", () => {
  const unhandled = { ...second, scanEventId: 2, scanStatus: "UNHANDLED" as const };
  expect(resolveOpenMode([first], first, false)).toBe("details");
  expect(resolveOpenMode([first], first, true)).toBe("duplicate");
  expect(resolveOpenMode([first], listing, false)).toBe("listing");
  expect(resolveOpenMode([first], unhandled, true)).toBe("scan");
  expect(
    resolveOpenMode(
      [first],
      { id: "new", name: "New", payload: "x", tags: "" },
      true,
    ),
  ).toBe("scanned");
});
