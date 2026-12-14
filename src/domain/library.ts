import { eligibility } from "./duitnow/eligibility";

export type Entry = {
  id: string;
  payload: string;
  name: string;
  tags: string;
  note?: string;
  keywords?: string;
  contact?: string;
  contactId?: string;
  fav?: boolean;
  used?: number;
  kind?: string;
  url?: string;
  city?: string;
};

export type ThemePreference = "System" | "Light" | "Dark";

export type Library = {
  version: 1;
  saved: Array<Entry>;
  queue: Array<Entry>;
  theme: ThemePreference;
};

export const empty: Library = {
  version: 1,
  saved: [],
  queue: [],
  theme: "System",
};

const LISTING_URL_PATTERN = /^https:\/\/sedekah\.je\/(masjid|surau)\/[a-z0-9-]+$/;

export function isValidListingUrl(url: string): boolean {
  return !url || LISTING_URL_PATTERN.test(url);
}

type ExternalRecord = {
  id?: unknown;
  payload?: unknown;
  name?: unknown;
  tags?: unknown;
  note?: unknown;
  keywords?: unknown;
  contact?: unknown;
  contactId?: unknown;
  fav?: unknown;
  used?: unknown;
  kind?: unknown;
  url?: unknown;
  city?: unknown;
  version?: unknown;
  saved?: unknown;
  queue?: unknown;
  theme?: unknown;
};

function isRecord(value: unknown): value is ExternalRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEntry(value: unknown): value is Entry {
  if (!isRecord(value)) {
    return false;
  }
  return (
    (["id", "name", "tags", "payload"] as const).every(
      (key) => typeof value[key] === "string",
    ) &&
    (
      ["note", "keywords", "contact", "contactId", "kind", "city"] as const
    ).every(
      (key) => value[key] === undefined || typeof value[key] === "string",
    ) &&
    (value.fav === undefined || typeof value.fav === "boolean") &&
    (value.used === undefined ||
      (typeof value.used === "number" && Number.isFinite(value.used))) &&
    (value.url === undefined ||
      (typeof value.url === "string" && isValidListingUrl(value.url)))
  );
}

function isEntries(value: unknown): value is Array<Entry> {
  return (
    Array.isArray(value) && value.every((entry: unknown) => isEntry(entry))
  );
}

export function restore(json: string): Library {
  if (!json) {
    return empty;
  }
  const value: unknown = JSON.parse(json);
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    (value.theme !== "System" &&
      value.theme !== "Light" &&
      value.theme !== "Dark") ||
    !isEntries(value.saved) ||
    !isEntries(value.queue)
  ) {
    throw Error("storage");
  }
  return {
    version: 1,
    theme: value.theme,
    saved: value.saved,
    queue: value.queue,
  };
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
    r.tags,
    r.contact,
    r.note,
    r.keywords,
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
      (group === "Personal" && !r.kind) ||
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

export function findByPayload(db: Library, payload: string): Entry | undefined {
  return (
    db.saved.find((entry) => entry.payload === payload) ??
    db.queue.find((entry) => entry.payload === payload)
  );
}

export function saveEntry(db: Library, item: Entry) {
  const updated = db.saved.some((entry) => entry.id === item.id);
  const saved = updated
    ? db.saved.map((entry) => (entry.id === item.id ? item : entry))
    : [item, ...db.saved];
  const queue = db.queue.filter((entry) => entry.id !== item.id);
  return { next: { ...db, saved, queue }, updated };
}

export function removeEntry(db: Library, item: Entry): Library {
  return {
    ...db,
    saved: db.saved.filter((entry) => entry.id !== item.id),
  };
}

export function toggleRecent(db: Library, item: Entry): Library {
  const queued = db.queue.some((entry) => entry.id === item.id);
  return {
    ...db,
    queue: queued
      ? db.queue.filter((entry) => entry.id !== item.id)
      : [item, ...db.queue],
  };
}

export function recordUse(db: Library, item: Entry, used: number): Library {
  if (db.saved.some((entry) => entry.id === item.id)) {
    return {
      ...db,
      saved: db.saved.map((entry) =>
        entry.id === item.id ? { ...entry, used } : entry,
      ),
    };
  }
  return db.queue.some((entry) => entry.id === item.id)
    ? db
    : { ...db, queue: [item, ...db.queue] };
}
