import {
  Appearance,
  Linking,
  PermissionsAndroid,
  Platform,
} from "react-native";
import type { Spec } from "./NativeQRTools";
import type { QRPlatform } from "./qrPlatform";

const hasContactsPermission = async () =>
  Platform.OS === "android" &&
  (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_CONTACTS));

const requestContactsPermission = async () => {
  if (Platform.OS !== "android") {return false;}
  const current = await PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.READ_CONTACTS,
  );
  if (current) {return true;}
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.READ_CONTACTS,
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
};

const hasContactsWritePermission = async () =>
  Platform.OS === "android" &&
  (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.WRITE_CONTACTS));

const requestContactsWritePermission = async () => {
  if (Platform.OS !== "android") {return false;}
  if (await hasContactsWritePermission()) {return true;}
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.WRITE_CONTACTS,
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
};

export function createNativePlatform(tools: Spec): QRPlatform {
  return {
    os: Platform.OS,
    supportsPersistence: Platform.OS === "android",
    isMalay: () => tools.isMalay(),
    pick: async (source) => {
      if (source === "contact" && !(await requestContactsPermission())) {
        throw new Error("contacts_permission_denied");
      }
      return tools.pick(source);
    },
    getStorageKey: () => tools.getStorageKey(),
    hasContactsPermission,
    requestContactsPermission,
    hasContactsWritePermission,
    requestContactsWritePermission,
    getContactName: (lookupKey) => tools.getContactName(lookupKey),
    syncConnectedApps: (linksJson) => tools.syncConnectedApps(linksJson),
    consumeConnectedAppLink: () => tools.consumeConnectedAppLink(),
    renderCode: (raw, name, caption, tinted, large) =>
      tools.renderCode(raw, name, caption, tinted, large),
    exportImage: (image, share) => tools.exportImage(image, share),
    releaseImage: (id) => tools.releaseImage(id),
    openMAE: (raw) => tools.openMAE(raw),
    removeCopy: () => tools.removeCopy(),
    openUrl: async (url) => {
      await Linking.openURL(url);
    },
    setColorScheme: (scheme) => Appearance.setColorScheme(scheme),
  };
}
