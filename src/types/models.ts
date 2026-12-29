import type { PayeeCategory } from "../features/payees/categories";

export type ThemePreference = "System" | "Light" | "Dark";

export type InstitutionKind = "Masjid" | "Surau";
export type ScanStatus = "UNHANDLED" | "SAVED" | "DISMISSED";

declare const listingUrlBrand: unique symbol;
export type ListingUrl = string & { readonly [listingUrlBrand]: "ListingUrl" };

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
