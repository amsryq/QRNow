import {
  Appearance,
  AppState,
  Linking,
  PermissionsAndroid,
} from "react-native";
import type { Permission } from "react-native";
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
  ["pending", "pending"],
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

function parseContactTuple(tuple: Array<string> | null): ContactRecord | null {
  if (!tuple) {
    return null;
  }
  const [lookupKey, displayName] = tuple;
  const trimmed = displayName?.trim();
  return lookupKey && trimmed ? { lookupKey, displayName: trimmed } : null;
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

      openBankApp: async (bankId, raw) =>
        bankId === "mae"
          ? (BANK_HANDOFF_RESULTS.get(await tools.openMAE(raw)) ??
            "unavailable")
          : "unavailable",

      removeTempHandoffCopy: () => tools.removeCopy(),
    },

    contacts: {
      hasReadAccess: () =>
        hasPermission(PermissionsAndroid.PERMISSIONS.READ_CONTACTS),
      ensureReadAccess: () =>
        ensurePermission(PermissionsAndroid.PERMISSIONS.READ_CONTACTS),

      pickContact: async () => {
        if (
          !(await ensurePermission(PermissionsAndroid.PERMISSIONS.READ_CONTACTS))
        ) {
          throw new Error("contacts_permission_denied");
        }
        return parseContactTuple(await tools.pick("contact"));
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

    directory: sedekahDirectory,

    system: {
      isMalay: () => tools.isMalay(),
      setMalay: (enabled) => tools.setMalay(enabled),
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
