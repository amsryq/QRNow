import type { ViewRef } from "nitro-ui-renderer";
import { BANK_OPTIONS } from "../domain/banks";
import { eligibility } from "../domain/duitnow";
import type { BankHandoffResult } from "../domain/duitnow";
import type { ThemePreference } from "../domain/model";
import type {
  AppAdapters,
  CaptureResult,
  ContactRecord,
  Coordinates,
  LibraryRepository,
  PhotoAsset,
  PhotoPage,
} from "../domain/ports";
import { openLibrary } from "../storage/nitroConnection";
import { parsePreloadedSnapshot } from "../storage/sqliteLibraryRepository";
import { sedekahDirectory } from "./directory";

export const ANDROID_PERMISSIONS = {
  READ_CONTACTS: "android.permission.READ_CONTACTS",
  WRITE_CONTACTS: "android.permission.WRITE_CONTACTS",
  ACCESS_COARSE_LOCATION: "android.permission.ACCESS_COARSE_LOCATION",
  READ_EXTERNAL_STORAGE: "android.permission.READ_EXTERNAL_STORAGE",
  READ_MEDIA_IMAGES: "android.permission.READ_MEDIA_IMAGES",
  READ_MEDIA_VISUAL_USER_SELECTED:
    "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
} as const;

export type NitroLibraryStore = {
  execute(sql: string, bindings: string): Promise<string>;
  takeInitialSnapshot?(): string | undefined;
  sdkVersion(): number;
  isMalay(): boolean;
  setMalay(enabled: boolean): void;
  hasPermission(permission: string): Promise<boolean>;
  requestPermissions(permissions: Array<string>): Promise<string>;
  shareText(text: string): Promise<void>;
  shareQr(payload: string, name: string, card?: ViewRef): Promise<boolean>;
  saveQrToGallery(
    payload: string,
    name: string,
    card?: ViewRef,
  ): Promise<boolean>;
  renderQr(payload: string): Promise<ArrayBuffer>;
  listPhotos(limit: number, after: string): Promise<string>;
  importPhoto(uri: string): Promise<Array<string>>;
  importQr(camera: boolean): Promise<Array<string> | undefined>;
  availableBankPackages(): Promise<Array<string>>;
  openBank(packageName: string, raw: string, qrName: string): Promise<string>;
  removeCopy(): Promise<boolean>;
  searchContacts(query: string): Promise<string>;
  resolveContact(lookupKey: string): Promise<Array<string> | undefined>;
  syncConnectedApps(linksJson: string): Promise<boolean>;
  consumeConnectedAppLink(): Promise<string | undefined>;
  sharedPhotoBatch(): Promise<string | undefined>;
  scanSharedPhoto(id: string, index: number): Promise<Array<string>>;
  finishSharedPhotos(id: string): void;
  setSharedPhotosListener(listener: () => void): void;
  clearSharedPhotosListener(): void;
  currentLocation(): Promise<string | undefined>;
};

export type AndroidAdapterHost = {
  renderImage(
    bytes: ArrayBuffer,
  ): Promise<{ readonly uri: string; readonly release: () => void }>;
  openUrl(url: string): Promise<void>;
  setColorScheme(theme: ThemePreference): void;
  onAppStateChange(listener: (state: string) => void): {
    readonly remove: () => void;
  };
};

const BANK_HANDOFF_RESULTS = new Map<string, BankHandoffResult>([
  ["opened", "opened"],
  ["unavailable", "unavailable"],
  ["mismatch", "mismatch"],
  ["storage", "storage"],
  ["launch", "launch"],
  ["cleanup", "cleanup"],
  ["missing", "missing_app"],
]);

function parsePermissionMap(raw: string): Record<string, boolean> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return {};
    }
    const result: Record<string, boolean> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "boolean") {
        result[key] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

function parseSharedBatch(
  raw: string | undefined,
): { id: string; total: number } | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "id" in parsed &&
      "total" in parsed &&
      typeof parsed.id === "string" &&
      typeof parsed.total === "number" &&
      Number.isInteger(parsed.total) &&
      parsed.total >= 0
    ) {
      return { id: parsed.id, total: parsed.total };
    }
  } catch {
    // Ignore malformed payload.
  }
  return null;
}

function parseContacts(raw: string): Array<ContactRecord> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const rows: Array<ContactRecord> = [];
    const entries: ReadonlyArray<unknown> = parsed;
    for (const item of entries) {
      if (typeof item !== "object" || item === null) {
        continue;
      }
      const lookup = "lookupKey" in item ? item.lookupKey : null;
      const display = "displayName" in item ? item.displayName : null;
      if (typeof lookup === "string" && typeof display === "string") {
        const lookupKey = lookup.trim();
        const displayName = display.trim();
        if (lookupKey && displayName) {
          rows.push({ lookupKey, displayName });
        }
      }
    }
    return rows;
  } catch {
    return [];
  }
}

