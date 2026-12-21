import {
  Appearance,
  AppState,
  DeviceEventEmitter,
  Linking,
  PermissionsAndroid,
  Platform,
  Share,
} from "react-native";
import type { Permission } from "react-native";
import { CameraRoll } from "@react-native-camera-roll/camera-roll";
import { BANK_OPTIONS } from "../domain/banks";
import type { BankHandoffResult } from "../domain/duitnow";
import type {
  AppAdapters,
  CaptureResult,
  ContactRecord,
} from "../domain/ports";
import { openEncryptedLibrary } from "../storage/opSqliteConnection";
import type { Spec } from "./NativeQRTools";
import { sedekahDirectory } from "./directory";

const BANK_HANDOFF_RESULTS = new Map<string, BankHandoffResult>([
  ["opened", "opened"],
  ["unavailable", "unavailable"],
  ["mismatch", "mismatch"],
  ["storage", "storage"],
  ["launch", "launch"],
  ["cleanup", "cleanup"],
  ["missing", "missing_app"],
]);

const hasPermission = (permission: Permission) =>
  PermissionsAndroid.check(permission);

async function ensurePermission(permission: Permission): Promise<boolean> {
  return (
    (await hasPermission(permission)) ||
    (await PermissionsAndroid.request(permission)) ===
      PermissionsAndroid.RESULTS.GRANTED
  );
}

async function ensurePhotoAccess(): Promise<boolean> {
  const {
    READ_EXTERNAL_STORAGE,
    READ_MEDIA_IMAGES,
    READ_MEDIA_VISUAL_USER_SELECTED,
  } = PermissionsAndroid.PERMISSIONS;
  if (Number(Platform.Version) < 33) {
    return ensurePermission(READ_EXTERNAL_STORAGE);
  }
  if (Number(Platform.Version) < 34) {
    return ensurePermission(READ_MEDIA_IMAGES);
  }
  if (
    (await hasPermission(READ_MEDIA_IMAGES)) ||
    (await hasPermission(READ_MEDIA_VISUAL_USER_SELECTED))
  ) {
    return true;
  }
  const result = await PermissionsAndroid.requestMultiple([
    READ_MEDIA_IMAGES,
    READ_MEDIA_VISUAL_USER_SELECTED,
  ]);
  return (
    result[READ_MEDIA_IMAGES] === PermissionsAndroid.RESULTS.GRANTED ||
    result[READ_MEDIA_VISUAL_USER_SELECTED] ===
      PermissionsAndroid.RESULTS.GRANTED
  );
}

async function isPartialPhotoAccess(): Promise<boolean> {
  if (Number(Platform.Version) < 34) {
    return false;
  }
  const { READ_MEDIA_IMAGES, READ_MEDIA_VISUAL_USER_SELECTED } =
    PermissionsAndroid.PERMISSIONS;
  return (
    !(await hasPermission(READ_MEDIA_IMAGES)) &&
    (await hasPermission(READ_MEDIA_VISUAL_USER_SELECTED))
  );
}

function parseContactTuple(tuple: Array<string> | null): ContactRecord | null {
  if (!tuple) {
    return null;
  }
  const [lookupKey, displayName] = tuple;
  const trimmed = displayName?.trim();
  return lookupKey && trimmed ? { lookupKey, displayName: trimmed } : null;
}

