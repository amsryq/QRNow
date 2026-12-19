import { findProviderById } from "./banks";
import type { Provider, ProviderId } from "./banks";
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
  "All" | "Personal" | "Business" | "Bookmarks" | "Favorites";

export type DiscoverFilterGroup = "All" | InstitutionKind;

export type QrMetadata = {
  readonly code: RecognizedQr | null;
  readonly provider: string | null;
  readonly providerId: ProviderId | null;
  readonly providerInfo: Provider | null;
  readonly cityHint: string | null;
};

export function inspectQrPayload(
  payload: string,
  override?: string,
): QrMetadata {
  const result = eligibility(payload);
  const code =
    result.verdict === "eligible" ||
    result.verdict === "fixed" ||
    result.verdict === "dynamic"
      ? result
      : null;
  const selected = findProviderById(override);
  const providerId = selected?.id ?? code?.providerId ?? null;
  return {
    code,
    provider: selected?.name ?? code?.provider ?? null,
    providerId,
    providerInfo: findProviderById(providerId),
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
  return items.some((item) => item.kind === "listing" && item.id === listingId);
}

export function matchesSavedItem(
  item: LibraryItem,
  payeesById: ReadonlyMap<string, Payee>,
  query: string,
  group: SavedFilterGroup,
): boolean {
  const groupMatch =
    group === "All" ||
    (group === "Favorites" && item.favorite) ||
    (item.kind === "qr" ? group === item.qrType : group === "Bookmarks");
  if (!groupMatch) {
    return false;
  }
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return true;
  }
  let parts: Array<string | null | undefined>;
  if (item.kind === "qr") {
    const payee = payeesById.get(item.payeeId);
    const { code, provider, providerInfo, cityHint } = inspectQrPayload(
      item.payload,
      item.providerOverride,
    );
    parts = [
      payee ? payeeDisplayName(payee) : undefined,
      provider,
      providerInfo?.appName,
      ...(providerInfo?.aliases ?? []),
      item.qrNameOverride,
      code?.qrName,
      cityHint,
      item.qrType,
    ];
  } else {
    parts = [item.name, item.city, item.state, item.institutionType];
  }
  const text = parts.filter(Boolean).join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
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
  return [...new Set(listings.flatMap((l) => (l.state ? [l.state] : [])))];
}