function parseLocation(raw: string | undefined): Coordinates | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "latitude" in parsed &&
      "longitude" in parsed &&
      typeof parsed.latitude === "number" &&
      typeof parsed.longitude === "number" &&
      Number.isFinite(parsed.latitude) &&
      Number.isFinite(parsed.longitude) &&
      Math.abs(parsed.latitude) <= 90 &&
      Math.abs(parsed.longitude) <= 180
    ) {
      return { latitude: parsed.latitude, longitude: parsed.longitude };
    }
  } catch {
    // Ignore malformed location.
  }
  return null;
}

function parsePhotoPage(raw: string): PhotoPage {
  const parsed: unknown = JSON.parse(raw);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("items" in parsed) ||
    !Array.isArray(parsed.items) ||
    !("hasMore" in parsed) ||
    typeof parsed.hasMore !== "boolean"
  ) {
    throw new Error("Invalid photo page response");
  }
  const items: Array<PhotoAsset> = [];
  const entries: ReadonlyArray<unknown> = parsed.items;
  for (const item of entries) {
    if (
      typeof item === "object" &&
      item !== null &&
      "id" in item &&
      "uri" in item &&
      typeof item.id === "string" &&
      typeof item.uri === "string" &&
      item.id.length > 0 &&
      item.uri.length > 0
    ) {
      items.push({ id: item.id, uri: item.uri });
    }
  }
  const nextCursor =
    "nextCursor" in parsed && typeof parsed.nextCursor === "string"
      ? parsed.nextCursor
      : undefined;
  return {
    items,
    hasMore: parsed.hasMore,
    nextCursor,
  };
}

function mapImportedPhoto(found: ReadonlyArray<string>): CaptureResult {
  if (found.length === 0) {
    return { kind: "failed" };
  }
  if (found.length !== 1) {
    return { kind: "multiple", payloads: found };
  }
  return { kind: "captured", payload: found[0] };
}

function isPermissionError(error: unknown, code: string): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const record = error as { code?: unknown; message?: unknown };
  return (
    record.code === code ||
    (typeof record.message === "string" && record.message.includes(code))
  );
}

function qrExportName(raw: string): string {
  const checked = eligibility(raw);
  const name = "qrName" in checked ? checked.qrName.trim() : "";
  return name || "DuitNow QR";
}

