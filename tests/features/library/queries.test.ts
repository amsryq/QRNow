import { expect, test } from "bun:test";
import cases from "../../fixtures/qr-cases.json";
import { extractListingStates, matchesDirectoryListing } from "../../../src/features/discover/filters";
import { findSavedItemById, findSavedQrByPayload } from "../../../src/features/library/queries";
import { inspectQrPayload } from "../../../src/features/qr/metadata";
import { isListingBookmarked } from "../../../src/features/discover/bookmarks";
import { matchesSavedItem } from "../../../src/features/library/filters";
import { parseListingUrl } from "../../../src/features/discover/listings";
import type { BookmarkedListing, DirectoryListing } from "../../../src/types/models";
import { makePayee, makeQr } from "../../support/factories";

const listingUrl = parseListingUrl("https://sedekah.je/masjid/masjid-damai");
if (!listingUrl) {
  throw new Error("Expected valid test listing URL");
}

const payeeA = makePayee("payee-a", "First");
const payeeB = makePayee("payee-b", "Second");
const qrA = makeQr("a", "payee-a", cases[0].raw);
const qrB = makeQr("b", "payee-b", "b", {
  qrType: "Business",
  favorite: true,
  lastUsedAt: 100,
  position: 1,
});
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

  const renamed = { ...qrA, qrNameOverride: "Corner Cafe" };
  expect(matchesSavedItem(qrB, payees, "", "Business", 2)).toBe(false);
  expect(matchesSavedItem(qrB, payees, "second", "Personal", 2)).toBe(true);
  expect(matchesSavedItem(qrB, payees, "business", "All", 2)).toBe(false);
  expect(matchesSavedItem(bookmarkedListing, payees, "", "Personal", 0)).toBe(false);
  expect(matchesSavedItem(renamed, payees, "corner", "All", 1)).toBe(true);
  expect(matchesSavedItem(qrA, payees, "first", "One QR", 1)).toBe(true);
  expect(matchesSavedItem(qrA, payees, "first", "Multiple QRs", 1)).toBe(false);
  expect(matchesSavedItem(qrB, payees, "", "Multiple QRs", 2)).toBe(true);
  expect(matchesSavedItem(bookmarkedListing, payees, "shah", "All", 0)).toBe(true);
  expect(matchesSavedItem(bookmarkedListing, payees, "", "One QR", 0)).toBe(false);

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
  expect(parseListingUrl(listingUrl)).toBe(listingUrl);
  expect(parseListingUrl("https://example.com/qr")).toBeNull();
  expect(parseListingUrl("")).toBeNull();
  expect(parseListingUrl("https://sedekah.je/surau/surau-harmoni")).not.toBeNull();
});
