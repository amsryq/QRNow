import { Appearance, Linking, Platform } from "react-native";
import type { Spec } from "./NativeQRTools";
import type { QRPlatform } from "./qrPlatform";

export function createNativePlatform(tools: Spec): QRPlatform {
  return {
    os: Platform.OS,
    supportsPersistence: Platform.OS === "android",
    isMalay: () => tools.isMalay(),
    pick: (source) => tools.pick(source),
    readLibrary: () => tools.readLibrary(),
    writeLibrary: (json) => tools.writeLibrary(json),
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
