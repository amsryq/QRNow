import {
  Appearance,
  AppState,
  Linking,
  PermissionsAndroid,
} from "react-native";
import type { BankHandoffResult } from "../domain/duitnow";
import type { AppAdapters, CaptureResult } from "../domain/ports";
import { openEncryptedLibrary } from "../storage/opSqliteConnection";
import type { Spec } from "./NativeQRTools";
import { sedekahDirectory } from "./directory";

function mapBankHandoffResult(raw: string): BankHandoffResult {
  switch (raw) {
    case "opened":
    case "unavailable":
    case "mismatch":
    case "storage":
    case "pending":
    case "launch":
    case "cleanup":
      return raw;
    case "missing":
      return "missing_app";
    default:
      return "unavailable";
  }
}

async function hasReadContacts(): Promise<boolean> {
  return PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.READ_CONTACTS,
  );
}

async function ensureReadContacts(): Promise<boolean> {
  if (await hasReadContacts()) {
    return true;
  }
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.READ_CONTACTS,
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

async function hasWriteContacts(): Promise<boolean> {
  return PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.WRITE_CONTACTS,
  );
}

async function ensureWriteContacts(): Promise<boolean> {
  if (await hasWriteContacts()) {
    return true;
  }
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.WRITE_CONTACTS,
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

export function createAndroidAdapters(tools: Spec): AppAdapters {
  return {
    openRepository: async () =>
      openEncryptedLibrary(await tools.getStorageKey()),

    qrMedia: {
      captureQr: async (source): Promise<CaptureResult> => {
        let found: Array<string>;
        try {
          found = await tools.pick(source);
        } catch {
          return { kind: "failed" };
        }
        if (!found.length) {
          return { kind: "cancelled" };
        }
        if (found.length !== 1) {
          return { kind: "multiple" };
        }
        return { kind: "captured", payload: found[0] };
      },

      renderQr: async (raw, label = "") => {
        const rendered = await tools.renderCode(raw, label);
        return {
          uri: rendered.uri,
          exportImage: (mode) =>
            tools.exportImage(rendered.id, mode === "share"),
          release: () => {
            tools.releaseImage(rendered.id);
          },
        };
      },

      openBankApp: async (bankId, raw) => {
        if (bankId !== "mae") {
          return "unavailable";
        }
        const status = await tools.openMAE(raw);
        return mapBankHandoffResult(status);
      },

      removeTempHandoffCopy: () => tools.removeCopy(),
    },

    contacts: {
      hasReadAccess: hasReadContacts,
      ensureReadAccess: ensureReadContacts,

      pickContact: async () => {
        if (!(await ensureReadContacts())) {
          throw new Error("contacts_permission_denied");
        }
        const picked = await tools.pick("contact");
        const [lookupKey, displayName] = picked;
        if (!lookupKey || !displayName?.trim()) {
          return null;
        }
        return { lookupKey, displayName: displayName.trim() };
      },

      resolveContact: async (lookupKey) => {
        const resolved = await tools.resolveContact(lookupKey);
        if (!resolved) {
          return null;
        }
        const [key, displayName] = resolved;
        if (!key || !displayName?.trim()) {
          return null;
        }
        return { lookupKey: key, displayName: displayName.trim() };
      },

      syncConnectedApps: async (links, options) => {
        try {
          let allowed = await hasWriteContacts();
          if (!allowed && options?.requestPermission && links.length > 0) {
            allowed = await ensureWriteContacts();
          }
          if (!allowed) {
            return false;
          }
          return await tools.syncConnectedApps(JSON.stringify(links));
        } catch {
          return false;
        }
      },

      consumeLaunchPayeeId: () => tools.consumeConnectedAppLink(),
    },

    directory: sedekahDirectory,

    system: {
      isMalay: () => tools.isMalay(),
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
            backgrounded = true;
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
