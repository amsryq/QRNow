import { Android } from "nitro-core";
import type { View } from "nitro-ui-renderer/hybrids";
import type { HybridObject } from "nitro-core";

// oxlint-disable-next-line import/export -- Nitrogen generates this CommonJS binding during prepare.
export * from "#nitro/LibraryStore";

@Android({
  language: "kotlin",
  implementation: { className: "HybridLibraryStore" },
})
export declare class LibraryStore extends HybridObject {
  public constructor();
  setAccessibilityHidden(view: View, hidden: boolean): void;
  focusPopup(view: View, open: boolean): void;
  describeControl(
    view: View,
    label: string,
    id: string,
    enabled: boolean,
    activate: () => void,
  ): void;
  pickPhoto(): Promise<string | undefined>;
  importPhoto(uri: string): Promise<Array<string>>;
  listPhotos(limit: number, offset: number): Promise<string>;
  configureInput(
    view: View,
    ink: string,
    hint: string,
    label: string,
    search: boolean,
    submit: () => void,
    focusChanged: (focused: boolean) => void,
  ): void;
  sdkVersion(): number;
  reducedMotion(): boolean;
  performHaptic(kind: string): void;
  photoThumbnail(uri: string): Promise<ArrayBuffer>;
  renderQr(payload: string, pink: boolean): Promise<ArrayBuffer>;
  shareQr(payload: string, card: View): Promise<boolean>;
  saveQrToGallery(payload: string, card: View): Promise<boolean>;
  shareText(text: string): Promise<void>;
  execute(sql: string, bindings: string): Promise<string>;
  takeInitialSnapshot(): string | undefined;
  deviceLanguage(): string;
  booleanPreference(key: string, fallback: boolean): boolean;
  setBooleanPreference(key: string, enabled: boolean): void;
  hasPermission(permission: string): Promise<boolean>;
  requestPermissions(permissions: Array<string>): Promise<string>;
  availableBankPackages(): Promise<Array<string>>;
  openBank(packageName: string, raw: string, qrName: string): Promise<string>;
  removeCopy(): Promise<boolean>;
  searchContacts(query: string): Promise<string>;
  resolveContacts(keys: Array<string>): Promise<string>;
  ownedContactIds(): Promise<Array<string>>;
  syncConnectedApps(
    linksJson: string,
    stale: Array<string>,
    label: string,
  ): Promise<boolean>;
  consumeConnectedAppLink(): Promise<string | undefined>;
  sharedPhotoBatch(): Promise<string | undefined>;
  scanSharedPhoto(id: string, index: number): Promise<Array<string>>;
  finishSharedPhotos(id: string): void;
  setSharedPhotosListener(listener: () => void): void;
  clearSharedPhotosListener(): void;
  currentLocation(
    maxAgeMs: number,
    timeoutMs: number,
  ): Promise<string | undefined>;
}
