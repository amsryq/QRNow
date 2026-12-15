import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { RenderedImage } from "./NativeQRTools";
export type { RenderedImage } from "./NativeQRTools";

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
  ) => Promise<RenderedImage>;
  exportImage: (id: string, share: boolean) => Promise<boolean>;
  releaseImage: (id: string) => void;
  openMAE: (raw: string) => Promise<string>;
  removeCopy: () => Promise<boolean>;
  openUrl: (url: string) => Promise<void>;
  setColorScheme: (scheme: "auto" | "light" | "dark") => void;
};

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
