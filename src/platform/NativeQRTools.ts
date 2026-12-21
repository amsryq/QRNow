import type { TurboModule } from "react-native";
import { TurboModuleRegistry } from "react-native";

export type RenderedImage = { id: string; uri: string };
export type ContactEntry = { lookupKey: string; displayName: string };

export interface Spec extends TurboModule {
  currentLocation(): Promise<{ latitude: number; longitude: number } | null>;
  isMalay(): boolean;
  setMalay(enabled: boolean): void;
  importPhoto(uri: string): Promise<Array<string>>;
  sharedPhotoBatch(): Promise<{ id: string; total: number } | null>;
  scanSharedPhoto(id: string, index: number): Promise<Array<string>>;
  finishSharedPhotos(id: string): void;
  searchContacts(query: string): Promise<Array<ContactEntry>>;
  getStorageKey(): Promise<string>;
  resolveContact(lookupKey: string): Promise<Array<string> | null>;
  syncConnectedApps(linksJson: string): Promise<boolean>;
  consumeConnectedAppLink(): Promise<string | null>;
  renderCode(raw: string): Promise<RenderedImage>;
  exportImage(id: string, tag: number, share: boolean): Promise<boolean>;
  releaseImage(id: string): void;
  availableBankPackages(): Promise<Array<string>>;
  openBank(packageName: string, raw: string, qrName: string): Promise<string>;
  removeCopy(): Promise<boolean>;
}

export default TurboModuleRegistry.getEnforcing<Spec>("QRTools");
