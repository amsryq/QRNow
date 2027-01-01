import { donationQr } from "./listings";
import type { DirectoryListing } from "../../types/models";
import type {
  Coordinates,
  DirectoryCriteria,
  DirectoryPort,
} from "../../app/adapters";
import { nearestMarkers, parseDirectoryPage } from "./directoryResponse";

// Keep search terms and payment data out of bookmark records.
const origins = new WeakMap<
  DirectoryListing,
  { criteria?: DirectoryCriteria; raw?: string }
>();

let retryAt = 0;

async function fetchPage(
  endpoint: string,
  criteria: DirectoryCriteria,
  signal: AbortSignal,
  near?: Coordinates,
) {
  if (Date.now() < retryAt) {
    throw Error("directory_rate_limit");
  }
  const { query, group, state, page } = criteria;
  const params = new URLSearchParams({
    category: group === "All" ? "masjid,surau" : group.toLowerCase(),
    mode: near ? "markers" : "page",
  });
  if (!near) {
    params.set("page", String(page));
    params.set("limit", "30");
  }
  if (query.trim()) {
    params.set("search", query.trim());
  }
  if (state) {
    params.set("state", state);
  }
  const options = {
    credentials: "omit" as const,
    headers: { "Cache-Control": "no-store, no-cache" },
  };
  // Bun and NitroUI declare incompatible onabort signatures for the same fetch option.
  Object.assign(options, { signal });
  const res = await fetch(`${endpoint}?${params}`, options);
  if (res.status === 429) {
    const delay = res.headers.get("Retry-After");
    retryAt =
      delay && !/^\d+$/.test(delay)
        ? Date.parse(delay)
        : Date.now() + Number(delay ?? 60) * 1000;
    throw Error("directory_rate_limit");
  }
  if (!res.ok) {
    throw Error("directory_http");
  }
  const payload: unknown = await res.json();
  return near
    ? nearestMarkers(payload, near)
    : parseDirectoryPage(payload, page);
}

export function createDirectory(endpoint: string): DirectoryPort {
  return {
    async search(criteria, signal, near) {
      const { items, codes, hasMore } = await fetchPage(
        endpoint,
        criteria,
        signal,
        near,
      );
      const results = items.map((item) => {
        const raw = codes.get(item.id);
        const listing =
          raw && donationQr(raw) ? item : { ...item, sourceOnly: true };
        origins.set(listing, { criteria: near ? undefined : criteria, raw });
        return listing;
      });
      return { items: results, hasMore };
    },

    async resolve(listing, signal) {
      const origin = origins.get(listing);
      const { items, codes } = await fetchPage(
        endpoint,
        origin?.criteria ?? {
          query: listing.name,
          group: listing.institutionType,
          state: listing.state,
          page: 1,
        },
        signal,
      );
      const current = items.find((item) => item.id === listing.id);
      const raw = codes.get(listing.id);
      if (
        !current ||
        current.url !== listing.url ||
        current.name !== listing.name ||
        current.state !== listing.state ||
        current.city !== listing.city ||
        (origin && origin.raw !== raw)
      ) {
        return { changed: true };
      }
      return raw ?? null;
    },
  };
}
export const DIRECTORY_UPSTREAM_URL = "https://sedekah.je/api/institutions";
export const DIRECTORY_QUERY_PARAMS = [
  "category",
  "mode",
  "page",
  "limit",
  "search",
  "state",
] as const;

export const sedekahDirectory = createDirectory(DIRECTORY_UPSTREAM_URL);
