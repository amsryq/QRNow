import { expect, test } from "bun:test";
import { parseListingUrl } from "../src/domain/model";
import { parseInstitutionsResponse } from "../src/platform/directoryResponse";

test("parses valid masjid and surau listings and drops invalid records", () => {
  const entries = parseInstitutionsResponse({
    institutions: [
      {
        id: 12,
        name: "Masjid Al-Falah",
        category: "masjid",
        city: "Subang Jaya",
        state: "Selangor",
        slug: "masjid-al-falah",
      },
      {
        id: 13,
        name: "Surau Harmoni",
        category: "surau",
        city: 99,
        state: null,
        slug: "surau-harmoni",
      },
      {
        id: 0,
        name: "Invalid ID",
        category: "masjid",
        slug: "invalid-id",
      },
      {
        id: 14,
        name: "Bad Slug",
        category: "masjid",
        slug: "bad/slug",
      },
      {
        id: 15,
        name: "Unsupported Category",
        category: "temple",
        slug: "other",
      },
    ],
  });

  expect(entries).toEqual([
    {
      kind: "listing",
      id: "listing-12",
      name: "Masjid Al-Falah",
      institutionType: "Masjid",
      state: "Selangor",
      city: "Subang Jaya",
      url: parseListingUrl("https://sedekah.je/masjid/masjid-al-falah")!,
    },
    {
      kind: "listing",
      id: "listing-13",
      name: "Surau Harmoni",
      institutionType: "Surau",
      state: "",
      city: "",
      url: parseListingUrl("https://sedekah.je/surau/surau-harmoni")!,
    },
  ]);
});

test("rejects malformed directory response envelope", () => {
  expect(() => parseInstitutionsResponse(null)).toThrow("directory_response");
  expect(() => parseInstitutionsResponse({})).toThrow("directory_response");
  expect(() => parseInstitutionsResponse({ institutions: "bad" })).toThrow(
    "directory_response",
  );
});
