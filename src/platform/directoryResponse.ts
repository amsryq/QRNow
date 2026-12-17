import { parseListingUrl } from "../domain/model";
import type { DirectoryListing } from "../domain/model";

type ExternalDirectoryObject = {
  institutions?: unknown;
  id?: unknown;
  name?: unknown;
  category?: unknown;
  city?: unknown;
  state?: unknown;
  slug?: unknown;
};

function isRecord(value: unknown): value is ExternalDirectoryObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseInstitutionsResponse(
  payload: unknown,
): Array<DirectoryListing> {
  if (!isRecord(payload) || !Array.isArray(payload.institutions)) {
    throw Error("directory_response");
  }

  return payload.institutions.flatMap((institution: unknown) => {
    if (!isRecord(institution)) {
      return [];
    }
    const { id, name, category, city, state, slug } = institution;
    if (
      typeof id !== "number" ||
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 160 ||
      (category !== "masjid" && category !== "surau") ||
      typeof slug !== "string" ||
      !/^[a-z0-9-]+$/.test(slug)
    ) {
      return [];
    }
    const url = parseListingUrl(`https://sedekah.je/${category}/${slug}`);
    if (!url) {
      return [];
    }
    return [
      {
        kind: "listing",
        id: `listing-${id}`,
        name,
        institutionType: category === "masjid" ? "Masjid" : "Surau",
        state: typeof state === "string" ? state : "",
        city: typeof city === "string" ? city : "",
        url,
      },
    ];
  });
}
