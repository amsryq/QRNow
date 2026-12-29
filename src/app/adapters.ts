import type { ViewRef } from "nitro-ui-renderer";
import type { BankId } from "../features/banks/catalog";
import type { BankHandoffResult } from "../lib/duitnow";
import type { BookmarkedListing, ConnectedAppLink, DirectoryListing, DirectoryResult, LibrarySnapshot, ListingUrl, Payee, SavedQr, ScanEvent, ThemePreference } from "../types/models";
import type { PayeeCategory } from "../features/payees/categories";

export type SaveQrCommand = {
  readonly id: string;
  readonly payload: string;
  readonly qrType: PayeeCategory;
  readonly providerOverride?: string;
  readonly qrNameOverride?: string;
  readonly payee: Payee;
  readonly previousPayeeId?: string;
  readonly fromScanId?: number;
};

export type LibraryRepository = {
  readonly loadSnapshot: (historyLimit?: number) => Promise<LibrarySnapshot>;
  readonly saveQr: (command: SaveQrCommand) => Promise<SavedQr>;
  readonly saveBookmark: (
    listing: DirectoryListing,
  ) => Promise<BookmarkedListing>;
  readonly setFavorite: (itemId: string, favorite: boolean) => Promise<boolean>;
  readonly markQrUsed: (qrId: string, usedAt: number) => Promise<boolean>;
  readonly removePayee: (payeeId: string) => Promise<void>;
  readonly removeItem: (itemId: string) => Promise<boolean>;
  readonly recordScan: (
    payload: string,
    timestamp?: number,
  ) => Promise<{
    readonly event: ScanEvent;
    readonly existingQr: SavedQr | null;
  }>;
  readonly dismissScan: (scanId: number) => Promise<number>;
  readonly resolveSavedScans: () => Promise<void>;
  readonly listScans: (
    limit?: number,
    offset?: number,
  ) => Promise<Array<ScanEvent>>;
  readonly renamePayee: (
    payeeId: string,
    manualName: string,
    contact?: ContactRecord | null,
    category?: PayeeCategory,
  ) => Promise<Payee>;
  readonly linkPayeeContact: (
    payeeId: string,
    lookupKey: string,
    cachedName: string,
    expectedKey?: string,
  ) => Promise<string | null>;
  readonly unlinkPayeeContact: (payeeId: string) => Promise<boolean>;
  readonly setTheme: (theme: ThemePreference) => Promise<void>;
};

export type CaptureResult =
  | { readonly kind: "captured"; readonly payload: string }
  | { readonly kind: "cancelled" }
  | { readonly kind: "permission" }
  | { readonly kind: "multiple"; readonly payloads: ReadonlyArray<string> }
  | { readonly kind: "failed" };

export type PhotoAsset = {
  readonly id: string;
  readonly uri: string;
};

export type PhotoPage = {
  readonly items: ReadonlyArray<PhotoAsset>;
  readonly hasMore: boolean;
  readonly nextCursor?: string;
};

export type RenderedQr = {
  readonly uri: string;
  readonly exportImage: (
    mode: "save" | "share",
    card: ViewRef,
  ) => Promise<boolean>;
  readonly release: () => void;
};

export type SharedPhotosPort = {
  readonly current: () => Promise<{ id: string; total: number } | null>;
  readonly scan: (id: string, index: number) => Promise<Array<string>>;
  readonly finish: (id: string) => void;
  readonly subscribe: (listener: () => void) => () => void;
};

export type QrMediaPort = {
  readonly sharedPhotos?: SharedPhotosPort;
  readonly captureQr?: () => Promise<CaptureResult>;
  readonly pickSystemPhoto?: () => Promise<CaptureResult>;
  readonly ensurePhotoAccess?: () => Promise<boolean>;
  readonly isPartialPhotoAccess?: () => Promise<boolean>;
  readonly listPhotos?: (cursor?: string) => Promise<PhotoPage>;
  readonly decodePhoto?: (uri: string) => Promise<CaptureResult>;
  readonly renderQr: (raw: string) => Promise<RenderedQr>;
  readonly availableBanks: () => Promise<ReadonlyArray<BankId>>;
  readonly openBankApp: (
    bankId: BankId,
    raw: string,
    qrName: string,
  ) => Promise<BankHandoffResult>;
  readonly removeTempHandoffCopy: () => Promise<boolean>;
};

export type ContactRecord = {
  readonly lookupKey: string;
  readonly displayName: string;
};

export type ContactsPort = {
  readonly pickContact: () => Promise<ContactRecord | null>;
  readonly searchContacts?: (
    query: string,
  ) => Promise<ReadonlyArray<ContactRecord>>;
  readonly resolveContacts: (keys: ReadonlyArray<string>) => Promise<ReadonlyArray<ContactRecord | null>>;
  readonly hasReadAccess: () => Promise<boolean>;
  readonly ensureReadAccess: () => Promise<boolean>;
  readonly syncConnectedApps: (
    links: ReadonlyArray<ConnectedAppLink>,
    options?: { readonly requestPermission?: boolean },
  ) => Promise<boolean>;
  readonly consumeLaunchPayeeId: () => Promise<string | null>;
};

export type DirectoryCriteria = {
  query: string;
  group: "All" | "Masjid" | "Surau";
  state: string;
  page: number;
};

export type Coordinates = { latitude: number; longitude: number };

export type DirectoryPort = {
  readonly locate?: () => Promise<Coordinates | null>;
  readonly resolve: (
    listing: DirectoryListing,
    signal: AbortSignal,
  ) => Promise<string | null | { changed: true }>;
  readonly search: (
    criteria: DirectoryCriteria,
    signal: AbortSignal,
    near?: Coordinates,
  ) => Promise<{ items: Array<DirectoryResult>; hasMore: boolean }>;
};

export type SystemPort = {
  readonly isMalay: () => boolean;
  readonly setMalay: (enabled: boolean) => void;
  readonly shareListing: (url: ListingUrl) => Promise<void>;
  readonly openListingUrl: (url: ListingUrl) => Promise<void>;
  readonly setColorScheme: (theme: ThemePreference) => void;
  readonly onForeground: (listener: () => void) => () => void;
};

export type AppAdapters = {
  readonly openRepository: () => Promise<LibraryRepository>;
  readonly takeInitialSnapshot?: () => LibrarySnapshot | null;
  readonly qrMedia: QrMediaPort;
  readonly contacts: ContactsPort;
  readonly directory: DirectoryPort;
  readonly system: SystemPort;
};
