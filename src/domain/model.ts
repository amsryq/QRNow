export type ThemePreference = "System" | "Light" | "Dark";
export const PAYEE_CATEGORIES = ["Personal", "Business"] as const;
export type PayeeCategory = (typeof PAYEE_CATEGORIES)[number];
export type InstitutionKind = "Masjid" | "Surau";
export type ScanStatus = "UNHANDLED" | "SAVED" | "DISMISSED";

declare const listingUrlBrand: unique symbol;
export type ListingUrl = string & { readonly [listingUrlBrand]: "ListingUrl" };

const LISTING_URL_PATTERN =
  /^https:\/\/sedekah\.je\/(masjid|surau)\/[a-z0-9-]+$/;

function isListingUrlValue(url: string): url is ListingUrl {
  return LISTING_URL_PATTERN.test(url);
}

export function parseListingUrl(url: string): ListingUrl | null {
  return isListingUrlValue(url) ? url : null;
}

export type Payee = {
  readonly id: string;
  readonly category: PayeeCategory;
  readonly nameOverride?: string;
  readonly manualName: string;
  readonly lookupKey: string | null;
  readonly cachedName: string | null;
};

export type SavedQr = {
  readonly kind: "qr";
  readonly id: string;
  readonly payload: string;
  readonly payeeId: string;
  readonly qrType: PayeeCategory;
  readonly providerOverride?: string;
  readonly qrNameOverride?: string;
  readonly favorite: boolean;
  readonly lastUsedAt: number | null;
  readonly position: number;
};

export type DirectoryListing = {
  readonly kind: "listing";
  readonly id: string;
  readonly name: string;
  readonly institutionType: InstitutionKind;
  readonly state: string;
  readonly city: string;
  readonly url: ListingUrl;
};

export type DirectoryResult = DirectoryListing & {
  readonly sourceOnly?: boolean;
  readonly distanceKm?: number;
};

export type BookmarkedListing = DirectoryListing & {
  readonly favorite: boolean;
  readonly position: number;
};

export type LibraryItem = SavedQr | BookmarkedListing;

export type ScanEvent = {
  readonly id: number;
  readonly payload: string;
  readonly timestamp: number;
  readonly payeeId: string | null;
  readonly status: ScanStatus;
};

export type ConnectedAppLink = {
  readonly payeeId: string;
  readonly lookupKey: string;
  readonly displayName: string;
};

export type LibrarySnapshot = {
  readonly theme: ThemePreference;
  readonly payees: Array<Payee>;
  readonly items: Array<LibraryItem>;
  readonly history: Array<ScanEvent>;
  readonly unhandledScanCount: number;
};

export function payeeDisplayName(payee: Payee): string {
  return payee.nameOverride ?? payee.cachedName ?? payee.manualName;
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function createPayee(
  manualName: string,
  lookupKey: string | null = null,
  cachedName: string | null = null,
  category: PayeeCategory = "Personal",
): Payee {
  return {
    id: createId("payee"),
    category,
    manualName,
    lookupKey,
    cachedName,
  };
}

export function buildConnectedAppLinks(
  payees: ReadonlyArray<Payee>,
): Array<ConnectedAppLink> {
  return payees
    .flatMap((payee) =>
      payee.lookupKey
        ? [
            {
              payeeId: payee.id,
              lookupKey: payee.lookupKey,
              displayName: payeeDisplayName(payee),
            },
          ]
        : [],
    )
    .sort((left, right) => left.payeeId.localeCompare(right.payeeId));
}
