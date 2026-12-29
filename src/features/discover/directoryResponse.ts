import type { Coordinates } from "../../app/adapters";
import { parseListingUrl } from "./listings";
import type { DirectoryListing } from "../../types/models";

type ExternalDirectoryObject = {
  coords?: unknown;
  institutions?: unknown;
  id?: unknown;
  name?: unknown;
  category?: unknown;
  city?: unknown;
  state?: unknown;
  slug?: unknown;
  qrContent?: unknown;
  supportedPayment?: unknown;
  pagination?: unknown;
  page?: unknown;
  hasMore?: unknown;
};

function isRecord(value: unknown): value is ExternalDirectoryObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Rank map markers on device. Only the nearest page reaches the QR parser.
export function nearestMarkers(payload: unknown, near: Coordinates) {
  if (!Array.isArray(payload)) {
    throw Error("directory_markers");
  }
  const radians = Math.PI / 180;
  const ranked = payload
    .flatMap((item: unknown) => {
      if (!isRecord(item) || !Array.isArray(item.coords)) {
        return [];
      }
      const lat: unknown = item.coords[0];
      const lon: unknown = item.coords[1];
      if (
        typeof lat !== "number" ||
        typeof lon !== "number" ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lon) ||
        Math.abs(lat) > 90 ||
        Math.abs(lon) > 180 ||
        (lat === 0 && lon === 0)
      ) {
        return [];
      }
      const a =
        Math.sin(((lat - near.latitude) * radians) / 2) ** 2 +
        Math.cos(near.latitude * radians) *
          Math.cos(lat * radians) *
          Math.sin(((lon - near.longitude) * radians) / 2) ** 2;
      return [
        { item, distanceKm: 12_742 * Math.asin(Math.sqrt(Math.min(1, a))) },
      ];
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 30);
  if (payload.length && !ranked.length) {
    throw Error("directory_coordinates");
  }
  const codes = new Map<string, string>();
  const distances = new Map(
    ranked.map(({ item, distanceKm }) => [`listing-${item.id}`, distanceKm]),
  );
  const items = parseInstitutionsResponse(
    { institutions: ranked.map((row) => row.item) },
    codes,
  ).map((item) => ({ ...item, distanceKm: distances.get(item.id) }));
  return { items, codes, hasMore: false };
}

export function parseDirectoryPage(payload: unknown, page: number) {
  if (
    !isRecord(payload) ||
    !isRecord(payload.pagination) ||
    payload.pagination.page !== page ||
    typeof payload.pagination.hasMore !== "boolean"
  ) {
    throw Error("directory_pagination");
  }
  const codes = new Map<string, string>();
  const items = parseInstitutionsResponse(payload, codes);
  return { items, codes, hasMore: payload.pagination.hasMore };
}

function unsafeText(value: string) {
  return /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value);
}

export function parseInstitutionsResponse(
  payload: unknown,
  codes?: Map<string, string>,
): Array<DirectoryListing> {
  if (!isRecord(payload) || !Array.isArray(payload.institutions)) {
    throw Error("directory_response");
  }

  const seen = new Set<number>();
  const items = payload.institutions.flatMap<DirectoryListing>(
    (institution: unknown) => {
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
        unsafeText(name) ||
        (typeof city === "string" && (city.length > 100 || unsafeText(city))) ||
        (typeof state === "string" &&
          (state.length > 64 || unsafeText(state))) ||
        (category !== "masjid" && category !== "surau") ||
        typeof slug !== "string" ||
        slug.length > 240 ||
        !/^[a-z0-9-]+$/.test(slug)
      ) {
        return [];
      }
      const url = parseListingUrl(`https://sedekah.je/${category}/${slug}`);
      if (!url) {
        return [];
      }
      if (seen.has(id)) {
        throw Error("directory_duplicate");
      }
      seen.add(id);
      const { qrContent, supportedPayment } = institution;
      if (
        typeof qrContent === "string" &&
        qrContent.length <= 4096 &&
        (qrContent.trim().startsWith("0002") ||
          qrContent.trim().startsWith("https://") ||
          (Array.isArray(supportedPayment) &&
            supportedPayment.includes("boost")))
      ) {
        codes?.set(`listing-${id}`, qrContent);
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
    },
  );
  if (payload.institutions.length && !items.length) {
    throw Error("directory_invalid");
  }
  return items;
}