function mapImportedPhoto(found: Array<string>): CaptureResult {
  if (!found.length) {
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

export function createAndroidAdapters(tools: Spec): AppAdapters {
  let requestingLocation = false;
  return {
    openRepository: async () =>
      openEncryptedLibrary(await tools.getStorageKey()),

    qrMedia: {
      sharedPhotos: {
        current: () => tools.sharedPhotoBatch(),
        scan: (id, index) => tools.scanSharedPhoto(id, index),
        finish: (id) => tools.finishSharedPhotos(id),
        subscribe: (listener) => {
          const subscription = DeviceEventEmitter.addListener(
            "QRNowSharedPhotos",
            listener,
          );
          return () => subscription.remove();
        },
      },
      ensurePhotoAccess,
      isPartialPhotoAccess,

      listPhotos: async (cursor) => {
        const page = await CameraRoll.getPhotos({
          first: 60,
          after: cursor,
          assetType: "Photos",
        });
        return {
          items: page.edges.map((edge) => ({
            id: edge.node.id || edge.node.image.uri,
            uri: edge.node.image.uri,
          })),
          hasMore: page.page_info.has_next_page,
          nextCursor: page.page_info.end_cursor,
        };
      },

      decodePhoto: async (uri) => {
        try {
          return mapImportedPhoto(await tools.importPhoto(uri));
        } catch (error) {
          return isPermissionError(error, "photos_permission")
            ? { kind: "permission" }
            : { kind: "failed" };
        }
      },

      captureQr: async (): Promise<CaptureResult> => {
        try {
          if (!(await ensurePhotoAccess())) {
            return { kind: "permission" };
          }
          return { kind: "cancelled" };
        } catch {
          return { kind: "failed" };
        }
      },

      renderQr: async (raw) => {
        const rendered = await tools.renderCode(raw);
        return {
          uri: rendered.uri,
          exportImage: (mode, tag) =>
            tools.exportImage(rendered.id, tag, mode === "share"),
          release: () => {
            tools.releaseImage(rendered.id);
          },
        };
      },

      availableBanks: async () => {
        const packages = new Set(await tools.availableBankPackages());
        return BANK_OPTIONS.filter(
          (bank) => bank.androidPackage && packages.has(bank.androidPackage),
        ).map((bank) => bank.id);
      },

      openBankApp: async (bankId, raw, qrName) => {
        const name = BANK_OPTIONS.find((bank) => bank.id === bankId)?.androidPackage;
        if (!name) {
          return "unavailable";
        }
        const result = await tools.openBank(name, raw, qrName);
        return BANK_HANDOFF_RESULTS.get(result) ?? "unavailable";
      },

      removeTempHandoffCopy: () => tools.removeCopy(),
    },

    contacts: {
      hasReadAccess: () =>
        hasPermission(PermissionsAndroid.PERMISSIONS.READ_CONTACTS),
      ensureReadAccess: () =>
        ensurePermission(PermissionsAndroid.PERMISSIONS.READ_CONTACTS),

      pickContact: async () => {
        if (
          !(await ensurePermission(
            PermissionsAndroid.PERMISSIONS.READ_CONTACTS,
          ))
        ) {
          throw new Error("contacts_permission_denied");
        }
        return null;
      },

      searchContacts: async (query) => {
        const rows = await tools.searchContacts(query);
        return rows
          .map((row) => ({
            lookupKey: row.lookupKey.trim(),
            displayName: row.displayName.trim(),
          }))
          .filter(
            (row) => row.lookupKey.length > 0 && row.displayName.length > 0,
          );
      },

      resolveContact: async (lookupKey) =>
        parseContactTuple(await tools.resolveContact(lookupKey)),

      syncConnectedApps: async (links, options) => {
        try {
          const perm = PermissionsAndroid.PERMISSIONS.WRITE_CONTACTS;
          const allowed =
            (await hasPermission(perm)) ||
            Boolean(
              options?.requestPermission &&
              links.length > 0 &&
              (await ensurePermission(perm)),
            );
          return allowed
            ? await tools.syncConnectedApps(JSON.stringify(links))
            : false;
        } catch {
          return false;
        }
      },

      consumeLaunchPayeeId: () => tools.consumeConnectedAppLink(),
    },

    directory: {
      ...sedekahDirectory,
      async locate() {
        requestingLocation = true;
        try {
          if (!(await ensurePermission(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION))) {
            return null;
          }
          return await tools.currentLocation();
        } finally {
          requestingLocation = false;
        }
      },
    },

    system: {
      isMalay: () => tools.isMalay(),
      setMalay: (enabled) => tools.setMalay(enabled),
      shareListing: async (url) => { await Share.share({ message: url }); },
      openListingUrl: async (url) => {
        await Linking.openURL(url);
      },
      setColorScheme: (theme) => {
        Appearance.setColorScheme(
          theme === "System" ? "auto" : theme === "Dark" ? "dark" : "light",
        );
      },
      onForeground: (listener) => {
        let backgrounded = false;
        const subscription = AppState.addEventListener("change", (state) => {
          if (state === "background") {
            backgrounded = !requestingLocation;
          }
          if (state === "active" && backgrounded) {
            backgrounded = false;
            listener();
          }
        });
        return () => {
          subscription.remove();
        };
      },
    },
  };
}
