import { eligibility } from "./duitnow/eligibility";

export type Entry = {
  id: string;
  payload: string;
  name: string;
  tags: string;
  qrType?: "Personal" | "Business";
  contact?: string;
  contactId?: string;
  fav?: boolean;
  used?: number;
  kind?: string;
  url?: string;
  city?: string;
  payeeId?: string;
  scanEventId?: number;
  scanStatus?: "UNHANDLED" | "SAVED" | "DISMISSED";
};

export type ThemePreference = "System" | "Light" | "Dark";
export type EntryOpenMode =
  | "details"
  | "duplicate"
  | "listing"
  | "scan"
  | "scanned";

export function findSavedEntry<T extends Pick<Entry, "id" | "payload">>(
  entries: ReadonlyArray<T>,
  candidate: Pick<Entry, "id" | "payload">,
): T | undefined {
  return entries.find((entry) => entry.id === candidate.id) ??
    (candidate.payload
      ? entries.find((entry) => entry.payload === candidate.payload)
      : undefined);
}

const LISTING_URL_PATTERN = /^https:\/\/sedekah\.je\/(masjid|surau)\/[a-z0-9-]+$/;

export function isValidListingUrl(url: string): boolean {
  return !url || LISTING_URL_PATTERN.test(url);
}

export function resolveOpenMode(
  saved: ReadonlyArray<Entry>,
  item: Entry,
  fromScan: boolean,
): EntryOpenMode {
  const inLibrary = Boolean(findSavedEntry(saved, item));
  if (inLibrary) {return fromScan ? "duplicate" : "details";}
  if (item.kind) {return "listing";}
  return item.scanStatus === "UNHANDLED" ? "scan" : "scanned";
}

function computeDetails(r: Entry) {
  const code = eligibility(r.payload);
  const recognized =
    code.verdict === "eligible" ||
    code.verdict === "fixed" ||
    code.verdict === "dynamic"
      ? code
      : null;
  return {
    code: recognized,
    subtitle:
      r.city ??
      (recognized
        ? recognized.provider === "Unknown"
          ? (recognized.cityHint ?? "Unknown")
          : recognized.provider
        : "Unavailable"),
  };
}

export type EntryDetails = ReturnType<typeof computeDetails>;

const detailsCache = new WeakMap<Entry, EntryDetails>();

export function details(r: Entry): EntryDetails {
  const cached = detailsCache.get(r);
  if (cached) {
    return cached;
  }
  const resolved = computeDetails(r);
  detailsCache.set(r, resolved);
  return resolved;
}

export function matches(r: Entry, q: string, group: string, tag: string) {
  const { code, subtitle } = details(r);
  const text = [
    r.name,
    subtitle,
    code?.qrName,
    code?.cityHint,
    r.kind ? r.tags : r.qrType ?? "Personal",
    r.contact,
  ]
    .join(" ")
    .toLowerCase();

  return (
    q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((w) => text.includes(w)) &&
    (!tag || r.tags.split(",").some((t) => t.trim() === tag)) &&
    (group === "All" ||
      group === r.kind ||
      (!r.kind && group === (r.qrType ?? "Personal")) ||
      (group === "Bookmarks" && Boolean(r.kind)) ||
      (group === "Favorites" && Boolean(r.fav)))
  );
}

export function extractCategories(entries: ReadonlyArray<Entry>): Array<string> {
  return [
    ...new Set(
      entries
        .flatMap((entry) => entry.tags.split(",").map((s) => s.trim()))
        .filter(Boolean),
    ),
  ];
}