export function createAndroidAdapters(
  store: NitroLibraryStore,
  host: AndroidAdapterHost,
): AppAdapters {
  let db: LibraryRepository | undefined;
  let requestingLocation = false;
  const sharedPhotoListeners = new Set<() => void>();

  async function ensurePermission(permission: string): Promise<boolean> {
    if (await store.hasPermission(permission)) {
      return true;
    }
    const grants = parsePermissionMap(
      await store.requestPermissions([permission]),
    );
    return grants[permission] === true;
  }

  async function ensurePhotoAccess(): Promise<boolean> {
    const sdk = store.sdkVersion();
    const {
      READ_EXTERNAL_STORAGE,
      READ_MEDIA_IMAGES,
      READ_MEDIA_VISUAL_USER_SELECTED,
    } = ANDROID_PERMISSIONS;
    if (sdk < 33) {
      return ensurePermission(READ_EXTERNAL_STORAGE);
    }
    if (sdk < 34) {
      return ensurePermission(READ_MEDIA_IMAGES);
    }
    if (
      (await store.hasPermission(READ_MEDIA_IMAGES)) ||
      (await store.hasPermission(READ_MEDIA_VISUAL_USER_SELECTED))
    ) {
      return true;
    }
    const grants = parsePermissionMap(
      await store.requestPermissions([
        READ_MEDIA_IMAGES,
        READ_MEDIA_VISUAL_USER_SELECTED,
      ]),
    );
    return (
      grants[READ_MEDIA_IMAGES] === true ||
      grants[READ_MEDIA_VISUAL_USER_SELECTED] === true
    );
  }

  async function isPartialPhotoAccess(): Promise<boolean> {
    if (store.sdkVersion() < 34) {
      return false;
    }
    return (
      !(await store.hasPermission(ANDROID_PERMISSIONS.READ_MEDIA_IMAGES)) &&
      (await store.hasPermission(
        ANDROID_PERMISSIONS.READ_MEDIA_VISUAL_USER_SELECTED,
      ))
    );
  }

  return {
    openRepository: async () => (db ??= openLibrary(store)),
    takeInitialSnapshot: () => {
      const raw = store.takeInitialSnapshot?.();
      return raw ? parsePreloadedSnapshot(raw) : null;
    },

    directory: {
      ...sedekahDirectory,
      async locate() {
        requestingLocation = true;
        try {
          if (
            !(await ensurePermission(
              ANDROID_PERMISSIONS.ACCESS_COARSE_LOCATION,
            ))
          ) {
            return null;
          }
          return parseLocation(await store.currentLocation());
        } finally {
          requestingLocation = false;
        }
      },
    },

    system: {
      isMalay: () => store.isMalay(),
      setMalay: (enabled) => store.setMalay(enabled),
      setColorScheme: (theme) => host.setColorScheme(theme),
      onForeground(listener) {
        let backgrounded = false;
        const sub = host.onAppStateChange((state) => {
          if (state === "background") {
            backgrounded = !requestingLocation;
          }
          if (state === "active" && backgrounded) {
            backgrounded = false;
            listener();
          }
        });
        return () => {
          sub.remove();
        };
      },
      openListingUrl: async (url) => {
        await host.openUrl(url);
      },
      shareListing: async (url) => {
        await store.shareText(url);
      },
    },

    qrMedia: {
      sharedPhotos: {
        current: async () => parseSharedBatch(await store.sharedPhotoBatch()),
        scan: (id, index) => store.scanSharedPhoto(id, index),
        finish: (id) => store.finishSharedPhotos(id),
        subscribe(listener) {
          if (sharedPhotoListeners.size === 0) {
            store.setSharedPhotosListener(() => {
              for (const fn of sharedPhotoListeners) {
                fn();
              }
            });
          }
          sharedPhotoListeners.add(listener);
          return () => {
            sharedPhotoListeners.delete(listener);
            if (sharedPhotoListeners.size === 0) {
              store.clearSharedPhotosListener();
            }
          };
        },
      },
      ensurePhotoAccess,
      isPartialPhotoAccess,
      async listPhotos(cursor) {
        return parsePhotoPage(await store.listPhotos(60, cursor ?? ""));
      },
      async decodePhoto(uri) {
        try {
          return mapImportedPhoto(await store.importPhoto(uri));
        } catch (error) {
          return isPermissionError(error, "photos_permission")
            ? { kind: "permission" }
            : { kind: "failed" };
        }
      },
      async captureQr() {
        try {
          const values = await store.importQr(false);
          if (!values) {
            return { kind: "cancelled" };
          }
          return mapImportedPhoto(values);
        } catch {
          return { kind: "failed" };
        }
      },
      async renderQr(raw) {
        const rendered = await host.renderImage(await store.renderQr(raw));
        const exportName = qrExportName(raw);
        return {
          uri: rendered.uri,
          release: rendered.release,
          exportImage: (mode, card) =>
            mode === "share"
              ? store.shareQr(raw, exportName, card)
              : store.saveQrToGallery(raw, exportName, card),
        };
      },
      async availableBanks() {
        const packages = new Set(await store.availableBankPackages());
        return BANK_OPTIONS.filter(
          (bank) => bank.androidPackage && packages.has(bank.androidPackage),
        ).map((bank) => bank.id);
      },
      async openBankApp(bankId, raw, qrName) {
        const name = BANK_OPTIONS.find(
          (bank) => bank.id === bankId,
        )?.androidPackage;
        if (!name) {
          return "unavailable";
        }
        const result = await store.openBank(name, raw, qrName);
        return BANK_HANDOFF_RESULTS.get(result) ?? "unavailable";
      },
      removeTempHandoffCopy: () => store.removeCopy(),
    },

    contacts: {
      hasReadAccess: () =>
        store.hasPermission(ANDROID_PERMISSIONS.READ_CONTACTS),
      ensureReadAccess: () =>
        ensurePermission(ANDROID_PERMISSIONS.READ_CONTACTS),
      async pickContact() {
        if (!(await ensurePermission(ANDROID_PERMISSIONS.READ_CONTACTS))) {
          throw new Error("contacts_permission_denied");
        }
        return null;
      },
      async searchContacts(query) {
        return parseContacts(await store.searchContacts(query));
      },
      async resolveContact(lookupKey) {
        const tuple = await store.resolveContact(lookupKey);
        if (!tuple) {
          return null;
        }
        const [key, displayName] = tuple;
        const trimmed = displayName?.trim();
        return key && trimmed ? { lookupKey: key, displayName: trimmed } : null;
      },
      async syncConnectedApps(links, options) {
        try {
          const perm = ANDROID_PERMISSIONS.WRITE_CONTACTS;
          const allowed =
            (await store.hasPermission(perm)) ||
            Boolean(
              options?.requestPermission &&
              links.length > 0 &&
              (await ensurePermission(perm)),
            );
          return allowed
            ? await store.syncConnectedApps(JSON.stringify(links))
            : false;
        } catch {
          return false;
        }
      },
      consumeLaunchPayeeId: async () =>
        (await store.consumeConnectedAppLink()) ?? null,
    },
  };
}
