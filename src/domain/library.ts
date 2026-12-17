import { eligibility } from "./duitnow";
import type { RecognizedQr } from "./duitnow";
import { payeeDisplayName } from "./model";
import type {
  DirectoryListing,
  InstitutionKind,
  LibraryItem,
  Payee,
  SavedQr,
} from "./model";

export type SavedFilterGroup =
  | "All"
  | "Personal"
  | "Business"
  | "Bookmarks"
  | "Favorites";

export type DiscoverFilterGroup = "All" | InstitutionKind;

export type QrMetadata = {
  readonly code: RecognizedQr | null;
  readonly provider: string | null;
  readonly cityHint: string | null;
};

export function inspectQrPayload(payload: string): QrMetadata {
  const result = eligibility(payload);
  const code =
    result.verdict === "eligible" ||
    result.verdict === "fixed" ||
    result.verdict === "dynamic"
      ? result
      : null;
  return {
    code,
    provider: code?.provider ?? null,
    cityHint: code?.cityHint ?? null,
  };
}

export function findSavedQrByPayload(
  items: ReadonlyArray<LibraryItem>,
  payload: string,
): SavedQr | undefined {
  if (!payload) {
    return undefined;
  }
  return items.find(
    (item): item is SavedQr => item.kind === "qr" && item.payload === payload,
  );
}

export function findSavedItemById(
  items: ReadonlyArray<LibraryItem>,
  id: string,
): LibraryItem | undefined {
  return items.find((item) => item.id === id);
}

export function isListingBookmarked(
  items: ReadonlyArray<LibraryItem>,
  listingId: string,
): boolean {
  return items.some(
    (item) => item.kind === "listing" && item.id === listingId,
  );
}

export function matchesSavedItem(
  item: LibraryItem,
  payeesById: ReadonlyMap<string, Payee>,
  query: string,
  group: SavedFilterGroup,
): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  switch (item.kind) {
    case "qr": {
      const groupMatch =
        group === "All" ||
        group === item.qrType ||
        (group === "Favorites" && item.favorite);
      if (!groupMatch) {
        return false;
      }
      if (!words.length) {
        return true;
      }
      const payee = payeesById.get(item.payeeId);
      const { code, provider, cityHint } = inspectQrPayload(item.payload);
      const text = [
        payee ? payeeDisplayName(payee) : undefined,
        provider,
        code?.qrName,
        cityHint,
        item.qrType,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return words.every((word) => text.includes(word));
    }
    case "listing": {
      const groupMatch =
        group === "All" ||
        group === "Bookmarks" ||
        (group === "Favorites" && item.favorite);
      if (!groupMatch) {
        return false;
      }
      if (!words.length) {
        return true;
      }
      const text = [item.name, item.city, item.state, item.institutionType]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return words.every((word) => text.includes(word));
    }
  }
}

export function matchesDirectoryListing(
  listing: DirectoryListing,
  group: DiscoverFilterGroup,
  state: string,
): boolean {
  const groupMatch = group === "All" || group === listing.institutionType;
  const stateMatch = !state || listing.state === state;
  return groupMatch && stateMatch;
}

export function extractListingStates(
  listings: ReadonlyArray<DirectoryListing>,
): Array<string> {
  const states = new Set<string>();
  for (const listing of listings) {
    if (listing.state) {
      states.add(listing.state);
    }
  }
  return [...states];
}
