import { findProviderById } from "./banks";
import type { Provider, ProviderId } from "./banks";
import { eligibility, inspect } from "./duitnow";
import type { RecognizedQr } from "./duitnow";
import { payeeDisplayName } from "./model";
import type {
  DirectoryListing,
  InstitutionKind,
  LibraryItem,
  Payee,
  PayeeCategory,
  SavedQr,
} from "./model";

export type SavedFilterGroup = "All" | "One QR" | "Multiple QRs" | PayeeCategory;

export function suggestedPayeeCategory(category?: string): PayeeCategory {
  return category && category !== "0000" ? "Business" : "Personal";
}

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
  qrCount: number,
  metadata?: QrMetadata,
): boolean {
  const payee = item.kind === "qr" ? payeesById.get(item.payeeId) : undefined;
  const groupMatch =
    group === "All" ||
    (item.kind === "qr" &&
      ((group === "One QR" && qrCount === 1) ||
        (group === "Multiple QRs" && qrCount > 1) ||
        group === payee?.category));
  if (!groupMatch) {
    return false;
  }
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return true;
  }
  let parts: Array<string | null | undefined>;
  if (item.kind === "qr") {
    const { code, provider, providerInfo, cityHint } =
      metadata ?? inspectQrPayload(item.payload, item.providerOverride);
    parts = [
      payee ? payeeDisplayName(payee) : undefined,
      payee?.cachedName ?? undefined,
      provider,
      providerInfo?.appName,
      ...(providerInfo?.aliases ?? []),
      item.qrNameOverride,
      code?.qrName,
      cityHint,
      payee?.category,
    ];
  } else {
    parts = [item.name, item.city, item.state, item.institutionType];
  }
  const text = parts.filter(Boolean).join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
}

export type ScanOnlyQr = {
  readonly verdict: "scan";
  readonly wallet?: "boost" | "tng";
  readonly raw: string;
  readonly provider: string;
  readonly category?: string;
  readonly amountSen?: number | null;
  readonly dynamic?: boolean;
};

function scanOnlyProvider(raw: string) {
  if (/^https:\/\/qr\.tngdigital\.com\.my\/[a-zA-Z]\/\d+$/.test(raw)) {
    return { provider: "Touch ’n Go eWallet", wallet: "tng" } as const;
  }
  if (/^https:\/\/toyyibpay\.com\/[A-Za-z0-9_-]+$/.test(raw)) {
    return { provider: "ToyyibPay" } as const;
  }
  if (/^(?:[A-Za-z0-9+/]{43}=|[A-Za-z0-9+/]{64})$/.test(raw)) {
    return { provider: "Boost", wallet: "boost" } as const;
  }
  return null;
}

// Only the private-library eligible subset can be handed to a bank.
// Wallet-specific codes can open only their corresponding wallet.
export function donationQr(payload: string): RecognizedQr | ScanOnlyQr | null {
  const raw = payload.trim();
  if (!raw || raw.length > 2048) { return null; }
  const code = eligibility(raw);
  if (code.verdict === "eligible" || code.verdict === "fixed" || code.verdict === "dynamic") {
    return code;
  }
  const provider = scanOnlyProvider(raw);
  if (provider) { return { verdict: "scan", raw, ...provider }; }
  if (code.verdict === "unsupported") {
    const info = inspect(raw);
    if (info.fields && info.fields.get("26.00")?.value === "A0000006150001" &&
        info.fields.get("53")?.value === "458" && info.fields.get("58")?.value === "MY" &&
        info.qrId && info.acquirer && info.qrName.trim() && (!info.amountText || info.amountSen !== null)) {
      return { verdict: "scan", raw, provider: "DuitNow QR", amountSen: info.amountSen, dynamic: info.method === "12" };
    }
  }
  return null;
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
