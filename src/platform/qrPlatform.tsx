import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { Linking, Platform } from "nitro-ui-core";
import { Appearance } from "nitro-ui-renderer";
import type { QRTools } from "app-qrtools";

export type QRPlatform = {
  os: string;
  supportsPersistence: boolean;
  isMalay: () => boolean;
  pick: (source: "camera" | "photo" | "contact") => Promise<Array<string>>;
  readLibrary: () => Promise<string>;
  writeLibrary: (json: string) => Promise<boolean>;
  renderCode: (
    raw: string,
    name: string,
    caption: string,
    tinted: boolean,
    large: boolean,
  ) => Promise<ArrayBuffer>;
  exportImage: (image: ArrayBuffer, share: boolean) => Promise<boolean>;
  setSheetBack: (active: boolean) => Promise<boolean>;
  openMAE: (raw: string) => Promise<string>;
  removeCopy: () => Promise<boolean>;
  openUrl: (url: string) => Promise<void>;
  setColorScheme: (scheme: "auto" | "light" | "dark") => void;
};

export function createNativePlatform(tools: QRTools): QRPlatform {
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
    setSheetBack: (active) => tools.setSheetBack(active),
    openMAE: (raw) => tools.openMAE(raw),
    removeCopy: () => tools.removeCopy(),
    openUrl: (url) => Linking.openURL(url),
    setColorScheme: (scheme) => Appearance.setColorScheme(scheme),
  };
}

const PlatformContext = createContext<QRPlatform | null>(null);

export function PlatformProvider({
  value,
  children,
}: {
  value: QRPlatform;
  children: ReactNode;
}) {
  return (
    <PlatformContext.Provider value={value}>
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform(): QRPlatform {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw Error("PlatformProvider is missing");
  }
  return ctx;
}
