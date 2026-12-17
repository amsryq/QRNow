import { expect, test } from "bun:test";
import cases from "../docs/qr-cases.json";
import {
  extractListingStates,
  findSavedItemById,
  findSavedQrByPayload,
  inspectQrPayload,
  isListingBookmarked,
  matchesDirectoryListing,
  matchesSavedItem,
} from "../src/domain/library";
import {
  isValidListingUrl,
  parseListingUrl,
} from "../src/domain/model";
import type {
  BookmarkedListing,
  DirectoryListing,
  Payee,
  SavedQr,
} from "../src/domain/model";

const listingUrl = parseListingUrl("https://sedekah.je/masjid/masjid-damai");
if (!listingUrl) {
  throw new Error("Expected valid test listing URL");
}

const payeeA: Payee = {
  id: "payee-a",
  manualName: "First",
  lookupKey: null,
  cachedName: null,
};
const payeeB: Payee = {
  id: "payee-b",
  manualName: "Second",
  lookupKey: null,
  cachedName: null,
};
const qrA: SavedQr = {
  kind: "qr",
  id: "a",
  payload: cases[0].raw,
  payeeId: "payee-a",
  qrType: "Personal",
  favorite: false,
  lastUsedAt: null,
  position: 0,
};
const qrB: SavedQr = {
  kind: "qr",
  id: "b",
  payload: "b",
  payeeId: "payee-b",
  qrType: "Business",
  favorite: true,
  lastUsedAt: 100,
  position: 1,
};
const directoryListing: DirectoryListing = {
  kind: "listing",
  id: "c",
  name: "Masjid Damai",
  institutionType: "Masjid",
  state: "Selangor",
  city: "Shah Alam",
  url: listingUrl,
};
const bookmarkedListing: BookmarkedListing = {
  ...directoryListing,
  favorite: false,
  position: 2,
};

test("matches saved QRs, bookmarked listings, and directory listings", () => {
  const payees = new Map([
    [payeeA.id, payeeA],
    [payeeB.id, payeeB],
  ]);
  const saved = [qrA, qrB, bookmarkedListing];

  expect(matchesSavedItem(qrA, payees, "first", "Personal")).toBe(true);
  expect(matchesSavedItem(qrA, payees, "first", "Business")).toBe(false);
  expect(matchesSavedItem(qrB, payees, "", "Favorites")).toBe(true);
  expect(matchesSavedItem(bookmarkedListing, payees, "shah", "Bookmarks")).toBe(
    true,
  );
  expect(matchesSavedItem(bookmarkedListing, payees, "", "Personal")).toBe(
    false,
  );

  expect(extractListingStates([directoryListing])).toEqual(["Selangor"]);
  expect(matchesDirectoryListing(directoryListing, "Masjid", "Selangor")).toBe(
    true,
  );
  expect(matchesDirectoryListing(directoryListing, "Surau", "Selangor")).toBe(
    false,
  );
  expect(matchesDirectoryListing(directoryListing, "All", "Johor")).toBe(false);

  expect(findSavedQrByPayload(saved, cases[0].raw)?.id).toBe("a");
  expect(findSavedQrByPayload(saved, "")).toBeUndefined();
  expect(findSavedItemById(saved, "b")).toEqual(qrB);
  expect(isListingBookmarked(saved, "c")).toBe(true);
  expect(inspectQrPayload("invalid").code).toBeNull();
});

test("validates listing URLs strictly", () => {
  expect(isValidListingUrl(listingUrl)).toBe(true);
  expect(isValidListingUrl("https://example.com/qr")).toBe(false);
  expect(isValidListingUrl("")).toBe(false);
  expect(parseListingUrl("https://sedekah.je/surau/surau-harmoni")).not.toBeNull();
});
